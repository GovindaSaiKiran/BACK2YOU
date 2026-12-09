"""
Controlled tool registry for the BACK2YOU autonomous AI agent.

Every tool has:
- Strict Pydantic input validation
- Authentication & ownership permission checks
- Structured dictionary output
- Confirmation gating for all mutating operations
"""

from __future__ import annotations

import uuid
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from google.genai import types
from pydantic import BaseModel, Field, ValidationError

from ..core.firebase_admin import AuthenticatedUser
from ..core.firestore_client import FirestoreGateway, FirestoreGatewayError, SERVER_TIMESTAMP
from ..core.rate_limiter import usage_tracker
from ..core.security_audit import log_security_event
from .gemini_service import GeminiService, GeminiServiceError

PENDING_ACTION_TTL_MINUTES = 15

_STOP_WORDS = {
    "the",
    "and",
    "for",
    "with",
    "near",
    "from",
    "that",
    "this",
    "have",
    "has",
    "was",
    "were",
    "are",
    "lost",
    "found",
    "item",
    "left",
    "inside",
    "around",
    "not",
    "but",
    "you",
    "your",
    "its",
    "one",
    "two",
    "any",
    "all",
}

_LOCATION_STOP_WORDS = {
    "the",
    "and",
    "for",
    "near",
    "around",
    "campus",
    "area",
    "spot",
}

VALID_CATEGORIES = (
    "Electronics",
    "Wallets",
    "Documents",
    "Accessories",
    "Bags",
    "Keys",
    "Books",
)

MUTATING_TOOLS = {
    "create_lost_report",
    "create_found_report",
    "update_item_report",
    "create_notification",
}


class SearchPublicItemsInput(BaseModel):
    query: str = Field(default="", max_length=120)
    status: str = Field(default="all", pattern="^(all|lost|found)$")
    category: str = Field(default="all", max_length=40)
    location: str = Field(default="all", max_length=100)
    limit: int = Field(default=10, ge=1, le=20)


class EmptyInput(BaseModel):
    pass


class GetClaimStatusInput(BaseModel):
    claim_id: str = Field(min_length=3, max_length=128)


class CreateReportInput(BaseModel):
    title: str = Field(min_length=3, max_length=80)
    category: str = Field(min_length=2, max_length=40)
    description: str = Field(min_length=10, max_length=600)
    location: str = Field(min_length=2, max_length=100)
    location_detail: str = Field(default="", max_length=150)
    private_hint: str = Field(default="", max_length=400)
    reported_at: Optional[str] = Field(default=None, max_length=64)


class UpdateItemReportInput(BaseModel):
    item_id: str = Field(min_length=3, max_length=128)
    title: Optional[str] = Field(default=None, min_length=3, max_length=80)
    description: Optional[str] = Field(default=None, min_length=10, max_length=600)
    location: Optional[str] = Field(default=None, min_length=2, max_length=100)
    location_detail: Optional[str] = Field(default=None, max_length=150)
    status: Optional[str] = Field(default=None, pattern="^(lost|found|resolved)$")


class GenerateDescriptionInput(BaseModel):
    title: str = Field(min_length=2, max_length=80)
    description: str = Field(min_length=5, max_length=600)
    category: Optional[str] = Field(default=None, max_length=40)


class AnalyzeAttachedImageInput(BaseModel):
    user_context: Optional[str] = Field(default=None, max_length=200)


class CreateNotificationInput(BaseModel):
    title: str = Field(min_length=3, max_length=120)
    body: str = Field(min_length=5, max_length=400)
    type: str = Field(default="match", pattern="^(match|claim|message|reminder)$")
    related_id: str = Field(default="", max_length=128)


@dataclass
class ToolContext:
    user: Optional[AuthenticatedUser]
    firestore: FirestoreGateway
    gemini: GeminiService
    attached_image_bytes: Optional[bytes] = None
    attached_image_mime: Optional[str] = None
    pending_actions: list[dict[str, Any]] = None  # type: ignore[assignment]

    def __post_init__(self) -> None:
        if self.pending_actions is None:
            self.pending_actions = []


def _wrap_untrusted(value: Any, tag: str = "untrusted_item_data") -> str:
    text = str(value or "").replace("<", "").replace(">", "").strip()
    if not text:
        return ""
    return f"<{tag}>{text}</{tag}>"


def _sanitize_public_item(doc: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": doc.get("id", ""),
        "title": _wrap_untrusted(doc.get("title", "Untitled")),
        "status": doc.get("status", "lost"),
        "category": doc.get("category", ""),
        "location": _wrap_untrusted(doc.get("location", "")),
        "locationDetail": _wrap_untrusted(doc.get("locationDetail", "")),
        "description": _wrap_untrusted(doc.get("description", "")),
        "reporterAlias": _wrap_untrusted(doc.get("reporterAlias", "Campus Member")),
        "createdAt": doc.get("createdAt"),
        "reportedAt": doc.get("reportedAt"),
    }


