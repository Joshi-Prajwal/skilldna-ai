"""Design plan step 0: bugs found in the "before" screenshots (docs/design/DESIGN_PLAN.md, 1.2)."""
import io
import uuid
from datetime import datetime

import pytest
from fastapi.testclient import TestClient

from app.database import SessionLocal
from app.main import app
from app.models.db_models import User
from app.services.roadmap import display_name
from app.services.scoring_engine import SkillResult, _generate_recommendations

client = TestClient(app)
PASSWORD = "TestPass123!"
NAME = "Maya Verma"


def _account(name=NAME):
    email = f"s0{uuid.uuid4().hex[:12]}@gmail.com"
    r = client.post("/auth/register", json={"name": name, "email": email, "password": PASSWORD})
    assert r.status_code == 200, r.text
    body = r.json()
    return body["user"]["id"], {"Authorization": f"Bearer {body['token']}"}, email


def _pdf(lines):
    from reportlab.pdfgen import canvas
    buf = io.BytesIO()
    c = canvas.Canvas(buf)
    for i, line in enumerate(lines):
        c.drawString(50, 800 - 22 * i, line)
    c.save()
    return buf.getvalue()


# ---------- B12: skills are shown with their proper names ----------

@pytest.mark.parametrize("stored,shown", [
    ("fastapi", "FastAPI"), ("postgresql", "PostgreSQL"), ("python", "Python"), ("node.js", "Node.js"),
    ("ci/cd", "CI/CD"), ("docker", "Docker"),
    ("data analysis", "Data Analysis"),      # known to a role list
    ("underwater basket weaving", "Underwater Basket Weaving"),   # unknown: capital initials
    ("rest api", "REST API"),                                      # known to a role list
    ("etl", "ETL"), ("graphql api", "Graphql API"),                # unknown: listed acronyms in capitals
    ("Already Cased", "Already Cased"), ("", ""),
])
def test_display_name(stored, shown):
    assert display_name(stored) == shown


def test_report_adds_display_names_and_keeps_the_lowercase_key():
    uid, headers, _ = _account()
    resume = _pdf([NAME, "Skills", "Python, FastAPI, PostgreSQL, Docker", f"Note {uuid.uuid4().hex}"])
    r = client.post(f"/resume/upload/{uid}", headers=headers, files={"file": ("cv.pdf", resume, "application/pdf")})
    assert r.json()["status"] == "processed"

    report = client.get(f"/report/{uid}", headers=headers).json()
    names = {s["skill_name"]: s["display_name"] for s in report["all_scores"]}
    assert names["fastapi"] == "FastAPI" and names["postgresql"] == "PostgreSQL" and names["python"] == "Python"
    for group in ("all_scores", "strengths", "gaps"):
        for item in report[group]:
            assert item["skill_name"] == item["skill_name"].lower()
            assert item["display_name"] and item["display_name"] != item["display_name"].lower()


def test_recommendations_name_skills_the_way_people_write_them():
    gaps = [SkillResult("fastapi", "Framework", 50.0, ["resume"]), SkillResult("postgresql", "Database", 50.0, ["resume"])]
    strengths = [SkillResult("python", "Programming Language", 88.0, ["resume"])]
    text = " ".join(_generate_recommendations(strengths, gaps, strengths + gaps, {"resume", "linkedin"}))
    assert "'FastAPI' is at 50/100" in text and "build something real with FastAPI" in text
    assert "'PostgreSQL' is at 50/100" in text and "you've done with PostgreSQL" in text
    assert "'Python'" in text
    for wrong in ("'fastapi'", "Fastapi", "Postgresql", "'python'"):
        assert wrong not in text


# ---------- B19: a new account has already signed in once ----------

def _admin_headers():
    uid, headers, _ = _account(name="Admin Person")
    db = SessionLocal()
    try:
        db.query(User).filter(User.id == uid).one().role = "admin"
        db.commit()
    finally:
        db.close()
    return headers


def _when(value):
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def test_registration_counts_as_the_first_sign_in_and_later_sign_ins_replace_it():
    admin = _admin_headers()
    _, _, email = _account()

    def row():
        return client.get("/admin/users", params={"search": email}, headers=admin).json()["items"][0]

    fresh = row()
    assert fresh["last_login_at"] is not None, "was shown as a dash for anyone who had only registered"
    assert abs((_when(fresh["last_login_at"]) - _when(fresh["created_at"])).total_seconds()) < 5

    client.post("/auth/login", json={"email": email, "password": "Wrong-Guess-123!"})
    assert row()["last_login_at"] == fresh["last_login_at"], "a failed attempt is not a sign-in"

    assert client.post("/auth/login", json={"email": email, "password": PASSWORD}).status_code == 200
    assert _when(row()["last_login_at"]) >= _when(fresh["last_login_at"])
