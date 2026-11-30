"""Independently launched one-shot keyless executor; no registering AgentServer."""
import argparse
import asyncio
import hmac
import json
import os
import signal
from dataclasses import replace
from types import SimpleNamespace

from handoff import reject_signing_environment

reject_signing_environment()

from aiohttp import web
from opentelemetry import trace
from opentelemetry.trace.propagation.tracecontext import TraceContextTextMapPropagator

from handoff import (Identity, LEASE_SECONDS, MAX_BODY, REQUEST_SECONDS,
                     read_auth, socket_path, trace_headers)


class ExecutionContext:
    isolated_executor = True

    def __init__(self, identity):
        self.job = SimpleNamespace(metadata=json.dumps({"callId": identity.callId,
                                                       "generation": identity.generation}),
                                   dispatch_id=identity.dispatchId,
                                   room=SimpleNamespace(name=identity.roomName))
        self.bridge_lost = asyncio.Event()
        self.cleanup_confirmed = False
        self.callbacks = []
        self.revoke_callbacks = []

    def add_shutdown_callback(self, callback):
        self.callbacks.append(callback)

    def add_revoke_callback(self, callback):
        self.revoke_callbacks.append(callback)

    def revoke(self):
        for callback in self.revoke_callbacks:
            callback()
        self.bridge_lost.set()

    def shutdown(self, **kwargs):
        self.bridge_lost.set()


class Executor:
    def __init__(self, auth, run, binding=None, owner_token=None, config=None):
        reject_signing_environment()
        self.auth = auth
        self.run = run
        self.binding = binding
        self.owner_token = owner_token
        self.config = config
        self.identity = None
        self.context = None
        self.state = None
        self.sequence = 0
        self.deadline = 0.0
        self.changed = asyncio.Event()
        self.execution = None
        self.watchdog = None
        self.terminal = asyncio.Event()

    def revoke(self):
        if self.state == "running":
            self.state = "revoking"
            self.context.revoke()
            self.changed.set()

    async def execute(self, parent):
        try:
            with trace.get_tracer("macro.voice").start_as_current_span(
                    "voice.executor", context=parent, record_exception=False,
                    set_status_on_exception=False) as span:
                span.set_attribute("voice.generation", self.identity.generation)
                await self.run(self.context)
        except BaseException:
            # Diagnostics must not serialize provider errors, headers or tokens.
            pass
        finally:
            self.owner_token = None
            self.context.owner_token = None
            self.state = "stopped" if self.context.cleanup_confirmed else "unsafe"
            self.terminal.set()
            self.changed.set()
            print("voice executor terminal " + self.state, flush=True)

    async def watch(self):
        while self.state == "running":
            self.changed.clear()
            remaining = self.deadline - asyncio.get_running_loop().time()
            if remaining <= 0:
                self.revoke()
                return
            try:
                await asyncio.wait_for(self.changed.wait(), remaining)
            except TimeoutError:
                self.revoke()

    async def handle(self, request):
        # Authenticate before even reading/parsing the job. No access log exists.
        if not hmac.compare_digest(request.headers.get("Authorization", "").encode(),
                                   ("Bearer " + self.auth).encode()):
            raise web.HTTPUnauthorized()
        try:
            async with asyncio.timeout(REQUEST_SECONDS):
                raw = await request.read()
            identity = Identity.parse(json.loads(raw))
            if self.binding is not None and identity != self.binding.identity:
                raise ValueError("bound owner job mismatch")
            sequence_text = request.headers.get("X-Voice-Sequence", "")
            if not sequence_text.isdecimal() or len(sequence_text) > 10:
                raise ValueError
            sequence = int(sequence_text)
            if sequence < 1:
                raise ValueError
        except (ValueError, KeyError, TypeError, TimeoutError):
            raise web.HTTPBadRequest() from None
        operation = request.match_info["operation"]
        if self.state == "running" and asyncio.get_running_loop().time() >= self.deadline:
            self.revoke()
        if self.identity is None:
            if operation != "job" or sequence != 1:
                raise web.HTTPConflict()
            # No await between reservation and launch: concurrent jobs cannot win.
            self.identity = identity
            self.context = ExecutionContext(identity)
            self.context.voice_config = self.config
            self.context.owner_token, self.owner_token = self.owner_token, None
            self.state = "running"
            self.deadline = asyncio.get_running_loop().time() + LEASE_SECONDS
            self.sequence = sequence
            parent = TraceContextTextMapPropagator().extract(trace_headers(request.headers))
            self.execution = asyncio.create_task(self.execute(parent))
            self.watchdog = asyncio.create_task(self.watch())
        elif identity != self.identity:
            raise web.HTTPConflict()
        elif operation == "job":
            # Replayed start never renews a lease or starts another provider.
            if sequence != 1:
                raise web.HTTPConflict()
        elif operation in ("lease", "revoke"):
            if sequence <= self.sequence:
                raise web.HTTPConflict()
            self.sequence = sequence
            if operation == "revoke":
                self.revoke()
            elif self.state == "running":
                # Expired leases can never be revived by a delayed heartbeat.
                now = asyncio.get_running_loop().time()
                if now >= self.deadline:
                    self.revoke()
                else:
                    self.deadline = now + LEASE_SECONDS
                    self.changed.set()
        else:
            raise web.HTTPNotFound()
        return web.json_response({"identity": self.identity.body(), "sequence": sequence,
                                  "state": self.state}, headers={"Cache-Control": "no-store"})

    def application(self):
        app = web.Application(client_max_size=MAX_BODY)
        app.router.add_post("/{operation:job|lease|revoke}", self.handle)
        return app

    async def close(self):
        self.owner_token = None
        self.revoke()
        if self.execution:
            try:
                await asyncio.wait_for(asyncio.shield(self.execution), 3)
            except TimeoutError:
                self.state = "unsafe"
                self.terminal.set()
        if self.watchdog:
            await self.watchdog
        return self.state != "unsafe"


