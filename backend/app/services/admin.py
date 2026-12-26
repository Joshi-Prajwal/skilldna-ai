"""Administration: platform statistics, user management, document and activity monitoring.

Rules kept here so the API and scripts/manage_user.py cannot drift apart:
  - ADMIN_EMAILS bootstrap: a listed account becomes an admin when it registers or signs in.
  - There is always at least one active admin (`ensure_admin_remains`).

Statistics are computed from extracted_skills on counted submissions with the same scoring
code the report uses. The skill_scores table is not read.

Nothing here returns document text. Submission queries select metadata columns only, so
raw_text is never even loaded.
"""
import hashlib
import math
import os
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.config import settings
from app.logging_config import log
from app.models.db_models import (
    ActivityLog, AnswerFingerprint, DailyAttempt, ExtractedSkill, InterviewSession, MockSession,
    PhaseAttempt, PlanBaseline, PlanSnapshot, PlanTask, ReminderSetting, SkillScore, Submission, User,
)
from app.services import activity
from app.services.account_rules import canonical_email
from app.services.activity import log_activity
from app.services.scoring_engine import SOURCE_KEYS, overall_score, score_evidence
from app.services.upload_guard import UPLOAD_DIR, UploadRejected, resolve_inside

ADMIN_EMAILS = frozenset(canonical_email(e) for e in settings.admin_emails)

MAX_PAGE_SIZE = 100
ERROR_MESSAGE_LIMIT = 300
SIGNUP_DAYS = 30
TOP_SKILLS = 15
MONITORED_STATUSES = ("processed", "name_mismatch", "name_unverified", "failed")
# The product's own tiers (see scoring_engine.TIER_THRESHOLDS).
SCORE_BUCKETS = (
    ("Early-stage", 0, 39), ("Developing", 40, 59), ("Solid", 60, 74),
    ("Strong", 75, 89), ("Expert-verified", 90, 100),
)
USER_SORTS = {"created_at": User.created_at, "name": User.name, "email": User.email,
              "role": User.role, "is_active": User.is_active, "id": User.id}


class AdminRuleError(Exception):
    """A change was refused by a safety rule. `str(error)` is safe to show."""


# ---------- bootstrap and safety rules ----------

def is_listed_admin(email: str | None) -> bool:
    return bool(email) and canonical_email(email) in ADMIN_EMAILS


def promote_if_listed(db: Session, user: User) -> bool:
    """Make `user` an admin if ADMIN_EMAILS lists them. Never demotes. Never raises."""
    try:
        if user.role == "admin" or user.is_demo or not user.is_active or not is_listed_admin(user.email):
            return False
        user.role = "admin"
        db.commit()
        log.info("admin_bootstrap", extra={"user_id": user.id})
        log_activity(db, user, activity.ROLE_CHANGE, {"role": "admin", "source": "ADMIN_EMAILS"})
        return True
    except Exception as exc:
        log.error("admin_bootstrap_failed", extra={"error_type": type(exc).__name__})
        try:
            db.rollback()
        except Exception:
            pass
        return False


def ensure_admin_remains(db: Session, target: User, *, role: str | None = None,
                         is_active: bool | None = None, deleting: bool = False) -> None:
    """Raise AdminRuleError if the change would leave the platform without an active admin."""
    if not (target.role == "admin" and target.is_active):
        return  # the target is not one of the active admins, so nothing is lost
    stops_being_admin = deleting or (role is not None and role != "admin") or is_active is False
    if not stops_being_admin:
        return
    # Row locks on PostgreSQL, so two admins removing each other at once cannot both succeed.
    others = (db.query(User.id)
              .filter(User.role == "admin", User.is_active.is_(True), User.id != target.id)
              .with_for_update().all())
    if not others:
        raise AdminRuleError("This is the last active admin. Make someone else an admin first.")


