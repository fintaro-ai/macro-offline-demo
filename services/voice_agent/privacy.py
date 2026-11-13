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
            record.msg = "voice SDK diagnostic suppressed"
            record.args = ()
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
