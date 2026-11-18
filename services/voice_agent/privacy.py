"""Shared diagnostics redaction at the backend and executor boundaries."""
import logging
import os

os.environ["LIVEKIT_TELEMETRY_ALLOW_PII"] = "false"
os.environ["OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT"] = "false"


class PrivateSDKLogs(logging.Filter):
    """Provider exceptions may contain complete raw events, including audio/text."""
    def filter(self, record):
        source = record.pathname.replace("\\", "/")
        if (record.name.startswith(("livekit", "openai", "aiohttp", "httpx", "httpcore", "asyncio"))
                or any(part in source for part in ("/livekit/", "/openai/", "/aiohttp/", "/httpx/", "/httpcore/"))):
            # Preserve only fixed categories. Exception messages and arbitrary
            # logger extras can contain provider events, credentials or audio.
            if not (record.msg == "voice SDK diagnostic category=%s cause=%s"
                    and isinstance(record.args, tuple) and len(record.args) == 2
                    and all(isinstance(value, str) for value in record.args)
                    and record.args[0] in {"sdk", "provider", "agent_activity", "agent_session", "audio_generation"}
                    and record.args[1] in {"none", "timeout", "cancelled", "connection", "provider_status", "provider", "invalid_value", "runtime", "error"}):
                category = "sdk"
                for suffix, value in (
                    ("/llm/_realtime/openai.py", "provider"),
                    ("/voice/agent_activity.py", "agent_activity"),
                    ("/voice/agent_session.py", "agent_session"),
                    ("/voice/generation.py", "audio_generation"),
                ):
                    if source.endswith(suffix):
                        category = value
                        break
                cause = "none"
                if record.exc_info is not None and record.exc_info[0] is not None:
                    cause = {
                        "TimeoutError": "timeout", "CancelledError": "cancelled",
                        "ConnectionError": "connection", "APIConnectionError": "connection",
                        "APIStatusError": "provider_status", "APIError": "provider",
                        "ValueError": "invalid_value", "RuntimeError": "runtime",
                    }.get(record.exc_info[0].__name__, "error")
                record.msg = "voice SDK diagnostic category=%s cause=%s"
                record.args = (category, cause)
            record.exc_info = None
            record.exc_text = None
            record.stack_info = None
            for key in list(record.__dict__):
                if key not in logging.LogRecord("", 0, "", 0, "", (), None).__dict__:
                    del record.__dict__[key]
        return True


def install_private_logging():
    # Filter at each output handler, including CLI handlers installed after import.
    for handler in logging.getLogger().handlers:
        handler.addFilter(PrivateSDKLogs())
    logging.getLogger("livekit").setLevel(logging.ERROR)
    logging.getLogger("openai").setLevel(logging.CRITICAL)


# Install before importing the SDK. The factory attaches a filter to the actual
# originating logger, so it also applies after Logger.makeRecord adds `extra`
# fields and before CLI handlers created later can format the record.
_private_filter = PrivateSDKLogs()
_previous_factory = logging.getLogRecordFactory()


def private_record_factory(*args, **kwargs):
    record = _previous_factory(*args, **kwargs)
    logging.getLogger(record.name).addFilter(_private_filter)
    return record


logging.setLogRecordFactory(private_record_factory)