def _sanitize_claim(doc: dict[str, Any], uid: str) -> dict[str, Any]:
    direction = "submitted" if doc.get("claimantUid") == uid else "received"
    other_party = (
        doc.get("ownerOrFinderName", "Item Reporter")
        if direction == "submitted"
        else doc.get("claimantName", "Claimant")
    )
    return {
        "id": doc.get("id", ""),
        "itemId": doc.get("itemId", ""),
        "itemTitle": _wrap_untrusted(doc.get("itemTitle", "")),
        "direction": direction,
        "otherParty": _wrap_untrusted(other_party),
        "status": doc.get("status", "pending"),
        "recoveryStep": doc.get("recoveryStep", 1),
        "conversationId": doc.get("conversationId"),
        "createdAt": doc.get("createdAt"),
    }


def _require_auth(ctx: ToolContext) -> Optional[dict[str, Any]]:
    if not ctx.user:
        return {
            "ok": False,
            "auth_required": True,
            "error": (
                "Authentication is required to access personal reports, claims, "
                "or perform report actions. Please sign in first."
            ),
        }
    return None


def _tokenize(text: str) -> set[str]:
    return {
        w
        for w in "".join(c.lower() if c.isalnum() else " " for c in (text or "")).split()
        if len(w) >= 3 and w not in _STOP_WORDS
    }


def _tokenize_location(text: str) -> set[str]:
    return {
        w
        for w in "".join(c.lower() if c.isalnum() else " " for c in (text or "")).split()
        if len(w) >= 3 and w not in _LOCATION_STOP_WORDS
    }


def _score_location_match(
    loc_a: str, detail_a: str, loc_b: str, detail_b: str
) -> tuple[int, str, str]:
    norm_a = str(loc_a or "").strip().lower()
    norm_b = str(loc_b or "").strip().lower()
    if not norm_a or not norm_b:
        return 0, "none", ""

    label = str(loc_b or loc_a or "").strip()
    if norm_a == norm_b:
        return 30, "exact", label
    if norm_a in norm_b or norm_b in norm_a:
        return 22, "partial", label

    tokens_a = _tokenize_location(f"{loc_a} {detail_a}")
    tokens_b = _tokenize_location(f"{loc_b} {detail_b}")
    overlap = tokens_a & tokens_b
    if overlap:
        return min(20, len(overlap) * 10), "nearby", label
    return 0, "none", ""


def _parse_timestamp(value: Any) -> Optional[datetime]:
    if not value:
        return None
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    if isinstance(value, str):
        raw = value.strip()
        if raw.endswith("Z"):
            raw = raw[:-1] + "+00:00"
        try:
            dt = datetime.fromisoformat(raw)
            return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
        except ValueError:
            return None
    return None


def _normalize_category(raw: str) -> str:
    lowered = raw.strip().lower()
    for cat in VALID_CATEGORIES:
        if cat.lower() == lowered:
            return cat
    return "Accessories"


def _tool_search_public_items(ctx: ToolContext, args: dict[str, Any]) -> dict[str, Any]:
    parsed = SearchPublicItemsInput.model_validate(args)
    items = ctx.firestore.query_collection(
        "items", order_by_field="createdAt", descending=True, limit_count=60
    )
    q = parsed.query.strip().lower()
    loc_filter = parsed.location.strip().lower()
    cat_filter = parsed.category.strip().lower()

    matched = []
    for doc in items:
        item_status = doc.get("status")
        if parsed.status == "all":
            if item_status == "resolved":
                continue
        elif item_status != parsed.status:
            continue
        if cat_filter != "all" and str(doc.get("category", "")).lower() != cat_filter:
            continue
        if loc_filter != "all" and loc_filter not in str(doc.get("location", "")).lower():
            continue
        if q:
            haystack = " ".join(
                [
                    str(doc.get("title", "")),
                    str(doc.get("description", "")),
                    str(doc.get("category", "")),
                    str(doc.get("location", "")),
                    str(doc.get("locationDetail", "")),
                ]
            ).lower()
            if not all(term in haystack for term in q.split()):
                continue
        matched.append(_sanitize_public_item(doc))
        if len(matched) >= parsed.limit:
            break

    return {"ok": True, "count": len(matched), "items": matched}


