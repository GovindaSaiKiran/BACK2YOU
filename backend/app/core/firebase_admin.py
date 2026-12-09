"""
Firebase Admin SDK initialization and ID token verification for FastAPI.

Protected endpoints verify the Firebase ID token from the Authorization
header (`Bearer <id_token>`) and derive `uid` exclusively from the verified token.
Never trust a `uid` supplied in a request body or query parameter.
"""

from __future__ import annotations

import json
import os
from dataclasses import dataclass
from typing import Optional

import firebase_admin
import google.auth
from dotenv import load_dotenv
from fastapi import Header, HTTPException, status
from firebase_admin import auth, credentials
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token

load_dotenv()

_has_admin_credentials = False


@dataclass(frozen=True)
class AuthenticatedUser:
    uid: str
    email: str
    display_name: str
    id_token: str
    claims: dict


def has_admin_credentials() -> bool:
    init_firebase_admin()
    return _has_admin_credentials


def init_firebase_admin() -> firebase_admin.App:
    """Initialize Firebase Admin SDK once using environment credentials or project ID."""
    global _has_admin_credentials

    if firebase_admin._apps:
        return firebase_admin.get_app()

    project_id = os.getenv("FIREBASE_PROJECT_ID", "back2you-777bd").strip() or "back2you-777bd"
    service_account_json = os.getenv("FIREBASE_SERVICE_ACCOUNT_JSON", "").strip()
    credentials_path = os.getenv("GOOGLE_APPLICATION_CREDENTIALS", "").strip()
    options = {"projectId": project_id}

    if service_account_json:
        cred_dict = json.loads(service_account_json)
        cred = credentials.Certificate(cred_dict)
        _has_admin_credentials = True
        return firebase_admin.initialize_app(cred, options=options)

    if credentials_path:
        cred = credentials.Certificate(credentials_path)
        _has_admin_credentials = True
        return firebase_admin.initialize_app(cred, options=options)

    if os.getenv("USE_GOOGLE_ADC", "").strip().lower() == "true":
        try:
            google.auth.default()
            cred = credentials.ApplicationDefault()
            _has_admin_credentials = True
            return firebase_admin.initialize_app(cred, options=options)
        except Exception:
            pass

    # Local dev / token-verified mode: ID token verification uses Google's public
    # RSA certificates for projectId, and Firestore uses the user's verified token.
    _has_admin_credentials = False
    return firebase_admin.initialize_app(options=options)


def verify_firebase_id_token(authorization: Optional[str]) -> tuple[dict, str]:
    """Verify a Bearer Firebase ID token and return (decoded_claims, raw_token)."""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid Authorization Bearer token.",
        )

    id_token = authorization.removeprefix("Bearer ").strip()
    if not id_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Empty Firebase ID token.",
        )

    init_firebase_admin()
    project_id = os.getenv("FIREBASE_PROJECT_ID", "back2you-777bd").strip() or "back2you-777bd"

    if _has_admin_credentials:
        try:
            claims = auth.verify_id_token(id_token, check_revoked=True)
            return claims, id_token
        except auth.RevokedIdTokenError as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Firebase ID token has been revoked.",
            ) from exc
        except auth.ExpiredIdTokenError as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Firebase ID token has expired. Please sign in again.",
            ) from exc
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid Firebase ID token.",
            ) from exc

    try:
        claims = google_id_token.verify_firebase_token(
            id_token,
            google_requests.Request(),
            audience=project_id,
        )
        if not claims or not claims.get("sub"):
            raise ValueError("Missing subject claim in Firebase ID token.")
        claims.setdefault("uid", claims["sub"])
        return claims, id_token
    except Exception as exc:
        msg = str(exc).lower()
        if "expired" in msg:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Firebase ID token has expired. Please sign in again.",
            ) from exc
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid Firebase ID token.",
        ) from exc


def get_current_user(
    authorization: Optional[str] = Header(default=None),
) -> AuthenticatedUser:
    """FastAPI dependency requiring a verified Firebase user."""
    claims, id_token = verify_firebase_id_token(authorization)
    uid = claims.get("uid") or claims.get("sub")
    if not uid:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Verified token does not contain a uid.",
        )
    return AuthenticatedUser(
        uid=uid,
        email=claims.get("email", ""),
        display_name=claims.get("name", "") or claims.get("email", "").split("@")[0],
        id_token=id_token,
        claims=claims,
    )


def get_optional_user(
    authorization: Optional[str] = Header(default=None),
) -> Optional[AuthenticatedUser]:
    """FastAPI dependency allowing guests when Authorization header is omitted."""
    if not authorization:
        return None
    return get_current_user(authorization)


def get_current_uid(
    authorization: Optional[str] = Header(default=None),
) -> str:
    """FastAPI dependency returning only the verified Firebase UID."""
    return get_current_user(authorization).uid
