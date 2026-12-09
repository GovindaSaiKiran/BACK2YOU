"""
Dual-mode Cloud Firestore gateway for BACK2YOU backend.

1. When Firebase Admin credentials (service account / ADC) are configured, uses
   `firebase_admin.firestore.client()`.
2. When running locally without a service-account file, uses the Cloud Firestore
   REST API authenticated with the verified user's Firebase ID token, so
   Firestore Security Rules are enforced strictly for that user.
"""

from __future__ import annotations

import logging
import os
import threading
from datetime import datetime, timezone
from typing import Any, Optional

import httpx
from firebase_admin import firestore as admin_firestore

from .firebase_admin import has_admin_credentials, init_firebase_admin

logger = logging.getLogger(__name__)
SERVER_TIMESTAMP = object()

_http_client_lock = threading.Lock()
_http_client: Optional[httpx.Client] = None


def get_http_client() -> httpx.Client:
    """Return a shared, connection-pooled httpx.Client for Firestore REST calls."""
    global _http_client
    if _http_client is None or _http_client.is_closed:
        with _http_client_lock:
            if _http_client is None or _http_client.is_closed:
                _http_client = httpx.Client(
                    timeout=10.0,
                    limits=httpx.Limits(
                        max_connections=40,
                        max_keepalive_connections=20,
                    ),
                )
    return _http_client


def close_http_client() -> None:
    """Close the shared Firestore REST httpx.Client on application shutdown."""
    global _http_client
    with _http_client_lock:
        if _http_client is not None and not _http_client.is_closed:
            _http_client.close()
        _http_client = None


class FirestoreGatewayError(RuntimeError):
    def __init__(self, message: str, *, status_code: int = 502) -> None:
        super().__init__(message)
        self.status_code = status_code


def _project_id() -> str:
    return os.getenv("FIREBASE_PROJECT_ID", "back2you-777bd").strip() or "back2you-777bd"


