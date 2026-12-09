"""
FastAPI entrypoint for the BACK2YOU AI Assistant & Agent backend.
"""

from __future__ import annotations

import logging
import os
from contextlib import asynccontextmanager

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .core.firebase_admin import init_firebase_admin
from .core.firestore_client import close_http_client
from .routers.ai import router as ai_router
from .schemas.ai import HealthResponse

load_dotenv()

logger = logging.getLogger("back2you.main")

init_firebase_admin()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    yield
    close_http_client()


app = FastAPI(
    title="BACK2YOU AI Backend",
    version="1.0.0",
    description="Gemini-powered Lost & Found conversational assistant and controlled agent API.",
    lifespan=lifespan,
)

allowed_origins = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ALLOWED_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173",
    ).split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    if request.url.path.startswith("/api"):
        response.headers["Cache-Control"] = "no-store"
        response.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"
    return response


@app.exception_handler(HTTPException)
async def http_exception_handler(_request: Request, exc: HTTPException):
    return JSONResponse(
        status_code=exc.status_code,
        content={"detail": str(exc.detail), "code": f"http_{exc.status_code}"},
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_request: Request, exc: RequestValidationError):
    first_err = exc.errors()[0] if exc.errors() else {}
    field = ".".join(str(part) for part in first_err.get("loc", []))
    msg = first_err.get("msg", "Invalid request payload.")
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
        content={
            "detail": f"{field}: {msg}" if field else msg,
            "code": "validation_error",
        },
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(_request: Request, exc: Exception):
    logger.exception("Unhandled backend exception: %s", exc)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "Internal server error.", "code": "internal_error"},
    )


app.include_router(ai_router)


@app.get("/api/v1/health", response_model=HealthResponse)
def health_check():
    return HealthResponse(status="ok")
