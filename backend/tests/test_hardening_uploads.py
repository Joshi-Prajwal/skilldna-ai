"""Upload hardening: size limit, real type by magic bytes, PDF page cap, encrypted and
corrupt files, and storage that cannot leave the uploads directory."""
import io
import re
import uuid
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import settings
from app.main import app
from app.services import upload_guard
from app.services.upload_guard import (
    UPLOAD_DIR, UnsupportedType, UploadRejected, UploadTooLarge,
    display_name, read_limited, resolve_inside, sniff_type,
)

client = TestClient(app)
BACKEND = Path(__file__).resolve().parent.parent
STORED_NAME = re.compile(r"^[0-9a-f]{32}\.(pdf|png|jpg|webp)$")
NAME = "Tarun Example"


def _account():
    email = f"up{uuid.uuid4().hex[:12]}@gmail.com"
    r = client.post("/auth/register", json={"name": NAME, "email": email, "password": "TestPass123!"})
    assert r.status_code == 200, r.text
    body = r.json()
    return body["user"]["id"], {"Authorization": f"Bearer {body['token']}"}


def _pdf(lines, pages=1):
    from reportlab.pdfgen import canvas
    buf = io.BytesIO()
    c = canvas.Canvas(buf)
    for _ in range(pages):
        y = 800
        for line in lines:
            c.drawString(50, y, line)
            y -= 22
        c.showPage()
    c.save()
    return buf.getvalue()


def _encrypted_pdf():
    import pymupdf
    doc = pymupdf.open(stream=_pdf([NAME, "Skills", "Python"]), filetype="pdf")
    data = doc.tobytes(encryption=pymupdf.PDF_ENCRYPT_AES_256, user_pw="open-sesame", owner_pw="owner")
    doc.close()
    return data


def _png(size=(200, 80)):
    from PIL import Image
    buf = io.BytesIO()
    Image.new("RGB", size, "white").save(buf, format="PNG")
    return buf.getvalue()


def _stored_files():
    return {p.name for p in Path(UPLOAD_DIR).iterdir() if p.name != ".gitkeep"}


def _resume():
    """A valid one-page resume. The random line makes each one unique, so none is a duplicate."""
    return [NAME, "Skills", "Python, React, Docker", "Experience",
            "Built APIs with Python for 3 years", f"Reference {uuid.uuid4().hex}"]


# ---------- size ----------

def test_oversized_resume_is_rejected_with_413_and_not_stored():
    uid, h = _account()
    before = _stored_files()
    too_big = b"%PDF-1.4\n" + b"0" * settings.max_upload_bytes
    r = client.post(f"/resume/upload/{uid}", headers=h, files={"file": ("cv.pdf", too_big, "application/pdf")})
    assert r.status_code == 413
    assert "too large" in r.json()["detail"] and "10 MB" in r.json()["detail"]
    assert _stored_files() == before


def test_file_exactly_at_the_limit_is_not_a_size_error():
    uid, h = _account()
    at_limit = b"%PDF-1.4\n" + b"0" * (settings.max_upload_bytes - 9)
    assert len(at_limit) == settings.max_upload_bytes
    r = client.post(f"/resume/upload/{uid}", headers=h, files={"file": ("cv.pdf", at_limit, "application/pdf")})
    assert r.status_code == 200  # read fully, then reported as an unreadable PDF
    assert "too large" not in (r.json()["error_message"] or "")


def test_oversized_certificate_fails_alone_and_the_rest_of_the_batch_runs():
    uid, h = _account()
    before = _stored_files()
    too_big = _png()[:8] + b"0" * settings.max_upload_bytes
    files = [("files", ("huge.png", too_big, "image/png")),
             ("files", ("ok.pdf", _pdf(["Certificate awarded to", NAME, "Docker"]), "application/pdf"))]
    results = client.post(f"/ocr/certificate/{uid}", headers=h, files=files).json()
    assert len(results) == 2
    by_name = {r["original_filename"]: r for r in results}
    assert by_name["huge.png"]["status"] == "failed"
    assert "too large" in by_name["huge.png"]["error_message"]
    assert "too large" not in (by_name["ok.pdf"]["error_message"] or "")
    assert len(_stored_files() - before) == 1, "only the acceptable file is stored"


