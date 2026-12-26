from app.routers.auth import authorize_user
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.db_models import User
from app.models.schemas import SkillDNAReport
from app.services import activity
from app.services.activity import log_activity
from app.services.scoring_engine import build_report, counted_evidence, explain_evidence

router = APIRouter(prefix="/report", tags=["report"])


@router.get("/{user_id}", response_model=SkillDNAReport)
def get_skilldna_report(user_id: int, db: Session = Depends(get_db), _=Depends(authorize_user)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if not user.is_demo:  # every visitor shares it; looking is not worth recording
        log_activity(db, user_id, activity.REPORT_VIEW)
    return build_report(db, user_id)


@router.get("/{user_id}/explain")
def explain_skilldna_score(user_id: int, db: Session = Depends(get_db), _=Depends(authorize_user)):
    """How this user's score was worked out: each skill's evidence and each source's points."""
    return explain_evidence(counted_evidence(db, user_id), user_id=user_id)
