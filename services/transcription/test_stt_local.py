import json
import math
import unittest
from unittest.mock import patch

import httpx
import numpy as np
from livekit import rtc
from livekit.agents import APIConnectionError, APIStatusError, stt

import stt_local
from stt_local import (
    OpenAICompatibleSTT,
    SttConfig,
    SttQualityPolicy,
    build_stt,
    filter_segments,
    rms_dbfs,
    segment_rejection,
)

POLICY = SttQualityPolicy()


def seg(text, avg_logprob=-0.2, no_speech_prob=0.01, compression_ratio=1.2):
    return {
        "text": text,
        "avg_logprob": avg_logprob,
        "no_speech_prob": no_speech_prob,
        "compression_ratio": compression_ratio,
    }


def frame(seconds=2.0, amplitude=8000, rate=16000):
    n = int(seconds * rate)
    t = np.arange(n) / rate
    samples = (amplitude * np.sin(2 * math.pi * 220 * t)).astype(np.int16)
    return rtc.AudioFrame(
        data=samples.tobytes(), sample_rate=rate, num_channels=1, samples_per_channel=n
    )


class SegmentRejectionTest(unittest.TestCase):
    def test_keeps_confident_speech(self):
        self.assertIsNone(segment_rejection(seg("Guten Morgen zusammen, los geht's."), POLICY))

    def test_drops_subtitle_credits_regardless_of_confidence(self):
        for text in (
            "Untertitel der Amara.org-Community",
            "Untertitel im Auftrag des ZDF, 2021",
            "Untertitelung des ZDF für funk, 2017",
            "Copyright WDR 2020",
        ):
            self.assertEqual(
                segment_rejection(seg(text, avg_logprob=-0.05, no_speech_prob=0.0), POLICY),
                "subtitle_artefact",
                text,
            )

    def test_drops_segments_whisper_scores_as_non_speech(self):
        self.assertEqual(
            segment_rejection(seg("Das ist ein Satz.", avg_logprob=-1.2, no_speech_prob=0.9), POLICY),
            "no_speech",
        )

    def test_confident_text_survives_a_high_no_speech_probability(self):
        # Whisper's rule needs *both* signals: a clear sentence stays.
        self.assertIsNone(
            segment_rejection(seg("Das ist ein Satz.", avg_logprob=-0.3, no_speech_prob=0.9), POLICY)
        )

    def test_drops_very_low_confidence_text(self):
        self.assertEqual(
            segment_rejection(seg("Blubber", avg_logprob=-2.0, no_speech_prob=0.1), POLICY),
            "low_confidence",
        )

    def test_drops_repetition_loops(self):
        self.assertEqual(
            segment_rejection(seg("ja ja ja ja ja ja ja ja ja ja"), POLICY), "repetition"
        )
        self.assertEqual(
            segment_rejection(seg("Hallo", compression_ratio=3.1), POLICY), "repetition"
        )

    def test_sign_off_phrase_needs_confidence(self):
        self.assertEqual(
            segment_rejection(seg("Vielen Dank fürs Zuschauen!", avg_logprob=-0.9), POLICY),
            "unconfirmed_phrase",
        )
        self.assertIsNone(
            segment_rejection(
                seg("Vielen Dank fürs Zuschauen!", avg_logprob=-0.1, no_speech_prob=0.02), POLICY
            )
        )

    def test_empty_text_is_dropped(self):
        self.assertEqual(segment_rejection(seg("   "), POLICY), "empty")

    def test_missing_scores_do_not_crash_and_keep_plain_text(self):
        self.assertIsNone(segment_rejection({"text": "Ein ganz normaler Satz."}, POLICY))

    def test_filter_reports_reasons(self):
        kept, rejected = filter_segments(
            [seg("Guten Tag."), seg("Untertitel der Amara.org-Community")], POLICY
        )
        self.assertEqual([s["text"] for s in kept], ["Guten Tag."])
        self.assertEqual(rejected, {"subtitle_artefact": 1})


class LevelTest(unittest.TestCase):
    def test_silence_is_minus_infinity(self):
        self.assertEqual(rms_dbfs(np.zeros(100, dtype=np.int16)), -math.inf)

    def test_full_scale_square_is_about_zero_dbfs(self):
        self.assertAlmostEqual(rms_dbfs(np.full(100, 32767, dtype=np.int16)), 0.0, places=2)


