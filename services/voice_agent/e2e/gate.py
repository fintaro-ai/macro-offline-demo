"""Local SFU + actual Agents SDK/plugin + deterministic realtime websocket peer.

Only scalar receipts persist. Synthetic PCM exists only in memory. No provider route.
"""
import asyncio
import base64
import contextlib
import hashlib
from datetime import datetime, timezone, timedelta
import json
import ipaddress
import math
import os
import re
from pathlib import Path
import secrets
import signal
import socket
import subprocess
import sys
import time
import uuid

import aiohttp
from aiohttp import web
import numpy as np
from livekit import api, rtc

ROOT = Path(__file__).resolve().parents[1]
IMAGE = "livekit/livekit-server@sha256:25cd902de7cacbd5f1f779f6a6ac1eae20ba8f56b0935934ce6b0ab80d1e3d20"


def port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def tone(frequency, samples=480, phase=0):
    return (np.sin(2 * np.pi * frequency * (np.arange(samples) + phase) / 24000) * 10000).astype(np.int16)


def power(samples, frequency):
    if not len(samples):
        return 0.0
    t = np.arange(len(samples)) / 24000
    return float(abs(np.mean(samples * np.exp(-2j * np.pi * frequency * t))))


async def wait_playout_clear(humans, seconds=2):
    async with asyncio.timeout(seconds):
        while time.monotonic() - max(human.last_bot_active for human in humans) < 0.3:
            humans[0].audio_changed.clear()
            try:
                await asyncio.wait_for(humans[0].audio_changed.wait(), 0.3)
            except asyncio.TimeoutError:
                pass


class Mock:
    def __init__(self):
        self.powers = {440: 0.0, 660: 0.0, 880: 0.0, 1100: 0.0, 1760: 0.0, 1980: 0.0, 1320: 0.0}
        self.received = 0
        self.connections = 0
        self.closed = 0
        self.closed_changed = asyncio.Event()
        self.cancelled = asyncio.Event()
        self.input_changed = asyncio.Event()
        self.replied = asyncio.Event()
        self.response_warmed = asyncio.Event()
        self.warmed_response = None
        self.sockets = set()
        self.response = None
        self.active_response = None
        self.response_started_at = None
        self.response_natural_end = None
        self.cancelled_response = None
        self.cancelled_at = None
        self.second_input_at = None
        self.simultaneous = False
        self.events = {}

    async def ws(self, request):
        socket = web.WebSocketResponse()
        await socket.prepare(request)
        self.sockets.add(socket)
        self.connections += 1
        active = None
        speech = False
        silent = 0
        item = None
        await socket.send_json({"type": "session.created", "session": {"id": "local", "type": "realtime"}})

        async def respond():
            rid = f"response-{uuid.uuid4()}"
            iid = f"item-{uuid.uuid4()}"
            message = {"id": iid, "type": "message", "role": "assistant", "status": "in_progress", "content": []}
            response = {"id": rid, "object": "realtime.response", "status": "in_progress", "output": []}
            await socket.send_json({"type": "response.created", "response": response})
            await socket.send_json({"type": "response.output_item.added", "response_id": rid, "output_index": 0, "item": message})
            await socket.send_json({"type": "response.content_part.added", "response_id": rid, "item_id": iid, "output_index": 0, "content_index": 0, "part": {"type": "audio", "transcript": ""}})
            self.active_response = rid
            self.response_warmed.clear()
            self.warmed_response = None
            self.response_started_at = time.monotonic()
            self.response_natural_end = self.response_started_at + 20
            self.replied.set()
            try:
                # Natural completion is far outside the independent playout bound.
                for index in range(1000):
                    if index == 200:
                        self.warmed_response = rid
                        self.response_warmed.set()
                    await socket.send_json({"type": "response.output_audio.delta", "response_id": rid, "item_id": iid, "output_index": 0, "content_index": 0, "delta": base64.b64encode(tone(1320, phase=index*480).tobytes()).decode()})
                    await asyncio.sleep(0.02)
            except asyncio.CancelledError:
                response["status"] = "cancelled"
                raise
            finally:
                if self.active_response == rid:
                    self.active_response = None
                message["status"] = "completed"
                await socket.send_json({"type": "response.output_item.done", "response_id": rid, "output_index": 0, "item": message})
                if response["status"] != "cancelled":
                    response["status"] = "completed"
                response["output"] = [message]
                await socket.send_json({"type": "response.done", "response": response})

        try:
            async for message in socket:
                if message.type != aiohttp.WSMsgType.TEXT:
                    continue
                event = json.loads(message.data)
                kind = event["type"]
                self.events[kind] = self.events.get(kind, 0) + 1
                if kind == "session.update":
                    await socket.send_json({"type": "session.updated", "session": event["session"]})
                elif kind == "conversation.item.create":
                    await socket.send_json({"type": "conversation.item.added", "previous_item_id": event.get("previous_item_id"), "item": event["item"]})
                elif kind == "input_audio_buffer.append":
                    values = np.frombuffer(base64.b64decode(event["audio"]), dtype=np.int16).astype(float)
                    self.received += len(values)
                    for frequency in self.powers:
                        self.powers[frequency] = max(self.powers[frequency], power(values, frequency))
                    if power(values,440)>1000 and power(values,660)>1000:
                        self.simultaneous=True
                    if power(values,660)>1000 and self.second_input_at is None:
                        self.second_input_at=time.monotonic()
                    self.input_changed.set()
                    rms = math.sqrt(float(np.mean(values * values)))
                    if rms > 800:
                        silent = 0
                        if not speech:
                            speech = True
                            item = f"human-{uuid.uuid4()}"
                            await socket.send_json({"type": "input_audio_buffer.speech_started", "audio_start_ms": 0, "item_id": item})
                    elif speech:
                        silent += len(values)
                        if silent >= 4800:
                            speech = False
                            await socket.send_json({"type": "input_audio_buffer.speech_stopped", "audio_end_ms": 300, "item_id": item})
                            if not active or active.done():
                                active = asyncio.create_task(respond())
                elif kind == "response.cancel":
                    if (active and not active.done() and self.active_response is not None
                            and event.get("response_id", self.active_response) == self.active_response):
                        self.cancelled_response = self.active_response
                        self.cancelled_at = time.monotonic()
                        self.cancelled.set()
                        active.cancel()
                        await asyncio.gather(active, return_exceptions=True)
                elif kind == "conversation.item.truncate":
                    await socket.send_json({"type": "conversation.item.truncated", "item_id": event["item_id"], "content_index": 0, "audio_end_ms": event["audio_end_ms"]})
        finally:
            if active:
                active.cancel()
                await asyncio.gather(active, return_exceptions=True)
            self.closed += 1
            self.sockets.discard(socket)
            self.closed_changed.set()
        return socket

    async def wait_closed(self):
        async with asyncio.timeout(3):
            while self.sockets:
                self.closed_changed.clear()
                await self.closed_changed.wait()

    async def wait_input(self, frequency, threshold=1000):
        async with asyncio.timeout(12):
            while self.powers[frequency] < threshold:
                self.input_changed.clear()
                await self.input_changed.wait()


