"""
In-memory TTL cache for IRSA and external API responses.

Entries expire after ``ttl_seconds`` and the cache is bounded: once it holds
``max_entries`` items, the least recently used entry is evicted. A lock keeps
it safe when FastAPI runs sync endpoints in its thread pool.
"""

from __future__ import annotations

import threading
import time
from collections import OrderedDict
from typing import Any

from config import settings


class TTLCache:
    """Bounded, thread-safe, in-memory cache with time-to-live expiration."""

    def __init__(self, ttl_seconds: int = 3600, max_entries: int = 500):
        self._store: OrderedDict[str, tuple[float, Any]] = OrderedDict()
        self._ttl = ttl_seconds
        self._max = max(1, max_entries)
        self._lock = threading.Lock()

    def get(self, key: str) -> Any | None:
        """Return a cached value if it exists and hasn't expired."""
        with self._lock:
            item = self._store.get(key)
            if item is None:
                return None
            timestamp, value = item
            if time.time() - timestamp >= self._ttl:
                del self._store[key]
                return None
            self._store.move_to_end(key)
            return value

    def set(self, key: str, value: Any) -> None:
        """Store a value, evicting the least recently used entry when full."""
        with self._lock:
            self._store[key] = (time.time(), value)
            self._store.move_to_end(key)
            while len(self._store) > self._max:
                self._store.popitem(last=False)

    def clear(self) -> None:
        """Clear all cached entries."""
        with self._lock:
            self._store.clear()

    def prune(self) -> int:
        """Remove expired entries. Returns the number removed."""
        now = time.time()
        with self._lock:
            expired = [k for k, (ts, _) in self._store.items() if now - ts >= self._ttl]
            for k in expired:
                del self._store[k]
        return len(expired)

    @property
    def size(self) -> int:
        return len(self._store)


_ttl = settings.cache.default_ttl_seconds
_max = settings.cache.max_entries

# Global cache instances
sky_cache = TTLCache(ttl_seconds=_ttl, max_entries=_max)
cutout_cache = TTLCache(ttl_seconds=_ttl, max_entries=_max)
resolve_cache = TTLCache(ttl_seconds=86400, max_entries=_max)  # 24 h for name resolution
