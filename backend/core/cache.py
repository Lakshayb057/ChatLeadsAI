import json
import os
import threading
import time
from typing import Any, Optional

_REDIS_URL = os.getenv("REDIS_URL", "").strip()
_redis_client = None
_redis_init_attempted = False

_mem_lock = threading.Lock()
_mem_cache: dict[str, tuple[float, Any]] = {}


def _get_redis():
    global _redis_client, _redis_init_attempted
    if _redis_init_attempted:
        return _redis_client
    _redis_init_attempted = True
    if not _REDIS_URL:
        return None
    try:
        import redis
        client = redis.Redis.from_url(
            _REDIS_URL,
            decode_responses=True,
            socket_connect_timeout=1.5,
            socket_timeout=1.5,
            health_check_interval=30,
        )
        client.ping()
        _redis_client = client
        print("✅ Redis cache connected.")
    except Exception as exc:
        print(f"⚠️ Redis unavailable ({exc}). Using fast in-memory TTL cache.")
        _redis_client = None
    return _redis_client


def cache_get(key: str) -> Optional[Any]:
    r = _get_redis()
    if r is not None:
        try:
            raw = r.get(key)
            if raw is not None:
                return json.loads(raw)
        except Exception:
            pass

    now = time.monotonic()
    with _mem_lock:
        entry = _mem_cache.get(key)
        if not entry:
            return None
        expires_at, val = entry
        if expires_at < now:
            _mem_cache.pop(key, None)
            return None
        return val


def cache_set(key: str, value: Any, ttl_seconds: int = 15) -> None:
    r = _get_redis()
    if r is not None:
        try:
            r.setex(key, ttl_seconds, json.dumps(value, default=str))
        except Exception:
            pass

    expires_at = time.monotonic() + ttl_seconds
    with _mem_lock:
        if len(_mem_cache) > 500:
            # Evict expired or oldest keys
            now = time.monotonic()
            expired = [k for k, (exp, _) in _mem_cache.items() if exp < now]
            for k in expired:
                _mem_cache.pop(k, None)
            if len(_mem_cache) > 500:
                _mem_cache.clear()
        _mem_cache[key] = (expires_at, value)


def cache_invalidate_prefix(prefix: str) -> None:
    r = _get_redis()
    if r is not None:
        try:
            keys = list(r.scan_iter(match=f"{prefix}*", count=200))
            if keys:
                r.delete(*keys)
        except Exception:
            pass

    with _mem_lock:
        to_delete = [k for k in _mem_cache if k.startswith(prefix)]
        for k in to_delete:
            _mem_cache.pop(k, None)
