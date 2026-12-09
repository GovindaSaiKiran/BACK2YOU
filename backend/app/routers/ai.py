"""
FastAPI routes for BACK2YOU AI Assistant & Autonomous Agent.
"""

from __future__ import annotations

import base64
import json
import logging
from typing import Any, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from ..core.firebase_admin import AuthenticatedUser, get_current_user, get_optional_user
from ..core.firestore_client import FirestoreGateway, FirestoreGatewayError, SERVER_TIMESTAMP
from ..core.rate_limiter import chat_rate_limiter, guest_rate_limiter, usage_tracker
from ..core.security_audit import log_security_event
from ..schemas.ai import (
    AnalyzeImageResponse,
    ChatResponse,
    ConversationDetailResponse,
    ConversationListResponse,
    DeleteConversationResponse,
    ExecuteActionResponse,
)
from ..services.agent_service import (
    load_conversation_messages,
    run_agent_turn,
)
from ..services.agent_tools import execute_confirmed_pending_action
from ..services.gemini_service import GeminiService, GeminiServiceError

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/ai", tags=["ai"])

ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}
MAX_IMAGE_BYTES = 5 * 1024 * 1024  # 5 MB
MAX_IMAGE_DATA_URL_LENGTH = 7_000_000
MAX_MESSAGE_LENGTH = 2000

_gemini_singleton: Optional[GeminiService] = None


def get_gemini_service() -> GeminiService:
    global _gemini_singleton
    if _gemini_singleton is None:
        _gemini_singleton = GeminiService()
    return _gemini_singleton


def _verify_image_magic_bytes(raw_bytes: bytes, claimed_mime: str) -> None:
    """Verify actual image file signature matches the claimed JPEG/PNG/WebP MIME type."""
    if claimed_mime == "image/jpeg" and raw_bytes.startswith(b"\xff\xd8\xff"):
        return
    if claimed_mime == "image/png" and raw_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
        return
    if (
        claimed_mime == "image/webp"
        and len(raw_bytes) >= 12
        and raw_bytes[:4] == b"RIFF"
        and raw_bytes[8:12] == b"WEBP"
    ):
        return
    raise HTTPException(
        status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
        detail="Image file signature does not match a valid JPEG, PNG, or WebP image.",
    )


def _decode_image_data_url(data_url: str) -> tuple[bytes, str]:
    if not data_url.startswith("data:") or ";base64," not in data_url:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid image payload format. Expected base64 data URL.",
        )
    header, b64_data = data_url.split(";base64,", 1)
    mime_type = header.removeprefix("data:").strip().lower()
    if mime_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Unsupported image format. Please upload JPEG, PNG, or WebP.",
        )
    try:
        raw_bytes = base64.b64decode(b64_data, validate=True)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Corrupted base64 image data.",
        ) from exc

    if len(raw_bytes) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded image is empty."
        )
    if len(raw_bytes) > MAX_IMAGE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail="Image size exceeds 5 MB limit.",
        )
    _verify_image_magic_bytes(raw_bytes, mime_type)
    return raw_bytes, mime_type


class GuestMessageItem(BaseModel):
    role: str = Field(pattern="^(user|assistant)$")
    text: str = Field(min_length=1, max_length=2000)


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=MAX_MESSAGE_LENGTH)
    conversationId: Optional[str] = Field(default=None, max_length=128)
    guestHistory: Optional[list[GuestMessageItem]] = Field(default=None, max_length=12)
    imageDataUrl: Optional[str] = Field(default=None, max_length=MAX_IMAGE_DATA_URL_LENGTH)


class ExecuteActionRequest(BaseModel):
    actionId: str = Field(min_length=4, max_length=128)
    decision: str = Field(default="confirm", pattern="^(confirm|cancel)$")
    conversationId: Optional[str] = Field(default=None, max_length=128)


def _extract_client_ip(request: Request) -> str:
    """Extract rightmost untrusted client IP from X-Forwarded-For or fallback to socket host."""
    forwarded_for = request.headers.get("x-forwarded-for", "")
    if forwarded_for:
        parts = [ip.strip() for ip in forwarded_for.split(",") if ip.strip()]
        if parts:
            return parts[-1]
    return request.client.host if request.client else "unknown"


def _apply_rate_limit(request: Request, user: Optional[AuthenticatedUser]) -> None:
    try:
        if user:
            chat_rate_limiter.check(f"user:{user.uid}")
        else:
            client_host = _extract_client_ip(request)
            guest_rate_limiter.check(f"guest:{client_host}")
    except HTTPException:
        log_security_event(
            "rate_limit_exceeded",
            severity="warning",
            uid=user.uid if user else None,
            subject=_extract_client_ip(request),
        )
        raise


