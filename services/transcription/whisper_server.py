"""Self-hosted speech-to-text server for call transcription.

A small OpenAI-compatible `/v1/audio/transcriptions` endpoint on top of
faster-whisper, so the transcription agent (`stt_local.py`) can run without any
cloud STT. Any other OpenAI-compatible Whisper server (for example Speaches)
can replace it; the agent only relies on the documented response fields.

Decoding is tuned against silence hallucinations: Whisper invents text such as
"Untertitel der Amara.org-Community" on non-speech audio. The defaults below
use the voice-activity filter, no conditioning on previous text, a tight
temperature fallback and Whisper's own no-speech / log-probability /
compression-ratio gates. Per-segment scores are returned in `verbose_json` so
the agent can apply its own policy as well.

Transcript text is never logged.
"""

from __future__ import annotations

import asyncio
import hmac
import io
import logging
import os
from dataclasses import dataclass
from typing import Any

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import PlainTextResponse

logger = logging.getLogger("macro-whisper")

MAX_UPLOAD_BYTES = 64 * 1024 * 1024
RESPONSE_FORMATS = ("json", "text", "verbose_json")


def _env_float(name: str, default: float) -> float:
    raw = os.environ.get(name)
    return float(raw) if raw not in (None, "") else default


def _env_int(name: str, default: int) -> int:
    raw = os.environ.get(name)
    return int(raw) if raw not in (None, "") else default


@dataclass(frozen=True)
class DecodeSettings:
    """Decoding parameters; every field is overridable through `WHISPER_*`."""

    beam_size: int = 5
    # Greedy first, then at most two noisier retries. The library default
    # falls back all the way to temperature 1.0, which is where invented text
    # comes from.
    temperatures: tuple[float, ...] = (0.0, 0.2, 0.4)
    no_speech_threshold: float = 0.6
    log_prob_threshold: float = -1.0
    compression_ratio_threshold: float = 2.4
    # Each segment is decoded on its own so one bad window cannot make the
    # following text repeat or drift.
    condition_on_previous_text: bool = False
    vad_filter: bool = True
    vad_min_silence_ms: int = 500
    vad_speech_pad_ms: int = 200

    @classmethod
    def from_env(cls) -> "DecodeSettings":
        defaults = cls()
        return cls(
            beam_size=_env_int("WHISPER_BEAM_SIZE", defaults.beam_size),
            no_speech_threshold=_env_float(
                "WHISPER_NO_SPEECH_THRESHOLD", defaults.no_speech_threshold
            ),
            log_prob_threshold=_env_float(
                "WHISPER_LOG_PROB_THRESHOLD", defaults.log_prob_threshold
            ),
            compression_ratio_threshold=_env_float(
                "WHISPER_COMPRESSION_RATIO_THRESHOLD",
                defaults.compression_ratio_threshold,
            ),
            vad_filter=os.environ.get("WHISPER_VAD_FILTER", "1") not in ("0", "false"),
            vad_min_silence_ms=_env_int(
                "WHISPER_VAD_MIN_SILENCE_MS", defaults.vad_min_silence_ms
            ),
            vad_speech_pad_ms=_env_int(
                "WHISPER_VAD_SPEECH_PAD_MS", defaults.vad_speech_pad_ms
            ),
        )

    def transcribe_kwargs(self) -> dict[str, Any]:
        return {
            "beam_size": self.beam_size,
            "temperature": list(self.temperatures),
            "no_speech_threshold": self.no_speech_threshold,
            "log_prob_threshold": self.log_prob_threshold,
            "compression_ratio_threshold": self.compression_ratio_threshold,
            "condition_on_previous_text": self.condition_on_previous_text,
            "vad_filter": self.vad_filter,
            "vad_parameters": {
                "min_silence_duration_ms": self.vad_min_silence_ms,
                "speech_pad_ms": self.vad_speech_pad_ms,
            },
        }


