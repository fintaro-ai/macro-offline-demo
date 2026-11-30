"""Regression checks for background inference routing."""

import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CALL_SITES = {
    "crates/agent_session/src/outbound/activity_summarizer.rs": "ACTIVITY_SUMMARY_MODEL",
    "crates/universal_input/src/outbound.rs": "EXTRACTION_MODEL",
    "crates/universal_input/src/outbound/temporal.rs": "EXTRACTION_MODEL",
    "crates/universal_input/src/outbound/thread_due_date.rs": "EXTRACTION_MODEL",
}


class GatewayModelRoutes(unittest.TestCase):
    def test_router_does_not_pin_the_gateway_to_an_operator_host(self) -> None:
        router = (ROOT / "crates/agent/src/model/router.rs").read_text()
        self.assertNotIn("servas.ai", router)

    def assert_gateway_request(self, source: str, declarations: str, constant: str):
        request = re.search(
            rf"(complete_with_\w+)\s*\(\s*(?:super::)?{constant},", source
        )
        self.assertIsNotNone(request, f"missing request using {constant}")
        declaration = re.search(rf'const {constant}: &str = "([^"]+)"', declarations)
        self.assertIsNotNone(declaration, f"missing model declaration for {constant}")
        self.assertTrue(
            declaration[1].startswith("openai/"), f"unapproved model: {declaration[1]}"
        )
        self.assertEqual(request[1], "complete_with_openai_gateway")

    def test_background_calls_use_an_approved_gateway_model(self):
        extraction = (ROOT / "crates/universal_input/src/outbound.rs").read_text()
        for path, constant in CALL_SITES.items():
            with self.subTest(path=path):
                source = (ROOT / path).read_text()
                declarations = extraction if f"super::{constant}," in source else source
                self.assert_gateway_request(source, declarations, constant)

    def test_fireworks_model_bait_fails_the_same_check(self):
        with self.assertRaisesRegex(AssertionError, "unapproved model"):
            self.assert_gateway_request(
                "complete_with_openai_gateway(MODEL,",
                'const MODEL: &str = "fireworks/bait";',
                "MODEL",
            )


if __name__ == "__main__":
    unittest.main()