def _tool_get_my_lost_reports(ctx: ToolContext, _args: dict[str, Any]) -> dict[str, Any]:
    auth_err = _require_auth(ctx)
    if auth_err:
        return auth_err
    docs = ctx.firestore.query_collection(
        "items",
        filters=[("reporterUid", "==", ctx.user.uid)],
        order_by_field="createdAt",
        descending=True,
        limit_count=30,
    )
    lost = [_sanitize_public_item(d) for d in docs if d.get("status") == "lost"]
    return {"ok": True, "count": len(lost), "reports": lost}


def _tool_get_my_found_reports(ctx: ToolContext, _args: dict[str, Any]) -> dict[str, Any]:
    auth_err = _require_auth(ctx)
    if auth_err:
        return auth_err
    docs = ctx.firestore.query_collection(
        "items",
        filters=[("reporterUid", "==", ctx.user.uid)],
        order_by_field="createdAt",
        descending=True,
        limit_count=30,
    )
    found = [
        _sanitize_public_item(d)
        for d in docs
        if d.get("status") in ("found", "resolved")
    ]
    return {"ok": True, "count": len(found), "reports": found}


def _tool_get_my_matches(ctx: ToolContext, _args: dict[str, Any]) -> dict[str, Any]:
    auth_err = _require_auth(ctx)
    if auth_err:
        return auth_err
    uid = ctx.user.uid

    with ThreadPoolExecutor(max_workers=2) as pool:
        my_future = pool.submit(
            ctx.firestore.query_collection,
            "items",
            filters=[("reporterUid", "==", uid)],
            order_by_field="createdAt",
            descending=True,
            limit_count=20,
        )
        public_future = pool.submit(
            ctx.firestore.query_collection,
            "items",
            order_by_field="createdAt",
            descending=True,
            limit_count=50,
        )
        my_items = my_future.result()
        public_items = public_future.result()

    if not my_items:
        return {"ok": True, "count": 0, "matches": []}

    candidates = []
    seen = set()
    for mine in my_items:
        if mine.get("status") not in ("lost", "found"):
            continue
        target_status = "found" if mine.get("status") == "lost" else "lost"
        my_tokens = _tokenize(
            f"{mine.get('title', '')} {mine.get('description', '')} {mine.get('locationDetail', '')}"
        )
        mine_dt = _parse_timestamp(mine.get("reportedAt")) or _parse_timestamp(
            mine.get("createdAt")
        )

        for other in public_items:
            if other.get("id") == mine.get("id") or other.get("reporterUid") == uid:
                continue
            if other.get("status") != target_status:
                continue

            pair = f"{mine['id']}__{other['id']}"
            if pair in seen:
                continue

            score = 0
            reasons: list[str] = []

            same_cat = (
                str(other.get("category", "")).strip().lower()
                == str(mine.get("category", "")).strip().lower()
            )
            if same_cat and mine.get("category"):
                score += 40
                reasons.append(f"Same category ({mine.get('category')})")

            loc_score, loc_type, loc_label = _score_location_match(
                mine.get("location", ""),
                mine.get("locationDetail", ""),
                other.get("location", ""),
                other.get("locationDetail", ""),
            )
            if loc_score > 0:
                score += loc_score
                reasons.append(
                    f"Same location ({loc_label})"
                    if loc_type == "exact"
                    else f"Nearby location ({loc_label})"
                )

            other_tokens = _tokenize(
                f"{other.get('title', '')} {other.get('description', '')} {other.get('locationDetail', '')}"
            )
            shared = sorted(my_tokens & other_tokens)
            if shared:
                score += min(40, len(shared) * 10)
                reasons.append(f"Matching keywords ({', '.join(shared[:4])})")

            other_dt = _parse_timestamp(other.get("reportedAt")) or _parse_timestamp(
                other.get("createdAt")
            )
            if mine_dt and other_dt:
                diff_hours = abs((mine_dt - other_dt).total_seconds()) / 3600.0
                if diff_hours <= 24:
                    score += 20
                    reasons.append("Reported within 24 hours")
                elif diff_hours <= 72:
                    score += 15
                    reasons.append("Reported within 3 days")
                elif diff_hours <= 168:
                    score += 10
                    reasons.append("Reported within 7 days")

            if not same_cat:
                if not ((loc_score > 0 and shared) or len(shared) >= 2):
                    continue

            if score < 30:
                continue

            seen.add(pair)
            candidates.append(
                {
                    "myItemId": mine["id"],
                    "myItemTitle": _wrap_untrusted(mine.get("title", "")),
                    "myItemStatus": mine.get("status", ""),
                    "candidateItem": _sanitize_public_item(other),
                    "score": score,
                    "reason": " · ".join(reasons),
                }
            )

    candidates.sort(key=lambda item: item["score"], reverse=True)
    top_candidates = candidates[:6]
    return {"ok": True, "count": len(top_candidates), "matches": top_candidates}


