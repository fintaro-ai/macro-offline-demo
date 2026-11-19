"""Pragmatic Kubernetes pod mode for the Macro voice worker.

One long-running LiveKit AgentServer (agent ``macro-voice``) accepts named
dispatches and runs the existing ``worker.entrypoint`` in a fresh job process
per dispatch, at most ``VOICE_POD_MAX_JOBS`` (1-2) at a time. Each job mints a
fresh vcd owner access token (owner_token.py) and receives it through an
anonymous pipe, the existing legacy ``owner_binding=None`` path of control.py.

The owner (David, DKS-210, 2026-11-17) explicitly replaced the separate
registrar/executor/owner-binding runtime with this mode for live Macro. What
stays: DSS worker secret and room-grant owner verification, vcd policy checks,
``validate_grant`` in the worker, the privacy logging controls. The LiveKit
signing keys stay in the server process: they are removed from the process
environment before any job process exists, so ``worker.py`` keeps refusing
signing configuration in the job.

    pod_worker.py start          run the server (vccli login + whoami first)
    pod_worker.py check-owner    mint one owner token, print expiry/roles only
    pod_worker.py check-vccli    vccli whoami, print sub/roles only
"""
import asyncio
import json
from dataclasses import replace
import os
import subprocess
import sys
import time

SIGNING = ("LIVEKIT_URL", "LIVEKIT_API_KEY", "LIVEKIT_API_SECRET")
AGENT_NAME = "macro-voice"


def log(value):
    print(json.dumps(value), flush=True)


def max_jobs():
    value = int(os.environ.get("VOICE_POD_MAX_JOBS", "2"))
    if not 1 <= value <= 2:
        raise ValueError("VOICE_POD_MAX_JOBS must be 1 or 2")
    return value


def take_signing_environment():
    """Remove LiveKit signing configuration from the process environment."""
    values = {name: os.environ.pop(name, "") for name in SIGNING}
    os.environ.pop("LIVEKIT_WORKER_TOKEN", None)
    if not all(values.values()):
        raise SystemExit("LIVEKIT_URL, LIVEKIT_API_KEY and LIVEKIT_API_SECRET are required")
    return values


def scrub_signing_environment(_proc=None):
    """Job process: drop the signing variables the SDK exports for its job API.

    AgentServer.run() writes LIVEKIT_URL/API_KEY/API_SECRET into os.environ so
    job processes inherit them. Runs as setup_fnc (process init) and again at
    job start, before worker.py is imported; vccli children get an allowlist.
    """
    for name in (*SIGNING, "LIVEKIT_WORKER_TOKEN"):
        os.environ.pop(name, None)


def vccli_env():
    # Same allowlist as vccli_media._spawn: the job children see exactly this.
    allowed = ("PATH", "HOME", "XDG_CONFIG_HOME", "XDG_RUNTIME_DIR", "VCCLI_SERVER")
    env = {key: os.environ[key] for key in allowed if key in os.environ}
    env["VCCLI_NO_AUTO_UPDATE"] = "1"
    return env


def vccli(*args, timeout=15):
    return subprocess.run([os.environ.get("VOICE_VCCLI_BIN", "vccli"), *args], env=vccli_env(),
                          stdin=subprocess.DEVNULL, capture_output=True, timeout=timeout)


def vccli_owner():
    """Return (sub, roles) of the regular vccli login, or raise."""
    result = vccli("whoami", "--json")
    if result.returncode != 0 or len(result.stdout) > 16384:
        raise RuntimeError(f"vccli whoami failed (exit {result.returncode})")
    value = json.loads(result.stdout)
    return value.get("sub"), sorted(value.get("roles", []))


def vccli_login():
    """Log vccli in with the mounted owner machine key (stores only the key path)."""
    key = os.environ.get("VOICE_OWNER_KEY_FILE", "")
    if not key:
        raise SystemExit("VOICE_OWNER_KEY_FILE is required")
    for name in ("HOME", "XDG_CONFIG_HOME"):
        if os.environ.get(name):
            os.makedirs(os.environ[name], mode=0o700, exist_ok=True)
    result = vccli("login", "--key", key)
    if result.returncode != 0:
        raise SystemExit(f"vccli login failed (exit {result.returncode})")
    sub, roles = vccli_owner()
    if "vc.user" not in roles:
        raise SystemExit("vccli login lacks vc.user")
    log({"event": "vccli login", "sub": sub, "roles": roles})


