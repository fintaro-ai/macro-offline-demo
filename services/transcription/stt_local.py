"""Speech-to-text against a self-hosted, OpenAI-compatible Whisper endpoint.

Used instead of LiveKit Inference (a LiveKit Cloud service) when
`STT_PROVIDER=openai-compatible`. The endpoint is typically `whisper_server.py`
(faster-whisper) or any server implementing `POST /audio/transcriptions`.

The STT is not streaming: the agent session wraps it with the Silero VAD
(`stt.StreamAdapter`), so only detected speech reaches the model. On top of
that this module refuses to emit text that is likely to be invented, because
Whisper hallucinates on silence, room noise and music:

1. audio below a loudness floor, or shorter than a minimum, is never sent;
2. segments Whisper itself scores as non-speech, as very low confidence, or as
   repetition loops are dropped;
3. known subtitle-credit artefacts are dropped, and generic sign-off phrases
   are dropped only when the model was also unsure.

Transcript text is never logged.
"""

from __future__ import annotations

import logging
import math
import os
import re
import time
import uuid
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from typing import Any

import httpx
import numpy as np
from livekit import rtc
from livekit.agents import APIConnectionError, APIStatusError, APITimeoutError, stt, utils
from livekit.agents.types import (
    DEFAULT_API_CONNECT_OPTIONS,
    NOT_GIVEN,
    APIConnectOptions,
    NotGivenOr,
)

logger = logging.getLogger("macro-transcriber.stt")

PROVIDER_INFERENCE = "livekit-inference"
PROVIDER_OPENAI_COMPATIBLE = "openai-compatible"

DEFAULT_MODEL = "large-v3-turbo"
DEFAULT_LANGUAGE = "de"
# `whisper-1` accepts `response_format=verbose_json`; gpt-4o-*-transcribe does not.
DEFAULT_FALLBACK_MODEL = "whisper-1"
# With a fallback configured an unreachable primary must fail fast.
PRIMARY_CONNECT_TIMEOUT_SECONDS = 3.0
# How long requests skip a failed primary before it is probed again.
PRIMARY_RETRY_AFTER_SECONDS = 60.0

# Credits and platform boilerplate that Whisper learned from subtitle files.
# Nobody says these in a meeting, so they are dropped unconditionally.
_ARTEFACT_PATTERNS = tuple(
    re.compile(pattern)
    for pattern in (
        r"\bamara\.org\b",
        r"^untertitel(ung|t)?\b.*\b(zdf|ard|swr|wdr|ndr|br|orf|funk|community|amara)\b",
        r"^untertitel (von|der|im auftrag)\b",
        r"\bcopyright\b.*\b(wdr|zdf|ard|swr|ndr)\b",
        r"^(sous-?titre|subtitles? (by|from))\b",
        r"^www\.\S+\.(de|com|org)$",
    )
)

# Plausible speech, but also what Whisper emits for noise. Dropped only when
# the model's own scores are weak.
_SIGN_OFF_PHRASES = frozenset(
    {
        "vielen dank",
        "vielen dank fürs zuschauen",
        "danke fürs zuschauen",
        "vielen dank für ihre aufmerksamkeit",
        "vielen dank für eure aufmerksamkeit",
        "bis zum nächsten mal",
        "bis zum nächsten video",
        "tschüss",
        "tschüss und bis bald",
        "danke",
        "ja",
        "ok",
        "okay",
        "hm",
        "mhm",
        "äh",
        "ähm",
        "und",
        "so",
        "genau",
    }
)


def _env_float(env: Mapping[str, str], name: str, default: float) -> float:
    raw = env.get(name)
    return float(raw) if raw not in (None, "") else default


@dataclass(frozen=True)
class SttQualityPolicy:
    """Thresholds for refusing to emit likely-invented text."""

    # RMS loudness below which a segment is treated as silence. Speech in a call
    # sits around -35..-20 dBFS; room tone is below -50.
    min_rms_dbfs: float = -52.0
    min_audio_seconds: float = 0.3
    # Whisper's own gates (same meaning as in the reference implementation).
    no_speech_prob: float = 0.6
    avg_logprob: float = -1.0
    compression_ratio: float = 2.4
    # A segment this unsure is dropped even when no_speech_prob is low.
    hard_min_avg_logprob: float = -1.6
    # Sign-off phrases survive only above this confidence and below this
    # no-speech probability.
    phrase_min_avg_logprob: float = -0.5
    phrase_max_no_speech_prob: float = 0.2

    @classmethod
    def from_env(cls, env: Mapping[str, str]) -> "SttQualityPolicy":
        d = cls()
        return cls(
            min_rms_dbfs=_env_float(env, "STT_MIN_RMS_DBFS", d.min_rms_dbfs),
            min_audio_seconds=_env_float(env, "STT_MIN_AUDIO_SECONDS", d.min_audio_seconds),
            no_speech_prob=_env_float(env, "STT_NO_SPEECH_PROB", d.no_speech_prob),
            avg_logprob=_env_float(env, "STT_AVG_LOGPROB", d.avg_logprob),
            compression_ratio=_env_float(env, "STT_COMPRESSION_RATIO", d.compression_ratio),
            hard_min_avg_logprob=_env_float(
                env, "STT_HARD_MIN_AVG_LOGPROB", d.hard_min_avg_logprob
            ),
        )


