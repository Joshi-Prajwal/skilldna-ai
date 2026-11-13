import os

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.orm import Session

from app.database import get_db
from app.logging_config import log
from app.models.db_models import User, Submission, ExtractedSkill
from app.models.schemas import SubmissionOut
from app.routers.auth import authorize_user
from app.routers.ocr_uploads import apply_identity
from app.services import activity
from app.services.activity import log_activity
from app.services.rate_limit import rate_limit
from app.services.resume_parser import parse_resume
from app.services.submissions import DUPLICATE_MESSAGE, find_counted_duplicate, sha256_of, supersede_previous
from app.services.upload_guard import (
    UPLOAD_DIR, UnsupportedType, UploadRejected, UploadTooLarge, check_upload, display_name, store,
)

router = APIRouter(prefix="/resume", tags=["resume"])

ONLY_PDF = "Only PDF resumes are supported right now"


def _log_upload(db: Session, submission: Submission) -> None:
    """What was uploaded and how it ended. Never the file text or the error text."""
    log_activity(db, submission.user_id, activity.UPLOAD, {
        "source": submission.source_type, "submission_id": submission.id,
        "status": submission.status, "filename": submission.original_filename})


@router.post("/upload/{user_id}", response_model=SubmissionOut, dependencies=[Depends(rate_limit("upload"))])
def upload_resume(user_id: int, file: UploadFile = File(...), db: Session = Depends(get_db), _=Depends(authorize_user)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    name = display_name(file.filename)
    try:
        upload = check_upload(file, allowed={"pdf"}, unsupported_message=ONLY_PDF)
    except UploadTooLarge as e:
        log.info("upload_rejected", extra={"user_id": user_id, "source": "resume", "reason": "too_large"})
        raise HTTPException(status_code=413, detail=str(e))
    except UnsupportedType as e:
        log.info("upload_rejected", extra={"user_id": user_id, "source": "resume", "reason": "unsupported_type"})
        raise HTTPException(status_code=400, detail=str(e))
    except UploadRejected as e:
        # Right type, unusable content (damaged, password-protected, too many pages). Recorded
        # like any other failed upload so it shows in the user's history. Nothing is stored on disk.
        log.info("upload_rejected", extra={"user_id": user_id, "source": "resume", "reason": "unreadable"})
        rejected = Submission(user_id=user_id, source_type="resume", original_filename=name,
                              status="failed", error_message=str(e))
        db.add(rejected)
        db.commit()
        db.refresh(rejected)
        _log_upload(db, rejected)
        return rejected

    digest = sha256_of(upload.data)
    if find_counted_duplicate(db, user.id, "resume", digest):
        duplicate = Submission(user_id=user_id, source_type="resume", original_filename=name,
                               status="duplicate", error_message=DUPLICATE_MESSAGE, content_hash=digest,
                               size_bytes=len(upload.data))
        db.add(duplicate)
        db.commit()
        db.refresh(duplicate)
        _log_upload(db, duplicate)
        return duplicate

    saved_path = store(upload, UPLOAD_DIR)

    submission = Submission(
        user_id=user_id,
        source_type="resume",
        original_filename=name,
        status="pending",
        content_hash=digest,
        stored_filename=os.path.basename(saved_path),
        size_bytes=len(upload.data),
    )
    db.add(submission)
    db.commit()
    db.refresh(submission)

    try:
        parsed = parse_resume(saved_path)
        submission.raw_text = parsed["raw_text"]
        if apply_identity(submission, user, "resume", parsed["raw_text"]):
            db.flush()
            supersede_previous(db, user.id, "resume", keep_id=submission.id)
            for skill in parsed["skills"]:
                db.add(ExtractedSkill(
                    submission_id=submission.id,
                    skill_name=skill["skill_name"],
                    category=skill["category"],
                    confidence=skill["confidence"],
                    evidence=skill["evidence"],
                ))
        db.commit()
        db.refresh(submission)
    except Exception as e:
        submission.status = "failed"
        submission.error_message = str(e)
        db.commit()
        db.refresh(submission)
    finally:
        # keep uploaded file for now (useful for debugging); in prod, delete
        # or move to object storage instead
        pass

    _log_upload(db, submission)
    return submission