def _tool_get_my_claims(ctx: ToolContext, _args: dict[str, Any]) -> dict[str, Any]:
    auth_err = _require_auth(ctx)
    if auth_err:
        return auth_err
    uid = ctx.user.uid
    with ThreadPoolExecutor(max_workers=2) as pool:
        sub_future = pool.submit(
            ctx.firestore.query_collection,
            "claims",
            filters=[("claimantUid", "==", uid)],
            order_by_field="createdAt",
            descending=True,
            limit_count=20,
        )
        rec_future = pool.submit(
            ctx.firestore.query_collection,
            "claims",
            filters=[("ownerOrFinderUid", "==", uid)],
            order_by_field="createdAt",
            descending=True,
            limit_count=20,
        )
        submitted = sub_future.result()
        received = rec_future.result()
    claims = [_sanitize_claim(c, uid) for c in submitted] + [
        _sanitize_claim(c, uid) for c in received
    ]
    return {"ok": True, "count": len(claims), "claims": claims}


def _tool_get_claim_status(ctx: ToolContext, args: dict[str, Any]) -> dict[str, Any]:
    auth_err = _require_auth(ctx)
    if auth_err:
        return auth_err
    parsed = GetClaimStatusInput.model_validate(args)
    try:
        claim = ctx.firestore.get_document(f"claims/{parsed.claim_id}")
    except FirestoreGatewayError as exc:
        if exc.status_code == 403:
            return {
                "ok": False,
                "permission_denied": True,
                "error": "Access denied: you can only view claims you participate in.",
            }
        raise
    if not claim:
        return {"ok": False, "error": f"No claim found with ID {parsed.claim_id}."}

    uid = ctx.user.uid
    if claim.get("claimantUid") != uid and claim.get("ownerOrFinderUid") != uid:
        return {
            "ok": False,
            "permission_denied": True,
            "error": "Access denied: you are not a participant in this claim.",
        }
    direction = "submitted" if claim.get("claimantUid") == uid else "received"
    return {"ok": True, "claim": _sanitize_claim(claim, uid)}


def _queue_pending_action(
    ctx: ToolContext,
    *,
    action_type: str,
    title: str,
    summary: str,
    payload: dict[str, Any],
) -> dict[str, Any]:
    action_id = uuid.uuid4().hex[:16]
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=PENDING_ACTION_TTL_MINUTES)
    record = {
        "id": action_id,
        "uid": ctx.user.uid,
        "actionType": action_type,
        "title": title,
        "summary": summary,
        "payload": payload,
        "status": "pending",
        "createdAt": SERVER_TIMESTAMP,
        "expiresAt": expires_at,
    }
    ctx.firestore.set_document(
        f"users/{ctx.user.uid}/pendingActions/{action_id}", record
    )
    public_pending = {
        "actionId": action_id,
        "actionType": action_type,
        "title": title,
        "summary": summary,
        "payload": payload,
        "status": "pending",
    }
    ctx.pending_actions.append(public_pending)
    return {
        "ok": True,
        "requires_confirmation": True,
        "pending_action": public_pending,
        "message": (
            "Action prepared and awaiting explicit user confirmation. "
            "Do NOT claim this action has succeeded yet; present the summary and ask the user to confirm."
        ),
    }


def _tool_create_lost_report(ctx: ToolContext, args: dict[str, Any]) -> dict[str, Any]:
    auth_err = _require_auth(ctx)
    if auth_err:
        return auth_err
    parsed = CreateReportInput.model_validate(args)
    category = _normalize_category(parsed.category)
    payload = {
        "reportType": "lost",
        "title": parsed.title.strip(),
        "category": category,
        "description": parsed.description.strip(),
        "location": parsed.location.strip(),
        "locationDetail": parsed.location_detail.strip(),
        "privateHint": parsed.private_hint.strip(),
        "reportedAt": parsed.reported_at.strip() if parsed.reported_at else None,
    }
    summary = (
        f"Create Lost Report: '{payload['title']}' ({category}) at "
        f"{payload['location']}"
        + (f" ({payload['locationDetail']})" if payload["locationDetail"] else "")
    )
    return _queue_pending_action(
        ctx,
        action_type="create_lost_report",
        title="Confirm Lost Item Report",
        summary=summary,
        payload=payload,
    )


