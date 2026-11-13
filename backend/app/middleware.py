"""HTTP middleware: security headers, a request-size ceiling, and one log line per request."""
import time
import uuid

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app.config import settings
from app.logging_config import log
from app.services.activity import current_ip
from app.services.rate_limit import client_ip

# The API only ever returns JSON, so nothing needs to load, run or be framed.
API_CSP = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
# The interactive docs load Swagger UI / ReDoc from a CDN and run an inline bootstrap script.
DOCS_CSP = (
    "default-src 'self'; "
    "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; "
    "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://fonts.googleapis.com; "
    "font-src 'self' https://fonts.gstatic.com; "
    "img-src 'self' data: https://fastapi.tiangolo.com https://cdn.redoc.ly; "
    "worker-src 'self' blob:; "
    "frame-ancestors 'none'"
)
DOCS_PATHS = ("/docs", "/redoc")


def _apply_security_headers(request: Request, response) -> None:
    headers = response.headers
    headers.setdefault("X-Content-Type-Options", "nosniff")
    headers.setdefault("X-Frame-Options", "DENY")
    headers.setdefault("Referrer-Policy", "no-referrer")
    headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
    headers.setdefault("Cross-Origin-Resource-Policy", "same-site")
    is_docs = request.url.path.startswith(DOCS_PATHS)
    headers.setdefault("Content-Security-Policy", DOCS_CSP if is_docs else API_CSP)
    if settings.is_production:
        headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")


def install_middleware(app: FastAPI) -> None:
    @app.middleware("http")
    async def harden_and_log(request: Request, call_next):
        request_id = uuid.uuid4().hex[:16]
        started = time.perf_counter()
        current_ip.set(client_ip(request))  # read by log_activity; scoped to this request

        # Cheap early refusal for bodies that declare themselves far too large. The per-file
        # limit is enforced again while each upload is read, so a missing or false
        # Content-Length cannot get around it.
        declared = request.headers.get("content-length", "")
        if declared.isdigit() and int(declared) > settings.max_request_bytes:
            response = JSONResponse(
                status_code=413,
                content={"detail": f"Request is too large. The limit is {settings.max_request_bytes // (1024 * 1024)} MB."},
            )
        else:
            try:
                response = await call_next(request)
            except Exception as exc:
                log.error("request_failed", extra={
                    "request_id": request_id, "method": request.method, "path": request.url.path,
                    "error_type": type(exc).__name__,
                    "duration_ms": round((time.perf_counter() - started) * 1000, 1),
                })
                raise

        _apply_security_headers(request, response)
        response.headers["X-Request-ID"] = request_id
        # Path only: query strings can carry user-supplied values.
        log.info("request", extra={
            "request_id": request_id,
            "method": request.method,
            "path": request.url.path,
            "status": response.status_code,
            "duration_ms": round((time.perf_counter() - started) * 1000, 1),
        })
        return response