def update_user(db: Session, admin: User, target: User, *, role: str | None, is_active: bool | None) -> dict:
    """Apply a role and/or active change made by `admin`. Returns what changed."""
    changes = {}
    if role is not None and role != target.role:
        changes["role"] = {"from": target.role, "to": role}
    if is_active is not None and is_active != target.is_active:
        changes["is_active"] = {"from": target.is_active, "to": is_active}
    if not changes:
        return changes
    if target.id == admin.id:
        raise AdminRuleError("You cannot change your own role or disable your own account.")
    if role == "admin" and target.is_demo:
        raise AdminRuleError("The demo account cannot be an administrator.")
    ensure_admin_remains(db, target, role=role, is_active=is_active)
    if "role" in changes:
        target.role = role
    if "is_active" in changes:
        target.is_active = is_active
    db.commit()
    log_activity(db, admin, activity.ADMIN_USER_UPDATE, {"target_user_id": target.id, "changes": changes})
    return changes


# ---------- deleting a user ----------

def _sha256_file(path: str) -> str:
    digest = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _files_for_user(db: Session, user_id: int) -> tuple[list[str], int]:
    """Paths of this user's stored uploads, and how many older uploads could not be located.

    New uploads record their stored name. Older ones do not; those are found by content hash,
    but only when no other user uploaded a file with the same hash, and never by touching a
    file that some submission has on record.
    """
    rows = db.query(Submission.stored_filename, Submission.content_hash, Submission.status).filter(
        Submission.user_id == user_id).all()
    paths = []
    for name, _, _ in rows:
        if name:
            try:
                paths.append(resolve_inside(UPLOAD_DIR, name))
            except UploadRejected:
                log.error("stored_filename_rejected", extra={"user_id": user_id})

    # Older uploads that actually stored a file: every status except the ones that never did.
    legacy = {h for name, h, status in rows if not name and h and status != "duplicate"}
    if not legacy:
        return paths, 0
    shared = {h for (h,) in db.query(Submission.content_hash).filter(
        Submission.user_id != user_id, Submission.content_hash.in_(legacy)).distinct()}
    wanted = legacy - shared
    recorded = {n for (n,) in db.query(Submission.stored_filename).filter(Submission.stored_filename.isnot(None))}
    found = set()
    if wanted and os.path.isdir(UPLOAD_DIR):
        for entry in os.scandir(UPLOAD_DIR):
            if not entry.is_file() or entry.name == ".gitkeep" or entry.name in recorded:
                continue
            try:
                digest = _sha256_file(entry.path)
            except OSError:
                continue
            if digest in wanted:
                paths.append(entry.path)
                found.add(digest)
    return paths, len(legacy - found)


def delete_user(db: Session, admin: User, target: User) -> dict:
    """Remove a user: their rows in every table, then their uploaded files. Logged as `delete`."""
    if target.id == admin.id:
        raise AdminRuleError("You cannot delete your own account.")
    ensure_admin_remains(db, target, deleting=True)

    user_id = target.id
    paths, files_not_located = _files_for_user(db, user_id)
    submission_ids = db.query(Submission.id).filter(Submission.user_id == user_id)

    removed = {}
    removed["extracted_skills"] = db.query(ExtractedSkill).filter(
        ExtractedSkill.submission_id.in_(submission_ids)).delete(synchronize_session=False)
    for name, model in (
        ("submissions", Submission), ("skill_scores", SkillScore), ("mock_sessions", MockSession),
        ("interview_sessions", InterviewSession), ("answer_fingerprints", AnswerFingerprint),
        ("plan_tasks", PlanTask), ("plan_baselines", PlanBaseline), ("plan_snapshots", PlanSnapshot),
        ("phase_attempts", PhaseAttempt), ("daily_attempts", DailyAttempt),
        ("reminder_settings", ReminderSetting), ("activity_logs", ActivityLog),
    ):
        removed[name] = db.query(model).filter(model.user_id == user_id).delete(synchronize_session=False)
    removed["users"] = db.query(User).filter(User.id == user_id).delete(synchronize_session=False)
    db.commit()  # the database first: if this fails, no file has been touched

    files_removed = files_missing = files_failed = 0
    for path in paths:
        try:
            os.remove(path)
            files_removed += 1
        except FileNotFoundError:
            files_missing += 1
        except OSError as exc:
            files_failed += 1
            log.error("upload_file_not_removed", extra={"user_id": user_id, "error_type": type(exc).__name__})

    result = {
        "deleted_user_id": user_id,
        "rows_removed": {k: v for k, v in removed.items() if v},
        "files_removed": files_removed,
        "files_already_missing": files_missing,
        "files_not_removed": files_failed,
        "older_files_not_located": files_not_located,
    }
    # The numeric id only: the point of deleting is that nothing identifying is kept.
    log_activity(db, admin, activity.DELETE, {"target_user_id": user_id, **{k: v for k, v in result.items()
                                                                           if k != "deleted_user_id"}})
    return result