def _tool_create_found_report(ctx: ToolContext, args: dict[str, Any]) -> dict[str, Any]:
    auth_err = _require_auth(ctx)
    if auth_err:
        return auth_err
    parsed = CreateReportInput.model_validate(args)
    category = _normalize_category(parsed.category)
    payload = {
        "reportType": "found",
        "title": parsed.title.strip(),
        "category": category,
        "description": parsed.description.strip(),
        "location": parsed.location.strip(),
        "locationDetail": parsed.location_detail.strip(),
        "privateHint": parsed.private_hint.strip(),
        "reportedAt": parsed.reported_at.strip() if parsed.reported_at else None,
    }
    summary = (
        f"Create Found Report: '{payload['title']}' ({category}) at "
        f"{payload['location']}"
        + (f" ({payload['locationDetail']})" if payload["locationDetail"] else "")
    )
    return _queue_pending_action(
        ctx,
        action_type="create_found_report",
        title="Confirm Found Item Report",
        summary=summary,
        payload=payload,
    )


def _tool_update_item_report(ctx: ToolContext, args: dict[str, Any]) -> dict[str, Any]:
    auth_err = _require_auth(ctx)
    if auth_err:
        return auth_err
    parsed = UpdateItemReportInput.model_validate(args)
    item = ctx.firestore.get_document(f"items/{parsed.item_id}")
    if not item:
        return {"ok": False, "error": f"Item {parsed.item_id} was not found."}
    if item.get("reporterUid") != ctx.user.uid:
        return {
            "ok": False,
            "permission_denied": True,
            "error": "Access denied: you can only update your own item reports.",
        }

    updates: dict[str, Any] = {}
    if parsed.title is not None:
        updates["title"] = parsed.title.strip()
    if parsed.description is not None:
        updates["description"] = parsed.description.strip()
    if parsed.location is not None:
        updates["location"] = parsed.location.strip()
    if parsed.location_detail is not None:
        updates["locationDetail"] = parsed.location_detail.strip()
    if parsed.status is not None:
        updates["status"] = parsed.status

    if not updates:
        return {"ok": False, "error": "No fields provided to update."}

    return _queue_pending_action(
        ctx,
        action_type="update_item_report",
        title="Confirm Report Update",
        summary=f"Update report '{item.get('title', parsed.item_id)}': {', '.join(updates.keys())}",
        payload={"itemId": parsed.item_id, "updates": updates},
    )


def _tool_generate_item_description(
    ctx: ToolContext, args: dict[str, Any]
) -> dict[str, Any]:
    parsed = GenerateDescriptionInput.model_validate(args)
    result = ctx.gemini.generate_structured_description(
        title=parsed.title,
        description=parsed.description,
        category=parsed.category,
    )
    return {"ok": True, "structured": result.model_dump()}


def _tool_analyze_item_image(ctx: ToolContext, args: dict[str, Any]) -> dict[str, Any]:
    parsed = AnalyzeAttachedImageInput.model_validate(args)
    if not ctx.attached_image_bytes or not ctx.attached_image_mime:
        return {
            "ok": False,
            "error": "No image is attached to this message. Ask the user to attach a JPEG, PNG, or WebP photo.",
        }
    attrs, cache_hit = ctx.gemini.analyze_item_image(
        ctx.attached_image_bytes,
        ctx.attached_image_mime,
        user_context=parsed.user_context,
    )
    usage_tracker.inc("image_analyses")
    if cache_hit:
        usage_tracker.inc("image_cache_hits")
    return {"ok": True, "cached": cache_hit, "attributes": attrs.model_dump()}


def _tool_create_notification(ctx: ToolContext, args: dict[str, Any]) -> dict[str, Any]:
    auth_err = _require_auth(ctx)
    if auth_err:
        return auth_err
    parsed = CreateNotificationInput.model_validate(args)
    payload = {
        "recipientUid": ctx.user.uid,
        "type": parsed.type,
        "title": parsed.title.strip(),
        "body": parsed.body.strip(),
        "relatedId": parsed.related_id.strip(),
    }
    return _queue_pending_action(
        ctx,
        action_type="create_notification",
        title="Confirm Reminder Notification",
        summary=f"Create personal notification: '{payload['title']}'",
        payload=payload,
    )


TOOL_HANDLERS = {
    "search_public_items": _tool_search_public_items,
    "get_my_lost_reports": _tool_get_my_lost_reports,
    "get_my_found_reports": _tool_get_my_found_reports,
    "get_my_matches": _tool_get_my_matches,
    "get_my_claims": _tool_get_my_claims,
    "get_claim_status": _tool_get_claim_status,
    "create_lost_report": _tool_create_lost_report,
    "create_found_report": _tool_create_found_report,
    "update_item_report": _tool_update_item_report,
    "generate_item_description": _tool_generate_item_description,
    "analyze_item_image": _tool_analyze_item_image,
    "create_notification": _tool_create_notification,
}


