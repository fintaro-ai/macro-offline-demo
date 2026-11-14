#!/usr/bin/env bash
# End-to-end check of the self-hosted call recording and transcription chain:
#
#   real LiveKit server + Egress  ->  S3-compatible store (versitygw, path-style)
#   real transcription agent      ->  self-hosted Whisper  ->  transcript segments
#
# The Macro side is driven by the real Rust adapters (crates/call/tests/live_stack.rs):
# room preparation, agent dispatch, recording start/stop, webhook validation and
# the recording URL Macro serves. Only the two HTTP endpoints of
# document-storage-service are replaced by stub_macro.py.
#
# Usage: e2e/run.sh [UTTERANCES]       (default 6; needs the eval data set, see README.md)
# Env:   DATA_DIR (default ~/.cache/macro-stt/data), OUT_DIR (default ./evidence),
#        PY (python with livekit-agents, boto3), WHISPER_IMAGE / AGENT_IMAGE (optional
#        container images; otherwise the agent runs from $PY).
# All containers use host networking on high ports and are removed on exit.
set -euo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
REPO=$(cd "$HERE/../../.." && pwd)
UTTERANCES=${1:-6}
DATA_DIR=${DATA_DIR:-$HOME/.cache/macro-stt/data}
OUT_DIR=${OUT_DIR:-$REPO/evidence}
PY=${PY:-$HOME/.cache/macro-stt/venv/bin/python}
WHISPER_IMAGE=${WHISPER_IMAGE:-macro-whisper:dev}
AGENT_IMAGE=${AGENT_IMAGE:-}
TAG=macro-stt-e2e
ROOM=$(python3 -c 'import uuid; print(uuid.uuid4())')

P_REDIS=56379 P_S3=57070 P_LK=57880 P_LKTCP=57881 P_EGRESS_HEALTH=58090 P_EGRESS_TPL=57981
P_WHISPER=58300 P_STUB=58100

# Throwaway keys for this run only; never written to the evidence directory.
LK_KEY=devkey
LK_SECRET=$(python3 -c 'import secrets; print(secrets.token_hex(24))')
INTERNAL_CALL_SECRET=$(python3 -c 'import secrets; print(secrets.token_hex(16))')
# LOCAL_AWS_URL must use host "localhost" or "localstack": macro_aws_config rewrites presigned URLs only for those.
# versitygw root user: the fixed test credentials Macro's local-AWS mode signs with
# (aws_credential_types::Credentials::for_tests); public, not secrets.
S3_KEY=ANOTREAL
S3_SECRET=notrealrnrELgWzOk3IfjzDKtFBhDby
BUCKET=macro-call-recordings

