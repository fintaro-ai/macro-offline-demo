"""Stand-in for the two Macro endpoints the call stack talks to.

* `POST /webhook` receives LiveKit webhooks. Body and `Authorization` header
  are stored untouched so the real Rust adapter can validate them later.
* `POST /call/{room}/transcript` receives transcript segments from the agent.
  It enforces the same `x-macro-internal-call` shared secret as Macro (401
  otherwise) and appends each accepted segment to `segments.jsonl`.

Used by `run.sh` only; production uses document-storage-service.
"""

from __future__ import annotations

import hmac
import json
import os
import re
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

OUT = Path(sys.argv[1])
PORT = int(sys.argv[2])
SECRET = os.environ["INTERNAL_CALL_SECRET"]
LOCK = threading.Lock()
COUNTER = {"n": 0}
TRANSCRIPT_PATH = re.compile(r"^/call/([^/]+)/transcript$")


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):  # no request logging: bodies hold transcript text
        pass

    def _body(self) -> bytes:
        return self.rfile.read(int(self.headers.get("content-length") or 0))

    def do_POST(self):
        body = self._body()
        if self.path == "/webhook":
            with LOCK:
                COUNTER["n"] += 1
                n = COUNTER["n"]
            try:
                event = json.loads(body).get("event", "unknown")
            except ValueError:
                event = "invalid"
            (OUT / "webhooks").mkdir(parents=True, exist_ok=True)
            (OUT / "webhooks" / f"{n:03d}-{event}.json").write_bytes(body)
            (OUT / "webhooks" / f"{n:03d}-{event}.auth").write_text(
                self.headers.get("authorization", "")
            )
            return self._reply(200)
        match = TRANSCRIPT_PATH.match(self.path)
        if match:
            supplied = self.headers.get("x-macro-internal-call", "")
            if not hmac.compare_digest(supplied.encode(), SECRET.encode()):
                return self._reply(401)
            try:
                segment = json.loads(body)
            except ValueError:
                return self._reply(400)
            segment["_room"] = match.group(1)
            with LOCK, (OUT / "segments.jsonl").open("a") as f:
                f.write(json.dumps(segment, ensure_ascii=False) + "\n")
            return self._reply(200)
        self._reply(404)

    def _reply(self, status: int):
        self.send_response(status)
        self.send_header("content-length", "0")
        self.end_headers()


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