def test_reading_stops_as_soon_as_the_limit_is_passed():
    class Endless:
        served = 0

        def read(self, n):
            self.served += n
            return b"x" * n

    class Upload:
        file = Endless()

    with pytest.raises(UploadTooLarge):
        read_limited(Upload(), max_bytes=100_000)
    assert Upload.file.served <= 100_000 + upload_guard.CHUNK_BYTES, "must not read the whole stream"


def test_request_declaring_a_huge_body_is_refused_before_it_is_handled():
    r = client.post("/auth/login", content=b"{}",
                    headers={"Content-Type": "application/json",
                             "Content-Length": str(settings.max_request_bytes + 1)})
    assert r.status_code == 413
    assert r.headers["X-Content-Type-Options"] == "nosniff"


# ---------- type by magic bytes ----------

def test_sniff_type_reads_the_signature_not_the_name():
    assert sniff_type(_pdf(["x"])) == "pdf"
    assert sniff_type(_png()) == "png"
    assert sniff_type(b"\xff\xd8\xff\xe0" + b"\x00" * 20) == "jpeg"
    assert sniff_type(b"RIFF\x24\x00\x00\x00WEBPVP8 ") == "webp"
    assert sniff_type(b"RIFF\x24\x00\x00\x00WAVEfmt ") is None
    assert sniff_type(b"MZ\x90\x00\x03\x00\x00\x00") is None
    assert sniff_type(b"<html><script>alert(1)</script></html>") is None
    assert sniff_type(b"") is None
    assert sniff_type(b"x" * 2000 + b"%PDF-1.4") is None, "the header must be near the start"


@pytest.mark.parametrize("payload", [
    b"MZ\x90\x00" + b"\x00" * 200,                    # Windows executable
    b"PK\x03\x04" + b"\x00" * 200,                    # zip / docx
    b"<html><body>resume</body></html>",
    b"just some text pretending to be a resume",
    b"",
])
def test_resume_with_wrong_magic_bytes_is_rejected_even_with_pdf_name_and_content_type(payload):
    uid, h = _account()
    before = _stored_files()
    r = client.post(f"/resume/upload/{uid}", headers=h, files={"file": ("cv.pdf", payload, "application/pdf")})
    assert r.status_code == 400
    assert "Only PDF" in r.json()["detail"]
    assert _stored_files() == before


def test_image_is_not_accepted_as_a_resume():
    uid, h = _account()
    r = client.post(f"/resume/upload/{uid}", headers=h, files={"file": ("cv.pdf", _png(), "application/pdf")})
    assert r.status_code == 400


def test_certificate_with_wrong_magic_bytes_is_rejected_despite_image_name_and_content_type():
    uid, h = _account()
    before = _stored_files()
    r = client.post(f"/ocr/certificate/{uid}", headers=h,
                    files=[("files", ("cert.png", b"MZ\x90\x00" + b"\x00" * 200, "image/png"))])
    result = r.json()[0]
    assert result["status"] == "failed" and "Unsupported file type" in result["error_message"]
    assert _stored_files() == before


def test_linkedin_with_wrong_magic_bytes_is_rejected():
    uid, h = _account()
    r = client.post(f"/ocr/linkedin/{uid}", headers=h,
                    files={"file": ("profile.pdf", b"not a pdf at all", "application/pdf")})
    assert r.status_code == 200
    assert r.json()["status"] == "failed" and "Unsupported file type" in r.json()["error_message"]


def test_real_pdf_with_a_misleading_name_is_handled_as_a_pdf():
    uid, h = _account()
    before = _stored_files()
    cert = _pdf(["Certificate of Completion", "This certificate is awarded to", NAME.upper(), "Docker Fundamentals"])
    r = client.post(f"/ocr/certificate/{uid}", headers=h, files=[("files", ("photo.png", cert, "image/png"))])
    result = r.json()[0]
    assert "Unsupported" not in (result["error_message"] or "")
    assert "image could not be read" not in (result["error_message"] or "")
    assert "Tesseract" not in (result["error_message"] or ""), "a PDF must not be sent down the image path"
    new = _stored_files() - before
    assert len(new) == 1 and next(iter(new)).endswith(".pdf"), "stored with the detected type's extension"


