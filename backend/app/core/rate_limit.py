"""Configurable Redis-backed rate limiting with safe development fallback."""

from __future__ import annotations

import time
from collections import defaultdict
from threading import Lock

from fastapi import HTTPException, Request, status

from backend.app.core.config import settings

_local_counts = defaultdict(list)
_local_lock = Lock()


def _parse_limit(value: str) -> tuple[int, int]:
    amount, period = value.split("/", 1)
    seconds = {"second": 1, "minute": 60, "hour": 3600}.get(period.rstrip("s"), 60)
    return int(amount), seconds


def _client_key(request: Request) -> str:
    peer = request.client.host if request.client else "unknown"
    if peer in settings.trusted_proxy_ip_list:
        forwarded = request.headers.get("x-forwarded-for", "").split(",", 1)[0].strip()
        if forwarded:
            return forwarded
    return peer


def _local_check(key: str, limit: int, window: int) -> bool:
    now = time.monotonic()
    with _local_lock:
        values = [stamp for stamp in _local_counts[key] if now - stamp < window]
        values.append(now)
        _local_counts[key] = values
        return len(values) <= limit


def _redis_check(key: str, limit: int, window: int) -> bool:
    import redis

    client = redis.Redis.from_url(settings.REDIS_URL, decode_responses=True)
    redis_key = f"wastelens:ratelimit:{key}"
    count = client.incr(redis_key)
    if count == 1:
        client.expire(redis_key, window)
    return count <= limit


def rate_limit(name: str, configured_limit: str):
    def dependency(request: Request) -> None:
        limit, window = _parse_limit(configured_limit)
        key = f"{name}:{_client_key(request)}"
        try:
            allowed = _redis_check(key, limit, window) if settings.REDIS_URL else _local_check(key, limit, window)
        except Exception:
            if settings.ENVIRONMENT.lower() == "production":
                raise HTTPException(status_code=503, detail="Rate limiting service unavailable.")
            allowed = _local_check(key, limit, window)
        if not allowed:
            raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail="Rate limit exceeded.")

    return dependency
