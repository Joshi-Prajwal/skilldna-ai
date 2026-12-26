"""GET /report/{id}/explain: the working shown in the "How was this score calculated?" drawer
must be the same maths as the report itself."""
import io
import math
import uuid

from fastapi.testclient import TestClient

from app.main import app
from app.services.scoring_engine import explain_evidence

client = TestClient(app)


def _account():
    email = f"ex{uuid.uuid4().hex[:12]}@gmail.com"
    r = client.post("/auth/register", json={"name": "Maya Verma", "email": email, "password": "TestPass123!"})
    assert r.status_code == 200, r.text
    body = r.json()
    return body["user"]["id"], {"Authorization": f"Bearer {body['token']}"}


def _pdf(lines):
    from reportlab.pdfgen import canvas
    buf = io.BytesIO()
    c = canvas.Canvas(buf)
    for i, line in enumerate(lines):
        c.drawString(50, 800 - 22 * i, line)
    c.save()
    return buf.getvalue()


ROWS = [("python", "Programming Language", 0.5, "resume"), ("python", "Programming Language", 0.6, "certificate"),
        ("docker", "Cloud/DevOps", 0.4, "resume")]


def test_working_reproduces_noisy_or_and_source_weights():
    result = explain_evidence(ROWS)
    python, docker = result["skills"]
    assert python["skill_name"] == "python" and python["score"] == 80.0  # 1 - 0.5 * 0.4
    assert python["evidence"] == [{"source": "resume", "confidence": 0.5}, {"source": "certificate", "confidence": 0.6}]
    assert docker["score"] == 40.0
    sources = {s["source"]: s for s in result["sources"]}
    assert sources["resume"] == {"source": "resume", "weight": 30.0, "skill_count": 2, "average_score": 60.0, "points": 18.0}
    assert sources["certificate"]["points"] == 12.0  # 80 x 15%
    assert sources["github"] == {"source": "github", "weight": 30.0, "skill_count": 0, "average_score": 0.0, "points": 0.0}
    assert result["overall_score"] == 30.0


def test_no_evidence_is_all_zeros():
    result = explain_evidence([])
    assert result["overall_score"] == 0.0 and result["skills"] == []
    assert [s["points"] for s in result["sources"]] == [0.0, 0.0, 0.0, 0.0]


def test_endpoint_agrees_with_the_report():
    uid, headers = _account()
    resume = _pdf(["Maya Verma", "Skills", "Python, FastAPI, Docker", "Experience", "Built APIs with Python for 3 years",
                   f"Note {uuid.uuid4().hex}"])
    r = client.post(f"/resume/upload/{uid}", headers=headers, files={"file": ("cv.pdf", resume, "application/pdf")})
    assert r.json()["status"] == "processed"

    report = client.get(f"/report/{uid}", headers=headers).json()
    working = client.get(f"/report/{uid}/explain", headers=headers).json()

    assert working["overall_score"] == report["overall_score"]
    assert {s["source"]: s["points"] for s in working["sources"]} == report["source_scores"]
    assert [(s["skill_name"], s["score"]) for s in working["skills"]] == [(s["skill_name"], s["score"]) for s in report["all_scores"]]
    for skill in working["skills"]:
        rebuilt = (1 - math.prod(1 - e["confidence"] for e in skill["evidence"])) * 100
        assert round(rebuilt, 1) == skill["score"]


def test_only_the_owner_can_read_the_working():
    uid, headers = _account()
    _, other = _account()
    assert client.get(f"/report/{uid}/explain").status_code == 401
    assert client.get(f"/report/{uid}/explain", headers=other).status_code == 403
    assert client.get(f"/report/{uid}/explain", headers=headers).status_code == 200