def _encode_value(value: Any) -> dict[str, Any]:
    if value is SERVER_TIMESTAMP:
        now = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
        return {"timestampValue": now}
    if value is None:
        return {"nullValue": None}
    if isinstance(value, bool):
        return {"booleanValue": value}
    if isinstance(value, int):
        return {"integerValue": str(value)}
    if isinstance(value, float):
        return {"doubleValue": value}
    if isinstance(value, datetime):
        dt = value if value.tzinfo else value.replace(tzinfo=timezone.utc)
        return {"timestampValue": dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")}
    if isinstance(value, str):
        return {"stringValue": value}
    if isinstance(value, list):
        return {"arrayValue": {"values": [_encode_value(item) for item in value]}}
    if isinstance(value, dict):
        return {"mapValue": {"fields": {k: _encode_value(v) for k, v in value.items()}}}
    return {"stringValue": str(value)}


def _decode_value(raw: dict[str, Any]) -> Any:
    if "nullValue" in raw:
        return None
    if "booleanValue" in raw:
        return bool(raw["booleanValue"])
    if "integerValue" in raw:
        return int(raw["integerValue"])
    if "doubleValue" in raw:
        return float(raw["doubleValue"])
    if "timestampValue" in raw:
        return raw["timestampValue"]
    if "stringValue" in raw:
        return raw["stringValue"]
    if "arrayValue" in raw:
        values = raw["arrayValue"].get("values", [])
        return [_decode_value(item) for item in values]
    if "mapValue" in raw:
        fields = raw["mapValue"].get("fields", {})
        return {k: _decode_value(v) for k, v in fields.items()}
    return None


def _decode_doc(doc_json: dict[str, Any]) -> dict[str, Any]:
    name = doc_json.get("name", "")
    doc_id = name.rsplit("/", 1)[-1] if name else ""
    fields = doc_json.get("fields", {})
    decoded = {k: _decode_value(v) for k, v in fields.items()}
    decoded["id"] = doc_id
    return decoded


def _normalize_admin_value(value: Any) -> Any:
    if isinstance(value, datetime):
        return value.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
    if hasattr(value, "isoformat"):
        return value.isoformat()
    if isinstance(value, list):
        return [_normalize_admin_value(v) for v in value]
    if isinstance(value, dict):
        return {k: _normalize_admin_value(v) for k, v in value.items()}
    return value


def _to_admin_payload(data: dict[str, Any]) -> dict[str, Any]:
    converted: dict[str, Any] = {}
    for k, v in data.items():
        if v is SERVER_TIMESTAMP:
            converted[k] = admin_firestore.SERVER_TIMESTAMP
        elif isinstance(v, dict):
            converted[k] = _to_admin_payload(v)
        else:
            converted[k] = v
    return converted


class FirestoreGateway:
    """Unified Firestore client supporting Admin SDK and verified user-token REST."""

    def __init__(self, id_token: Optional[str] = None) -> None:
        self._id_token = id_token
        self._project = _project_id()
        self._base_url = (
            f"https://firestore.googleapis.com/v1/projects/{self._project}"
            "/databases/(default)/documents"
        )
        self._use_admin = has_admin_credentials()
        self._admin_db = None
        if self._use_admin:
            init_firebase_admin()
            self._admin_db = admin_firestore.client()

    def _headers(self) -> dict[str, str]:
        if self._id_token:
            return {"Authorization": f"Bearer {self._id_token}"}
        return {}

    def _handle_http_error(self, resp: httpx.Response) -> None:
        if resp.status_code == 403:
            raise FirestoreGatewayError(
                "Permission denied by Firestore security rules.", status_code=403
            )
        if resp.status_code == 401:
            raise FirestoreGatewayError(
                "Unauthorized Firestore request.", status_code=401
            )
        if resp.status_code == 404:
            raise FirestoreGatewayError("Requested record not found.", status_code=404)
        logger.warning(
            "Firestore REST error (%s): %s",
            resp.status_code,
            resp.text[:300],
        )
        raise FirestoreGatewayError(
            f"Firestore request failed ({resp.status_code}).",
            status_code=502,
        )

    def get_document(self, path: str) -> Optional[dict[str, Any]]:
        parts = [p for p in path.split("/") if p]
        if self._use_admin and self._admin_db:
            snap = self._admin_db.document("/".join(parts)).get()
            if not snap.exists:
                return None
            data = _normalize_admin_value(snap.to_dict() or {})
            data["id"] = snap.id
            return data

        url = f"{self._base_url}/{'/'.join(parts)}"
        resp = get_http_client().get(url, headers=self._headers())
        if resp.status_code == 404:
            return None
        if resp.status_code >= 400:
            self._handle_http_error(resp)
        return _decode_doc(resp.json())

    def set_document(self, path: str, data: dict[str, Any]) -> dict[str, Any]:
        parts = [p for p in path.split("/") if p]
        if self._use_admin and self._admin_db:
            self._admin_db.document("/".join(parts)).set(_to_admin_payload(data))
            return self.get_document(path) or {"id": parts[-1]}

        url = f"{self._base_url}/{'/'.join(parts)}"
        body = {"fields": {k: _encode_value(v) for k, v in data.items()}}
        resp = get_http_client().patch(url, headers=self._headers(), json=body)
        if resp.status_code >= 400:
            self._handle_http_error(resp)
        return _decode_doc(resp.json())

    def add_document(self, collection_path: str, data: dict[str, Any]) -> dict[str, Any]:
        parts = [p for p in collection_path.split("/") if p]
        if self._use_admin and self._admin_db:
            _, ref = self._admin_db.collection("/".join(parts)).add(_to_admin_payload(data))
            snap = ref.get()
            res = _normalize_admin_value(snap.to_dict() or {})
            res["id"] = ref.id
            return res

        url = f"{self._base_url}/{'/'.join(parts)}"
        body = {"fields": {k: _encode_value(v) for k, v in data.items()}}
        resp = get_http_client().post(url, headers=self._headers(), json=body)
        if resp.status_code >= 400:
            self._handle_http_error(resp)
        return _decode_doc(resp.json())

    def update_document(self, path: str, data: dict[str, Any]) -> dict[str, Any]:
        parts = [p for p in path.split("/") if p]
        if self._use_admin and self._admin_db:
            self._admin_db.document("/".join(parts)).update(_to_admin_payload(data))
            return self.get_document(path) or {"id": parts[-1]}

        url = f"{self._base_url}/{'/'.join(parts)}"
        params = [("updateMask.fieldPaths", key) for key in data.keys()]
        body = {"fields": {k: _encode_value(v) for k, v in data.items()}}
        resp = get_http_client().patch(url, headers=self._headers(), params=params, json=body)
        if resp.status_code >= 400:
            self._handle_http_error(resp)
        return _decode_doc(resp.json())

    def delete_document(self, path: str) -> None:
        parts = [p for p in path.split("/") if p]
        if self._use_admin and self._admin_db:
            self._admin_db.document("/".join(parts)).delete()
            return

        url = f"{self._base_url}/{'/'.join(parts)}"
        resp = get_http_client().delete(url, headers=self._headers())
        if resp.status_code == 404:
            return
        if resp.status_code >= 400:
            self._handle_http_error(resp)

    def query_collection(
        self,
        collection_path: str,
        *,
        filters: Optional[list[tuple[str, str, Any]]] = None,
        order_by_field: Optional[str] = None,
        descending: bool = False,
        limit_count: int = 50,
    ) -> list[dict[str, Any]]:
        parts = [p for p in collection_path.split("/") if p]
        collection_id = parts[-1]
        parent_parts = parts[:-1]

        if self._use_admin and self._admin_db:
            q: Any = self._admin_db.collection("/".join(parts))
            for field, op, val in filters or []:
                q = q.where(field, op, val)
            if order_by_field:
                direction = (
                    admin_firestore.Query.DESCENDING
                    if descending
                    else admin_firestore.Query.ASCENDING
                )
                q = q.order_by(order_by_field, direction=direction)
            q = q.limit(limit_count)
            results = []
            for snap in q.stream():
                row = _normalize_admin_value(snap.to_dict() or {})
                row["id"] = snap.id
                results.append(row)
            return results

        parent_url = (
            f"{self._base_url}/{'/'.join(parent_parts)}"
            if parent_parts
            else self._base_url
        )
        run_query_url = f"{parent_url}:runQuery"

        structured: dict[str, Any] = {
            "from": [{"collectionId": collection_id}],
            "limit": limit_count,
        }

        if filters:
            op_map = {
                "==": "EQUAL",
                "!=": "NOT_EQUAL",
                "<": "LESS_THAN",
                "<=": "LESS_THAN_OR_EQUAL",
                ">": "GREATER_THAN",
                ">=": "GREATER_THAN_OR_EQUAL",
                "array_contains": "ARRAY_CONTAINS",
            }
            field_filters = [
                {
                    "fieldFilter": {
                        "field": {"fieldPath": f},
                        "op": op_map.get(op, "EQUAL"),
                        "value": _encode_value(v),
                    }
                }
                for f, op, v in filters
            ]
            if len(field_filters) == 1:
                structured["where"] = field_filters[0]
            else:
                structured["where"] = {
                    "compositeFilter": {"op": "AND", "filters": field_filters}
                }

        if order_by_field:
            structured["orderBy"] = [
                {
                    "field": {"fieldPath": order_by_field},
                    "direction": "DESCENDING" if descending else "ASCENDING",
                }
            ]

        resp = get_http_client().post(
            run_query_url,
            headers=self._headers(),
            json={"structuredQuery": structured},
        )
        if resp.status_code >= 400:
            self._handle_http_error(resp)

        rows = []
        for entry in resp.json():
            doc_obj = entry.get("document")
            if doc_obj:
                rows.append(_decode_doc(doc_obj))
        return rows