async def run_job(ctx):
    """Job process: fresh owner token over a pipe, then the unchanged worker."""
    scrub_signing_environment()
    from config import Config
    from owner_token import OwnerTokens
    from worker import entrypoint

    generation = json.loads(ctx.job.metadata).get("generation")
    log({"event": "voice job started", "generation": generation})
    outcome = "error"
    try:
        await _run_job(ctx, Config, OwnerTokens, entrypoint)
        outcome = "ended"
    except BaseException as error:
        # Category only: provider/control errors may carry sensitive payloads.
        outcome = "error:" + type(error).__name__
        raise
    finally:
        log({"event": "voice job finished", "generation": generation, "outcome": outcome})


async def _run_job(ctx, Config, OwnerTokens, entrypoint):
    config = Config.from_env()
    if config.vcd_owner_fd != -1:
        raise ValueError("owner pipe comes only from the pod launcher")
    token = await OwnerTokens.from_env().mint()
    read_fd, write_fd = os.pipe()
    try:
        try:
            data = token.encode("ascii") + b"\n"
            if os.write(write_fd, data) != len(data):
                raise RuntimeError("vcd owner pipe short write")
        finally:
            os.close(write_fd)
            token = data = None
        ctx.voice_config = replace(config, vcd_owner_fd=read_fd)
        await entrypoint(ctx)
    finally:
        os.close(read_fd)


def request_handler(server, limit):
    """Accept only valid macro-voice dispatches while below the job limit."""
    from handoff import Identity

    async def on_request(req):
        try:
            Identity.from_job(req.job, req.agent_name)
        except (ValueError, KeyError, TypeError, AttributeError):
            await req.reject(terminate=True)
            return
        if len(server().active_jobs) >= limit:
            await req.reject(terminate=False)
            return
        await req.accept(name="Voice-Bot")
    return on_request


def build_server(signing, limit):
    from livekit.agents import AgentServer, JobExecutorType

    holder = []

    def load(_server=None):
        # Full at the job limit (load_threshold 0.9 < 1.0 in production mode).
        return min(1.0, len(holder[0].active_jobs) / limit) if holder else 0.0

    server = AgentServer(ws_url=signing["LIVEKIT_URL"], api_key=signing["LIVEKIT_API_KEY"],
                         api_secret=signing["LIVEKIT_API_SECRET"],
                         num_idle_processes=1, load_fnc=load, load_threshold=0.9,
                         port=int(os.environ.get("VOICE_POD_HEALTH_PORT", "8081")),
                         setup_fnc=scrub_signing_environment,
                         job_executor_type=JobExecutorType.PROCESS)
    holder.append(server)

    @server.on("worker_registered")
    def registered(worker_id, _info=None):
        # SDK INFO logs are suppressed by privacy.py; emit an own operational line.
        log({"event": "registered worker", "agent_name": AGENT_NAME,
             "worker_id": worker_id, "max_jobs": limit})

    server.rtc_session(agent_name=AGENT_NAME,
                       on_request=request_handler(lambda: server, limit))(run_job)
    return server


def check_owner():
    from owner_token import OwnerTokens, claims, roles
    tokens = OwnerTokens.from_env()
    try:
        token = asyncio.run(tokens.mint())
    except Exception as error:
        print(json.dumps({"ok": False, "error": str(error)}))
        return 1
    view = claims(token)
    print(json.dumps({"ok": True, "sub": view.get("sub"),
                      "expiresInSeconds": int(view.get("exp", 0) - time.time()),
                      "roles": roles(token, tokens.project_id)}))
    return 0


def check_vccli():
    try:
        sub, roles = vccli_owner()
    except Exception as error:
        print(json.dumps({"ok": False, "error": str(error)}))
        return 1
    print(json.dumps({"ok": "vc.user" in roles, "sub": sub, "roles": roles}))
    return 0 if "vc.user" in roles else 1


def main():
    mode = sys.argv[1:] or ["start"]
    if mode == ["check-owner"]:
        raise SystemExit(check_owner())
    if mode == ["check-vccli"]:
        raise SystemExit(check_vccli())
    if mode != ["start"]:
        raise SystemExit("usage: pod_worker.py start|check-owner|check-vccli")
    from privacy import install_private_logging
    install_private_logging()
    limit = max_jobs()
    signing = take_signing_environment()
    # Fail before registration rather than inside a dispatched job.
    from config import Config
    from owner_token import OwnerTokens
    Config.from_env()
    OwnerTokens.from_env()
    vccli_login()
    # No local VAD/turn models: the realtime provider owns turn detection, and the
    # forkserver dies while preloading them in this image (EOFError on spawn).
    os.environ.setdefault("LIVEKIT_AGENTS_PRELOAD_LOCAL_INFERENCE", "0")
    from livekit.agents import cli
    server = build_server(signing, limit)
    signing = None
    sys.argv = [sys.argv[0], "start"]
    cli.run_app(server)


if __name__ == "__main__":
    main()
