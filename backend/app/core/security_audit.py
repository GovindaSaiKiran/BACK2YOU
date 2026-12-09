"""
Structured security audit event logging for BACK2YOU backend.

Logs security-relevant events (auth denials, cross-user IDOR attempts, prompt
injection signals, invalid uploads, rate-limit triggers, confirmed actions)
without ever recording secrets, bearer tokens, or private user content.
"""

from __future__ import annotations

import json
import logging
import threading
from collections import deque
from datetime import datetime, timezone
from typing import Any, Optional

logger = logging.getLogger("back2you.security_audit")

_RECENT_EVENTS: deque[dict[str, Any]] = deque(maxlen=200)
_LOCK = threading.Lock()


def log_security_event(
    event_type: str,
    *,
    severity: str = "info",
    uid: Optional[str] = None,
    subject: Optional[str] = None,
    details: Optional[dict[str, Any]] = None,
) -> dict[str, Any]:
    """Record a sanitized structured security audit event."""
    safe_details = {
        k: str(v)[:160]
        for k, v in (details or {}).items()
        if k.lower() not in {"token", "authorization", "password", "api_key", "secret"}
    }
    entry = {
        "ts": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "event": event_type,
        "severity": severity,
        "uid": uid or "guest",
        "subject": (subject or "")[:64],
        "details": safe_details,
    }
    with _LOCK:
        _RECENT_EVENTS.append(entry)

    log_fn = logger.warning if severity in ("warning", "high", "critical") else logger.info
    log_fn("SECURITY_AUDIT %s", json.dumps(entry, separators=(",", ":")))
    return entry


def get_recent_security_events(limit: int = 50) -> list[dict[str, Any]]:
    with _LOCK:
        items = list(_RECENT_EVENTS)
    return items[-limit:]
