"""Pod mode: signing-env separation, per-job owner pipe, owner token mint, admission."""
import asyncio
import json
import os
from types import SimpleNamespace

import jwt
import pytest
from aiohttp import web
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa

import owner_token
import pod_worker

PROJECT = "397905995252106880"
CALL = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
GENERATION = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"


@pytest.fixture
def machine_key(tmp_path):
    private = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    pem = private.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.TraditionalOpenSSL,
                                serialization.NoEncryption()).decode()
    path = tmp_path / "key.json"
    path.write_text(json.dumps({"type": "serviceaccount", "keyId": "kid-1", "key": pem, "userId": "owner-1"}))
    return path, private.public_key()


def test_signing_environment_is_removed(monkeypatch):
    for name, value in (("LIVEKIT_URL", "ws://livekit:7880"), ("LIVEKIT_API_KEY", "k"),
                        ("LIVEKIT_API_SECRET", "s"), ("LIVEKIT_WORKER_TOKEN", "t")):
        monkeypatch.setenv(name, value)
    values = pod_worker.take_signing_environment()
    assert values == {"LIVEKIT_URL": "ws://livekit:7880", "LIVEKIT_API_KEY": "k", "LIVEKIT_API_SECRET": "s"}
    assert not any(name in os.environ for name in (*pod_worker.SIGNING, "LIVEKIT_WORKER_TOKEN"))
    from handoff import reject_signing_environment
    reject_signing_environment()


def test_signing_environment_is_required(monkeypatch):
    for name in pod_worker.SIGNING:
        monkeypatch.delenv(name, raising=False)
    with pytest.raises(SystemExit):
        pod_worker.take_signing_environment()


@pytest.mark.parametrize("value", ["0", "3"])
def test_job_limit_is_one_or_two(monkeypatch, value):
    monkeypatch.setenv("VOICE_POD_MAX_JOBS", value)
    with pytest.raises(ValueError):
        pod_worker.max_jobs()


def test_vccli_environment_matches_media_allowlist(monkeypatch):
    monkeypatch.setenv("VOICE_NEWAPI_KEY", "never")
    monkeypatch.setenv("VCCLI_SERVER", "wss://vcd.example.invalid")
    env = pod_worker.vccli_env()
    assert "VOICE_NEWAPI_KEY" not in env and env["VCCLI_NO_AUTO_UPDATE"] == "1"
    assert env["VCCLI_SERVER"] == "wss://vcd.example.invalid"


def test_assertion_is_rs256_for_the_issuer(machine_key):
    path, public = machine_key
    value = owner_token.assertion(owner_token.load_key(path), "https://auth.example.invalid", now=1000)
    assert jwt.get_unverified_header(value)["kid"] == "kid-1"
    claims = jwt.decode(value, public, algorithms=["RS256"], audience="https://auth.example.invalid",
                        options={"verify_exp": False, "verify_iat": False})
    assert claims["iss"] == claims["sub"] == "owner-1" and claims["exp"] == 1300


def test_unusable_key_is_sanitized(tmp_path):
    path = tmp_path / "key.json"
    path.write_text('{"keyId": "k", "userId": "u", "key": "secret-material"}')
    with pytest.raises(owner_token.OwnerTokenError) as error:
        owner_token.assertion(owner_token.load_key(path), "https://auth.example.invalid")
    assert "secret-material" not in str(error.value)
    with pytest.raises(owner_token.OwnerTokenError):
        owner_token.load_key(tmp_path / "missing.json")


def test_configuration_requires_https_issuer_and_project(machine_key):
    path, _ = machine_key
    for args in ((str(path), ""), ("", PROJECT), (str(path), PROJECT, "http://auth.example.invalid")):
        with pytest.raises(owner_token.OwnerTokenError):
            owner_token.OwnerTokens(*args)


def unsigned_token(claims):
    """A syntactically valid JWT; the worker never verifies the signature (DSS does)."""
    return jwt.encode(claims, "k" * 32, algorithm="HS256")


