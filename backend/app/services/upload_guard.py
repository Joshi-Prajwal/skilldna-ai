"""Checks every uploaded file before it is stored or parsed.

  1. Size: read in chunks and stop as soon as the limit is passed.
  2. Type: decided from the file's first bytes. The client's filename, extension and
     Content-Type are never used to decide anything.
  3. Content: a PDF must open, must not be encrypted and must be within the page limit;
     an image must decode and must be within the pixel limit.
  4. Storage: the stored name is a random id plus the extension of the detected type. No part
     of the client's filename reaches the filesystem, and the final path is verified to be
     inside the uploads directory.
"""
import io
import os
import re
import uuid
from dataclasses import dataclass

from fastapi import UploadFile

from app.config import settings

UPLOAD_DIR = os.path.realpath(os.path.join(os.path.dirname(__file__), "..", "..", "uploads"))
os.makedirs(UPLOAD_DIR, exist_ok=True)

CHUNK_BYTES = 64 * 1024
EXTENSION = {"pdf": "pdf", "png": "png", "jpeg": "jpg", "webp": "webp"}
IMAGE_KINDS = {"png", "jpeg", "webp"}
DOCUMENT_KINDS = {"pdf"} | IMAGE_KINDS
MAX_DISPLAY_NAME = 120
_CONTROL_CHARS = re.compile(r"[\x00-\x1f\x7f]")


class UploadRejected(ValueError):
    """The file was refused. ``str(error)`` is safe to show to the user."""


class UploadTooLarge(UploadRejected):
    pass


class UnsupportedType(UploadRejected):
    pass


@dataclass(frozen=True)
class CheckedUpload:
    data: bytes
    kind: str  # "pdf" | "png" | "jpeg" | "webp"

    @property
    def extension(self) -> str:
        return EXTENSION[self.kind]


def _mb(n: int) -> str:
    return f"{n / (1024 * 1024):g} MB"


def read_limited(file: UploadFile, max_bytes: int | None = None) -> bytes:
    """Read the upload, giving up as soon as it is larger than the limit."""
    limit = settings.max_upload_bytes if max_bytes is None else max_bytes
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = file.file.read(CHUNK_BYTES)
        if not chunk:
            break
        total += len(chunk)
        if total > limit:
            raise UploadTooLarge(f"This file is too large. The limit is {_mb(limit)} per file.")
        chunks.append(chunk)
    return b"".join(chunks)


def sniff_type(data: bytes) -> str | None:
    """The real file type from its signature, or None if it is not one we accept."""
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if data.startswith(b"\xff\xd8\xff"):
        return "jpeg"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    # The PDF spec allows a little junk before the header; readers look in the first 1024 bytes.
    if b"%PDF-" in data[:1024]:
        return "pdf"
    return None


def _check_pdf(data: bytes) -> None:
    import pymupdf

    pymupdf.TOOLS.mupdf_display_errors(False)
    unreadable = "This PDF could not be read. It may be damaged. Export it again and upload the new file."
    try:
        doc = pymupdf.open(stream=data, filetype="pdf")
    except Exception:
        raise UploadRejected(unreadable) from None
    try:
        if doc.needs_pass or doc.is_encrypted:
            raise UploadRejected(
                "This PDF is password-protected, so it cannot be read. "
                "Remove the password (or print it to a new PDF) and upload it again."
            )
        try:
            pages = doc.page_count
            if pages:
                doc.load_page(0)
        except Exception:
            raise UploadRejected(unreadable) from None
        if pages < 1:
            raise UploadRejected(unreadable)
        if pages > settings.max_pdf_pages:
            raise UploadRejected(
                f"This PDF has {pages} pages. The limit is {settings.max_pdf_pages}. "
                "Upload a shorter document."
            )
    finally:
        doc.close()


def _check_image(data: bytes) -> None:
    from PIL import Image

    unreadable = "This image could not be read. It may be damaged. Save it again and upload the new file."
    try:
        with Image.open(io.BytesIO(data)) as image:
            width, height = image.size
            if width * height > settings.max_image_pixels:
                raise UploadRejected(
                    f"This image is too large ({width} x {height} pixels). "
                    "Upload a smaller screenshot or scan."
                )
            image.verify()
    except UploadRejected:
        raise
    except Exception:  # includes Pillow's decompression-bomb error
        raise UploadRejected(unreadable) from None


def check_upload(file: UploadFile, allowed: set[str], unsupported_message: str) -> CheckedUpload:
    """Run every check. Raises UploadTooLarge, UnsupportedType or UploadRejected."""
    data = read_limited(file)
    kind = sniff_type(data)
    if kind is None or kind not in allowed:
        raise UnsupportedType(unsupported_message)
    if kind == "pdf":
        _check_pdf(data)
    else:
        _check_image(data)
    return CheckedUpload(data=data, kind=kind)


def resolve_inside(directory: str, name: str) -> str:
    """Join and normalise, and refuse any result that is not directly inside ``directory``."""
    root = os.path.realpath(directory)
    if not name or "\x00" in name:
        raise UploadRejected("Invalid file name.")
    # Treat both separators as separators on every platform, so "..\\x" cannot slip through on Linux.
    candidate = os.path.realpath(os.path.join(root, name.replace("\\", "/")))
    if os.path.dirname(candidate) != root:
        raise UploadRejected("Invalid file name.")
    return candidate


def store(upload: CheckedUpload, directory: str | None = None) -> str:
    """Write the file under a server-chosen name and return its path."""
    path = resolve_inside(directory or UPLOAD_DIR, f"{uuid.uuid4().hex}.{upload.extension}")
    with open(path, "wb") as f:
        f.write(upload.data)
    return path


def display_name(filename: str | None) -> str:
    """The client's filename, reduced to something safe to store and show: no directories,
    no control characters, bounded length. It is a label only and never used as a path."""
    base = (filename or "").replace("\\", "/").split("/")[-1]
    base = _CONTROL_CHARS.sub("", base).strip().strip(".").strip()
    return base[:MAX_DISPLAY_NAME] or "upload"
