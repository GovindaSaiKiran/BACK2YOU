"""
FastAPI entrypoint for the BACK2YOU AI Assistant & Agent backend.
"""

from __future__ import annotations

import os

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .core.firebase_admin import init_firebase_admin
from .core.rate_limiter import usage_tracker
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
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(ai_router)


@app.get("/api/v1/health")
def health_check():
    return {
        "status": "ok",
        "projectId": os.getenv("FIREBASE_PROJECT_ID", "back2you-777bd"),
        "model": os.getenv("GEMINI_MODEL", "gemini-2.5-flash"),
        "usage": usage_tracker.snapshot(),
    }