class ConfigTest(unittest.TestCase):
    def test_requires_base_url(self):
        with self.assertRaisesRegex(RuntimeError, "STT_BASE_URL"):
            SttConfig.from_env({})

    def test_defaults_to_german_turbo_without_api_key(self):
        config = SttConfig.from_env({"STT_BASE_URL": "http://whisper:8000/v1/"})
        self.assertEqual(config.base_url, "http://whisper:8000/v1")
        self.assertEqual(config.language, "de")
        self.assertEqual(config.model, "large-v3-turbo")
        self.assertIsNone(config.api_key)

    def test_auto_language_means_detect(self):
        config = SttConfig.from_env({"STT_BASE_URL": "http://w/v1", "STT_LANGUAGE": "auto"})
        self.assertIsNone(config.language)

    def test_policy_overrides_come_from_env(self):
        config = SttConfig.from_env({"STT_BASE_URL": "http://w/v1", "STT_MIN_RMS_DBFS": "-40"})
        self.assertEqual(config.policy.min_rms_dbfs, -40.0)


class BuildSttTest(unittest.TestCase):
    def test_openai_compatible_provider(self):
        built = build_stt({"STT_PROVIDER": "openai-compatible", "STT_BASE_URL": "http://w/v1"})
        self.assertIsInstance(built, OpenAICompatibleSTT)
        self.assertFalse(built.capabilities.streaming)

    def test_unknown_provider_fails_loudly(self):
        with self.assertRaisesRegex(RuntimeError, "unknown STT_PROVIDER"):
            build_stt({"STT_PROVIDER": "whisperr"})

    def test_missing_provider_disables_worker_start(self):
        with patch("livekit.agents.inference.STT") as create:
            for env in ({}, {"STT_PROVIDER": ""}, {"STT_PROVIDER": "  "}):
                with self.subTest(env=env):
                    with self.assertRaisesRegex(RuntimeError, "STT_PROVIDER is required"):
                        build_stt(env)
            create.assert_not_called()

    def test_explicit_livekit_inference_uses_deepgram(self):
        with patch("livekit.agents.inference.STT", return_value="inference-stt") as create:
            self.assertEqual(build_stt({"STT_PROVIDER": "livekit-inference"}), "inference-stt")
        args, kwargs = create.call_args
        self.assertEqual(args, ("deepgram/nova-3",))
        self.assertEqual(kwargs["language"], "multi")
        self.assertTrue(kwargs["extra_kwargs"]["diarize"])