def close_unlisted_fds(allowed):
    # Linux runtime: never retain a launcher secret or SDK IPC by accident.
    for name in os.listdir("/proc/self/fd"):
        fd = int(name)
        if fd >= 3 and fd not in allowed:
            try:
                os.close(fd)
            except OSError:
                pass


async def serve(path, auth_fd, binding, owner_token):
    reject_signing_environment()
    from config import Config
    from worker import entrypoint
    config = replace(Config.from_env(), owner_binding=binding)
    if config.vcd_owner_fd != -1:
        raise ValueError("owner pipe comes only from the bound sender")
    executor = Executor(await read_auth(auth_fd), entrypoint, binding, owner_token, config)
    owner_token = None
    runner = web.AppRunner(executor.application(), access_log=None, shutdown_timeout=REQUEST_SECONDS,
                           keepalive_timeout=REQUEST_SECONDS)
    await runner.setup()
    # Existing sockets are never unlinked: stale slots require operator cleanup.
    path = socket_path(path)
    if os.path.lexists(path):
        raise ValueError("handoff socket already exists")
    old_mask = os.umask(0o077)
    try:
        await web.UnixSite(runner, path).start()
    finally:
        os.umask(old_mask)
    print("voice executor ready", flush=True)
    stopped = asyncio.Event()
    loop = asyncio.get_running_loop()
    for sig in (signal.SIGTERM, signal.SIGINT):
        loop.add_signal_handler(sig, stopped.set)
    try:
        # Retain terminal receipts until supervisor termination, without reuse.
        await stopped.wait()
    finally:
        safe = await executor.close()
        await runner.cleanup()
        if not safe:
            os._exit(1)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--socket", required=True)
    parser.add_argument("--auth-fd", type=int, required=True)
    parser.add_argument("--owner-binding", required=True)
    parser.add_argument("--owner-socket", required=True)
    parser.add_argument("--owner-sender-pid", required=True, type=int)
    parser.add_argument("--owner-sender-uid", required=True, type=int)
    args = parser.parse_args()
    try:
        reject_signing_environment()
        close_unlisted_fds({args.auth_fd})
        from owner_session import OwnerBinding, receive_owner_pipe
        binding = OwnerBinding.load(args.owner_binding)
        async def start():
            await serve(args.socket, args.auth_fd, binding,
                        await receive_owner_pipe(args.owner_socket, args.owner_sender_pid,
                                                 args.owner_sender_uid, binding,
                                                 forbidden_fds=(args.auth_fd,)))
        asyncio.run(start())
    except (Exception, KeyboardInterrupt):
        raise SystemExit("voice executor stopped") from None


if __name__ == "__main__":
    main()
