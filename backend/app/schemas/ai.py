"""
Explicit Pydantic API request and response schemas for BACK2YOU AI endpoints.
"""

from __future__ import annotations

from typing import Any, Optional

from pydantic import BaseModel, Field


class ErrorResponse(BaseModel):
    detail: str
    code: str = "error"


class HealthResponse(BaseModel):
    status: str


class PendingActionSummary(BaseModel):
    actionId: str
    actionType: str
    title: str
    summary: str
    payload: dict[str, Any]
    status: str


class ChatResponse(BaseModel):
    conversationId: Optional[str] = None
    reply: str
    toolsUsed: list[str] = Field(default_factory=list)
    pendingActions: list[PendingActionSummary] = Field(default_factory=list)
    authenticated: bool


class ConversationListResponse(BaseModel):
    conversations: list[dict[str, Any]] = Field(default_factory=list)


class ConversationDetailResponse(BaseModel):
    conversation: dict[str, Any]
    messages: list[dict[str, Any]] = Field(default_factory=list)


class DeleteConversationResponse(BaseModel):
    deleted: bool
    conversationId: str


class AnalyzeImageResponse(BaseModel):
    cached: bool
    attributes: dict[str, Any]
    disclaimer: str


class ExecuteActionResponse(BaseModel):
    executed: Optional[bool] = None
    cancelled: Optional[bool] = None
    message: Optional[str] = None
    result: Optional[dict[str, Any]] = None
