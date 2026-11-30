"""Summarise an e2e run: transcript segments vs. the reference text, noise leakage."""

from __future__ import annotations

import csv
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from eval_stt import edit_distance, normalise  # noqa: E402

out, data, count = Path(sys.argv[1]), Path(sys.argv[2]), int(sys.argv[3])
segments = [json.loads(line) for line in (out / "segments.jsonl").read_text().splitlines()]
refs = list(csv.DictReader((data / "de/refs.tsv").open(), delimiter="\t"))[:count]
reference = normalise(" ".join(r["reference"] for r in refs))


def wer(hyp_text: str) -> tuple[float, int, int]:
    hyp = normalise(hyp_text)
    errors = edit_distance(reference, hyp)
    return 100.0 * errors / len(reference), errors, len(reference)


by_speaker: dict[str, list[dict]] = {}
for s in segments:
    by_speaker.setdefault(s["speakerId"], []).append(s)

print(f"segments posted to Macro endpoint: {len(segments)}")
for speaker, segs in sorted(by_speaker.items()):
    print(f"  {speaker}: {len(segs)} segments, {sum(len(s['content'].split()) for s in segs)} words")
alice = sorted(by_speaker.get("macro|alice@example.test", []), key=lambda s: s["startedAt"])
bob = by_speaker.get("macro|bob@example.test", [])
w, errors, total = wer(" ".join(s["content"] for s in alice))
print(f"live transcript (alice) WER vs {count} reference sentences: {w:.1f}% ({errors}/{total} words)")
print(f"noise-only participant (bob) segments: {len(bob)}  (expected 0)")
print("segment fields:", sorted({k for s in segments for k in s if not k.startswith('_')}))
print("timestamps ordered:", all(a["startedAt"] <= a["endedAt"] for a in alice),
      "| streamStartedAt set:", all(s.get("streamStartedAt") for s in alice))
print("embedding present:", sum(1 for s in alice if s.get("embedding")), "of", len(alice))
print("distinct diarizedSpeakerId (alice):", len({s.get("diarizedSpeakerId") for s in alice}))

rec = json.loads((out / "recording-transcription.json").read_text())
w2, e2, t2 = wer(rec["text"])
print(f"stored recording re-transcribed: WER {w2:.1f}% ({e2}/{t2}); "
      f"speech {rec['duration_after_vad']}s of {rec['duration']}s")
print("\nreadable transcript (alice):")
for s in alice:
    print(f"  [{s['startedAt'][11:19]}] {s['content']}")
