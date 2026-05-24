"""LLM client with autodetect:

1. If env OPENAI_API_KEY set -> OpenAI (or OPENAI_BASE_URL override)
2. Else if Ollama responding at OLLAMA_URL (default http://localhost:11434) -> Ollama
3. Else -> None (caller falls back to templates)

All calls go through `chat_json()` which forces a JSON response.
"""
from __future__ import annotations
import json
import os
import re
from typing import Optional

import httpx


PROVIDER: Optional[str] = None
_BASE_URL: Optional[str] = None
_API_KEY: Optional[str] = None
_MODEL: Optional[str] = None
_TIMEOUT = 30.0


def _load_dotenv() -> None:
    """Best-effort .env loader. Walks up from CWD looking for a .env file
    and injects KEY=VALUE pairs into os.environ (without overriding existing)."""
    here = os.path.abspath(os.getcwd())
    for _ in range(5):
        path = os.path.join(here, ".env")
        if os.path.isfile(path):
            try:
                with open(path, "r", encoding="utf-8") as f:
                    for line in f:
                        line = line.strip()
                        if not line or line.startswith("#") or "=" not in line:
                            continue
                        k, v = line.split("=", 1)
                        k = k.strip()
                        v = v.strip().strip('"').strip("'")
                        os.environ.setdefault(k, v)
            except Exception:
                pass
            return
        parent = os.path.dirname(here)
        if parent == here:
            return
        here = parent


def _detect() -> None:
    global PROVIDER, _BASE_URL, _API_KEY, _MODEL
    _load_dotenv()
    # Accept either OPENAI_API_KEY (standard) or OPEN_API_KEY (user's var name).
    key = (os.environ.get("OPENAI_API_KEY")
           or os.environ.get("OPEN_API_KEY"))
    if key:
        PROVIDER = "openai"
        _BASE_URL = os.environ.get("OPENAI_BASE_URL", "https://api.openai.com/v1").rstrip("/")
        _API_KEY = key
        _MODEL = os.environ.get("OPENAI_MODEL", "gpt-4o-mini")
        return
    # try ollama
    url = os.environ.get("OLLAMA_URL", "http://localhost:11434")
    try:
        r = httpx.get(f"{url}/api/tags", timeout=1.5)
        if r.status_code == 200:
            tags = r.json().get("models", [])
            model = (os.environ.get("OLLAMA_MODEL")
                     or (tags[0]["name"] if tags else "llama3.2"))
            PROVIDER = "ollama"
            _BASE_URL = url
            _MODEL = model
            return
    except Exception:
        pass
    PROVIDER = None


_detect()


def status() -> dict:
    return {"provider": PROVIDER, "model": _MODEL, "base_url": _BASE_URL}


def available() -> bool:
    return PROVIDER is not None


# ---------------------------------------------------------------------
def _extract_json(text: str) -> dict | None:
    """LLMs sometimes wrap JSON in prose. Pull the first {...} block."""
    try:
        return json.loads(text)
    except Exception:
        pass
    m = re.search(r"\{.*\}", text, re.DOTALL)
    if not m:
        return None
    try:
        return json.loads(m.group(0))
    except Exception:
        return None


def chat_json(system: str, user: str, schema_hint: str = "") -> dict | None:
    """Send a single completion request, return parsed JSON or None."""
    if not PROVIDER:
        return None
    prompt = (
        user
        + "\n\nReturn ONLY a single JSON object — no prose, no markdown fences.\n"
        + (f"Schema: {schema_hint}\n" if schema_hint else "")
    )
    try:
        if PROVIDER == "openai":
            r = httpx.post(
                f"{_BASE_URL}/chat/completions",
                headers={"Authorization": f"Bearer {_API_KEY}",
                         "Content-Type": "application/json"},
                json={
                    "model": _MODEL,
                    "messages": [
                        {"role": "system", "content": system},
                        {"role": "user", "content": prompt},
                    ],
                    "temperature": 0.85,
                    "response_format": {"type": "json_object"},
                },
                timeout=_TIMEOUT,
            )
            r.raise_for_status()
            content = r.json()["choices"][0]["message"]["content"]
            return _extract_json(content)
        elif PROVIDER == "ollama":
            r = httpx.post(
                f"{_BASE_URL}/api/chat",
                json={
                    "model": _MODEL,
                    "messages": [
                        {"role": "system", "content": system},
                        {"role": "user", "content": prompt},
                    ],
                    "stream": False,
                    "format": "json",
                    "options": {"temperature": 0.85},
                },
                timeout=_TIMEOUT,
            )
            r.raise_for_status()
            content = r.json()["message"]["content"]
            return _extract_json(content)
    except Exception:
        return None
    return None