class RecognizeTest(unittest.IsolatedAsyncioTestCase):
    def make(self, handler, **config):
        client = httpx.AsyncClient(
            transport=httpx.MockTransport(handler), base_url="http://whisper/v1"
        )
        return OpenAICompatibleSTT(
            SttConfig(base_url="http://whisper/v1", **config), http_client=client
        )

    async def test_returns_filtered_german_text_with_duration(self):
        seen = {}

        def handler(request: httpx.Request) -> httpx.Response:
            seen["path"] = request.url.path
            seen["auth"] = request.headers.get("authorization")
            seen["body"] = request.content
            return httpx.Response(
                200,
                json={
                    "language": "de",
                    "segments": [
                        seg("Guten Tag zusammen."),
                        seg("Untertitel der Amara.org-Community"),
                    ],
                },
            )

        recognizer = self.make(handler)
        event = await recognizer.recognize(frame(2.0))

        self.assertEqual(seen["path"], "/v1/audio/transcriptions")
        self.assertIsNone(seen["auth"], "no API key must not invent an Authorization header")
        self.assertIn(b'name="language"', seen["body"])
        self.assertIn(b"verbose_json", seen["body"])
        alt = event.alternatives[0]
        self.assertEqual(alt.text, "Guten Tag zusammen.")
        self.assertEqual(str(alt.language), "de")
        self.assertAlmostEqual(alt.end_time - alt.start_time, 2.0, places=2)
        self.assertGreater(alt.confidence, 0.5)

    async def test_sends_bearer_token_only_when_configured(self):
        seen = {}

        def handler(request):
            seen["auth"] = request.headers.get("authorization")
            return httpx.Response(200, json={"segments": []})

        client = httpx.AsyncClient(
            transport=httpx.MockTransport(handler),
            base_url="http://whisper/v1",
            headers={"Authorization": "Bearer token-from-env"},
        )
        recognizer = OpenAICompatibleSTT(
            SttConfig(base_url="http://whisper/v1", api_key="token-from-env"), http_client=client
        )
        await recognizer.recognize(frame())
        self.assertEqual(seen["auth"], "Bearer token-from-env")

    async def test_near_silence_never_reaches_the_server(self):
        def handler(request):
            raise AssertionError("server must not be called for silence")

        recognizer = self.make(handler)
        for amplitude in (0, 2):
            event = await recognizer.recognize(frame(3.0, amplitude=amplitude))
            self.assertEqual(event.alternatives, [])

    async def test_too_short_audio_is_skipped(self):
        def handler(request):
            raise AssertionError("server must not be called")

        event = await self.make(handler).recognize(frame(0.1))
        self.assertEqual(event.alternatives, [])

    async def test_all_segments_rejected_yields_no_alternative(self):
        recognizer = self.make(
            lambda r: httpx.Response(
                200, json={"segments": [seg("Untertitel der Amara.org-Community")]}
            )
        )
        self.assertEqual((await recognizer.recognize(frame())).alternatives, [])

    async def test_server_without_segments_falls_back_to_plain_text(self):
        recognizer = self.make(lambda r: httpx.Response(200, json={"text": " Hallo Welt. "}))
        self.assertEqual((await recognizer.recognize(frame())).alternatives[0].text, "Hallo Welt.")

    async def test_http_error_is_an_api_status_error(self):
        recognizer = self.make(lambda r: httpx.Response(503, text="busy"))
        with self.assertRaises(APIStatusError) as ctx:
            await recognizer._recognize_impl(frame())
        self.assertTrue(ctx.exception.retryable)

    async def test_unreachable_endpoint_is_a_connection_error(self):
        def handler(request):
            raise httpx.ConnectError("refused")

        with self.assertRaises(APIConnectionError):
            await self.make(handler)._recognize_impl(frame())

    async def test_language_is_fixed_to_config_even_for_multi_requests(self):
        seen = {}

        def handler(request):
            seen["body"] = request.content
            return httpx.Response(200, json={"segments": [seg("Hallo.")]})

        await self.make(handler, language="de").recognize(frame(), language="multi")
        self.assertIn(b"\r\n\r\nde\r\n", seen["body"])