async def token_endpoint(response_body, status=200):
    seen = []

    async def handle(request):
        seen.append(dict(await request.post()))
        return web.Response(status=status, body=json.dumps(response_body).encode(),
                            content_type="application/json")
    app = web.Application()
    app.router.add_post("/oauth/v2/token", handle)
    runner = web.AppRunner(app, access_log=None)
    await runner.setup()
    site = web.TCPSite(runner, "127.0.0.1", 0)
    await site.start()
    port = site._server.sockets[0].getsockname()[1]
    return runner, f"http://127.0.0.1:{port}", seen


ISSUER_OVERRIDE = "https://auth.operator.example"


def test_default_issuer_is_unchanged_without_override(machine_key, monkeypatch):
    path, _ = machine_key
    monkeypatch.setenv("VOICE_OWNER_KEY_FILE", str(path))
    monkeypatch.setenv("VOICE_OWNER_PROJECT_ID", PROJECT)
    monkeypatch.delenv("VOICE_OWNER_ISSUER", raising=False)
    assert owner_token.OwnerTokens.from_env().issuer == "https://auth.servas.ai"


def test_override_is_normalized_and_used(machine_key, monkeypatch):
    path, _ = machine_key
    monkeypatch.setenv("VOICE_OWNER_KEY_FILE", str(path))
    monkeypatch.setenv("VOICE_OWNER_PROJECT_ID", PROJECT)
    monkeypatch.setenv("VOICE_OWNER_ISSUER", ISSUER_OVERRIDE + "/")
    assert owner_token.OwnerTokens.from_env().issuer == ISSUER_OVERRIDE


@pytest.mark.parametrize("value", ["", "  ", "http://auth.operator.example", "https://", "https://u:p@auth.operator.example",
                                   "https://auth.operator.example/path", "https://auth.operator.example?x=1",
                                   "https://auth.operator.example#f", "https://auth.operator.example evil",
                                   "https://auth.operator.example\n"])
def test_override_must_be_a_bare_https_origin(machine_key, monkeypatch, value):
    path, _ = machine_key
    monkeypatch.setenv("VOICE_OWNER_KEY_FILE", str(path))
    monkeypatch.setenv("VOICE_OWNER_PROJECT_ID", PROJECT)
    monkeypatch.setenv("VOICE_OWNER_ISSUER", value)
    with pytest.raises(owner_token.OwnerTokenError):
        owner_token.OwnerTokens.from_env()


@pytest.mark.parametrize("claims", [{"iss": "https://auth.servas.ai"}, {}, {"iss": ""}])
async def test_mint_rejects_token_from_another_issuer(machine_key, claims):
    """An override keeps the issuer check: the minted token must name the configured issuer."""
    path, _ = machine_key
    body = {"access_token": unsigned_token(claims)}
    runner, base, _ = await token_endpoint(body)
    try:
        tokens = owner_token.OwnerTokens(str(path), PROJECT)
        tokens.issuer = base
        with pytest.raises(owner_token.OwnerTokenError) as error:
            await tokens.mint()
    finally:
        await runner.cleanup()
    assert "issuer" in str(error.value) and body["access_token"] not in str(error.value)


async def test_mint_uses_jwt_bearer_and_project_scope(machine_key):
    path, _ = machine_key
    body = {"expires_in": 900}
    runner, base, seen = await token_endpoint(body)
    body["access_token"] = unsigned_token({"iss": base})
    try:
        tokens = owner_token.OwnerTokens(str(path), PROJECT)
        tokens.issuer = base
        assert await tokens.mint() == body["access_token"]
    finally:
        await runner.cleanup()
    form = seen[0]
    assert form["grant_type"] == "urn:ietf:params:oauth:grant-type:jwt-bearer"
    assert f"urn:zitadel:iam:org:project:id:{PROJECT}:aud" in form["scope"].split()
    assert "urn:zitadel:iam:org:projects:roles" in form["scope"].split()


@pytest.mark.parametrize("body,status", [({"error": "invalid_grant"}, 400),
                                         ({"access_token": "bad token"}, 200),
                                         ({"access_token": 7}, 200)])