def test_real_png_with_a_pdf_name_is_stored_as_png():
    uid, h = _account()
    before = _stored_files()
    r = client.post(f"/ocr/certificate/{uid}", headers=h, files=[("files", ("evil.pdf", _png(), "application/pdf"))])
    assert "Unsupported" not in (r.json()[0]["error_message"] or "")
    new = _stored_files() - before
    assert len(new) == 1 and next(iter(new)).endswith(".png")


# ---------- PDF content ----------

def test_valid_resume_is_processed_and_stored_under_a_server_chosen_name():
    uid, h = _account()
    before = _stored_files()
    r = client.post(f"/resume/upload/{uid}", headers=h,
                    files={"file": ("My CV (final).pdf", _pdf(_resume()), "application/pdf")})
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "processed", body
    assert body["original_filename"] == "My CV (final).pdf"
    new = _stored_files() - before
    assert len(new) == 1 and STORED_NAME.match(next(iter(new)))


def test_pdf_over_the_page_limit_is_rejected_with_a_friendly_message():
    uid, h = _account()
    before = _stored_files()
    long_pdf = _pdf(_resume(), pages=settings.max_pdf_pages + 1)
    r = client.post(f"/resume/upload/{uid}", headers=h, files={"file": ("cv.pdf", long_pdf, "application/pdf")})
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "failed"
    assert f"{settings.max_pdf_pages + 1} pages" in body["error_message"]
    assert f"limit is {settings.max_pdf_pages}" in body["error_message"]
    assert _stored_files() == before


def test_pdf_at_the_page_limit_is_accepted():
    uid, h = _account()
    r = client.post(f"/resume/upload/{uid}", headers=h,
                    files={"file": ("cv.pdf", _pdf(_resume(), pages=settings.max_pdf_pages), "application/pdf")})
    assert r.json()["status"] == "processed", r.json()


def test_encrypted_pdf_is_rejected_with_a_friendly_message():
    uid, h = _account()
    before = _stored_files()
    r = client.post(f"/resume/upload/{uid}", headers=h, files={"file": ("cv.pdf", _encrypted_pdf(), "application/pdf")})
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "failed" and "password-protected" in body["error_message"]
    assert _stored_files() == before

    r = client.post(f"/ocr/linkedin/{uid}", headers=h, files={"file": ("li.pdf", _encrypted_pdf(), "application/pdf")})
    assert r.json()["status"] == "failed" and "password-protected" in r.json()["error_message"]


@pytest.mark.parametrize("payload", [
    b"%PDF-1.4 this is not really a pdf",
    b"%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<<>>\n%%EOF",
])
def test_corrupt_pdf_is_rejected_with_a_friendly_message_not_a_stack_trace(payload):
    uid, h = _account()
    before = _stored_files()
    r = client.post(f"/resume/upload/{uid}", headers=h, files={"file": ("cv.pdf", payload, "application/pdf")})
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "failed"
    assert "could not be read" in body["error_message"]
    assert "Traceback" not in body["error_message"] and "pymupdf" not in body["error_message"].lower()
    assert _stored_files() == before