@dataclass(frozen=True)
class SttConfig:
    base_url: str
    model: str = DEFAULT_MODEL
    language: str | None = DEFAULT_LANGUAGE
    api_key: str | None = None
    prompt: str | None = None
    timeout_seconds: float = 120.0
    policy: SttQualityPolicy = SttQualityPolicy()
    # Optional second endpoint, used when the primary is unreachable or failing.
    fallback_base_url: str | None = None
    fallback_model: str = DEFAULT_FALLBACK_MODEL
    fallback_api_key: str | None = None

    @classmethod
    def from_env(cls, env: Mapping[str, str] | None = None) -> "SttConfig":
        env = os.environ if env is None else env
        base_url = (env.get("STT_BASE_URL") or "").strip().rstrip("/")
        if not base_url:
            raise RuntimeError(
                "STT_PROVIDER=openai-compatible requires STT_BASE_URL "
                "(for example http://whisper:8000/v1)"
            )
        language = (env.get("STT_LANGUAGE") or DEFAULT_LANGUAGE).strip().lower()
        api_key = (env.get("STT_API_KEY") or "").strip() or None
        fallback_base_url = (env.get("STT_FALLBACK_BASE_URL") or "").strip().rstrip("/") or None
        return cls(
            base_url=base_url,
            model=(env.get("STT_MODEL") or DEFAULT_MODEL).strip(),
            # "auto" lets Whisper detect the language per utterance, which is
            # unreliable for short German turns; fix the language instead.
            language=None if language in ("auto", "multi", "") else language,
            api_key=api_key,
            prompt=(env.get("STT_PROMPT") or "").strip() or None,
            timeout_seconds=float(env.get("STT_TIMEOUT_SECONDS") or 120.0),
            policy=SttQualityPolicy.from_env(env),
            fallback_base_url=fallback_base_url,
            fallback_model=(env.get("STT_FALLBACK_MODEL") or DEFAULT_FALLBACK_MODEL).strip(),
            fallback_api_key=(env.get("STT_FALLBACK_API_KEY") or "").strip() or api_key,
        )


def rms_dbfs(samples: np.ndarray) -> float:
    """RMS level of int16 PCM in dB relative to full scale (-inf for silence)."""
    if samples.size == 0:
        return -math.inf
    rms = float(np.sqrt(np.mean(np.square(samples.astype(np.float64) / 32768.0))))
    return -math.inf if rms <= 0.0 else 20.0 * math.log10(rms)


def _normalise(text: str) -> str:
    text = re.sub(r"[^\w\s\.\-]", " ", text.lower())
    return re.sub(r"\s+", " ", text).strip(" .-")


def _is_repetition_loop(text: str) -> bool:
    words = text.lower().split()
    if len(words) < 8:
        return False
    for n in (1, 2, 3):
        grams = [tuple(words[i : i + n]) for i in range(len(words) - n + 1)]
        if grams and max(grams.count(g) for g in set(grams)) * n >= 0.6 * len(words):
            return True
    return False


def segment_rejection(segment: dict[str, Any], policy: SttQualityPolicy) -> str | None:
    """Return why a Whisper segment must not be emitted, or None to keep it."""
    text = (segment.get("text") or "").strip()
    if not text:
        return "empty"
    normalised = _normalise(text)
    if any(p.search(normalised) for p in _ARTEFACT_PATTERNS):
        return "subtitle_artefact"

    avg_logprob = segment.get("avg_logprob")
    no_speech_prob = segment.get("no_speech_prob")
    compression_ratio = segment.get("compression_ratio")

    if compression_ratio is not None and compression_ratio > policy.compression_ratio:
        return "repetition"
    if _is_repetition_loop(text):
        return "repetition"
    if (
        no_speech_prob is not None
        and avg_logprob is not None
        and no_speech_prob > policy.no_speech_prob
        and avg_logprob < policy.avg_logprob
    ):
        return "no_speech"
    if avg_logprob is not None and avg_logprob < policy.hard_min_avg_logprob:
        return "low_confidence"
    if normalised in _SIGN_OFF_PHRASES:
        weak = (
            avg_logprob is None
            or avg_logprob < policy.phrase_min_avg_logprob
            or no_speech_prob is None
            or no_speech_prob > policy.phrase_max_no_speech_prob
        )
        if weak:
            return "unconfirmed_phrase"
    return None