async def test_mint_failures_are_sanitized(machine_key, body, status):
    path, _ = machine_key
    runner, base, _ = await token_endpoint(body, status)
    try:
        tokens = owner_token.OwnerTokens(str(path), PROJECT)
        tokens.issuer = base
        with pytest.raises(owner_token.OwnerTokenError) as error:
            await tokens.mint()
    finally:
        await runner.cleanup()
    assert "invalid_grant" not in str(error.value)


def test_roles_view():
    payload = {f"urn:zitadel:iam:org:project:{PROJECT}:roles": {"vc.user": {"1": "x"}, "vc.admin": {}}}
    token = jwt.encode(payload, "k" * 32, algorithm="HS256")
    assert owner_token.roles(token, PROJECT) == ["vc.admin", "vc.user"]


async def test_job_receives_fresh_owner_token_over_pipe(monkeypatch):
    import worker
    from owner_session import owner_proof

    monkeypatch.setenv("VOICE_NEWAPI_BASE_URL", "https://gateway.example.invalid/v1")
    monkeypatch.setenv("VOICE_NEWAPI_KEY", "provider")
    monkeypatch.setenv("VOICE_NEWAPI_MODEL", "gpt-realtime-mini")
    monkeypatch.setenv("VOICE_CONTROL_URL", "https://macro.example.invalid/dss")
    monkeypatch.setenv("VOICE_CONTROL_SECRET", "c" * 48)
    monkeypatch.setenv("VOICE_GATEWAY_QUOTA_APPROVED", "1")
    monkeypatch.delenv("VOICE_VCD_OWNER_TOKEN_FD", raising=False)
    minted = []

    async def mint(self):
        minted.append(self.project_id)
        return "header.payload.signature"
    monkeypatch.setattr(owner_token.OwnerTokens, "mint", mint)
    monkeypatch.setenv("VOICE_OWNER_KEY_FILE", "/nonexistent/key.json")
    monkeypatch.setenv("VOICE_OWNER_PROJECT_ID", PROJECT)
    received = {}

    async def entrypoint(ctx):
        config = ctx.voice_config
        assert config.owner_binding is None and config.vcd_owner_fd >= 3
        received["fd"] = config.vcd_owner_fd
        received["token"] = await owner_proof(config.vcd_owner_fd)
    monkeypatch.setattr(worker, "entrypoint", entrypoint)
    ctx = SimpleNamespace(job=SimpleNamespace(metadata=json.dumps({"callId": CALL, "generation": GENERATION})))
    # The SDK exports its signing configuration to job processes; the job drops it.
    monkeypatch.setenv("LIVEKIT_API_SECRET", "exported-by-sdk")
    monkeypatch.setenv("LIVEKIT_WORKER_TOKEN", "exported-by-sdk")
    await pod_worker.run_job(ctx)
    assert "LIVEKIT_API_SECRET" not in os.environ and "LIVEKIT_WORKER_TOKEN" not in os.environ
    assert received["token"] == "header.payload.signature" and minted == [PROJECT]
    with pytest.raises(OSError):
        os.fstat(received["fd"])


class Request:
    def __init__(self, metadata, agent_name="macro-voice"):
        self.job = SimpleNamespace(metadata=json.dumps(metadata), dispatch_id="AD_1",
                                   room=SimpleNamespace(name="room-1"))
        self.agent_name = agent_name
        self.result = None

    async def accept(self, name):
        self.result = ("accept", name)

    async def reject(self, terminate):
        self.result = ("reject", terminate)


async def test_admission_validates_dispatch_and_limits_jobs():
    server = SimpleNamespace(active_jobs=[])
    handler = pod_worker.request_handler(lambda: server, 2)
    good = {"callId": CALL, "generation": GENERATION}
    request = Request(good)
    await handler(request)
    assert request.result == ("accept", "Voice-Bot")
    for bad in (Request({"callId": "nope", "generation": GENERATION}), Request(good, "other-agent")):
        await handler(bad)
        assert bad.result == ("reject", True)
    server.active_jobs = [object(), object()]
    full = Request(good)
    await handler(full)
    assert full.result == ("reject", False)
