"""
Comprehensive test suite for BACK2YOU AI Chatbot & Autonomous Agent backend.
Covers all 13 scenarios from Section 13 of the specification.
"""

from __future__ import annotations

import copy
import sys
import types as py_types
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.firebase_admin import AuthenticatedUser, get_current_user, get_optional_user  # noqa: E402
from app.core.firestore_client import SERVER_TIMESTAMP  # noqa: E402
from app.main import app  # noqa: E402
from app.routers import ai as ai_router  # noqa: E402
from app.services.agent_tools import ToolContext, execute_tool_call  # noqa: E402
from app.services.gemini_service import GeminiServiceError, ItemVisualAttributes  # noqa: E402


def _materialize(obj: Any) -> Any:
    if obj is SERVER_TIMESTAMP:
        return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    if isinstance(obj, dict):
        return {k: _materialize(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_materialize(v) for v in obj]
    return copy.deepcopy(obj)


class InMemoryFirestoreGateway:
    """In-memory Firestore test double preserving exact query & ownership semantics."""

    def __init__(self) -> None:
        self.docs: dict[str, dict[str, Any]] = {}

    def get_document(self, path: str) -> Optional[dict[str, Any]]:
        doc = self.docs.get(path.strip("/"))
        return copy.deepcopy(doc) if doc is not None else None

    def set_document(self, path: str, data: dict[str, Any]) -> dict[str, Any]:
        clean = path.strip("/")
        doc_id = clean.rsplit("/", 1)[-1]
        stored = _materialize(data)
        stored["id"] = doc_id
        self.docs[clean] = stored
        return copy.deepcopy(stored)

    def add_document(self, collection_path: str, data: dict[str, Any]) -> dict[str, Any]:
        clean = collection_path.strip("/")
        doc_id = uuid.uuid4().hex[:12]
        return self.set_document(f"{clean}/{doc_id}", data)

    def update_document(self, path: str, data: dict[str, Any]) -> dict[str, Any]:
        clean = path.strip("/")
        existing = self.docs.get(clean, {})
        existing.update(_materialize(data))
        self.docs[clean] = existing
        return copy.deepcopy(existing)

    def delete_document(self, path: str) -> None:
        self.docs.pop(path.strip("/"), None)

    def query_collection(
        self,
        collection_path: str,
        *,
        filters: Optional[list[tuple[str, str, Any]]] = None,
        order_by_field: Optional[str] = None,
        descending: bool = False,
        limit_count: int = 50,
    ) -> list[dict[str, Any]]:
        prefix = collection_path.strip("/") + "/"
        depth = len(prefix.split("/"))
        results = []
        for path, doc in self.docs.items():
            if not path.startswith(prefix):
                continue
            if len(path.split("/")) != depth:
                continue
            match = True
            for field, op, val in filters or []:
                if op == "==" and doc.get(field) != val:
                    match = False
                    break
            if match:
                results.append(copy.deepcopy(doc))
        return results[:limit_count]


class ScriptedGeminiService:
    """Deterministic Gemini test double supporting tool calls and error simulation."""

    def __init__(self, mode: str = "normal") -> None:
        self.mode = mode
        self.calls = 0

    def generate_with_tools(self, contents, *, system_instruction, tools=None, temperature=0.25):
        self.calls += 1
        if self.mode == "quota_exceeded":
            raise GeminiServiceError(
                "Gemini API quota or rate limit exceeded.", status_code=429
            )
        if self.mode == "backend_error":
            raise GeminiServiceError("Simulated backend timeout", status_code=504)

        last_part = contents[-1].parts[0]
        last_text = getattr(last_part, "text", "") or ""

        # If a tool response just came back, summarize it cleanly
        if getattr(last_part, "function_response", None):
            fn_resp = last_part.function_response.response["result"]
            if fn_resp.get("requires_confirmation"):
                summary = fn_resp["pending_action"]["summary"]
                return py_types.SimpleNamespace(
                    function_calls=[],
                    text=f"Please confirm before saving: {summary}",
                )
            return py_types.SimpleNamespace(
                function_calls=[],
                text=f"Tool result: {fn_resp}",
            )

        if "my lost reports" in last_text.lower():
            return py_types.SimpleNamespace(
                function_calls=[
                    py_types.SimpleNamespace(name="get_my_lost_reports", args={})
                ],
                candidates=[
                    py_types.SimpleNamespace(
                        content=contents[-1]
                    )
                ],
            )
        if "potential matches" in last_text.lower():
            return py_types.SimpleNamespace(
                function_calls=[
                    py_types.SimpleNamespace(name="get_my_matches", args={})
                ],
                candidates=[py_types.SimpleNamespace(content=contents[-1])],
            )
        if "report my black wallet" in last_text.lower():
            return py_types.SimpleNamespace(
                function_calls=[
                    py_types.SimpleNamespace(
                        name="create_lost_report",
                        args={
                            "title": "Black Leather Wallet",
                            "category": "Wallets",
                            "description": "Black bifold leather wallet misplaced near Student Union.",
                            "location": "Student Union",
                        },
                    )
                ],
                candidates=[py_types.SimpleNamespace(content=contents[-1])],
            )
        return py_types.SimpleNamespace(
            function_calls=[],
            text="BACK2YOU keeps ownership verification details private until a claim is verified.",
        )

    def analyze_item_image(self, image_bytes, mime_type, user_context=None):
        if self.mode == "quota_exceeded":
            raise GeminiServiceError("Quota exceeded", status_code=429)
        return (
            ItemVisualAttributes(
                category="Wallets",
                primary_colors=["Black"],
                visible_attributes=["Leather texture"],
                brand_or_markings=None,
                structured_description="Black leather wallet.",
            ),
            False,
        )

    def generate_structured_description(self, title, description, category=None):
        return ItemVisualAttributes(
            category=category or "Wallets",
            primary_colors=["Black"],
            visible_attributes=["Matte finish"],
            brand_or_markings=None,
            structured_description=f"{title}: {description}",
        )


def _user(uid: str = "user-a", name: str = "Alice") -> AuthenticatedUser:
    return AuthenticatedUser(
        uid=uid,
        email=f"{uid}@university.edu",
        display_name=name,
        id_token="test-token",
        claims={"uid": uid},
    )


@pytest.fixture
def test_env(monkeypatch):
    store = InMemoryFirestoreGateway()
    store.set_document(
        "items/item-lost-1",
        {
            "reporterUid": "user-a",
            "reporterAlias": "Alice",
            "status": "lost",
            "title": "Black Leather Wallet",
            "category": "Wallets",
            "description": "Black bifold wallet lost near Science Library.",
            "location": "Science Library",
        },
    )
    store.set_document(
        "items/item-found-1",
        {
            "reporterUid": "user-b",
            "reporterAlias": "Bob",
            "status": "found",
            "title": "Found Black Bifold Wallet",
            "category": "Wallets",
            "description": "Found black wallet at Science Library desk.",
            "location": "Science Library",
        },
    )
    store.set_document(
        "claims/claim-other",
        {
            "itemId": "item-found-1",
            "itemTitle": "Found Black Bifold Wallet",
            "claimantUid": "user-b",
            "ownerOrFinderUid": "user-c",
            "status": "pending",
            "recoveryStep": 1,
        },
    )

    gemini_stub = ScriptedGeminiService("normal")
    monkeypatch.setattr(ai_router, "get_gemini_service", lambda: gemini_stub)
    monkeypatch.setattr(
        ai_router,
        "FirestoreGateway",
        lambda id_token=None: store,
    )
    app.dependency_overrides.clear()
    yield store, gemini_stub
    app.dependency_overrides.clear()


def test_1_guest_asks_general_question(test_env):
    client = TestClient(app)
    resp = client.post("/api/v1/ai/chat", json={"message": "How does verification work?"})
    assert resp.status_code == 200
    body = resp.json()
    assert body["authenticated"] is False
    assert body["conversationId"] is None
    assert "verification" in body["reply"].lower()


def test_2_and_3_authenticated_personal_lost_reports(test_env):
    app.dependency_overrides[get_optional_user] = lambda: _user("user-a", "Alice")
    client = TestClient(app)
    resp = client.post("/api/v1/ai/chat", json={"message": "Show my lost reports"})
    assert resp.status_code == 200
    body = resp.json()
    assert body["authenticated"] is True
    assert "get_my_lost_reports" in body["toolsUsed"]
    assert "Black Leather Wallet" in body["reply"]


def test_4_user_asks_for_potential_matches(test_env):
    app.dependency_overrides[get_optional_user] = lambda: _user("user-a", "Alice")
    client = TestClient(app)
    resp = client.post("/api/v1/ai/chat", json={"message": "Check potential matches"})
    assert resp.status_code == 200
    body = resp.json()
    assert "get_my_matches" in body["toolsUsed"]
    assert "Found Black Bifold Wallet" in body["reply"]


def test_5_and_6_and_13_report_requires_confirmation_then_executes(test_env):
    store, _ = test_env
    alice = _user("user-a", "Alice")
    app.dependency_overrides[get_optional_user] = lambda: alice
    app.dependency_overrides[get_current_user] = lambda: alice
    client = TestClient(app)

    before_items = len(store.query_collection("items"))
    resp = client.post(
        "/api/v1/ai/chat",
        json={"message": "Report my black wallet as lost at Student Union"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert len(body["pendingActions"]) == 1
    action_id = body["pendingActions"][0]["actionId"]
    # Report MUST NOT exist before explicit confirmation
    assert len(store.query_collection("items")) == before_items

    exec_resp = client.post(
        "/api/v1/ai/execute-confirmed-action",
        json={
            "actionId": action_id,
            "decision": "confirm",
            "conversationId": body["conversationId"],
        },
    )
    assert exec_resp.status_code == 200
    assert exec_resp.json()["executed"] is True
    assert len(store.query_collection("items")) == before_items + 1


def test_7_backend_error_handled_gracefully(test_env):
    _, gemini_stub = test_env
    gemini_stub.mode = "backend_error"
    client = TestClient(app)
    resp = client.post("/api/v1/ai/chat", json={"message": "Hello"})
    assert resp.status_code == 504


def test_8_cross_user_access_denied(test_env):
    store, gemini_stub = test_env
    ctx = ToolContext(user=_user("user-a", "Alice"), firestore=store, gemini=gemini_stub)

    claim_res = execute_tool_call("get_claim_status", {"claim_id": "claim-other"}, ctx)
    assert claim_res["ok"] is False
    assert claim_res["permission_denied"] is True

    upd_res = execute_tool_call(
        "update_item_report",
        {"item_id": "item-found-1", "title": "Hacked Title"},
        ctx,
    )
    assert upd_res["ok"] is False
    assert upd_res["permission_denied"] is True


def test_9_unsupported_image_rejected(test_env):
    client = TestClient(app)
    resp = client.post(
        "/api/v1/ai/analyze-image",
        files={"file": ("notes.txt", b"not an image", "text/plain")},
    )
    assert resp.status_code == 415


def test_10_quota_exceeded_returns_429(test_env):
    _, gemini_stub = test_env
    gemini_stub.mode = "quota_exceeded"
    client = TestClient(app)
    resp = client.post("/api/v1/ai/chat", json={"message": "Hi"})
    assert resp.status_code == 429


def test_11_and_12_conversation_persistence_and_deletion(test_env):
    alice = _user("user-a", "Alice")
    app.dependency_overrides[get_optional_user] = lambda: alice
    app.dependency_overrides[get_current_user] = lambda: alice
    client = TestClient(app)

    chat_resp = client.post("/api/v1/ai/chat", json={"message": "Hello assistant"})
    conv_id = chat_resp.json()["conversationId"]
    assert conv_id

    list_resp = client.get("/api/v1/ai/conversations")
    assert list_resp.status_code == 200
    assert any(c["id"] == conv_id for c in list_resp.json()["conversations"])

    detail_resp = client.get(f"/api/v1/ai/conversations/{conv_id}")
    assert detail_resp.status_code == 200
    assert len(detail_resp.json()["messages"]) == 2

    del_resp = client.delete(f"/api/v1/ai/conversations/{conv_id}")
    assert del_resp.status_code == 200
    assert del_resp.json()["deleted"] is True

    after_del = client.get(f"/api/v1/ai/conversations/{conv_id}")
    assert after_del.status_code == 404