class Controller:
    def __init__(self, room, generation):
        self.room = room
        self.generation = generation
        self.worker = None
        self.dispatch = None
        self.acknowledged_version = None
        self.acknowledged = asyncio.Event()
        self.duplicate_denied = asyncio.Event()
        self.desired = "running"
        self.muted = False
        self.version = 1
        self.humans = ["human-a", "human-b"]
        self.observed = "connecting"
        self.changed = asyncio.Event()
        self.released = asyncio.Event()
        self.denied_claim = asyncio.Event()
        self.claims = 0
        self.operations = {}
        self.expiry = datetime.now(timezone.utc)+timedelta(seconds=600)
        self.claim_entered = asyncio.Event()
        self.claim_unblock = asyncio.Event()
        self.claim_unblock.set()

    async def handle(self, request):
        if request.headers.get("Authorization") != "Bearer local-synthetic":
            return web.Response(status=401)
        body = await request.json()
        op = request.match_info["operation"]
        self.operations[op] = self.operations.get(op,0)+1
        if op == "claim":
            self.claim_entered.set()
            await self.claim_unblock.wait()
        if body["generation"] != self.generation or (self.desired == "removed" and op == "claim"):
            self.denied_claim.set()
            return web.Response(status=409)
        if op == "claim":
            if self.worker and (self.worker != body["workerId"] or self.dispatch != body["dispatchId"]):
                self.duplicate_denied.set()
                return web.Response(status=409)
            self.worker = body["workerId"]
            self.dispatch = body["dispatchId"]
            self.claims += 1
        elif body["workerId"] != self.worker or body["dispatchId"] != self.dispatch:
            return web.Response(status=409)
        if body.get("controlVersion") == self.version:
            self.acknowledged_version = self.version
            self.acknowledged.set()
        self.observed = body["observedStatus"]
        self.changed.set()
        if op == "release":
            self.released.set()
        remaining=max(0, (self.expiry-datetime.now(timezone.utc)).total_seconds())
        return web.json_response({"generation": self.generation, "controlVersion": self.version,
            "desiredStatus": self.desired, "muted": self.muted, "botIdentity": f"bot|{self.generation}",
            "roomName": self.room, "expiresAt": self.expiry.isoformat(),
            "expiresInSeconds": remaining,
            "leaseSeconds": min(10, remaining), "humanIdentities": self.humans})

    async def wait_acknowledged(self):
        async with asyncio.timeout(15):
            while self.acknowledged_version != self.version:
                self.acknowledged.clear()
                await self.acknowledged.wait()

    async def wait_state(self, observed):
        async with asyncio.timeout(15):
            while self.observed != observed:
                self.changed.clear()
                await self.changed.wait()