@router.post("/chat", response_model=ChatResponse)
def chat_endpoint(
    payload: ChatRequest,
    request: Request,
    user: Optional[AuthenticatedUser] = Depends(get_optional_user),
):
    _apply_rate_limit(request, user)
    usage_tracker.inc("chat_requests")

    image_bytes: Optional[bytes] = None
    image_mime: Optional[str] = None
    if payload.imageDataUrl:
        image_bytes, image_mime = _decode_image_data_url(payload.imageDataUrl)

    try:
        gemini = get_gemini_service()
        firestore = FirestoreGateway(id_token=user.id_token if user else None)
        guest_hist = (
            [m.model_dump() for m in payload.guestHistory]
            if payload.guestHistory
            else None
        )
        return run_agent_turn(
            message=payload.message,
            user=user,
            firestore=firestore,
            gemini=gemini,
            conversation_id=payload.conversationId,
            guest_history=guest_hist,
            attached_image_bytes=image_bytes,
            attached_image_mime=image_mime,
        )
    except GeminiServiceError as exc:
        usage_tracker.inc("errors")
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    except FirestoreGatewayError as exc:
        usage_tracker.inc("errors")
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc


@router.post("/chat/stream")
def chat_stream_endpoint(
    payload: ChatRequest,
    request: Request,
    user: Optional[AuthenticatedUser] = Depends(get_optional_user),
):
    """Server-Sent Events streaming endpoint wrapping the controlled agent turn."""
    _apply_rate_limit(request, user)
    usage_tracker.inc("chat_requests")

    image_bytes: Optional[bytes] = None
    image_mime: Optional[str] = None
    if payload.imageDataUrl:
        image_bytes, image_mime = _decode_image_data_url(payload.imageDataUrl)

    def event_stream():
        try:
            gemini = get_gemini_service()
            firestore = FirestoreGateway(id_token=user.id_token if user else None)
            guest_hist = (
                [m.model_dump() for m in payload.guestHistory]
                if payload.guestHistory
                else None
            )
            result = run_agent_turn(
                message=payload.message,
                user=user,
                firestore=firestore,
                gemini=gemini,
                conversation_id=payload.conversationId,
                guest_history=guest_hist,
                attached_image_bytes=image_bytes,
                attached_image_mime=image_mime,
            )

            reply = result["reply"]
            words = reply.split(" ")
            chunk_size = 6
            for i in range(0, len(words), chunk_size):
                piece = " ".join(words[i : i + chunk_size])
                if i + chunk_size < len(words):
                    piece += " "
                yield f"event: chunk\ndata: {json.dumps({'text': piece})}\n\n"

            yield f"event: done\ndata: {json.dumps(result)}\n\n"
        except (GeminiServiceError, FirestoreGatewayError) as exc:
            usage_tracker.inc("errors")
            yield f"event: error\ndata: {json.dumps({'detail': str(exc), 'statusCode': exc.status_code})}\n\n"
        except Exception as exc:
            usage_tracker.inc("errors")
            logger.exception("Unexpected error in chat stream: %s", exc)
            yield f"event: error\ndata: {json.dumps({'detail': 'An unexpected internal error occurred. Please try again.', 'statusCode': 500})}\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")


@router.get("/conversations", response_model=ConversationListResponse)
def list_conversations(user: AuthenticatedUser = Depends(get_current_user)):
    firestore = FirestoreGateway(id_token=user.id_token)
    try:
        items = firestore.query_collection(
            f"users/{user.uid}/conversations",
            order_by_field="updatedAt",
            descending=True,
            limit_count=30,
        )
        return {"conversations": items}
    except FirestoreGatewayError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc


@router.get("/conversations/{conversation_id}", response_model=ConversationDetailResponse)
def get_conversation_detail(
    conversation_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
):
    firestore = FirestoreGateway(id_token=user.id_token)
    try:
        conv = firestore.get_document(
            f"users/{user.uid}/conversations/{conversation_id}"
        )
        if not conv:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Conversation not found.",
            )
        if conv.get("uid") != user.uid:
            log_security_event(
                "cross_user_conversation_access",
                severity="warning",
                uid=user.uid,
                subject=conversation_id,
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied.",
            )
        messages = load_conversation_messages(firestore, user.uid, conversation_id)
        return {"conversation": conv, "messages": messages}
    except FirestoreGatewayError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc


