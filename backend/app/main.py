import logging
import time
from contextlib import asynccontextmanager
from uuid import uuid4

from fastapi import Depends, FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.middleware.cors import CORSMiddleware

from app.auth.admin_router import router as admin_auth_router
from app.auth.deps import csrf_guard, get_current_user, require_admin
from app.auth.ratelimit import enforce_authenticated_limit
from app.auth.router import router as auth_router
from app.auth.session import validate_auth_settings
from app.config import settings
from app.db import cleanup_old_runs
from app.engine import load_artifact
from app.routers import health, meta, model, runs, score
from app.validation import APIError

@asynccontextmanager
async def lifespan(_app: FastAPI):
    validate_auth_settings()
    try:
        load_artifact()
    except RuntimeError:
        logger.exception("model artifact unavailable; authentication and account routes remain available")
    try:
        deleted = cleanup_old_runs()
        logger.info("startup retention cleanup deleted_runs=%d", deleted)
    except Exception:
        logger.exception("startup retention cleanup failed")
    yield


app = FastAPI(title="Mast Power Early-Warning API", version="1.0.0", lifespan=lifespan)
logger = logging.getLogger(__name__)

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(dict.fromkeys([*settings.cors_origin_list, *settings.allowed_origin_list])),
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "X-Requested-With", "X-Request-ID"],
    expose_headers=["X-Request-ID"],
)


@app.middleware("http")
async def request_id_middleware(request: Request, call_next):
    request_id = request.headers.get("X-Request-ID") or str(uuid4())
    request.state.request_id = request_id
    started = time.perf_counter()
    if request.url.path.startswith(("/api/v1/auth/", "/api/v1/admin/")):
        content_length = request.headers.get("content-length")
        if content_length and content_length.isdigit() and int(content_length) > 8192:
            response = JSONResponse(
                status_code=413,
                content={"error": {"code": "FILE_TOO_LARGE", "message": "Authentication request is too large.", "details": {}}},
            )
        else:
            response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
    else:
        response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'"
    if settings.cookie_secure:
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    response.headers["X-Request-ID"] = request_id
    logger.info(
        "request complete request_id=%s method=%s path=%s status=%d latency_ms=%d",
        request_id,
        request.method,
        request.url.path,
        response.status_code,
        round((time.perf_counter() - started) * 1000),
    )
    return response


@app.exception_handler(APIError)
async def api_error_handler(request: Request, exc: APIError):
    headers = {}
    if exc.code == "RATE_LIMITED":
        headers["Retry-After"] = str(exc.details.get("retry_after_seconds", 60))
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": {"code": exc.code, "message": exc.message, "details": exc.details}},
        headers=headers,
    )


@app.exception_handler(RequestValidationError)
async def request_validation_error_handler(request: Request, exc: RequestValidationError):
    errors = [
        {"loc": list(error.get("loc", [])), "message": error.get("msg", "Invalid value"), "type": error.get("type")}
        for error in exc.errors()
    ]
    code = "VALIDATION_ERROR" if request.url.path.startswith("/api/v1/auth/") else "INVALID_REQUEST"
    return JSONResponse(
        status_code=422,
        content={
            "error": {
                "code": code,
                "message": "Request parameters or body are invalid.",
                "details": {"errors": errors},
            }
        },
    )


@app.exception_handler(StarletteHTTPException)
async def http_error_handler(request: Request, exc: StarletteHTTPException):
    code = "NOT_FOUND" if exc.status_code == 404 else "HTTP_ERROR"
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "error": {
                "code": code,
                "message": str(exc.detail),
                "details": {},
            }
        },
        headers=exc.headers,
    )


@app.exception_handler(Exception)
async def internal_error_handler(request: Request, exc: Exception):
    logger.exception("Unhandled API error request_id=%s", getattr(request.state, "request_id", "-"))
    return JSONResponse(
        status_code=500,
        content={
            "error": {
                "code": "INTERNAL_ERROR",
                "message": "An internal error occurred.",
                "details": {},
            }
        },
    )

app.include_router(health.router)
app.include_router(auth_router, prefix="/api/v1")
app.include_router(admin_auth_router, prefix="/api/v1/admin")
_protected_dependencies = [Depends(get_current_user), Depends(csrf_guard), Depends(enforce_authenticated_limit)]
app.include_router(score.router, prefix="/api/v1", dependencies=_protected_dependencies)
app.include_router(meta.router, prefix="/api/v1", dependencies=_protected_dependencies)
app.include_router(model.router, prefix="/api/v1", dependencies=[*_protected_dependencies, Depends(require_admin)])
app.include_router(runs.router, prefix="/api/v1", dependencies=_protected_dependencies)
