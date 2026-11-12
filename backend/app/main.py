import logging
import time
from contextlib import asynccontextmanager
from uuid import uuid4

from fastapi import Depends, FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.middleware.cors import CORSMiddleware

from app.config import settings
from app.db import cleanup_old_runs
from app.engine import load_artifact
from app.routers import health, meta, model, runs, score
from app.security import require_api_key
from app.validation import APIError

@asynccontextmanager
async def lifespan(_app: FastAPI):
    load_artifact()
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
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "X-API-Key", "X-Request-ID"],
    expose_headers=["X-Request-ID"],
)


@app.middleware("http")
async def request_id_middleware(request: Request, call_next):
    request_id = request.headers.get("X-Request-ID") or str(uuid4())
    request.state.request_id = request_id
    started = time.perf_counter()
    response = await call_next(request)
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
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": {"code": exc.code, "message": exc.message, "details": exc.details}},
    )


@app.exception_handler(RequestValidationError)
async def request_validation_error_handler(request: Request, exc: RequestValidationError):
    errors = [
        {"loc": list(error.get("loc", [])), "message": error.get("msg", "Invalid value"), "type": error.get("type")}
        for error in exc.errors()
    ]
    return JSONResponse(
        status_code=422,
        content={
            "error": {
                "code": "INVALID_REQUEST",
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

_api_dependencies = [Depends(require_api_key)]
app.include_router(health.router)
app.include_router(score.router, prefix="/api/v1", dependencies=_api_dependencies)
app.include_router(meta.router, prefix="/api/v1", dependencies=_api_dependencies)
app.include_router(model.router, prefix="/api/v1", dependencies=_api_dependencies)
app.include_router(runs.router, prefix="/api/v1", dependencies=_api_dependencies)
