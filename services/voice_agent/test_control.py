"""Grant renewal never overwrites the worker's observed speaking state."""
from types import SimpleNamespace

import pytest

from control import Controller
from test_vccli_media import CONTROL


@pytest.mark.asyncio
async def test_grant_request_does_not_report_connecting(monkeypatch):
    sent = []
    class Response:
        status = 200
        async def __aenter__(self):
            return self
        async def __aexit__(self, *args):
            pass
        async def json(self):
            return {'synthetic': True}
    class HTTP:
        def post(self, url, **kwargs):
            sent.append(kwargs['json'])
            return Response()
        async def close(self):
            pass
    monkeypatch.setattr('control.aiohttp.ClientSession', lambda **kwargs: HTTP())
    config = SimpleNamespace(control_url='http://127.0.0.1', control_secret='synthetic', owner_binding=None)
    controller = Controller(config, 'call', 'generation', 'worker', 'dispatch')
    controller.owner_token = 'synthetic'
    assert await controller.grant(CONTROL) == {'synthetic': True}
    assert len(sent) == 1 and 'observedStatus' not in sent[0]
    assert sent[0]['controlVersion'] == CONTROL.version
    await controller.aclose()
