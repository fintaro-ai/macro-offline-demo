"""Kleiner Motor für Supertonic 3 (ONNX, nur Prozessor). Eine Stimme ist eine Mischung der zehn mitgelieferten Stimmen F1–F5 und M1–M5."""
import json, os, numpy as np, onnxruntime as ort
from supertonic.core import UnicodeProcessor, get_latent_mask

class Motor:
    def __init__(s, ordner, faeden=1):
        o = ort.SessionOptions(); o.intra_op_num_threads = faeden; o.inter_op_num_threads = 1; o.add_session_config_entry('session.intra_op.allow_spinning', '0')
        L = lambda n: ort.InferenceSession(f'{ordner}/onnx/{n}.onnx', o, providers=['CPUExecutionProvider'])
        s.dauer, s.lesen, s.schritt, s.klang = map(L, ('duration_predictor', 'text_encoder', 'vector_estimator', 'vocoder')); s.zeichen = UnicodeProcessor(f'{ordner}/onnx/unicode_indexer.json')
        c = json.load(open(f'{ordner}/onnx/tts.json')); s.sr = c['ae']['sample_rate']; s.bc = c['ae']['base_chunk_size']; s.cc = c['ttl']['chunk_compress_factor']; s.ld = c['ttl']['latent_dim']; s.ordner = ordner; s.st = {}

    def stimme(s, mischung):
        """mischung: {'F1': .6, 'F3': .4}"""
        for n in mischung:
            if n not in s.st: j = json.load(open(f'{s.ordner}/voice_styles/{n}.json')); s.st[n] = [np.array(j[k]['data'], dtype=np.float32).reshape(j[k]['dims']) for k in ('style_ttl', 'style_dp')]
        g = sum(mischung.values()); return [sum(np.float32(a / g) * s.st[n][i] for n, a in mischung.items()) for i in (0, 1)]

    def sprich(s, text, stimme, schritte=16, tempo=1.0, keim=0, mehr=0.0):
        # mehr: zusätzliche Sekunden. Kurze Sätze plant das Modell sonst zu hastig
        ttl, dp = stimme; ids, mask = s.zeichen([text], 'de'); d = s.dauer.run(None, {'text_ids': ids, 'style_dp': dp, 'text_mask': mask})[0]; n = int(float(np.asarray(d).reshape(-1)[0]) / tempo * s.sr + mehr * s.sr)
        em = s.lesen.run(None, {'text_ids': ids, 'style_ttl': ttl, 'text_mask': mask})[0]; T = (n + s.bc * s.cc - 1) // (s.bc * s.cc); m = get_latent_mask(np.array([n]), s.bc, s.cc)[:, :, :T]
        x = np.random.default_rng(keim).standard_normal((1, s.ld * s.cc, T)).astype(np.float32) * m; f = lambda v: np.full(1, v, np.float32)
        for k in range(schritte): x = s.schritt.run(None, {'noisy_latent': x, 'text_emb': em, 'style_ttl': ttl, 'text_mask': mask, 'latent_mask': m, 'current_step': f(k), 'total_step': f(schritte)})[0]
        return np.asarray(s.klang.run(None, {'latent': x})[0]).reshape(-1)[:n]