class Human:
    def __init__(self, identity, url, token):
        self.identity = identity
        self.url = url
        self.token = token
        self.room = rtc.Room()
        self.source = rtc.AudioSource(24000, 1, queue_size_ms=100)
        self.samples = []
        self.bot_samples = []
        self.bot_track_samples = {}
        self.last_bot_active = 0
        self.audio_changed = asyncio.Event()
        self.tracks_changed = asyncio.Event()
        self.tasks = set()
        self.stop = asyncio.Event()
        self.frequency = 0
        self.kind = rtc.TrackSource.SOURCE_MICROPHONE
        self.publication = None

        @self.room.on("track_unpublished")
        def unpublished(publication, participant):
            self.tracks_changed.set()

        @self.room.on("track_subscribed")
        def subscribed(track, publication, participant):
            if track.kind != rtc.TrackKind.KIND_AUDIO:
                return
            async def capture():
                stream = rtc.AudioStream(track, sample_rate=24000, num_channels=1)
                try:
                    async for event in stream:
                        values = np.frombuffer(event.frame.data, dtype=np.int16).copy()
                        if participant.identity.startswith("bot|"):
                            self.bot_samples.append(values)
                            self.bot_track_samples.setdefault(publication.sid, []).append(values)
                            if np.sqrt(np.mean(values.astype(float)**2)) > 300:
                                self.last_bot_active = time.monotonic()
                        elif participant.identity.startswith("human-"):
                            self.samples.append(values)
                        self.audio_changed.set()
                finally:
                    await stream.aclose()
            task = asyncio.create_task(capture())
            self.tasks.add(task)
            task.add_done_callback(self.tasks.discard)

    async def connect(self, source=None):
        if source is not None:
            self.kind = source
        await self.room.connect(self.url, self.token)
        track = rtc.LocalAudioTrack.create_audio_track("synthetic", self.source)
        self.publication = await self.room.local_participant.publish_track(track, rtc.TrackPublishOptions(source=self.kind))
        self.publisher = asyncio.create_task(self.publish())

    async def publish(self):
        index = 0
        while not self.stop.is_set():
            values = np.zeros(480, dtype=np.int16)
            if self.frequency:
                values = tone(self.frequency, phase=index*480)
            await self.source.capture_frame(rtc.AudioFrame(values.tobytes(), 24000, 1, 480))
            index += 1

    def output_power(self):
        # Each RTC track has its own clock. Concatenating concurrent tracks
        # changes the signal timebase and can hide a real audible response.
        return max((power(np.concatenate(samples[-20:]).astype(float), 1320)
                    for samples in self.bot_track_samples.values() if samples), default=0)

    async def wait_output(self):
        async with asyncio.timeout(15):
            while self.output_power() < 1000:
                self.audio_changed.clear()
                await self.audio_changed.wait()

    async def wait_output_unpublished(self):
        async with asyncio.timeout(2.5):
            while any(publication.kind == rtc.TrackKind.KIND_AUDIO
                      for participant in self.room.remote_participants.values()
                      if participant.identity.startswith("bot|")
                      for publication in participant.track_publications.values()):
                self.tracks_changed.clear()
                await self.tracks_changed.wait()

    async def close(self):
        self.stop.set()
        self.publisher.cancel()
        await asyncio.gather(self.publisher, return_exceptions=True)
        await self.room.disconnect()
        for task in list(self.tasks):
            task.cancel()
        await asyncio.gather(*self.tasks, return_exceptions=True)
        await self.source.aclose()