def filter_segments(
    segments: list[dict[str, Any]], policy: SttQualityPolicy
) -> tuple[list[dict[str, Any]], dict[str, int]]:
    kept: list[dict[str, Any]] = []
    rejected: dict[str, int] = {}
    for segment in segments:
        reason = segment_rejection(segment, policy)
        if reason is None:
            kept.append(segment)
        else:
            rejected[reason] = rejected.get(reason, 0) + 1
    return kept, rejected


def _frame_samples(frame: rtc.AudioFrame) -> np.ndarray:
    samples = np.frombuffer(bytes(frame.data), dtype=np.int16)
    if frame.num_channels > 1:
        samples = samples.reshape(-1, frame.num_channels).mean(axis=1).astype(np.int16)
    return samples


def _auth_headers(api_key: str | None) -> dict[str, str]:
    return {"Authorization": f"Bearer {api_key}"} if api_key else {}


def _describe(exc: Exception) -> str:
    if isinstance(exc, APIStatusError):
        return f"HTTP {exc.status_code}"
    return type(exc).__name__


def _is_fallback_error(exc: Exception) -> bool:
    """Connection errors, timeouts, HTTP 5xx and 429 justify the fallback; other 4xx do not."""
    if isinstance(exc, APIStatusError):
        return exc.status_code >= 500 or exc.status_code == 429
    return isinstance(exc, (APIConnectionError, APITimeoutError))


