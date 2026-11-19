"""Consume an actual Rust CallService heartbeat serialization without wall time."""
import json
from pathlib import Path
from unittest.mock import patch

import pytest

from control import Control


def test_rust_worker_response_relative_budgets():
    # Producer: call::domain::service::test::voice_participant::
    # worker_response_uses_database_relative_budgets_despite_wall_clock_offset.
    value = json.loads((Path(__file__).parent / "fixtures/rust-worker-control.json").read_text())
    for offset in (-3600, 3600):
        with patch("time.time", return_value=946684800 + offset):
            control = Control.parse(value)
        assert control.expires_in_seconds == 123.5
        assert control.lease_seconds == 7.25
        assert control.version == 7
        assert control.identity == f"bot|{control.generation}"
    del value["expiresInSeconds"]
    with pytest.raises(KeyError):
        Control.parse(value)