class WhisperEngine:
    """Owns the faster-whisper model and serialises access to it."""

    def __init__(
        self,
        *,
        model_name: str,
        device: str,
        compute_type: str,
        cpu_threads: int,
        download_root: str | None,
        settings: DecodeSettings,
        max_concurrency: int = 1,
    ) -> None:
        from faster_whisper import WhisperModel

        self.model_name = model_name
        self.settings = settings
        self._model = WhisperModel(
            model_name,
            device=device,
            compute_type=compute_type,
            cpu_threads=cpu_threads,
            download_root=download_root,
        )
        self._slots = asyncio.Semaphore(max_concurrency)

    def _transcribe(
        self, audio: bytes, language: str | None, prompt: str | None, temperature: float
    ) -> dict[str, Any]:
        kwargs = self.settings.transcribe_kwargs()
        if temperature > 0.0:
            # An explicit request temperature replaces the fallback ladder.
            kwargs["temperature"] = [temperature]
        segments, info = self._model.transcribe(
            io.BytesIO(audio),
            language=language,
            initial_prompt=prompt,
            **kwargs,
        )
        out = []
        for index, seg in enumerate(segments):
            out.append(
                {
                    "id": index,
                    "start": round(seg.start, 3),
                    "end": round(seg.end, 3),
                    "text": seg.text.strip(),
                    "avg_logprob": round(seg.avg_logprob, 4),
                    "compression_ratio": round(seg.compression_ratio, 4),
                    "no_speech_prob": round(seg.no_speech_prob, 4),
                    "temperature": seg.temperature,
                }
            )
        return {
            "language": info.language,
            "language_probability": round(info.language_probability, 4),
            "duration": round(info.duration, 3),
            "duration_after_vad": round(info.duration_after_vad, 3),
            "segments": out,
        }

    async def transcribe(
        self, audio: bytes, language: str | None, prompt: str | None, temperature: float
    ) -> dict[str, Any]:
        async with self._slots:
            return await run_in_threadpool(
                self._transcribe, audio, language, prompt, temperature
            )


def _normalise_language(language: str | None) -> str | None:
    if not language or language.lower() in ("auto", "multi"):
        return None
    return language.lower().split("-")[0]


def create_app(engine: WhisperEngine, api_key: str | None = None) -> FastAPI:
    app = FastAPI(title="macro-whisper", docs_url=None, redoc_url=None)

    def authorise(authorization: str | None = Header(default=None)) -> None:
        if not api_key:
            return
        supplied = (authorization or "").removeprefix("Bearer ").strip()
        if not hmac.compare_digest(supplied.encode(), api_key.encode()):
            raise HTTPException(status_code=401, detail="invalid api key")

    @app.get("/health")
    async def health() -> dict[str, str]:
        return {"status": "ok", "model": engine.model_name}

    @app.get("/v1/models", dependencies=[Depends(authorise)])
    async def models() -> dict[str, Any]:
        return {"object": "list", "data": [{"id": engine.model_name, "object": "model"}]}

    @app.post("/v1/audio/transcriptions", dependencies=[Depends(authorise)])
    async def transcriptions(
        file: UploadFile = File(...),
        model: str = Form(default=""),
        language: str | None = Form(default=None),
        prompt: str | None = Form(default=None),
        response_format: str = Form(default="json"),
        temperature: float = Form(default=0.0),
    ):
        if response_format not in RESPONSE_FORMATS:
            raise HTTPException(
                status_code=400, detail=f"response_format must be one of {RESPONSE_FORMATS}"
            )
        audio = await file.read(MAX_UPLOAD_BYTES + 1)
        if not audio:
            raise HTTPException(status_code=400, detail="empty audio file")
        if len(audio) > MAX_UPLOAD_BYTES:
            raise HTTPException(status_code=413, detail="audio file too large")
        try:
            result = await engine.transcribe(
                audio, _normalise_language(language), prompt or None, temperature
            )
        except Exception:
            # Undecodable audio is a client error; never echo audio or text.
            logger.exception("transcription failed")
            raise HTTPException(status_code=422, detail="could not transcribe audio")
        text = " ".join(s["text"] for s in result["segments"] if s["text"]).strip()
        logger.info(
            "transcribed audio_seconds=%s speech_seconds=%s segments=%d chars=%d",
            result["duration"],
            result["duration_after_vad"],
            len(result["segments"]),
            len(text),
        )
        if response_format == "text":
            return PlainTextResponse(text)
        if response_format == "json":
            return {"text": text}
        return {"task": "transcribe", "text": text, **result}

    return app


def build_engine_from_env() -> WhisperEngine:
    device = os.environ.get("WHISPER_DEVICE", "auto")
    compute_type = os.environ.get("WHISPER_COMPUTE_TYPE", "auto")
    if compute_type == "auto":
        import ctranslate2

        has_gpu = device != "cpu" and ctranslate2.get_cuda_device_count() > 0
        compute_type = "float16" if has_gpu else "int8"
    return WhisperEngine(
        model_name=os.environ.get("WHISPER_MODEL", "large-v3-turbo"),
        device=device,
        compute_type=compute_type,
        cpu_threads=_env_int("WHISPER_CPU_THREADS", 0),
        download_root=os.environ.get("WHISPER_MODEL_DIR") or None,
        settings=DecodeSettings.from_env(),
        max_concurrency=_env_int("WHISPER_MAX_CONCURRENCY", 1),
    )


def main() -> None:
    import uvicorn

    logging.basicConfig(level=os.environ.get("LOG_LEVEL", "INFO"))
    app = create_app(build_engine_from_env(), os.environ.get("WHISPER_API_KEY") or None)
    uvicorn.run(
        app,
        host=os.environ.get("WHISPER_HOST", "0.0.0.0"),
        port=_env_int("WHISPER_PORT", 8000),
        log_level="info",
    )


if __name__ == "__main__":
    main()
