"""The public demo account: who it is, and the synthetic data it is filled with.

It is one fixed account, recognised by its address. The address is not a Gmail address, so it
cannot be registered or signed in to with a password; the only way in is POST /auth/demo, and
only when DEMO_MODE=1. It can never be an administrator, and every request that would change
anything is refused (see app.routers.auth.get_current_user).

Everything below is made up. The text goes through the same parsers real uploads do, so the
confidences and scores on screen are ones the app really produces. No files are stored.
"""
import threading
from datetime import datetime, timedelta, timezone

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.db_models import (
    ActivityLog, AnswerFingerprint, DailyAttempt, ExtractedSkill, InterviewSession, MockSession,
    PhaseAttempt, PlanBaseline, PlanSnapshot, PlanTask, ReminderSetting, SkillScore, Submission, User,
)

DEMO_EMAIL = "demo@skilldna.invalid"  # .invalid can never be a real mailbox
DEMO_NAME = "Devi Sample"
DEMO_ROLE = "Backend Engineer"
DEMO_READ_ONLY = "This is the demo account, so nothing can be changed. Create your own account to try this."
# POST routes that only answer a question and store nothing.
DEMO_SAFE_POSTS = frozenset({"/assistant/chat", "/assistant/action"})

RESUME = """Devi Sample
Sample resume: every detail here is invented.

Skills: Python, SQL, PostgreSQL, Docker, Git, React

Projects
Built a library booking API in Python with FastAPI and PostgreSQL.
Developed a small React dashboard for a college club.
Deployed both services with Docker.
"""
LINKEDIN = """Devi Sample
Skills
Python
SQL
Docker
Communication
"""
CERTIFICATES = [
    ("sample-python-certificate.pdf", "Certificate of completion. Awarded to Devi Sample for Python programming."),
    ("sample-docker-certificate.pdf", "Certificate of completion. Awarded to Devi Sample for Docker fundamentals."),
]
SOMEONE_ELSE = "Certificate of completion. Awarded to Ravi Example for Kubernetes."
REPOS = [
    {"name": "library-booking-api", "language": "Python"},
    {"name": "club-dashboard", "language": "JavaScript"},
    {"name": "study-timer", "language": "Python"},
    {"name": "course-notes", "language": "Python"},
    {"name": "dotfiles", "language": "Shell"},
    {"name": "portfolio", "language": "HTML"},
]


def is_demo_email(email: str | None) -> bool:
    return (email or "").strip().lower() == DEMO_EMAIL


def demo_user(db: Session) -> User | None:
    return db.query(User).filter(User.email == DEMO_EMAIL).first()


def _clear(db: Session, user_id: int) -> None:
    ids = db.query(Submission.id).filter(Submission.user_id == user_id)
    db.query(ExtractedSkill).filter(ExtractedSkill.submission_id.in_(ids)).delete(synchronize_session=False)
    for model in (Submission, SkillScore, MockSession, InterviewSession, AnswerFingerprint, PlanTask,
                  PlanBaseline, PlanSnapshot, PhaseAttempt, DailyAttempt, ReminderSetting, ActivityLog):
        db.query(model).filter(model.user_id == user_id).delete(synchronize_session=False)


def _submission(db: Session, user: User, source: str, filename: str, skills: list, when: datetime,
                status: str = "processed", name_read: str | None = DEMO_NAME, error: str | None = None) -> None:
    row = Submission(user_id=user.id, source_type=source, original_filename=filename, status=status,
                     detected_name=name_read, error_message=error, raw_text="(synthetic demo data)",
                     created_at=when)
    db.add(row)
    db.flush()
    for skill in skills:
        db.add(ExtractedSkill(submission_id=row.id, skill_name=skill["skill_name"], category=skill["category"],
                              confidence=skill["confidence"], evidence=skill.get("evidence")))


def _evidence(db: Session, user: User, now: datetime) -> None:
    from app.services.github_analyzer import extract_skills_from_github
    from app.services.ocr_service import parse_linkedin_text
    from app.services.resume_parser import extract_skills_from_text

    day = timedelta(days=1)
    _submission(db, user, "resume", "sample-resume.pdf", extract_skills_from_text(RESUME), now - 20 * day)
    _submission(db, user, "github", "devi-sample-demo", extract_skills_from_github({"repos": REPOS}),
                now - 13 * day, name_read=None)
    _submission(db, user, "linkedin", "sample-linkedin.pdf", parse_linkedin_text(LINKEDIN)["skills"], now - 9 * day)
    for i, (filename, text) in enumerate(CERTIFICATES):
        skills = extract_skills_from_text(text)
        for skill in skills:  # a certificate counts for more than a mention, as in parse_document
            skill["confidence"] = min(0.95, skill["confidence"] + 0.2)
        _submission(db, user, "certificate", filename, skills, now - (6 - i) * day)
    _submission(db, user, "certificate", "someone-elses-certificate.pdf", [], now - 4 * day,
                status="name_mismatch", name_read="Ravi Example",
                error="The name on this certificate is not the account name, so it was not counted.")