WORK=$(mktemp -d "${TMPDIR:-/var/tmp}/macro-stt-e2e.XXXXXX")
mkdir -p "$OUT_DIR"
PIDS=()
cleanup() {
  local status=$?
  if [[ $status -ne 0 ]]; then
    for name in redis s3 livekit egress whisper agent; do
      docker logs --tail 80 ${TAG}-$name >"$OUT_DIR/failure-$name.log" 2>&1 || true
    done
  fi
  for pid in "${PIDS[@]:-}"; do kill "$pid" 2>/dev/null || true; done
  docker rm -f ${TAG}-redis ${TAG}-s3 ${TAG}-livekit ${TAG}-egress ${TAG}-whisper ${TAG}-agent >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT

wait_for() { # url-or-"tcp:port" timeout
  local target=$1 tries=$2
  for _ in $(seq "$tries"); do
    if [[ $target == tcp:* ]]; then (exec 3<>"/dev/tcp/127.0.0.1/${target#tcp:}") 2>/dev/null && return 0
    else curl -fsS -o /dev/null "$target" 2>/dev/null && return 0; fi
    sleep 1
  done
  echo "timeout waiting for $target" >&2; return 1
}

cat > "$WORK/livekit.yaml" <<YAML
port: $P_LK
bind_addresses: ["127.0.0.1"]
rtc: {tcp_port: $P_LKTCP, port_range_start: 57890, port_range_end: 57990, use_external_ip: false, node_ip: 127.0.0.1}
redis: {address: 127.0.0.1:$P_REDIS}
keys: {$LK_KEY: $LK_SECRET}
webhook: {api_key: $LK_KEY, urls: ["http://127.0.0.1:$P_STUB/webhook"]}
YAML
cat > "$WORK/egress.yaml" <<YAML
log_level: info
api_key: $LK_KEY
api_secret: $LK_SECRET
ws_url: ws://127.0.0.1:$P_LK
redis: {address: 127.0.0.1:$P_REDIS}
health_port: $P_EGRESS_HEALTH
template_port: $P_EGRESS_TPL
cpu_cost: {room_composite_cpu_cost: 2.0}
YAML
chmod 644 "$WORK"/*.yaml  # readable by the unprivileged container users; $WORK itself is 0700

echo "== start infrastructure"
rm -rf "$OUT_DIR/webhooks" "$OUT_DIR/segments.jsonl" "$OUT_DIR/recording.mp4" "$OUT_DIR/agent.log"
mkdir -p "$WORK/s3"
docker run -d --name ${TAG}-redis --network host redis:7-alpine redis-server --port $P_REDIS --save "" >/dev/null
docker run -d --name ${TAG}-s3 --network host --user "$(id -u):$(id -g)" \
  -e ROOT_ACCESS_KEY=$S3_KEY -e ROOT_SECRET_KEY=$S3_SECRET -e VGW_REGION=us-east-1 \
  -v "$WORK/s3:/data" versity/versitygw:v1.9.0 --port ":$P_S3" posix /data >/dev/null
wait_for tcp:$P_REDIS 30
docker run -d --name ${TAG}-livekit --network host -v "$WORK/livekit.yaml:/livekit.yaml:ro" \
  livekit/livekit-server:latest --config /livekit.yaml >/dev/null
docker run -d --name ${TAG}-egress --network host --cap-add=SYS_ADMIN -e EGRESS_CONFIG_FILE=/egress.yaml \
  -v "$WORK/egress.yaml:/egress.yaml:ro" livekit/egress:v1.15.0 >/dev/null
docker run -d --name ${TAG}-whisper --network host -e WHISPER_PORT=$P_WHISPER -e WHISPER_CPU_THREADS=8 \
  "$WHISPER_IMAGE" >/dev/null

INTERNAL_CALL_SECRET=$INTERNAL_CALL_SECRET "$PY" "$HERE/stub_macro.py" "$OUT_DIR" $P_STUB &
PIDS+=($!)

wait_for tcp:$P_REDIS 30; wait_for tcp:$P_S3 30; wait_for tcp:$P_LK 30
wait_for http://127.0.0.1:$P_EGRESS_HEALTH/ 90
wait_for http://127.0.0.1:$P_WHISPER/health 180
wait_for tcp:$P_STUB 10

echo "== create bucket (path-style)"
"$PY" - <<PYEOF
import boto3
from botocore.config import Config
s3 = boto3.client("s3", endpoint_url="http://127.0.0.1:$P_S3", aws_access_key_id="$S3_KEY",
                  aws_secret_access_key="$S3_SECRET", region_name="us-east-1",
                  config=Config(s3={"addressing_style": "path"}))
s3.create_bucket(Bucket="$BUCKET")
print("bucket", [b["Name"] for b in s3.list_buckets()["Buckets"]])
PYEOF

echo "== start transcription agent"
AGENT_ENV=(LIVEKIT_URL=ws://127.0.0.1:$P_LK LIVEKIT_API_KEY=$LK_KEY LIVEKIT_API_SECRET=$LK_SECRET
  STT_PROVIDER=openai-compatible STT_BASE_URL=http://127.0.0.1:$P_WHISPER/v1 STT_LANGUAGE=de
  MACRO_API_URL=http://127.0.0.1:$P_STUB INTERNAL_CALL_SECRET=$INTERNAL_CALL_SECRET)
if [[ -n $AGENT_IMAGE ]]; then
  docker run -d --name ${TAG}-agent --network host $(printf -- '-e %s ' "${AGENT_ENV[@]}") "$AGENT_IMAGE" >/dev/null
else
  (cd "$HERE/.." && env "${AGENT_ENV[@]}" "$PY" transcriber.py start >"$OUT_DIR/agent.log" 2>&1) &
  PIDS+=($!)
fi
sleep 15

live() { # test-name
  (cd "$REPO" && env MACRO_LIVE_LIVEKIT_URL=ws://127.0.0.1:$P_LK MACRO_LIVE_API_KEY=$LK_KEY \
    MACRO_LIVE_API_SECRET=$LK_SECRET MACRO_LIVE_AGENT_NAME=macro-transcriber MACRO_LIVE_ROOM=$ROOM \
    MACRO_LIVE_S3_ENDPOINT=http://127.0.0.1:$P_S3 MACRO_LIVE_S3_BUCKET=$BUCKET \
    MACRO_LIVE_S3_ACCESS_KEY=$S3_KEY MACRO_LIVE_S3_SECRET=$S3_SECRET \
    LOCAL_AWS_URL=http://localhost:$P_S3 "${@:2}" \
    SQLX_OFFLINE=true cargo test -p call --test live_stack "$1" -- --ignored --nocapture 2>&1)
}

echo "== Macro adapters: prepare room, dispatch agent, start recording"
START=$(live live_start_call_recording_and_transcription)
EGRESS_ID=$(sed -n 's/^EGRESS_ID=//p' <<<"$START")
[[ -n $EGRESS_ID ]] || { echo "$START" | tail -20; exit 1; }
echo "egress started: $EGRESS_ID"

echo "== call: participants speak ($UTTERANCES German utterances + one noise-only participant)"
LIVEKIT_API_KEY=$LK_KEY LIVEKIT_API_SECRET=$LK_SECRET \
  "$PY" "$HERE/publish.py" ws://127.0.0.1:$P_LK "$ROOM" "$DATA_DIR" "$UTTERANCES"

echo "== end of call: stop recording"
live live_stop_call_recording MACRO_LIVE_EGRESS_ID="$EGRESS_ID" >/dev/null
for _ in $(seq 120); do ls "$OUT_DIR"/webhooks/*-egress_ended.json >/dev/null 2>&1 && break; sleep 1; done
ENDED=$(ls "$OUT_DIR"/webhooks/*-egress_ended.json | tail -1)
echo "egress_ended webhook received"

echo "== Macro validates the real webhook and derives the recording"
HOOK=$(live live_webhook_is_accepted_and_yields_recording_location \
  MACRO_LIVE_WEBHOOK_BODY="$ENDED" MACRO_LIVE_WEBHOOK_AUTH="${ENDED%.json}.auth")
FILE_URL=$(sed -n 's/^WEBHOOK_FILE_URL=//p' <<<"$HOOK")
echo "location reported by LiveKit: ${FILE_URL//$BUCKET/<bucket>}"
KEY=${FILE_URL#*"/$BUCKET/calls/"}
[[ $KEY != "$FILE_URL" ]] || { echo "unexpected location shape" >&2; exit 1; }

echo "== Macro presigns the recording for the Calls UI and the browser fetches it"
SIGNED=$(live live_recording_is_presigned_by_macro_storage MACRO_LIVE_RECORDING_KEY="$KEY" | sed -n 's/^PRESIGNED_URL=//p')
curl -fsS "$SIGNED" -o "$OUT_DIR/recording.mp4"
ffprobe -v error -show_entries format=format_name,duration:stream=codec_type,codec_name -of compact "$OUT_DIR/recording.mp4" \
  | tee "$OUT_DIR/recording.ffprobe.txt"

echo "== recording -> STT (audio track of the stored file)"
ffmpeg -v error -y -i "$OUT_DIR/recording.mp4" -vn -ac 1 -ar 16000 "$WORK/recording.wav"
curl -fsS "http://127.0.0.1:$P_WHISPER/v1/audio/transcriptions" -F file=@"$WORK/recording.wav" \
  -F language=de -F response_format=verbose_json -o "$OUT_DIR/recording-transcription.json"

echo "== report"
"$PY" "$HERE/report.py" "$OUT_DIR" "$DATA_DIR" "$UTTERANCES" | tee "$OUT_DIR/report.txt"