def get_gemini_tools() -> list[types.Tool]:
    """Return Gemini FunctionDeclarations for all 12 registered BACK2YOU tools."""
    declarations = [
        types.FunctionDeclaration(
            name="search_public_items",
            description="Search public lost and found reports by keywords, status, category, or campus location.",
            parameters_json_schema={
                "type": "object",
                "properties": {
                    "query": {"type": "string", "description": "Search keywords"},
                    "status": {"type": "string", "enum": ["all", "lost", "found"]},
                    "category": {"type": "string", "description": "Category name or 'all'"},
                    "location": {"type": "string", "description": "Campus location or 'all'"},
                    "limit": {"type": "integer", "minimum": 1, "maximum": 20},
                },
            },
        ),
        types.FunctionDeclaration(
            name="get_my_lost_reports",
            description="Retrieve the authenticated user's own lost item reports.",
            parameters_json_schema={"type": "object", "properties": {}},
        ),
        types.FunctionDeclaration(
            name="get_my_found_reports",
            description="Retrieve the authenticated user's own found item reports.",
            parameters_json_schema={"type": "object", "properties": {}},
        ),
        types.FunctionDeclaration(
            name="get_my_matches",
            description="Discover potential matching lost/found items for the authenticated user's reports.",
            parameters_json_schema={"type": "object", "properties": {}},
        ),
        types.FunctionDeclaration(
            name="get_my_claims",
            description="List submitted and received ownership claims for the authenticated user.",
            parameters_json_schema={"type": "object", "properties": {}},
        ),
        types.FunctionDeclaration(
            name="get_claim_status",
            description="Inspect the status of a specific claim that the authenticated user participates in.",
            parameters_json_schema={
                "type": "object",
                "properties": {
                    "claim_id": {"type": "string", "description": "Firestore claim document ID"}
                },
                "required": ["claim_id"],
            },
        ),
        types.FunctionDeclaration(
            name="create_lost_report",
            description=(
                "Prepare a new lost item report for user confirmation. Never runs directly without confirmation."
            ),
            parameters_json_schema={
                "type": "object",
                "properties": {
                    "title": {"type": "string"},
                    "category": {"type": "string", "enum": list(VALID_CATEGORIES)},
                    "description": {"type": "string"},
                    "location": {"type": "string"},
                    "location_detail": {"type": "string"},
                    "private_hint": {"type": "string"},
                    "reported_at": {
                        "type": "string",
                        "description": "Optional ISO-8601 date/time when the item was lost",
                    },
                },
                "required": ["title", "category", "description", "location"],
            },
        ),
        types.FunctionDeclaration(
            name="create_found_report",
            description=(
                "Prepare a new found item report for user confirmation. Never runs directly without confirmation."
            ),
            parameters_json_schema={
                "type": "object",
                "properties": {
                    "title": {"type": "string"},
                    "category": {"type": "string", "enum": list(VALID_CATEGORIES)},
                    "description": {"type": "string"},
                    "location": {"type": "string"},
                    "location_detail": {"type": "string"},
                    "private_hint": {"type": "string"},
                    "reported_at": {
                        "type": "string",
                        "description": "Optional ISO-8601 date/time when the item was found",
                    },
                },
                "required": ["title", "category", "description", "location"],
            },
        ),
        types.FunctionDeclaration(
            name="update_item_report",
            description="Prepare an update to one of the authenticated user's own item reports (requires confirmation).",
            parameters_json_schema={
                "type": "object",
                "properties": {
                    "item_id": {"type": "string"},
                    "title": {"type": "string"},
                    "description": {"type": "string"},
                    "location": {"type": "string"},
                    "location_detail": {"type": "string"},
                    "status": {"type": "string", "enum": ["lost", "found", "resolved"]},
                },
                "required": ["item_id"],
            },
        ),
        types.FunctionDeclaration(
            name="generate_item_description",
            description="Normalize an item title and rough notes into structured matching attributes.",
            parameters_json_schema={
                "type": "object",
                "properties": {
                    "title": {"type": "string"},
                    "description": {"type": "string"},
                    "category": {"type": "string"},
                },
                "required": ["title", "description"],
            },
        ),
        types.FunctionDeclaration(
            name="analyze_item_image",
            description="Analyze the photo attached to the user's current chat message.",
            parameters_json_schema={
                "type": "object",
                "properties": {
                    "user_context": {"type": "string"},
                },
            },
        ),
        types.FunctionDeclaration(
            name="create_notification",
            description="Prepare a personal reminder notification for the authenticated user (requires confirmation).",
            parameters_json_schema={
                "type": "object",
                "properties": {
                    "title": {"type": "string"},
                    "body": {"type": "string"},
                    "type": {"type": "string", "enum": ["match", "claim", "message", "reminder"]},
                    "related_id": {"type": "string"},
                },
                "required": ["title", "body"],
            },
        ),
    ]
    return [types.Tool(function_declarations=declarations)]