# ---------- statistics ----------

def _today() -> datetime.date:
    return datetime.now(timezone.utc).date()


def platform_stats(db: Session, today=None) -> dict:
    today = today or _today()

    users = db.query(User.created_at, User.role, User.is_active).all()
    first_day = today - timedelta(days=SIGNUP_DAYS - 1)
    per_day = Counter()
    for created_at, _, _ in users:
        if created_at is not None:
            day = created_at.astimezone(timezone.utc).date()
            if first_day <= day <= today:
                per_day[day] += 1
    signups = [{"date": (first_day + timedelta(days=i)).isoformat(), "count": per_day[first_day + timedelta(days=i)]}
               for i in range(SIGNUP_DAYS)]

    # Every user's SkillDNA score, from the evidence itself (never from skill_scores).
    evidence = (
        db.query(Submission.user_id, ExtractedSkill.skill_name, ExtractedSkill.category,
                 ExtractedSkill.confidence, Submission.source_type)
        .join(ExtractedSkill, ExtractedSkill.submission_id == Submission.id)
        .filter(Submission.status == "processed")
        .order_by(Submission.id, ExtractedSkill.id)
        .all()
    )
    by_user = defaultdict(list)
    for user_id, skill_name, category, confidence, source_type in evidence:
        by_user[user_id].append((skill_name, category, confidence, source_type))

    overall = []
    skill_users = Counter()
    skill_total = defaultdict(float)
    for user_id, rows in by_user.items():
        results = score_evidence(rows, user_id=user_id)
        overall.append(overall_score(results))
        for result in results:
            skill_users[result.skill_name] += 1
            skill_total[result.skill_name] += result.score

    distribution = [{"label": label, "min": low, "max": high,
                     "count": sum(1 for s in overall if low <= math.floor(s) <= high)}
                    for label, low, high in SCORE_BUCKETS]
    top = sorted(skill_users, key=lambda name: (-skill_users[name], -skill_total[name], name))[:TOP_SKILLS]
    top_skills = [{"skill": name, "users": skill_users[name],
                   "average_score": round(skill_total[name] / skill_users[name], 1)} for name in top]

    by_status = dict(db.query(Submission.status, func.count(Submission.id)).group_by(Submission.status).all())
    by_source = dict(db.query(Submission.source_type, func.count(Submission.id)).group_by(Submission.source_type).all())

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "users": {
            "total": len(users),
            "active": sum(1 for _, _, active in users if active),
            "disabled": sum(1 for _, _, active in users if not active),
            "admins": sum(1 for _, role, _ in users if role == "admin"),
            "new_last_30_days": sum(day["count"] for day in signups),
        },
        "new_users_per_day": signups,
        # People who have a SkillDNA score: at least one counted document with skills in it.
        "assessments_completed": len(overall),
        "average_score": round(sum(overall) / len(overall), 1) if overall else 0.0,
        "score_distribution": distribution,
        "top_skills": top_skills,
        "submissions": {
            "total": sum(by_status.values()),
            "by_source": {**{key: 0 for key in SOURCE_KEYS}, **by_source},
            "by_status": {**{key: 0 for key in MONITORED_STATUSES}, **by_status},
        },
        "practice": {
            "mock_sessions_finished": db.query(MockSession).filter(MockSession.status != "active").count(),
            "interviews_finished": db.query(InterviewSession).filter(InterviewSession.status == "finished").count(),
        },
    }


# ---------- lists ----------

