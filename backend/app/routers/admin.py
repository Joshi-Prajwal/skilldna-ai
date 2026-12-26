"""Administration API (FR10): user management, platform analytics, document monitoring.

Every route needs an admin: 401 without a valid sign-in, 403 for a signed-in non-admin.

GET    /admin/stats           platform numbers for the dashboard
GET    /admin/users           search, sort, paginate
PATCH  /admin/users/{id}      activate / deactivate, promote / demote
DELETE /admin/users/{id}      remove a user, their data and their uploaded files
GET    /admin/submissions     document metadata only, never text or file contents
GET    /admin/activity        the activity log
"""
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.db_models import User
from app.routers.auth import get_current_user
from app.services import admin as admin_service
from app.services.admin import AdminRuleError


def require_admin(user: User = Depends(get_current_user)) -> User:
    """401 comes from get_current_user (no token, bad token, disabled account); 403 from here."""
    if user.role != "admin" or user.is_demo:
        raise HTTPException(status_code=403, detail="Administrator access required")
    return user


# The dependency on the router itself: a route added here later cannot forget it.
router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(require_admin)])

Page = Query(1, ge=1)
PageSize = Query(20, ge=1, le=admin_service.MAX_PAGE_SIZE)


class UserUpdate(BaseModel):
    is_active: bool | None = None
    role: Literal["user", "admin"] | None = None


def _target(db: Session, user_id: int) -> User:
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user


@router.get("/stats")
def stats(db: Session = Depends(get_db)):
    return admin_service.platform_stats(db)


@router.get("/users")
def users(search: str = "", page: int = Page, page_size: int = PageSize,
          sort: Literal["created_at", "name", "email", "role", "is_active", "id"] = "created_at",
          order: Literal["asc", "desc"] = "desc", db: Session = Depends(get_db)):
    return admin_service.list_users(db, search=search, page=page, page_size=page_size, sort=sort, order=order)


@router.patch("/users/{user_id}")
def update_user(user_id: int, payload: UserUpdate, admin: User = Depends(require_admin),
                db: Session = Depends(get_db)):
    if payload.is_active is None and payload.role is None:
        raise HTTPException(status_code=400, detail="Send is_active, role, or both")
    target = _target(db, user_id)
    try:
        admin_service.update_user(db, admin, target, role=payload.role, is_active=payload.is_active)
    except AdminRuleError as e:
        db.rollback()
        raise HTTPException(status_code=409, detail=str(e))
    db.refresh(target)
    return admin_service.user_summary(target)


@router.delete("/users/{user_id}")
def delete_user(user_id: int, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    target = _target(db, user_id)
    try:
        return admin_service.delete_user(db, admin, target)
    except AdminRuleError as e:
        db.rollback()
        raise HTTPException(status_code=409, detail=str(e))


@router.get("/submissions")
def submissions(status: str = "", source: str = "", user_id: int | None = None,
                page: int = Page, page_size: int = PageSize, db: Session = Depends(get_db)):
    return admin_service.list_submissions(db, status=status, source=source, user_id=user_id,
                                          page=page, page_size=page_size)


@router.get("/activity")
def activity_log(action: str = "", user_id: int | None = None,
                 page: int = Page, page_size: int = PageSize, db: Session = Depends(get_db)):
    return admin_service.list_activity(db, action=action, user_id=user_id, page=page, page_size=page_size)