def execute_tool_call(
    name: str, args: dict[str, Any], ctx: ToolContext
) -> dict[str, Any]:
    """Validate and execute a registered backend tool safely."""
    handler = TOOL_HANDLERS.get(name)
    if not handler:
        log_security_event(
            "disallowed_tool_requested",
            severity="warning",
            uid=ctx.user.uid if ctx.user else None,
            subject=name,
        )
        return {"ok": False, "error": f"Unknown or disallowed tool '{name}'."}

    usage_tracker.inc("tool_calls")
    try:
        result = handler(ctx, args or {})
        if result.get("permission_denied"):
            log_security_event(
                "tool_permission_denied",
                severity="warning",
                uid=ctx.user.uid if ctx.user else None,
                subject=name,
            )
        return result
    except ValidationError as exc:
        return {"ok": False, "error": f"Invalid arguments: {exc.errors()[0]['msg']}"}
    except (FirestoreGatewayError, GeminiServiceError) as exc:
        return {"ok": False, "error": str(exc)}
    except Exception as exc:
        return {"ok": False, "error": f"Tool execution error: {exc}"}


def _claim_pending_action_atomically(
    firestore: FirestoreGateway, doc_path: str, uid: str
) -> dict[str, Any]:
    """Read, validate TTL/ownership, and transition pending -> executing atomically when possible."""
    admin_db = getattr(firestore, "_admin_db", None)
    if getattr(firestore, "_use_admin", False) and admin_db is not None:
        from firebase_admin import firestore as admin_fs

        doc_ref = admin_db.document(doc_path)

        @admin_fs.transactional
        def _txn(transaction: Any) -> dict[str, Any]:
            snap = doc_ref.get(transaction=transaction)
            if not snap.exists:
                raise FirestoreGatewayError(
                    "Pending action not found or expired.", status_code=404
                )
            data = snap.to_dict() or {}
            data["id"] = snap.id
            if data.get("uid") != uid:
                raise FirestoreGatewayError(
                    "Forbidden: you cannot execute another user's pending action.",
                    status_code=403,
                )
            if data.get("status") != "pending":
                raise FirestoreGatewayError(
                    f"Pending action was already {data.get('status')}.", status_code=409
                )
            expires_dt = _parse_timestamp(data.get("expiresAt"))
            if expires_dt and datetime.now(timezone.utc) > expires_dt:
                transaction.update(
                    doc_ref,
                    {"status": "expired", "expiredAt": admin_fs.SERVER_TIMESTAMP},
                )
                raise FirestoreGatewayError(
                    "Pending action has expired. Please ask the assistant to prepare it again.",
                    status_code=410,
                )
            transaction.update(
                doc_ref,
                {"status": "executing", "executingAt": admin_fs.SERVER_TIMESTAMP},
            )
            return data

        return _txn(admin_db.transaction())

    record = firestore.get_document(doc_path)
    if not record:
        raise FirestoreGatewayError(
            "Pending action not found or expired.", status_code=404
        )
    if record.get("uid") != uid:
        raise FirestoreGatewayError(
            "Forbidden: you cannot execute another user's pending action.",
            status_code=403,
        )
    if record.get("status") != "pending":
        raise FirestoreGatewayError(
            f"Pending action was already {record.get('status')}.", status_code=409
        )
    expires_dt = _parse_timestamp(record.get("expiresAt"))
    if expires_dt and datetime.now(timezone.utc) > expires_dt:
        firestore.update_document(
            doc_path, {"status": "expired", "expiredAt": SERVER_TIMESTAMP}
        )
        raise FirestoreGatewayError(
            "Pending action has expired. Please ask the assistant to prepare it again.",
            status_code=410,
        )
    firestore.update_document(
        doc_path, {"status": "executing", "executingAt": SERVER_TIMESTAMP}
    )
    return record