def _page(query, page: int, page_size: int):
    page = max(1, page)
    page_size = max(1, min(page_size, MAX_PAGE_SIZE))
    total = query.order_by(None).count()
    rows = query.offset((page - 1) * page_size).limit(page_size).all()
    return rows, {"total": total, "page": page, "page_size": page_size,
                  "pages": max(1, math.ceil(total / page_size))}


def _contains(column, text: str):
    escaped = text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return column.ilike(f"%{escaped}%", escape="\\")


def user_summary(user: User) -> dict:
    return {"id": user.id, "name": user.name, "email": user.email, "role": user.role,
            "is_active": user.is_active, "created_at": user.created_at}


def list_users(db: Session, *, search: str = "", page: int = 1, page_size: int = 20,
               sort: str = "created_at", order: str = "desc") -> dict:
    query = db.query(User)
    search = (search or "").strip()
    if search:
        query = query.filter(or_(_contains(User.name, search), _contains(User.email, search)))
    column = USER_SORTS.get(sort, User.created_at)
    direction = column.asc() if order == "asc" else column.desc()
    query = query.order_by(direction, User.id.asc() if order == "asc" else User.id.desc())
    rows, meta = _page(query, page, page_size)

    ids = [u.id for u in rows]
    submissions = dict(db.query(Submission.user_id, func.count(Submission.id))
                       .filter(Submission.user_id.in_(ids)).group_by(Submission.user_id).all()) if ids else {}
    last_login = dict(db.query(ActivityLog.user_id, func.max(ActivityLog.created_at))
                      .filter(ActivityLog.user_id.in_(ids),
                              ActivityLog.action.in_((activity.LOGIN_SUCCESS, activity.REGISTER)))
                      .group_by(ActivityLog.user_id).all()) if ids else {}
    items = [{**user_summary(u), "submissions": submissions.get(u.id, 0),
              "last_login_at": _as_utc(last_login.get(u.id))} for u in rows]
    return {"items": items, **meta}


def _as_utc(value):
    """func.max() returns the raw column value, which SQLite gives back without a timezone."""
    if isinstance(value, str):
        value = datetime.fromisoformat(value)
    if isinstance(value, datetime) and value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value


def list_submissions(db: Session, *, status: str = "", source: str = "", user_id: int | None = None,
                     page: int = 1, page_size: int = 20) -> dict:
    # Explicit columns: metadata only. raw_text is not selected, so it cannot leak from here.
    query = (db.query(Submission.id, Submission.user_id, User.name, User.email, Submission.source_type,
                      Submission.original_filename, Submission.size_bytes, Submission.status,
                      Submission.error_message, Submission.created_at)
             .join(User, User.id == Submission.user_id))
    if status:
        query = query.filter(Submission.status == status)
    if source:
        query = query.filter(Submission.source_type == source)
    if user_id is not None:
        query = query.filter(Submission.user_id == user_id)
    rows, meta = _page(query.order_by(Submission.id.desc()), page, page_size)
    items = [{
        "id": r.id,
        "user": {"id": r.user_id, "name": r.name, "email": r.email},
        "source_type": r.source_type,
        "original_filename": r.original_filename,
        "size_bytes": r.size_bytes,
        "status": r.status,
        "error_message": (r.error_message[:ERROR_MESSAGE_LIMIT] if r.error_message else None),
        "created_at": r.created_at,
    } for r in rows]
    return {"items": items, **meta}


def list_activity(db: Session, *, action: str = "", user_id: int | None = None,
                  page: int = 1, page_size: int = 20) -> dict:
    query = (db.query(ActivityLog, User.name, User.email)
             .outerjoin(User, User.id == ActivityLog.user_id))
    if action:
        query = query.filter(ActivityLog.action == action)
    if user_id is not None:
        query = query.filter(ActivityLog.user_id == user_id)
    rows, meta = _page(query.order_by(ActivityLog.id.desc()), page, page_size)
    items = [{
        "id": entry.id,
        "user": {"id": entry.user_id, "name": name, "email": email} if entry.user_id else None,
        "action": entry.action,
        "details": entry.details,
        "ip": entry.ip,
        "created_at": entry.created_at,
    } for entry, name, email in rows]
    return {"items": items, **meta}
