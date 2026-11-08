"""Measure Whisper model quality on German speech and on non-speech audio.

Runs the real client (`stt_local.OpenAICompatibleSTT`) against the real server
(`whisper_server`, in-process) so decoding parameters and hallucination
filters are evaluated together, as in production.

    python eval_stt.py --model large-v3-turbo --data DIR [--threads 8] [--out result.json]

DIR contains `de/NN.wav` + `de/refs.tsv` (file, reference, normalised) and
`neg/*.wav` (silence / noise controls, expected to produce no text).
Prints word error rate (WER), real-time factor (RTF) and every text emitted
for the negative controls. Transcript text of the speech files is not printed.
"""

from __future__ import annotations

import argparse
import asyncio
import csv
import json
import re
import time
import wave
from pathlib import Path

import httpx
import numpy as np
from livekit import rtc

import stt_local
import whisper_server


def normalise(text: str) -> list[str]:
    text = text.lower().replace("ß", "ss")
    text = re.sub(r"[^\w\s]", " ", text)
    return text.split()


def edit_distance(ref: list[str], hyp: list[str]) -> int:
    previous = list(range(len(hyp) + 1))
    for i, r in enumerate(ref, 1):
        current = [i]
        for j, h in enumerate(hyp, 1):
            current.append(min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (r != h)))
        previous = current
    return previous[-1]


def read_wav(path: Path) -> rtc.AudioFrame:
    with wave.open(str(path), "rb") as w:
        assert w.getsampwidth() == 2, "expected 16-bit PCM"
        data = w.readframes(w.getnframes())
        return rtc.AudioFrame(
            data=data,
            sample_rate=w.getframerate(),
            num_channels=w.getnchannels(),
            samples_per_channel=w.getnframes(),
        )


async def raw_negatives(args: argparse.Namespace) -> None:
    """What Whisper emits for non-speech when nothing guards against it."""
    unguarded = whisper_server.DecodeSettings(
        temperatures=(0.0, 0.2, 0.4, 0.6, 0.8, 1.0),
        condition_on_previous_text=True,
        vad_filter=False,
    )
    engine = whisper_server.WhisperEngine(
        model_name=args.model, device="cpu", compute_type="int8", cpu_threads=args.threads,
        download_root=args.model_dir, settings=unguarded,
    )
    for path in sorted((args.data / "neg").glob("*.wav")):
        wav = path.read_bytes()
        # Unguarded means: no_speech/log-prob/compression gates off as well.
        engine.settings = whisper_server.DecodeSettings(**{**unguarded.__dict__})
        kwargs = engine.settings.transcribe_kwargs()
        kwargs.update(no_speech_threshold=None, log_prob_threshold=None,
                      compression_ratio_threshold=None)
        import io
        segments, _ = engine._model.transcribe(io.BytesIO(wav), language=args.language, **kwargs)
        print(path.name, "->", repr(" ".join(s.text.strip() for s in segments)))


async def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", required=True)
    parser.add_argument("--data", type=Path, required=True)
    parser.add_argument("--model-dir")
    parser.add_argument("--threads", type=int, default=8)
    parser.add_argument("--language", default="de")
    parser.add_argument("--out", type=Path)
    parser.add_argument(
        "--raw-negatives",
        action="store_true",
        help="decode the negative controls with every guard off (library defaults, "
        "no VAD, no client filter) to show what the guards prevent",
    )
    args = parser.parse_args()

    if args.raw_negatives:
        await raw_negatives(args)
        return

    started = time.perf_counter()
    engine = whisper_server.WhisperEngine(
        model_name=args.model,
        device="cpu",
        compute_type="int8",
        cpu_threads=args.threads,
        download_root=args.model_dir,
        settings=whisper_server.DecodeSettings(),
    )
    load_seconds = time.perf_counter() - started
    app = whisper_server.create_app(engine)
    client = httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://whisper/v1", timeout=600
    )
    config = stt_local.SttConfig(
        base_url="http://whisper/v1", model=args.model, language=args.language
    )
    recognizer = stt_local.OpenAICompatibleSTT(config, http_client=client)

    refs = list(csv.DictReader((args.data / "de/refs.tsv").open(), delimiter="\t"))
    errors = words = 0
    audio_seconds = decode_seconds = 0.0
    per_file = []
    for row in refs:
        frame = read_wav(args.data / "de" / row["file"])
        seconds = frame.samples_per_channel / frame.sample_rate
        t0 = time.perf_counter()
        event = await recognizer.recognize(frame)
        elapsed = time.perf_counter() - t0
        hyp = normalise(event.alternatives[0].text) if event.alternatives else []
        ref = normalise(row["reference"])
        e = edit_distance(ref, hyp)
        errors += e
        words += len(ref)
        audio_seconds += seconds
        decode_seconds += elapsed
        per_file.append({"file": row["file"], "words": len(ref), "errors": e, "seconds": seconds})

    negatives = {}
    for path in sorted((args.data / "neg").glob("*.wav")):
        event = await recognizer.recognize(read_wav(path))
        negatives[path.name] = event.alternatives[0].text if event.alternatives else ""

    result = {
        "model": args.model,
        "threads": args.threads,
        "files": len(refs),
        "reference_words": words,
        "word_errors": errors,
        "wer_percent": round(100.0 * errors / words, 2),
        "audio_seconds": round(audio_seconds, 1),
        "decode_seconds": round(decode_seconds, 1),
        "rtf": round(decode_seconds / audio_seconds, 3),
        "model_load_seconds": round(load_seconds, 1),
        "negative_control_text": negatives,
        "negative_controls_clean": all(not t for t in negatives.values()),
        "worst_files": sorted(per_file, key=lambda f: -f["errors"] / max(f["words"], 1))[:3],
    }
    print(json.dumps(result, indent=2, ensure_ascii=False))
    if args.out:
        args.out.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n")
    await client.aclose()


if __name__ == "__main__":
    asyncio.run(main())