def execute_confirmed_pending_action(
    *,
    action_id: str,
    user: AuthenticatedUser,
    firestore: FirestoreGateway,
) -> dict[str, Any]:
    """Verify and execute a previously prepared pending action for the authenticated user."""
    doc_path = f"users/{user.uid}/pendingActions/{action_id}"
    record = _claim_pending_action_atomically(firestore, doc_path, user.uid)

    action_type = record.get("actionType")
    payload = record.get("payload") or {}
    result: dict[str, Any] = {}

    if action_type in ("create_lost_report", "create_found_report"):
        try:
            validated = CreateReportInput(
                title=payload.get("title", ""),
                category=payload.get("category", ""),
                description=payload.get("description", ""),
                location=payload.get("location", ""),
                location_detail=payload.get("locationDetail", ""),
                private_hint=payload.get("privateHint", ""),
                reported_at=payload.get("reportedAt"),
            )
        except ValidationError as exc:
            raise FirestoreGatewayError(
                f"Invalid pending report payload: {exc.errors()[0]['msg']}",
                status_code=400,
            ) from exc

        reporter_alias = user.display_name or user.email.split("@")[0] or "Campus Member"
        private_hint = validated.private_hint.strip()
        reported_at_dt = _parse_timestamp(validated.reported_at)
        reported_at_val: Any = reported_at_dt if reported_at_dt else SERVER_TIMESTAMP
        category = _normalize_category(validated.category)

        created = firestore.add_document(
            "items",
            {
                "reporterUid": user.uid,
                "reporterAlias": reporter_alias,
                "status": "lost" if action_type == "create_lost_report" else "found",
                "title": validated.title.strip(),
                "category": category,
                "description": validated.description.strip(),
                "location": validated.location.strip(),
                "locationDetail": validated.location_detail.strip(),
                "reportedAt": reported_at_val,
                "imageUrl": None,
                "hasPrivateVerification": bool(private_hint),
                "aiAttributes": None,
                "createdAt": SERVER_TIMESTAMP,
                "updatedAt": SERVER_TIMESTAMP,
            },
        )
        item_id = created["id"]
        if private_hint:
            firestore.set_document(
                f"items/{item_id}/private/verification",
                {"privateHint": private_hint, "updatedAt": SERVER_TIMESTAMP},
            )
        result = {
            "actionType": action_type,
            "itemId": item_id,
            "title": validated.title.strip(),
            "url": f"/item/{item_id}",
            "message": f"Report '{validated.title.strip()}' created successfully (ID: {item_id}).",
        }

    elif action_type == "update_item_report":
        raw_updates = payload.get("updates")
        if not isinstance(raw_updates, dict) or not raw_updates:
            raise FirestoreGatewayError("Invalid pending update payload.", status_code=400)
        try:
            validated_update = UpdateItemReportInput(
                item_id=payload.get("itemId", ""),
                title=raw_updates.get("title"),
                description=raw_updates.get("description"),
                location=raw_updates.get("location"),
                location_detail=raw_updates.get("locationDetail"),
                status=raw_updates.get("status"),
            )
        except ValidationError as exc:
            raise FirestoreGatewayError(
                f"Invalid pending update payload: {exc.errors()[0]['msg']}",
                status_code=400,
            ) from exc

        item_id = validated_update.item_id
        existing = firestore.get_document(f"items/{item_id}")
        if not existing or existing.get("reporterUid") != user.uid:
            raise FirestoreGatewayError(
                "Permission denied: you can only update your own item reports.",
                status_code=403,
            )
        updates: dict[str, Any] = {"updatedAt": SERVER_TIMESTAMP}
        if validated_update.title is not None:
            updates["title"] = validated_update.title.strip()
        if validated_update.description is not None:
            updates["description"] = validated_update.description.strip()
        if validated_update.location is not None:
            updates["location"] = validated_update.location.strip()
        if validated_update.location_detail is not None:
            updates["locationDetail"] = validated_update.location_detail.strip()
        if validated_update.status is not None:
            updates["status"] = validated_update.status

        firestore.update_document(f"items/{item_id}", updates)
        result = {
            "actionType": action_type,
            "itemId": item_id,
            "url": f"/item/{item_id}",
            "message": f"Report '{item_id}' updated successfully.",
        }

    elif action_type == "create_notification":
        try:
            validated_notif = CreateNotificationInput(
                title=payload.get("title", ""),
                body=payload.get("body", ""),
                type=payload.get("type", "match"),
                related_id=payload.get("relatedId", ""),
            )
        except ValidationError as exc:
            raise FirestoreGatewayError(
                f"Invalid pending notification payload: {exc.errors()[0]['msg']}",
                status_code=400,
            ) from exc

        created = firestore.add_document(
            "notifications",
            {
                "recipientUid": user.uid,
                "type": validated_notif.type,
                "title": validated_notif.title.strip(),
                "body": validated_notif.body.strip(),
                "relatedId": validated_notif.related_id.strip(),
                "read": False,
                "createdAt": SERVER_TIMESTAMP,
            },
        )
        result = {
            "actionType": action_type,
            "notificationId": created["id"],
            "message": "Notification created successfully.",
        }
    else:
        raise FirestoreGatewayError(
            f"Unsupported pending action type: {action_type}", status_code=400
        )

    firestore.update_document(
        doc_path, {"status": "executed", "executedAt": SERVER_TIMESTAMP}
    )
    usage_tracker.inc("confirmed_actions")
    return result
