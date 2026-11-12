"""Explicit provider configuration. No ambient provider credentials or defaults."""
from dataclasses import dataclass, field
import os
from urllib.parse import urlparse


@dataclass(frozen=True)
class Config:
    base_url: str
    key: str = field(repr=False)
    model: str
    control_url: str
    control_secret: str = field(repr=False)
    max_seconds: int
    agent_name: str = "macro-voice"
    test_only: bool = False

    @classmethod
    def from_env(cls):
        test = os.environ.get("VOICE_LOCAL_TEST_ONLY") == "1"
        base = os.environ.get("VOICE_NEWAPI_BASE_URL", "")
        key = os.environ.get("VOICE_NEWAPI_KEY", "")
        model = os.environ.get("VOICE_NEWAPI_MODEL", "")
        control = os.environ.get("VOICE_CONTROL_URL", "")
        secret = os.environ.get("VOICE_CONTROL_SECRET", "")
        limit = int(os.environ.get("VOICE_MAX_SECONDS", "600"))
        if not all((base, key, model, control, secret)) or not 1 <= limit <= 600:
            raise ValueError("voice configuration unavailable")
        try:
            parsed = urlparse(base)
            if not parsed.hostname or parsed.port == 0:
                raise ValueError("invalid provider URL")
        except ValueError:
            raise ValueError("invalid provider URL") from None
        if (parsed.scheme not in ("http", "https", "ws", "wss")
                or any(character.isspace() or ord(character) < 32 for character in base)
                or parsed.username or parsed.password or parsed.query or parsed.fragment):
            raise ValueError("invalid provider URL")
        if test:
            if parsed.hostname not in ("127.0.0.1", "localhost", "::1"):
                raise ValueError("test provider must be loopback")
        elif parsed.scheme != "https" or os.environ.get("VOICE_GATEWAY_QUOTA_APPROVED") != "1":
            raise ValueError("real provider requires explicit HTTPS and gateway quota approval")
        if urlparse(control).scheme not in ("http", "https"):
            raise ValueError("invalid control URL")
        return cls(base, key, model, control.rstrip("/"), secret, limit,
                   "macro-voice", test)