def test_truncated_pdf_is_never_a_server_error():
    uid, h = _account()
    whole = _pdf(_resume())
    r = client.post(f"/resume/upload/{uid}", headers=h,
                    files={"file": ("cv.pdf", whole[: len(whole) // 3], "application/pdf")})
    assert r.status_code == 200
    assert r.json()["status"] in {"failed", "processed", "name_unverified"}


def test_corrupt_image_is_rejected_with_a_friendly_message():
    uid, h = _account()
    before = _stored_files()
    r = client.post(f"/ocr/certificate/{uid}", headers=h,
                    files=[("files", ("cert.png", _png()[:8] + b"garbage" * 50, "image/png"))])
    result = r.json()[0]
    assert result["status"] == "failed" and "image could not be read" in result["error_message"]
    assert _stored_files() == before


def test_image_over_the_pixel_limit_is_rejected(monkeypatch):
    small_limit = type("S", (), {"max_upload_bytes": settings.max_upload_bytes,
                                 "max_pdf_pages": settings.max_pdf_pages,
                                 "max_image_pixels": 100 * 100})()
    monkeypatch.setattr(upload_guard, "settings", small_limit)
    uid, h = _account()
    r = client.post(f"/ocr/certificate/{uid}", headers=h, files=[("files", ("big.png", _png((400, 400)), "image/png"))])
    assert r.json()[0]["status"] == "failed" and "too large" in r.json()[0]["error_message"]


def test_too_many_files_in_one_batch_is_refused():
    uid, h = _account()
    files = [("files", (f"c{i}.png", b"x", "image/png")) for i in range(settings.max_files_per_batch + 1)]
    r = client.post(f"/ocr/certificate/{uid}", headers=h, files=files)
    assert r.status_code == 400 and "at most" in r.json()["detail"]


# ---------- filenames and paths ----------

HOSTILE_NAMES = [
    "../../evil.pdf",
    "..\\..\\evil.pdf",
    "../evil.pdf",
    "..\\evil.pdf",
    "/etc/cron.d/evil.pdf",
    "C:\\Windows\\System32\\evil.pdf",
    "....//....//evil.pdf",
    "..%2f..%2fevil.pdf",
    "a/../../evil.pdf",
    "a\\..\\..\\evil.pdf",
]


def _outside_listing():
    return {p.name for p in BACKEND.iterdir()} | {p.name for p in BACKEND.parent.iterdir()}


@pytest.mark.parametrize("hostile", HOSTILE_NAMES)
def test_hostile_filename_cannot_escape_the_uploads_directory(hostile):
    uid, h = _account()
    uploads = Path(UPLOAD_DIR)
    outside_before = _outside_listing()
    before = _stored_files()

    r = client.post(f"/resume/upload/{uid}", headers=h, files={"file": (hostile, _pdf(_resume()), "application/pdf")})
    assert r.status_code == 200, r.text
    shown = r.json()["original_filename"]
    assert "/" not in shown and "\\" not in shown

    new = _stored_files() - before
    assert len(new) == 1
    stored = next(iter(new))
    assert STORED_NAME.match(stored), f"stored name must be server-generated, got {stored!r}"
    assert "evil" not in stored
    assert (uploads / stored).resolve().parent == uploads.resolve()

    assert _outside_listing() == outside_before, "nothing may be written outside the uploads directory"
    assert not (BACKEND / "evil.pdf").exists() and not (BACKEND.parent / "evil.pdf").exists()


@pytest.mark.parametrize("hostile", ["../../evil.png", "..\\..\\evil.png", "C:\\evil.png"])
def test_hostile_certificate_filename_cannot_escape_either(hostile):
    uid, h = _account()
    before = _stored_files()
    outside_before = _outside_listing()
    client.post(f"/ocr/certificate/{uid}", headers=h, files=[("files", (hostile, _png(), "image/png"))])
    new = _stored_files() - before
    assert len(new) == 1 and STORED_NAME.match(next(iter(new)))
    assert _outside_listing() == outside_before


@pytest.mark.parametrize("name", [
    "../x.pdf", "..\\x.pdf", "../../x.pdf", "..\\..\\x.pdf", "sub/x.pdf", "sub\\x.pdf",
    "/tmp/x.pdf", "C:\\x.pdf", "C:/x.pdf", "..", ".", "", "x\x00.pdf", "a/../../x.pdf",
])
def test_resolve_inside_refuses_anything_outside_the_directory(tmp_path, name):
    with pytest.raises(UploadRejected):
        resolve_inside(str(tmp_path), name)


def test_resolve_inside_accepts_a_plain_name(tmp_path):
    path = resolve_inside(str(tmp_path), "abc123.pdf")
    assert Path(path).parent == tmp_path.resolve() and Path(path).name == "abc123.pdf"


def test_display_name_is_a_safe_label():
    assert display_name("../../evil.pdf") == "evil.pdf"
    assert display_name("..\\..\\evil.pdf") == "evil.pdf"
    assert display_name("C:\\Users\\me\\My CV.pdf") == "My CV.pdf"
    assert display_name("cv\r\nX-Injected: 1.pdf") == "cvX-Injected: 1.pdf"
    assert display_name("") == "upload" and display_name(None) == "upload"
    assert display_name("..") == "upload"
    assert len(display_name("a" * 500 + ".pdf")) <= 120


def test_rejection_types_are_distinct():
    assert issubclass(UploadTooLarge, UploadRejected) and issubclass(UnsupportedType, UploadRejected)
    assert not issubclass(UploadTooLarge, UnsupportedType)