def _history(db: Session, user: User, now: datetime) -> None:
    from app.services import mock_engine as eng
    from app.services.roadmap import _gaps_for_role, build_plan
    from app.services.scoring_engine import build_report

    db.flush()
    report = build_report(db, user.id)
    scores = report["all_scores"]
    total = report["overall_score"]
    plan = build_plan(role=DEMO_ROLE, all_scores=scores, overall_score=total, tier=report["tier"],
                      done_keys=set(), baselines={}, daily_stats={})
    tasks = [task["key"] for task in plan["items"][0]["tasks"]] if plan["items"] else []
    every = sum(len(item["tasks"]) for item in plan["items"])
    for key in tasks[:2]:
        db.add(PlanTask(user_id=user.id, task_key=key, done=True, updated_at=now - timedelta(days=2)))

    current = {s.skill_name.lower(): s.score for s in scores}
    for gap in _gaps_for_role(DEMO_ROLE, scores):
        key = gap["skill"].lower()
        db.add(PlanBaseline(user_id=user.id, skill_key=key, baseline_score=current.get(key, 0.0),
                            captured_at=now - timedelta(days=20)))
    for days_ago, behind, done in ((20, 27.0, 0), (13, 16.0, 0), (9, 8.0, 0), (6, 4.0, 1), (2, 0.0, 2)):
        db.add(PlanSnapshot(user_id=user.id, role=DEMO_ROLE, day=(now - timedelta(days=days_ago)).date().isoformat(),
                            overall_score=max(0.0, round(total - behind, 1)),
                            progress_percent=round(100 * done / every, 1) if every else 0.0,
                            gap_count=plan["gap_count"], tasks_done=done, tasks_total=every))

    # yesterday and the days before it, so there is a streak and today's question is still open
    for days_ago, skill, correct in ((5, "SQL", True), (4, "Docker", True), (3, "Python", True),
                                     (2, "AWS", False), (1, "SQL", True)):
        db.add(DailyAttempt(user_id=user.id, day=(now - timedelta(days=days_ago)).date().isoformat(),
                            challenge_id=f"demo-{days_ago}", skill=skill, answer_index=0, correct=correct,
                            points=10 if correct else 2, created_at=now - timedelta(days=days_ago)))

    for days_ago, wrong_every in ((8, 2), (3, 4)):
        built = eng.build_test(DEMO_ROLE)
        answers = {}
        for i, question in enumerate(built["questions"]):
            if question["kind"] == "mcq":
                right = question["answer"]
                answers[question["id"]] = right if i % wrong_every else (right + 1) % len(question["options"])
        result = eng.score_session("test", built["questions"], answers)
        result.update(violation_count=0, terminated=False, end_reason="submitted",
                      integrity_points=0.0, integrity_flags=[])
        started = now - timedelta(days=days_ago)
        db.add(MockSession(user_id=user.id, kind="test", role=DEMO_ROLE, status="submitted",
                           questions=built["questions"], answers=answers, violations=[],
                           time_limit_seconds=built["time_limit_seconds"], started_at=started,
                           deadline_at=started + timedelta(seconds=built["time_limit_seconds"]),
                           ended_at=started + timedelta(minutes=9), result=result, end_reason="submitted"))


def seed_demo(db: Session, now: datetime | None = None) -> User:
    """Create the demo account, or refill it. Safe to run any number of times: the account keeps
    its id and its data is replaced, with dates counted back from now."""
    now = now or datetime.now(timezone.utc)
    user = demo_user(db)
    if user is None:
        user = User(email=DEMO_EMAIL, email_canonical=DEMO_EMAIL, name=DEMO_NAME,
                    created_at=now - timedelta(days=21))
        db.add(user)
        db.flush()
    else:
        _clear(db, user.id)
    # whatever it was, it is an ordinary account with no password. is_active is left alone, so
    # an administrator who switched the demo off stays in charge of it.
    user.name, user.role, user.hashed_password = DEMO_NAME, "user", None
    user.target_role, user.assistant_context = DEMO_ROLE, True
    _evidence(db, user, now)
    _history(db, user, now)
    db.commit()
    db.refresh(user)
    return user


_refresh = threading.Lock()


def refresh_if_stale(db: Session, user: User, now: datetime | None = None) -> None:
    """A server that is kept awake is not restarted for weeks, so the dates would age and the
    streak would read zero. Refill when yesterday's answer is no longer there."""
    now = now or datetime.now(timezone.utc)
    yesterday = (now - timedelta(days=1)).date().isoformat()
    with _refresh:  # one worker: one refill at a time
        newest = db.query(func.max(DailyAttempt.day)).filter(DailyAttempt.user_id == user.id).scalar()
        if newest is None or newest < yesterday:
            seed_demo(db, now)