async def main():
    import logging
    logging.getLogger().setLevel(logging.CRITICAL)
    source_hashes = {str(path.relative_to(ROOT)):hashlib.sha256(path.read_bytes()).hexdigest() for path in sorted(ROOT.rglob("*.py")) if ".venv" not in path.parts}
    uid = uuid.uuid4().hex[:10]
    name = f"macro-voice-gate-{uid}"
    wsport, tcpport, udpport, mockport = port(), port(), port(), port()
    key, secret = f"test{uid}", secrets.token_hex(32)
    url = f"ws://127.0.0.1:{wsport}"
    room = f"synthetic-{uid}"
    generation = str(uuid.uuid4())
    call_id = str(uuid.uuid4())
    mock = Mock()
    control = Controller(room, generation)
    app = web.Application()
    app.router.add_get("/v1/realtime", mock.ws)
    app.router.add_post("/call/record/{call}/voice/worker/{operation}", control.handle)
    runner = web.AppRunner(app, access_log=None)
    await runner.setup()
    await web.TCPSite(runner, "127.0.0.1", mockport).start()
    config = f"port: {wsport}\nbind_addresses: [0.0.0.0]\nrtc:\n  tcp_port: {tcpport}\n  udp_port: {udpport}\n  use_external_ip: false\nkeys:\n  {key}: {secret}\nlogging:\n  level: error\n"
    created = False
    network_created = False
    worker = None
    humans = []
    client = api.LiveKitAPI(url, key, secret)
    receipt = {"scope": "synthetic RTC transport only", "sfuImage": IMAGE,
               "sdk": "1.8.11", "rtc": "1.2.0", "checks": {}, "phase": "startup"}

    def token(identity, kind=None):
        tok = api.AccessToken(key, secret).with_identity(identity).with_grants(api.VideoGrants(room_join=True,room=room))
        if kind:
            tok = tok.with_kind(kind)
        return tok.to_jwt()

    try:
        subprocess.run(["docker", "network", "create", "--internal", name], check=True, stdout=subprocess.DEVNULL)
        network_created = True
        subnet=subprocess.check_output(["docker","network","inspect","--format",'{{(index .IPAM.Config 0).Subnet}}',name],text=True).strip()
        bridge=str(ipaddress.ip_network(subnet)[2])
        config=config.replace("rtc:\n",f"rtc:\n  node_ip: {bridge}\n")
        subprocess.run(["docker", "run", "--rm", "-d", "--name", name, "--network", name, "--ip", bridge, IMAGE, "--config-body", config], check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        created = True
        bridge = subprocess.check_output(["docker","inspect","--format",'{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}',name],text=True).strip()
        url = f"ws://{bridge}:{wsport}"
        await client.aclose()
        client = api.LiveKitAPI(url,key,secret)
        async with asyncio.timeout(10):
            while True:
                try:
                    await client.room.create_room(api.CreateRoomRequest(name=room))
                    break
                except Exception:
                    await asyncio.sleep(0.1)
        env = {k:v for k,v in os.environ.items() if not any(word in k for word in ("OPENAI", "LIVEKIT", "OTEL", "VOICE_", "DOPPLER"))}
        env.update({"LIVEKIT_URL": url, "LIVEKIT_API_KEY":key,"LIVEKIT_API_SECRET":secret,
            "VOICE_LOCAL_TEST_ONLY":"1","VOICE_NEWAPI_BASE_URL":f"http://127.0.0.1:{mockport}/v1",
            "VOICE_NEWAPI_KEY":"local-synthetic","VOICE_NEWAPI_MODEL":"local-synthetic",
            "VOICE_CONTROL_URL":f"http://127.0.0.1:{mockport}","VOICE_CONTROL_SECRET":"local-synthetic",
            "VOICE_MAX_SECONDS":"600"})
        worker = await asyncio.create_subprocess_exec(sys.executable, str(ROOT / "worker.py"), "start", "--log-level", "info", env=env,stdout=asyncio.subprocess.PIPE,stderr=asyncio.subprocess.STDOUT)
        worker_output = asyncio.create_task(worker.stdout.read())
        a = Human("human-a",url,token("human-a"))
        await a.connect()
        humans.append(a)
        # Wait for registration without exposing SDK logs or credentials.
        async with asyncio.timeout(40):
            while True:
                dispatch = await client.agent_dispatch.create_dispatch(api.CreateAgentDispatchRequest(agent_name="macro-voice",room=room,metadata=json.dumps({"callId":call_id,"generation":generation})))
                try:
                    await asyncio.wait_for(control.changed.wait(), 8)
                    break
                except asyncio.TimeoutError:
                    if worker.returncode is not None:
                        data = (await worker_output).decode(errors="replace")
                        # Diagnostics are event categories only, never raw SDK output.
                        receipt["workerExited"] = worker.returncode
                        receipt["diagnosticCategories"] = {word:word in data for word in ("Traceback", "TypeError", "AttributeError", "ValueError", "RuntimeError", "ConnectionError")}
                        raise RuntimeError("worker exited")
        await control.wait_state("listening")
        b = Human("human-b",url,token("human-b"))
        await b.connect()
        humans.append(b)
        receipt["phase"] = "initialReply"
        # Warm the second RTP/decoder path before the measured turn. Keep speech
        # continuous across the handoff so this creates no earlier response.
        b.frequency=660
        await mock.wait_input(660)
        a.frequency=440
        await mock.wait_input(440)
        receipt["checks"]["firstMicrophone"] = True
        b.frequency=0
        a.frequency=0
        await a.wait_output()
        await b.wait_output()
        receipt["checks"]["replyAudibleBoth"] = True
        # The pinned SDK intentionally suppresses input for its initial 3s AEC
        # warmup after first output. Measure an ongoing response after that gate.
        await asyncio.wait_for(mock.response_warmed.wait(),8)
        assert mock.warmed_response == mock.active_response
        assert time.monotonic() - min(a.last_bot_active, b.last_bot_active) < 0.3
        receipt["initialSdkAecWarmupExcluded"] = True
        active_response = mock.active_response
        natural_end = mock.response_natural_end
        assert active_response is not None and natural_end - time.monotonic() > 10
        mock.cancelled.clear()
        mock.cancelled_response = None
        mock.cancelled_at = None
        mock.second_input_at = None
        mock.powers[660] = 0
        started=time.monotonic()
        b.frequency=660
        await mock.wait_input(660)
        await asyncio.wait_for(mock.cancelled.wait(),2)
        assert mock.cancelled_response == active_response
        receipt["bargeInCancelMs"] = round((mock.cancelled_at-started)*1000)
        await wait_playout_clear([a, b])
        cleared_at = time.monotonic()
        receipt["bargeInPlayoutClearMs"] = round((cleared_at-started)*1000)
        receipt["decodedSecondInputToPlayoutClearMs"] = round((cleared_at-mock.second_input_at)*1000)
        receipt["bargeInNaturalEndRemainingMs"] = round((natural_end-cleared_at)*1000)
        receipt["checks"]["bargeInBounded"] = (
            receipt["bargeInPlayoutClearMs"] < 2000 and natural_end-cleared_at > 5
            and mock.cancelled_response == active_response)
        receipt["checks"]["secondMicrophonePreconnected"] = True
        owner = (control.generation, control.worker, control.dispatch)
        before_connections = mock.connections
        control.duplicate_denied.clear()
        await client.agent_dispatch.create_dispatch(api.CreateAgentDispatchRequest(
            agent_name="macro-voice", room=room,
            metadata=json.dumps({"callId":call_id,"generation":generation})))
        await asyncio.wait_for(control.duplicate_denied.wait(),12)
        assert owner == (control.generation, control.worker, control.dispatch)
        assert mock.connections == before_connections
        receipt["checks"]["duplicateDispatchFenced"] = True
        async def audible_reply(speaker, frequency, operation):
            # A fresh decoded turn, response id and both real subscribers form the
            # barrier; historical samples can never establish current audibility.
            mock.replied.clear()
            mock.powers[frequency] = 0
            a.bot_samples.clear()
            b.bot_samples.clear()
            a.bot_track_samples.clear()
            b.bot_track_samples.clear()
            receipt["phase"] = f"{operation}AwaitDecodedInput"
            speaker.frequency = frequency
            await mock.wait_input(frequency)
            speaker.frequency = 0
            receipt["phase"] = f"{operation}AwaitResponse"
            await asyncio.wait_for(mock.replied.wait(), 8)
            receipt["phase"] = f"{operation}AwaitSubscriberA"
            await a.wait_output()
            receipt["phase"] = f"{operation}AwaitSubscriberB"
            await b.wait_output()
            assert mock.active_response is not None
            assert time.monotonic() - min(a.last_bot_active, b.last_bot_active) < 0.3
            assert mock.response_natural_end - time.monotonic() > 10
            return mock.active_response, mock.response_natural_end

        async def close_audible_control(operation):
            response_id, natural_end = await audible_reply(b, 660, operation)
            receipt["phase"] = f"{operation}DuringAudibleReply"
            started = time.monotonic()
            if operation == "pause":
                control.desired = "paused"
            else:
                control.muted = True
            control.version += 1
            async with asyncio.timeout(2.5):
                await control.wait_state("paused")
                await mock.wait_closed()
                await asyncio.gather(a.wait_output_unpublished(), b.wait_output_unpublished())
                await wait_playout_clear([a, b])
            ended = time.monotonic()
            receipt[f"{operation}AudiblePlayoutClearMs"] = round((ended-started)*1000)
            receipt[f"{operation}NaturalEndRemainingMs"] = round((natural_end-ended)*1000)
            receipt["checks"][f"{operation}ClosedProvider"] = not mock.sockets
            receipt["checks"][f"{operation}UnpublishedOutput"] = all(
                not any(publication.kind == rtc.TrackKind.KIND_AUDIO
                        for publication in participant.track_publications.values())
                for human in (a, b) for participant in human.room.remote_participants.values()
                if participant.identity == f"bot|{generation}")
            receipt["checks"][f"{operation}AudiblePlayoutBounded"] = (
                ended-started < 2.5 and natural_end-ended > 5
                and mock.active_response != response_id)

        await close_audible_control("pause")
        control.desired="running";control.version+=1
        await control.wait_state("listening")
        await close_audible_control("mute")
        control.muted=False;control.version+=1
        await control.wait_state("listening")
        receipt["phase"] = "excludedSources"
        # Exclusion sources publish frequencies distinct from both authorized humans.
        control.humans.extend(["bot-excluded","screen-excluded","egress-excluded","ingress-excluded"])
        control.version += 1
        await control.wait_acknowledged()
        receipt["checks"]["exclusionAllowlistAcknowledged"] = True
        excluded=Human("bot-excluded",url,token("bot-excluded","agent"))
        await excluded.connect();humans.append(excluded);excluded.frequency=880
        screenshare=Human("screen-excluded",url,token("screen-excluded"))
        await screenshare.connect(rtc.TrackSource.SOURCE_SCREENSHARE_AUDIO);humans.append(screenshare);screenshare.frequency=1100
        egress=Human("egress-excluded",url,token("egress-excluded","egress"))
        await egress.connect();humans.append(egress);egress.frequency=1760
        ingress=Human("ingress-excluded",url,token("ingress-excluded","ingress"))
        await ingress.connect();humans.append(ingress);ingress.frequency=1980
        mock.powers[440]=0
        a.frequency=440
        await mock.wait_input(440)
        receipt["checks"]["excludedSources"] = all(mock.powers[f]<300 for f in (880,1100,1760,1980,1320))
        a.frequency=0
        receipt["phase"] = "secondMicrophoneAfterResume"
        mock.powers[660] = 0
        b.frequency = 660
        await mock.wait_input(660)
        receipt["checks"]["secondMicrophoneAfterResume"] = True
        receipt["phase"] = "otherMicrophoneMuted"
        muted = asyncio.Event()
        def muted_track(participant, publication):
            if publication.sid == a.publication.sid:
                muted.set()
        excluded.room.on("track_muted", muted_track)
        try:
            a.publication.track.mute()
            await asyncio.wait_for(muted.wait(), 5)
        finally:
            excluded.room.off("track_muted", muted_track)
        mock.powers[660] = 0
        await mock.wait_input(660)
        receipt["checks"]["remainingHumanWhileOtherMuted"] = True
        receipt["phase"] = "otherMicrophoneUnpublished"
        unsubscribed = asyncio.Event()
        def unsubscribed_track(track, publication, participant):
            if publication.sid == a.publication.sid:
                unsubscribed.set()
        excluded.room.on("track_unsubscribed", unsubscribed_track)
        try:
            await a.room.local_participant.unpublish_track(a.publication.sid)
            await asyncio.wait_for(unsubscribed.wait(), 5)
        finally:
            excluded.room.off("track_unsubscribed", unsubscribed_track)
        mock.powers[660] = 0
        await mock.wait_input(660)
        receipt["checks"]["remainingHumanWhileOtherUnpublished"] = True
        receipt["phase"] = "firstHumanDeparture"
        receipt["decodedSamplesBeforeDeparture"] = mock.received
        before_connections=mock.connections
        await a.close();humans.remove(a)
        mock.powers[660]=0
        await mock.wait_input(660)
        receipt["checks"]["firstHumanDeparture"] = mock.connections==before_connections
        receipt["phase"] = "humanReconnect"
        b.frequency=0
        a=Human("human-a",url,token("human-a"));await a.connect();humans.append(a)
        mock.powers[440]=0;a.frequency=440
        await mock.wait_input(440)
        receipt["checks"]["humanReconnect"] = True
        receipt["phase"] = "microphoneReplacement"
        b.publisher.cancel();await asyncio.gather(b.publisher,return_exceptions=True)
        await b.room.local_participant.unpublish_track(b.publication.sid)
        await b.source.aclose()
        b.source=rtc.AudioSource(24000,1,queue_size_ms=100)
        track=rtc.LocalAudioTrack.create_audio_track("replacement",b.source)
        b.publication=await b.room.local_participant.publish_track(track,rtc.TrackPublishOptions(source=rtc.TrackSource.SOURCE_MICROPHONE))
        mock.powers[660]=0;b.frequency=660
        b.publisher=asyncio.create_task(b.publish())
        await mock.wait_input(660)
        receipt["checks"]["microphoneReplacement"] = True
        async with asyncio.timeout(12):
            while not mock.simultaneous:
                mock.input_changed.clear()
                await mock.input_changed.wait()
        receipt["checks"]["simultaneousMicrophones"] = mock.simultaneous
        receipt["phase"] = "connectedHumanRevocation"
        before_connections = mock.connections
        control.humans.remove("human-a")
        control.version += 1
        await control.wait_acknowledged()
        mock.powers[440] = 0
        mock.powers[660] = 0
        sample_barrier = mock.received + 24000
        async with asyncio.timeout(12):
            while mock.received < sample_barrier:
                mock.input_changed.clear()
                await mock.input_changed.wait()
        receipt["revokedHumanFrequencyPower"] = round(mock.powers[440], 2)
        receipt["remainingHumanFrequencyPower"] = round(mock.powers[660], 2)
        receipt["revocationProviderConnections"] = mock.connections - before_connections
        receipt["checks"]["connectedHumanRevoked"] = (
            a.room.connection_state == rtc.ConnectionState.CONN_CONNECTED
            and not a.publisher.done() and mock.powers[440] < 300 and mock.powers[660] > 1000)
        b.frequency=0
        a.frequency=0
        receipt["phase"] = "remove"
        control.desired="removed";control.version+=1
        await asyncio.wait_for(control.released.wait(),8)
        # API removal must preserve the human room. Only remove this bot participant.
        with contextlib.suppress(Exception):
            await client.room.remove_participant(api.RoomParticipantIdentity(room=room,identity=f"bot|{generation}"))
        before=len(b.samples)
        a.frequency=440
        human_power=0
        async with asyncio.timeout(12):
            while human_power<500:
                b.audio_changed.clear()
                await b.audio_changed.wait()
                if len(b.samples)>before:
                    values=np.concatenate(b.samples[max(before,len(b.samples)-30):]).astype(float)
                    human_power=power(values,440)
        receipt["humanAudioAfterRemovePower"]=round(human_power,2)
        receipt["checks"]["humanAudioAfterRemove"] = human_power>500
        receipt["checks"]["removeClosedProvider"] = not mock.sockets
        receipt["phase"] = "readd"
        # Re-add is a fresh generation. Departure of the last authorized human ends it.
        old_owner = (control.generation, control.worker, control.dispatch)
        generation=str(uuid.uuid4());control.generation=generation;control.worker=None
        control.desired="running";control.released.clear();control.observed="connecting"
        control.humans=["human-a","human-b"];control.version+=1
        await client.agent_dispatch.create_dispatch(api.CreateAgentDispatchRequest(agent_name="macro-voice",room=room,metadata=json.dumps({"callId":call_id,"generation":generation})))
        await control.wait_state("listening")
        current_owner = (control.generation, control.worker, control.dispatch)
        async with aiohttp.ClientSession(trust_env=False) as probe:
            async with probe.post(
                f"http://127.0.0.1:{mockport}/call/record/{call_id}/voice/worker/release",
                headers={"Authorization":"Bearer local-synthetic"},
                json={"generation":old_owner[0],"workerId":old_owner[1],
                      "dispatchId":old_owner[2],"observedStatus":"stopped"}) as response:
                assert response.status == 409
        assert current_owner == (control.generation, control.worker, control.dispatch)
        assert not control.released.is_set()
        receipt["checks"]["lateReleaseOwnership"] = True
        await a.close();humans.remove(a)
        await b.close();humans.remove(b)
        await asyncio.wait_for(control.released.wait(),8)
        await mock.wait_closed()
        receipt["checks"]["lastHumanDeparture"] = not mock.sockets
        receipt["phase"] = "delayedAdmission"
        # A late claim invalidated before admission cannot open another provider.
        before_connections=mock.connections
        generation=str(uuid.uuid4());control.generation=generation;control.worker=None
        control.desired="running";control.claim_entered.clear();control.claim_unblock.clear()
        await client.agent_dispatch.create_dispatch(api.CreateAgentDispatchRequest(agent_name="macro-voice",room=room,metadata=json.dumps({"callId":call_id,"generation":generation})))
        await asyncio.wait_for(control.claim_entered.wait(),12)
        control.denied_claim.clear()
        control.desired="removed";control.claim_unblock.set()
        await asyncio.wait_for(control.denied_claim.wait(),5)
        # Receipt of release follows the rejected claim's cleanup.
        control.released.clear()
        # A synchronization response is enough: no provider is opened before claim.
        receipt["checks"]["delayedAdmissionInvalidated"] = mock.connections==before_connections
        receipt["phase"] = "providerFailure"
        # Provider disconnect is terminal, with no fallback or retry connection.
        a=Human("human-a",url,token("human-a"));await a.connect();humans.append(a)
        generation=str(uuid.uuid4());control.generation=generation;control.worker=None
        control.desired="running";control.released.clear();control.observed="connecting"
        control.humans=["human-a"];control.version+=1
        await client.agent_dispatch.create_dispatch(api.CreateAgentDispatchRequest(agent_name="macro-voice",room=room,metadata=json.dumps({"callId":call_id,"generation":generation})))
        await control.wait_state("listening")
        # Listening status can precede the plugin websocket handshake; trigger real input.
        mock.powers[440]=0;a.frequency=440
        await mock.wait_input(440)
        before_connections=mock.connections
        for connection in list(mock.sockets):
            # Trigger an SDK handler error containing synthetic private event data.
            # Only the absence of this marker in output is persisted.
            await connection.send_json({"type":"response.output_audio.delta","item_id":"missing","delta":"VOICE_PRIVATE_SENTINEL","private":"VOICE_PRIVATE_SENTINEL"})
            await connection.close()
        await asyncio.wait_for(control.released.wait(),10)
        receipt["checks"]["providerFailureClosed"] = not mock.sockets and mock.connections==before_connections
        receipt["phase"] = "rtcDisconnect"
        # A real SFU participant eviction exercises the RTC-disconnect path.
        generation=str(uuid.uuid4());control.generation=generation;control.worker=None
        control.desired="running";control.released.clear();control.observed="connecting"
        await client.agent_dispatch.create_dispatch(api.CreateAgentDispatchRequest(agent_name="macro-voice",room=room,metadata=json.dumps({"callId":call_id,"generation":generation})))
        await control.wait_state("listening")
        mock.powers[440]=0;a.frequency=440
        await mock.wait_input(440)
        before_connections=mock.connections
        rtc_failed_identity=f"bot|{generation}"
        await client.room.remove_participant(api.RoomParticipantIdentity(room=room,identity=rtc_failed_identity))
        await asyncio.wait_for(control.released.wait(),10)
        await mock.wait_closed()
        roster=await client.room.list_participants(api.ListParticipantsRequest(room=room))
        receipt["checks"]["rtcDisconnectClosedProvider"] = not mock.sockets and mock.connections==before_connections
        receipt["checks"]["humanRoomAfterRtcDisconnect"] = any(p.identity=="human-a" for p in roster.participants)
        receipt["phase"] = "hardExpiry"
        # Hard expiry is independent of the SDK connection recycling feature.
        generation=str(uuid.uuid4());control.generation=generation;control.worker=None
        control.desired="running";control.released.clear();control.observed="connecting"
        control.expiry=datetime.now(timezone.utc)+timedelta(seconds=7)
        started=time.monotonic()
        await client.agent_dispatch.create_dispatch(api.CreateAgentDispatchRequest(agent_name="macro-voice",room=room,metadata=json.dumps({"callId":call_id,"generation":generation})))
        await control.wait_state("listening")
        await asyncio.wait_for(control.released.wait(),10)
        receipt["expiryStopMs"] = round((time.monotonic()-started)*1000)
        receipt["checks"]["hardExpiryClosed"] = not mock.sockets and receipt["expiryStopMs"]<8000
        roster=await client.room.list_participants(api.ListParticipantsRequest(room=room))
        receipt["checks"]["rtcDisconnectNoZombie"] = all(p.identity!=rtc_failed_identity for p in roster.participants)
        receipt["inputFrequencyPower"] = {str(k):round(v,2) for k,v in mock.powers.items()}
        receipt["mockConnections"] = mock.connections
        receipt["mockInputSamples"] = mock.received
        receipt["events"] = mock.events
        receipt["pass"] = all(receipt["checks"].values())
        if not receipt["pass"]:
            raise AssertionError("transport assertion failed")
        receipt["phase"] = "complete"
    except Exception as error:
        receipt["releaseBeforeTeardown"] = control.released.is_set()
        receipt["lastObservedBeforeTeardown"] = control.observed
        if "a" in locals() and "b" in locals():
            receipt["subscriberBotFrameCounts"] = [len(human.bot_samples) for human in (a, b)]
            receipt["subscriberBotFrequencyPower"] = [
                round(human.output_power(), 2) for human in (a, b)
            ]
            receipt["subscriberBotAudioSubscriptions"] = [
                sum(bool(publication.track) for participant in human.room.remote_participants.values()
                    if participant.identity.startswith("bot|")
                    for publication in participant.track_publications.values())
                for human in (a, b)
            ]
        if receipt.get("phase") in ("secondMicrophoneAfterResume", "firstHumanDeparture"):
            receipt["secondPublisherDone"] = b.publisher.done()
            receipt["secondRtcConnected"] = b.room.connection_state == rtc.ConnectionState.CONN_CONNECTED
            if b.publisher.done() and not b.publisher.cancelled() and b.publisher.exception() is not None:
                receipt["secondPublisherFailureCategory"] = type(b.publisher.exception()).__name__
            if "decodedSamplesBeforeDeparture" in receipt:
                receipt["decodedSamplesAfterDeparture"] = mock.received - receipt["decodedSamplesBeforeDeparture"]
            if excluded.samples:
                samples = np.concatenate(excluded.samples[-30:]).astype(float)
                receipt["otherSubscriberSecondMicrophonePower"] = round(power(samples, 660), 2)
        receipt["pass"] = False
        receipt["failureCategory"] = type(error).__name__
        raise
    finally:
        for human in humans:
            await human.close()
        if worker:
            worker.terminate()
            with contextlib.suppress(asyncio.TimeoutError):
                await asyncio.wait_for(worker.wait(),10)
            if worker.returncode is None:
                worker.kill();await worker.wait()
            # Inspect in memory only. Raw output can include SDK raw events.
            output = (await worker_output).decode(errors="replace")
            receipt["checks"]["providerLogPrivacy"] = "VOICE_PRIVATE_SENTINEL" not in output
            receipt["workerDiagnosticCategories"] = {word:word in output for word in ("Traceback", "TypeError", "AttributeError", "ValueError", "RuntimeError", "ConnectionError")}
            cleanup_labels = {"microphone_fence", "input_disable", "output_disable", "output_clear",
                              "late_input_disable", "late_output_disable", "late_output_clear",
                              "connector_close", "http_close", "interrupt", "session_close",
                              "model_close", "microphone_close", "closure_uncertain",
                              "provider_fence", "provider_session_close", "output_unpublish"}
            failures = set()
            for line in output.splitlines():
                if "voice cleanup incomplete: " in line:
                    suffix = line.split("voice cleanup incomplete: ", 1)[1]
                    failures.update(label for label in cleanup_labels
                                    if re.search(r"(?<![a-z_])" + label + r"(?![a-z_])", suffix))
            receipt["cleanupFailureStages"] = sorted(failures)
        await client.aclose()
        await runner.cleanup()
        if created:
            subprocess.run(["docker","stop",name],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        if network_created:
            subprocess.run(["docker","network","rm",name],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        receipt["inputFrequencyPower"] = {str(k):round(v,2) for k,v in mock.powers.items()}
        receipt["mockConnections"] = mock.connections
        receipt["mockInputSamples"] = mock.received
        receipt["controlOperations"] = control.operations
        receipt["controlClaims"] = control.claims
        receipt["lastObserved"] = control.observed
        receipt["pass"] = bool(receipt.get("pass")) and all(receipt["checks"].values())
        receipt["sourceSha256"] = source_hashes
        receipt["checks"]["sourceUnchanged"] = source_hashes == {str(path.relative_to(ROOT)):hashlib.sha256(path.read_bytes()).hexdigest() for path in sorted(ROOT.rglob("*.py")) if ".venv" not in path.parts}
        receipt["pass"] = receipt["pass"] and receipt["checks"]["sourceUnchanged"]
        receipt["command"] = "services/voice_agent/.venv/bin/python services/voice_agent/e2e/gate.py"
        receipt["timestampUtc"] = datetime.now(timezone.utc).isoformat()
        receipt["externalInference"] = False
        receipt["semanticAcceptance"] = False
        destination=ROOT/"e2e"/"receipts"
        destination.mkdir(exist_ok=True)
        path=destination/f"{uid}.json"
        path.write_text(json.dumps(receipt,indent=2)+"\n")
        print(path)
        print(json.dumps(receipt,indent=2))
        if not receipt["pass"]:
            raise AssertionError("transport receipt failed")


def run_gate():
    try:
        asyncio.run(main())
    except Exception as error:
        # CalledProcessError includes the complete Docker command, including its
        # ephemeral key. SDK exception payloads may include provider events.
        print(
            f"voice transport gate failed: {type(error).__name__}; "
            "inspect services/voice_agent/e2e/receipts/ for categorized metadata",
            file=sys.stderr,
        )
        raise SystemExit(1) from None


if __name__ == "__main__":
    run_gate()
