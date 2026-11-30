"""Pod mode only: mint a fresh regular vcd owner access token per job.

Zitadel JWT-profile grant (RFC 7523) with the approved owner's machine key,
mounted from a Kubernetes Secret. The token is returned to the caller in memory
and handed to the job over an anonymous pipe; it never enters argv, env, files
or logs. DSS still verifies signature, issuer, audience/project, owner and
``vc.user`` independently.
"""
import base64
import json
import os
import re
import time
from urllib.parse import urlsplit

import aiohttp
import jwt

TOKEN_PATTERN = re.compile(r"[A-Za-z0-9_.-]+\Z")
MAX_TOKEN = 16384
MAX_KEY = 16384


# Fork default. Upstream has no voice worker, hence no upstream default; an operator
# running another Zitadel instance sets VOICE_OWNER_ISSUER (and the same value as
# ``issuer`` in DSS CALL_VOICE_VCD_BINDING).
DEFAULT_ISSUER = "https://auth.servas.ai"


class OwnerTokenError(RuntimeError):
    """Sanitized failure; never carries key, assertion or provider body."""


def normalize_issuer(value):
    """Bare ``https://host[:port]`` origin or an error; the value is also the expected ``iss``."""
    try:
        if not isinstance(value, str) or not re.fullmatch(r"https://[A-Za-z0-9.-]+(:[0-9]{1,5})?/?", value):
            raise ValueError
        parts = urlsplit(value)
        if not parts.hostname or parts.port == 0:
            raise ValueError
    except ValueError:
        raise OwnerTokenError("vcd owner configuration unavailable") from None
    return value.rstrip("/")


def scope(project_id):
    return " ".join(("openid", f"urn:zitadel:iam:org:project:id:{project_id}:aud",
                     "urn:zitadel:iam:org:projects:roles"))


def load_key(path):
    try:
        with open(path, "rb") as handle:
            raw = handle.read(MAX_KEY + 1)
        if len(raw) > MAX_KEY:
            raise ValueError
        value = json.loads(raw)
        key = {name: value[name] for name in ("keyId", "key", "userId")}
        if not all(isinstance(item, str) and item for item in key.values()):
            raise ValueError
        return key
    except (OSError, ValueError, KeyError, TypeError):
        raise OwnerTokenError("vcd owner key unavailable") from None


def assertion(key, issuer, now=None):
    now = int(time.time() if now is None else now)
    claims = {"iss": key["userId"], "sub": key["userId"], "aud": issuer, "iat": now, "exp": now + 300}
    try:
        return jwt.encode(claims, key["key"], algorithm="RS256", headers={"kid": key["keyId"]})
    except Exception:
        raise OwnerTokenError("vcd owner assertion unavailable") from None


def claims(token):
    """Unverified local view for diagnostics (DSS verifies the signature)."""
    try:
        payload = token.split(".")[1]
        return json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
    except (IndexError, ValueError):
        return {}


def roles(token, project_id):
    value = claims(token).get(f"urn:zitadel:iam:org:project:{project_id}:roles") or {}
    return sorted(value) if isinstance(value, dict) else []


class OwnerTokens:
    def __init__(self, key_path, project_id, issuer=DEFAULT_ISSUER, timeout=5.0):
        if not key_path or not project_id:
            raise OwnerTokenError("vcd owner configuration unavailable")
        self.key_path = key_path
        self.project_id = project_id
        self.issuer = normalize_issuer(issuer)
        self.timeout = timeout

    @classmethod
    def from_env(cls):
        return cls(os.environ.get("VOICE_OWNER_KEY_FILE", ""),
                   os.environ.get("VOICE_OWNER_PROJECT_ID", ""),
                   os.environ.get("VOICE_OWNER_ISSUER", DEFAULT_ISSUER))

    async def mint(self):
        key = load_key(self.key_path)
        form = {"grant_type": "urn:ietf:params:oauth:grant-type:jwt-bearer",
                "assertion": assertion(key, self.issuer), "scope": scope(self.project_id)}
        key = None
        try:
            async with aiohttp.ClientSession(trust_env=False,
                                             timeout=aiohttp.ClientTimeout(total=self.timeout)) as http:
                async with http.post(f"{self.issuer}/oauth/v2/token", data=form,
                                     allow_redirects=False) as response:
                    if response.status != 200:
                        raise OwnerTokenError(f"vcd owner grant denied (HTTP {response.status})")
                    raw = await response.content.read(65537)
        except OwnerTokenError:
            raise
        except Exception:
            raise OwnerTokenError("vcd owner grant unavailable") from None
        try:
            token = json.loads(raw)["access_token"]
        except (ValueError, KeyError, TypeError):
            raise OwnerTokenError("vcd owner grant malformed") from None
        if not isinstance(token, str) or len(token) > MAX_TOKEN or not TOKEN_PATTERN.match(token):
            raise OwnerTokenError("vcd owner grant malformed")
        # Acceptance (DSS binding) checks `iss` again; failing here names a mismatched
        # override at mint time instead of as an opaque denial per call.
        if claims(token).get("iss") != self.issuer:
            raise OwnerTokenError("vcd owner grant issuer mismatch")
        return token
