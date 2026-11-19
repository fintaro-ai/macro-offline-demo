import os

import pytest

from config import Config


@pytest.fixture
def voice_environment(monkeypatch):
    environment = {
        "VOICE_NEWAPI_BASE_URL": "https://gateway.invalid/v1",
        "VOICE_NEWAPI_KEY": "synthetic-provider-credential",
        "VOICE_NEWAPI_MODEL": "explicit-realtime-model",
        "VOICE_CONTROL_URL": "http://127.0.0.1:8080",
        "VOICE_CONTROL_SECRET": "synthetic-control-credential",
        "VOICE_GATEWAY_QUOTA_APPROVED": "1",
    }
    monkeypatch.setattr(os, "environ", environment)
    return environment


@pytest.mark.parametrize("base", [
    "https:///v1",
    "https://",
    "https://gateway.invalid:not-a-port/v1",
    "https://gateway.invalid:65536/v1",
    "https://gateway.invalid:-1/v1",
    "https://[::1/v1",
    "https://gateway.invalid /v1",
    "https://gateway.invalid/\nv1",
    "https://synthetic-user:synthetic-password@gateway.invalid/v1",
    "https://gateway.invalid/v1?credential=synthetic-query",
    "https://gateway.invalid/v1#synthetic-fragment",
])
def test_invalid_provider_url_fails_before_transport_without_echoing_values(voice_environment, base):
    voice_environment["VOICE_NEWAPI_BASE_URL"] = base
    with pytest.raises(ValueError) as error:
        Config.from_env()
    assert str(error.value) == "invalid provider URL"
    assert base not in str(error.value)
    assert voice_environment["VOICE_NEWAPI_KEY"] not in str(error.value)
    assert voice_environment["VOICE_CONTROL_SECRET"] not in str(error.value)


@pytest.mark.parametrize("base", [
    "ftp://127.0.0.1/v1",
    "file://localhost/v1",
    "//127.0.0.1/v1",
])
def test_local_provider_rejects_non_websocket_schemes(voice_environment, base):
    voice_environment["VOICE_LOCAL_TEST_ONLY"] = "1"
    voice_environment["VOICE_NEWAPI_BASE_URL"] = base
    with pytest.raises(ValueError, match="invalid provider URL"):
        Config.from_env()


@pytest.mark.parametrize("base", [
    "http://127.0.0.1:8081/v1",
    "https://localhost:8443/v1",
    "ws://[::1]:8081/v1/realtime",
    "wss://127.0.0.1:8443/custom/realtime",
])
def test_local_provider_accepts_explicit_loopback_transport(voice_environment, base):
    voice_environment["VOICE_LOCAL_TEST_ONLY"] = "1"
    voice_environment["VOICE_NEWAPI_BASE_URL"] = base
    config = Config.from_env()
    assert config.base_url == base
    assert config.model == "explicit-realtime-model"
    assert config.test_only


def test_real_provider_keeps_explicit_https_and_approval_requirement(voice_environment):
    config = Config.from_env()
    assert config.base_url == "https://gateway.invalid/v1"
    assert config.model == "explicit-realtime-model"
    assert not config.test_only
    assert voice_environment["VOICE_NEWAPI_KEY"] not in repr(config)
    assert voice_environment["VOICE_CONTROL_SECRET"] not in repr(config)

    voice_environment["VOICE_NEWAPI_BASE_URL"] = "wss://gateway.invalid/v1/realtime"
    with pytest.raises(ValueError, match="explicit HTTPS and gateway quota approval"):
        Config.from_env()

    voice_environment["VOICE_NEWAPI_BASE_URL"] = "https://gateway.invalid/v1"
    voice_environment.pop("VOICE_GATEWAY_QUOTA_APPROVED")
    with pytest.raises(ValueError, match="explicit HTTPS and gateway quota approval"):
        Config.from_env()


@pytest.mark.parametrize("url", ["http://backend.invalid", "https://user:secret@backend.invalid",
                                  "https://backend.invalid?credential=synthetic"])
def test_owner_proof_never_uses_remote_plaintext_or_embedded_credentials(voice_environment, url):
    voice_environment["VOICE_CONTROL_URL"] = url
    with pytest.raises(ValueError, match="invalid control URL"):
        Config.from_env()
