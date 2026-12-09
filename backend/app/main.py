"""
FastAPI entrypoint for the BACK2YOU AI Assistant & Agent backend.
"""

from __future__ import annotations

import os

from dotenv import load_dotenv
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from .core.firebase_admin import init_firebase_admin
from .routers.ai import router as ai_router

load_dotenv()

init_firebase_admin()

app = FastAPI(
    title="BACK2YOU AI Backend",
    version="1.0.0",
    description="Gemini-powered Lost & Found conversational assistant and controlled agent API.",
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
    if request.url.path.startswith("/api"):
        response.headers["Cache-Control"] = "no-store"
    return response


app.include_router(ai_router)


@app.get("/api/v1/health")
def health_check():
    return {"status": "ok"}
