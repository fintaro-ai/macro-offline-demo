"""Signing backend registration bridge. Never starts an executor subprocess."""
import argparse
import asyncio
from dataclasses import dataclass
import json
import os
from multiprocessing.reduction import DupFd
import sys

from privacy import install_private_logging

from livekit.agents import AgentServer, JobExecutorType, cli

from handoff import BridgeClient, Identity, read_auth, socket_path, trace_headers
from opentelemetry import trace
from opentelemetry.trace.propagation.tracecontext import TraceContextTextMapPropagator

# Permanent per-registrar slot reservation; reprovision both roles after terminal.
_reserved = False


def reject_executor_credentials():
    if any(name in os.environ for name in (
            "VOICE_NEWAPI_KEY", "VOICE_CONTROL_SECRET", "VOICE_VCD_OWNER_TOKEN_FD")):
        raise ValueError("registrar executor credentials forbidden")


@dataclass
class BridgeSetup:
    """Public SDK setup_fnc; DupFd explicitly transfers only bridge authentication."""
    socket: str
    auth_pipe: object

    def __call__(self, process):
        process.userdata["voice_handoff"] = {
            "socket": socket_path(self.socket), "auth_fd": self.auth_pipe.detach()}


async def on_request(req):
    global _reserved
    try:
        Identity.from_job(req.job, req.agent_name)
        if _reserved:
            raise ValueError("one-shot bridge occupied")
    except (ValueError, KeyError, TypeError, AttributeError):
        await req.reject(terminate=True)
        return
    _reserved = True
    await req.accept(name="Voice-Bot")


async def bridge(ctx):
    install_private_logging()
    identity = Identity.from_job(ctx.job)
    metadata = json.loads(ctx.job.metadata)
    carrier = trace_headers({"traceparent": metadata.get("traceparent", "")})
    parent = TraceContextTextMapPropagator().extract(carrier)
    with trace.get_tracer("macro.voice").start_as_current_span(
            "voice.registrar", context=parent, record_exception=False,
            set_status_on_exception=False) as span:
        span.set_attribute("voice.generation", identity.generation)
        await run_bridge(ctx, identity)


async def run_bridge(ctx, identity):
    settings = ctx.proc.userdata["voice_handoff"]
    client = BridgeClient(settings["socket"], await read_auth(settings["auth_fd"]), identity)
    revoked = asyncio.Event()

    async def revoke():
        revoked.set()
        try:
            await client.request("revoke")
        except Exception:
            # Link loss independently expires the executor's monotonic lease.
            pass

    ctx.add_shutdown_callback(revoke)
    try:
        state = await client.request("job")
        while state == "running" and not revoked.is_set():
            try:
                await asyncio.wait_for(revoked.wait(), 0.25)
            except TimeoutError:
                pass
            if not revoked.is_set():
                state = await client.request("lease")
        # A terminal/revoking receipt is final. Never re-submit job or reconnect.
    finally:
        await revoke()
        await client.aclose()
        ctx.shutdown(reason="voice handoff stopped")


def build_server(*, setup_fnc):
    """K8s supplies public setup_fnc populating JobProcess.userdata voice_handoff.

    No setup hook is guessed from an inherited numeric FD in an SDK child.
    """
    reject_executor_credentials()
    server = AgentServer(num_idle_processes=0, port=0,
                         load_fnc=lambda _: 1.0 if _reserved else 0.0,
                         max_retry=1, setup_fnc=setup_fnc,
                         job_executor_type=JobExecutorType.PROCESS)
    server.rtc_session(agent_name="macro-voice", on_request=on_request)(bridge)
    return server


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--socket", required=True)
    parser.add_argument("--auth-fd", type=int, required=True)
    args, cli_args = parser.parse_known_args()
    if cli_args != ["start"]:
        raise SystemExit("backend registrar requires explicit start mode")
    reject_executor_credentials()
    if not all(os.environ.get(name) for name in ("LIVEKIT_API_KEY", "LIVEKIT_API_SECRET", "LIVEKIT_URL")):
        raise SystemExit("backend registration configuration unavailable")
    # DupFd is the public multiprocessing transfer, not assumed FD inheritance.
    import stat
    if args.auth_fd < 3 or not stat.S_ISFIFO(os.fstat(args.auth_fd).st_mode):
        raise SystemExit("bridge authentication pipe required")
    setup = BridgeSetup(socket_path(args.socket), DupFd(args.auth_fd))
    os.close(args.auth_fd)
    sys.argv = [sys.argv[0], *cli_args]
    cli.run_app(build_server(setup_fnc=setup))


if __name__ == "__main__":
    main()
