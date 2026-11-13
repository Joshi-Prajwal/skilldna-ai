from app.routers.auth import authorize_user
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.db_models import User
from app.models.schemas import SkillDNAReport
from app.services import activity
from app.services.activity import log_activity
from app.services.scoring_engine import build_report

router = APIRouter(prefix="/report", tags=["report"])


@router.get("/{user_id}", response_model=SkillDNAReport)
def get_skilldna_report(user_id: int, db: Session = Depends(get_db), _=Depends(authorize_user)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    # Logged before the report is built: build_report() leaves unsaved score objects on the
    # session, and log_activity() commits. In this order nothing but the log row is written.
    log_activity(db, user_id, activity.REPORT_VIEW)
    return build_report(db, user_id)