class FallbackTest(unittest.IsolatedAsyncioTestCase):
    def make(self, primary, fallback, **config):
        self.now = 1000.0
        self.calls = {"primary": 0, "fallback": 0}

        def wrap(name, handler):
            def inner(request):
                self.calls[name] += 1
                return handler(request)

            return inner

        cfg = SttConfig(
            base_url="http://primary/v1",
            api_key="primary-key",
            fallback_base_url="http://fallback/v1",
            fallback_api_key="fallback-key",
            **config,
        )
        return OpenAICompatibleSTT(
            cfg,
            http_client=httpx.AsyncClient(
                transport=httpx.MockTransport(wrap("primary", primary)),
                base_url=cfg.base_url,
                headers={"Authorization": "Bearer primary-key"},
            ),
            fallback_http_client=httpx.AsyncClient(
                transport=httpx.MockTransport(wrap("fallback", fallback)),
                base_url=cfg.fallback_base_url,
                headers={"Authorization": "Bearer fallback-key"},
            ),
            clock=lambda: self.now,
        )

    @staticmethod
    def ok(request):
        return httpx.Response(200, json={"segments": [seg("Hallo.")]})

    @staticmethod
    def refused(request):
        raise httpx.ConnectError("refused")

    async def test_config_reads_fallback_env(self):
        config = SttConfig.from_env(
            {
                "STT_BASE_URL": "http://p/v1",
                "STT_API_KEY": "k",
                "STT_FALLBACK_BASE_URL": "https://gw/v1/",
            }
        )
        self.assertEqual(config.fallback_base_url, "https://gw/v1")
        self.assertEqual(config.fallback_model, "whisper-1")
        self.assertEqual(config.fallback_api_key, "k")
        config = SttConfig.from_env(
            {
                "STT_BASE_URL": "http://p/v1",
                "STT_API_KEY": "k",
                "STT_FALLBACK_BASE_URL": "https://gw/v1",
                "STT_FALLBACK_MODEL": "m",
                "STT_FALLBACK_API_KEY": "fk",
            }
        )
        self.assertEqual((config.fallback_model, config.fallback_api_key), ("m", "fk"))
        self.assertIsNone(SttConfig.from_env({"STT_BASE_URL": "http://p/v1"}).fallback_base_url)

    async def test_unreachable_primary_uses_fallback_with_its_model_and_key(self):
        seen = {}

        def fallback(request):
            seen["auth"] = request.headers["authorization"]
            seen["body"] = request.content
            return self.ok(request)

        r = self.make(self.refused, fallback)
        event = await r.recognize(frame())
        self.assertEqual(event.alternatives[0].text, "Hallo.")
        self.assertEqual(seen["auth"], "Bearer fallback-key")
        self.assertIn(b"whisper-1", seen["body"])
        self.assertNotIn(b"large-v3-turbo", seen["body"])
        self.assertEqual(r.model, "large-v3-turbo")

    async def test_timeout_falls_back(self):
        def slow(request):
            raise httpx.ReadTimeout("slow")

        r = self.make(slow, self.ok)
        self.assertEqual((await r.recognize(frame())).alternatives[0].text, "Hallo.")

    async def test_primary_5xx_and_429_fall_back(self):
        for status in (500, 503, 429):
            r = self.make(lambda req, s=status: httpx.Response(s), self.ok)
            event = await r.recognize(frame())
            self.assertEqual(event.alternatives[0].text, "Hallo.", status)
            self.assertEqual(self.calls, {"primary": 1, "fallback": 1})

    async def test_primary_4xx_does_not_fall_back(self):
        r = self.make(lambda req: httpx.Response(400, text="bad"), self.ok)
        with self.assertRaises(APIStatusError) as ctx:
            await r._recognize_impl(frame())
        self.assertEqual(ctx.exception.status_code, 400)
        self.assertEqual(self.calls["fallback"], 0)

    async def test_fallback_failure_raises_the_fallback_error(self):
        r = self.make(self.refused, lambda req: httpx.Response(502))
        with self.assertRaises(APIStatusError) as ctx:
            await r._recognize_impl(frame())
        self.assertEqual(ctx.exception.status_code, 502)
        r = self.make(self.refused, self.refused)
        with self.assertRaises(APIConnectionError):
            await r._recognize_impl(frame())

    async def test_without_fallback_behaviour_is_unchanged(self):
        def handler(request):
            raise httpx.ConnectError("refused")

        client = httpx.AsyncClient(
            transport=httpx.MockTransport(handler), base_url="http://primary/v1"
        )
        r = OpenAICompatibleSTT(SttConfig(base_url="http://primary/v1"), http_client=client)
        with self.assertRaises(APIConnectionError):
            await r._recognize_impl(frame())
        self.assertIsNone(r._fallback_client)

    async def test_primary_gets_short_connect_timeout_only_with_fallback(self):
        with_fb = OpenAICompatibleSTT(
            SttConfig(base_url="http://p/v1", fallback_base_url="http://f/v1")
        )
        without = OpenAICompatibleSTT(SttConfig(base_url="http://p/v1"))
        self.assertEqual(with_fb._client.timeout.connect, 3.0)
        self.assertEqual(with_fb._client.timeout.read, 120.0)
        self.assertEqual(without._client.timeout.connect, 10.0)
        await with_fb.aclose()
        await without.aclose()

    async def test_circuit_breaker_skips_primary_then_probes_again(self):
        state = {"up": False}

        def primary(request):
            if not state["up"]:
                raise httpx.ConnectError("refused")
            return self.ok(request)

        r = self.make(primary, self.ok)
        with self.assertLogs("macro-transcriber.stt", "WARNING") as logs:
            await r.recognize(frame())
            self.assertEqual(self.calls, {"primary": 1, "fallback": 1})
            self.now += 30
            await r.recognize(frame())
            self.assertEqual(self.calls, {"primary": 1, "fallback": 2})
            # Window over, primary still down: probed once, window restarts.
            self.now += 31
            await r.recognize(frame())
            self.assertEqual(self.calls, {"primary": 2, "fallback": 3})
            self.now += 61
            state["up"] = True
            await r.recognize(frame())
            self.assertEqual(self.calls, {"primary": 3, "fallback": 3})
            await r.recognize(frame())
            self.assertEqual(self.calls, {"primary": 4, "fallback": 3})
        text = "\n".join(logs.output)
        self.assertEqual(text.count("primary STT failed"), 1)
        self.assertEqual(text.count("primary STT recovered"), 1)
        self.assertNotIn("key", text)
        self.assertNotIn("Hallo", text)


if __name__ == "__main__":
    unittest.main()