@router.delete("/conversations/{conversation_id}", response_model=DeleteConversationResponse)
def delete_conversation(
    conversation_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
):
    firestore = FirestoreGateway(id_token=user.id_token)
    try:
        conv = firestore.get_document(
            f"users/{user.uid}/conversations/{conversation_id}"
        )
        if not conv:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Conversation not found.",
            )
        if conv.get("uid") != user.uid:
            log_security_event(
                "cross_user_conversation_access",
                severity="warning",
                uid=user.uid,
                subject=conversation_id,
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied.",
            )
        messages = load_conversation_messages(firestore, user.uid, conversation_id)
        for msg in messages:
            firestore.delete_document(
                f"users/{user.uid}/conversations/{conversation_id}/messages/{msg['id']}"
            )
        firestore.delete_document(
            f"users/{user.uid}/conversations/{conversation_id}"
        )
        return {"deleted": True, "conversationId": conversation_id}
    except FirestoreGatewayError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc


@router.post("/analyze-image", response_model=AnalyzeImageResponse)
async def analyze_image_endpoint(
    request: Request,
    file: Optional[UploadFile] = File(default=None),
    context: Optional[str] = Form(default=None, max_length=200),
    user: Optional[AuthenticatedUser] = Depends(get_optional_user),
):
    _apply_rate_limit(request, user)

    if file is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please upload an image file.",
        )

    mime_type = (file.content_type or "").lower()
    if mime_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Unsupported image format. Please upload JPEG, PNG, or WebP.",
        )

    chunks: list[bytes] = []
    total_read = 0
    while True:
        chunk = await file.read(64 * 1024)
        if not chunk:
            break
        total_read += len(chunk)
        if total_read > MAX_IMAGE_BYTES:
            raise HTTPException(
                status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                detail="Image size exceeds 5 MB limit.",
            )
        chunks.append(chunk)

    image_bytes = b"".join(chunks)
    if not image_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty."
        )
    try:
        _verify_image_magic_bytes(image_bytes, mime_type)
    except HTTPException:
        log_security_event(
            "invalid_image_signature",
            severity="warning",
            uid=user.uid if user else None,
            details={"claimed_mime": mime_type},
        )
        raise

    try:
        gemini = get_gemini_service()
        attrs, cached = gemini.analyze_item_image(
            image_bytes, mime_type, user_context=context
        )
        usage_tracker.inc("image_analyses")
        if cached:
            usage_tracker.inc("image_cache_hits")
        return {
            "cached": cached,
            "attributes": attrs.model_dump(),
            "disclaimer": "Visual attributes are descriptive only and do not verify ownership.",
        }
    except GeminiServiceError as exc:
        usage_tracker.inc("errors")
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc


@router.post("/execute-confirmed-action", response_model=ExecuteActionResponse)
def execute_confirmed_action_endpoint(
    payload: ExecuteActionRequest,
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user),
):
    _apply_rate_limit(request, user)
    firestore = FirestoreGateway(id_token=user.id_token)

    try:
        if payload.decision == "cancel":
            doc_path = f"users/{user.uid}/pendingActions/{payload.actionId}"
            record = firestore.get_document(doc_path)
            if not record:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Pending action not found.",
                )
            if record.get("uid") != user.uid:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Forbidden: you cannot cancel another user's pending action.",
                )
            if record.get("status") != "pending":
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"Pending action was already {record.get('status')}.",
                )
            firestore.update_document(
                doc_path, {"status": "cancelled", "cancelledAt": SERVER_TIMESTAMP}
            )
            cancel_msg = "Action cancelled. No changes were saved."
            if payload.conversationId:
                firestore.add_document(
                    f"users/{user.uid}/conversations/{payload.conversationId}/messages",
                    {
                        "role": "assistant",
                        "text": cancel_msg,
                        "createdAt": SERVER_TIMESTAMP,
                    },
                )
            return {"cancelled": True, "message": cancel_msg}

        result = execute_confirmed_pending_action(
            action_id=payload.actionId,
            user=user,
            firestore=firestore,
        )
        if payload.conversationId:
            firestore.add_document(
                f"users/{user.uid}/conversations/{payload.conversationId}/messages",
                {
                    "role": "assistant",
                    "text": result["message"],
                    "createdAt": SERVER_TIMESTAMP,
                },
            )
        return {"executed": True, "result": result}
    except FirestoreGatewayError as exc:
        usage_tracker.inc("errors")
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