class OpenAICompatibleSTT(stt.STT):
    """Batch STT client for an OpenAI-compatible `/audio/transcriptions` endpoint.

    With `SttConfig.fallback_base_url` set, a request whose primary call fails
    with a connection error, timeout, HTTP 5xx or 429 is retried once against
    the fallback endpoint. After such a failure the primary is skipped for
    `PRIMARY_RETRY_AFTER_SECONDS` (simple circuit breaker), then probed again by
    the next request.
    """

    def __init__(
        self,
        config: SttConfig,
        *,
        http_client: httpx.AsyncClient | None = None,
        fallback_http_client: httpx.AsyncClient | None = None,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        super().__init__(
            capabilities=stt.STTCapabilities(
                streaming=False, interim_results=False, diarization=False
            )
        )
        self._config = config
        has_fallback = bool(config.fallback_base_url)
        connect_timeout = (
            min(PRIMARY_CONNECT_TIMEOUT_SECONDS, config.timeout_seconds) if has_fallback else 10.0
        )
        self._client = http_client or httpx.AsyncClient(
            base_url=config.base_url,
            headers=_auth_headers(config.api_key),
            timeout=httpx.Timeout(config.timeout_seconds, connect=connect_timeout),
        )
        self._owns_client = http_client is None
        self._fallback_client: httpx.AsyncClient | None = None
        self._owns_fallback_client = False
        if has_fallback:
            self._fallback_client = fallback_http_client or httpx.AsyncClient(
                base_url=config.fallback_base_url,
                headers=_auth_headers(config.fallback_api_key),
                timeout=httpx.Timeout(config.timeout_seconds, connect=10.0),
            )
            self._owns_fallback_client = fallback_http_client is None
        self._clock = clock
        self._primary_skip_until = 0.0
        self._primary_failing = False

    @property
    def model(self) -> str:
        return self._config.model

    @property
    def provider(self) -> str:
        return "openai-compatible"

    async def aclose(self) -> None:
        if self._owns_client:
            await self._client.aclose()
        if self._fallback_client is not None and self._owns_fallback_client:
            await self._fallback_client.aclose()

    async def _post(
        self,
        client: httpx.AsyncClient,
        data: dict[str, str],
        wav: bytes,
        request_id: str,
    ) -> dict[str, Any]:
        try:
            response = await client.post(
                "/audio/transcriptions",
                data=data,
                files={"file": ("speech.wav", wav, "audio/wav")},
            )
        except httpx.TimeoutException as exc:
            raise APITimeoutError() from exc
        except httpx.HTTPError as exc:
            raise APIConnectionError(f"STT endpoint unreachable: {type(exc).__name__}") from exc
        if response.status_code >= 400:
            raise APIStatusError(
                f"STT endpoint returned HTTP {response.status_code}",
                status_code=response.status_code,
                request_id=request_id,
                body=None,
                retryable=response.status_code >= 500 or response.status_code == 429,
            )
        return response.json()

    async def _transcribe(
        self, data: dict[str, str], wav: bytes, request_id: str
    ) -> dict[str, Any]:
        """POST to the primary, or to the fallback when the primary is down."""
        fallback = self._fallback_client
        if fallback is None:
            return await self._post(self._client, data, wav, request_id)

        if self._clock() >= self._primary_skip_until:
            try:
                payload = await self._post(self._client, data, wav, request_id)
            except (APIConnectionError, APITimeoutError, APIStatusError) as exc:
                if not _is_fallback_error(exc):
                    raise
                self._primary_skip_until = self._clock() + PRIMARY_RETRY_AFTER_SECONDS
                if not self._primary_failing:
                    logger.warning(
                        "primary STT failed (%s); using fallback model=%s for %.0fs",
                        _describe(exc),
                        self._config.fallback_model,
                        PRIMARY_RETRY_AFTER_SECONDS,
                    )
                self._primary_failing = True
            else:
                if self._primary_failing:
                    logger.warning("primary STT recovered; using it again")
                self._primary_failing = False
                return payload

        return await self._post(
            fallback, {**data, "model": self._config.fallback_model}, wav, request_id
        )

    async def _recognize_impl(
        self,
        buffer: utils.AudioBuffer,
        *,
        language: NotGivenOr[str] = NOT_GIVEN,
        conn_options: APIConnectOptions = DEFAULT_API_CONNECT_OPTIONS,
    ) -> stt.SpeechEvent:
        policy = self._config.policy
        frame = utils.merge_frames(buffer)
        duration = frame.samples_per_channel / float(frame.sample_rate)
        request_id = uuid.uuid4().hex
        language_code = self._config.language
        if language is not NOT_GIVEN and language and language != "multi":
            language_code = language.split("-")[0].lower()

        def empty() -> stt.SpeechEvent:
            return stt.SpeechEvent(
                type=stt.SpeechEventType.FINAL_TRANSCRIPT,
                request_id=request_id,
                alternatives=[],
            )

        if duration < policy.min_audio_seconds:
            return empty()
        level = rms_dbfs(_frame_samples(frame))
        if level < policy.min_rms_dbfs:
            logger.info("skipped near-silent audio seconds=%.2f rms_dbfs=%.1f", duration, level)
            return empty()

        data: dict[str, str] = {
            "model": self._config.model,
            "response_format": "verbose_json",
            "temperature": "0",
        }
        if language_code:
            data["language"] = language_code
        if self._config.prompt:
            data["prompt"] = self._config.prompt
        payload = await self._transcribe(data, frame.to_wav_bytes(), request_id)
        segments = payload.get("segments")
        if segments is None:
            # Server without per-segment scores: only its plain text is known.
            text = (payload.get("text") or "").strip()
            segments = [{"text": text}] if text else []
        kept, rejected = filter_segments(segments, policy)
        if rejected:
            logger.info("dropped segments seconds=%.2f reasons=%s", duration, rejected)
        text = " ".join(s["text"].strip() for s in kept).strip()
        if not text:
            return empty()
        logprobs = [s["avg_logprob"] for s in kept if s.get("avg_logprob") is not None]
        confidence = (
            min(1.0, max(0.0, math.exp(sum(logprobs) / len(logprobs)))) if logprobs else 0.0
        )
        return stt.SpeechEvent(
            type=stt.SpeechEventType.FINAL_TRANSCRIPT,
            request_id=request_id,
            alternatives=[
                stt.SpeechData(
                    language=payload.get("language") or language_code or "de",
                    text=text,
                    start_time=0.0,
                    end_time=duration,
                    confidence=confidence,
                )
            ],
        )


def stt_provider(env: Mapping[str, str]) -> str:
    """Validate the explicit STT provider before starting the worker."""
    provider = env.get("STT_PROVIDER", "").strip().lower()
    if not provider:
        raise RuntimeError("STT_PROVIDER is required")
    if provider not in (PROVIDER_INFERENCE, PROVIDER_OPENAI_COMPATIBLE):
        raise RuntimeError(
            f"unknown STT_PROVIDER {provider!r}; use {PROVIDER_INFERENCE!r} "
            f"or {PROVIDER_OPENAI_COMPATIBLE!r}"
        )
    return provider


def build_stt(env: Mapping[str, str] | None = None) -> stt.STT:
    """Create the STT selected explicitly by `STT_PROVIDER`."""
    from livekit.agents import inference

    env = os.environ if env is None else env
    if stt_provider(env) == PROVIDER_OPENAI_COMPATIBLE:
        return OpenAICompatibleSTT(SttConfig.from_env(env))
    return inference.STT(
        "deepgram/nova-3",
        language="multi",
        extra_kwargs={
            # ms of silence before Deepgram finalizes an utterance.
            # Library default is 25ms, which cuts hesitant speakers mid-thought.
            "endpointing": 400,
            "smart_format": False,
            "punctuate": True,
            "filler_words": True,
            "numerals": True,
            "interim_results": True,
            "no_delay": True,
            # Keep provider speaker labels as a fallback for very short
            # turns where Resemblyzer cannot produce a stable embedding.
            "diarize": True,
        },
    )
