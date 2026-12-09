# BACK2YOU Backend Integration Guide

This directory prepares the Python FastAPI integration layer for:
1. **Gemini API (`app/services/gemini_service.py`)** — Backend-only image understanding and structured attribute extraction using `google-genai`.
2. **Firebase Admin SDK (`app/core/firebase_admin.py`)** — Verifying Firebase ID tokens on protected FastAPI routes and extracting the authenticated `uid`.

## Local Setup

1. Create and activate a virtual environment:
   ```powershell
   python -m venv backend\.venv
   backend\.venv\Scripts\Activate.ps1
   pip install -r backend\requirements.txt
   ```
2. Copy `backend\.env.example` to `backend\.env` (never commit `.env`):
   - `GEMINI_API_KEY`: Your Google Gemini API key.
   - `GEMINI_MODEL`: e.g. `gemini-2.5-flash`.
   - `FIREBASE_PROJECT_ID`: `back2you-777bd`.
   - `GOOGLE_APPLICATION_CREDENTIALS`: Path to a local Firebase Admin service-account JSON file stored outside version control.

## Production Security Notes

- **Never** expose `GEMINI_API_KEY` or service-account JSON keys to the frontend (`VITE_` variables) or commit them to Git.
- In Cloud Run or similar managed environments, attach a dedicated service account (ADC) or inject `GEMINI_API_KEY` / `FIREBASE_SERVICE_ACCOUNT_JSON` via Secret Manager.
- Never allow Gemini outputs to directly approve ownership claims; Gemini only assists with structured attribute extraction and candidate matching.
