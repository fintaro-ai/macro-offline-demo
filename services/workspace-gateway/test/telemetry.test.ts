import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from 'bun:test';
import { Telemetry } from '@macro-inc/observability';
import { context, propagation, trace } from '@opentelemetry/api';
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks';
import { W3CTraceContextPropagator } from '@opentelemetry/core';
import {
  BasicTracerProvider,
  InMemorySpanExporter,
  SimpleSpanProcessor,
} from '@opentelemetry/sdk-trace-base';
import { call, type Gateway, startGateway } from './harness';

const exporter = new InMemorySpanExporter();

// The server provider's setup (`@macro-inc/observability/server`), with an
// in-memory exporter instead of OTLP.
beforeAll(async () => {
  await Telemetry.init({
    serviceName: 'workspace-gateway-test',
    environment: 'test',
    enabled: async () => true,
    tracingProvider: (resource, _getUserId, sampling) => {
      const provider = new BasicTracerProvider({
        resource,
        sampler: sampling,
        spanProcessors: [new SimpleSpanProcessor(exporter)],
      });
      context.setGlobalContextManager(
        new AsyncLocalStorageContextManager().enable()
      );
      propagation.setGlobalPropagator(new W3CTraceContextPropagator());
      trace.setGlobalTracerProvider(provider);
      return provider;
    },
  });
});

let gateway: Gateway;
beforeEach(() => {
  exporter.reset();
  gateway = startGateway();
});
afterEach(() => gateway.stop());

const TRACE_ID = '4bf92f3577b34da6a3ce929d0e0e4736';
const TRACEPARENT = `00-${TRACE_ID}-00f067aa0ba902b7-01`;

describe('tracing', () => {
  test('span fields never hold an email or a Macro user id', async () => {
    await call(gateway, 'GET', '/workspace/me');
    await call(gateway, 'POST', '/workspace/team/aufgabe', {
      body: { an: 'it', text: 'Hallo' },
    });
    await call(gateway, 'GET', '/workspace/me', { session: 'neu' });
    await call(gateway, 'GET', '/workspace/team', { session: 'it' });

    const spans = exporter.getFinishedSpans();
    expect(spans.length).toBeGreaterThan(0);
    const values = spans.flatMap((span) =>
      Object.values(span.attributes).map(String)
    );
    for (const value of values) {
      expect(value).not.toContain('@');
      expect(value).not.toContain('macro|');
    }
    const personIds = spans
      .map((span) => span.attributes['workspace.person_id'])
      .filter((id) => id !== undefined);
    expect(personIds).toContain('vertrieb1');
  });

  test('the browser trace continues through the gateway into Macro', async () => {
    const response = await gateway.app.request('/workspace/me', {
      headers: { authorization: 'Bearer vertrieb', traceparent: TRACEPARENT },
    });
    expect(response.status).toBe(200);

    const toMacro = gateway.macro.requests.map((r) => r.traceparent);
    expect(toMacro.length).toBeGreaterThan(0);
    for (const traceparent of toMacro) {
      expect(traceparent).toStartWith(`00-${TRACE_ID}-`);
    }

    const request = exporter
      .getFinishedSpans()
      .find((span) => span.name === 'workspace.request');
    expect(request?.spanContext().traceId).toBe(TRACE_ID);
    expect(request?.attributes['http.route']).toBe('/workspace/me');
  });

  test('the frame reads record that Paperclip is not connected', async () => {
    await call(gateway, 'GET', '/workspace/team');
    await call(gateway, 'GET', '/workspace/insel');
    const spans = exporter.getFinishedSpans();

    const team = spans.find((span) => span.name === 'workspace.team');
    expect(team?.attributes['workspace.paperclip']).toBe('not_connected');
    expect(team?.attributes['workspace.team.member_count']).toBe(3);

    const island = spans.find((span) => span.name === 'workspace.island');
    expect(island?.attributes['workspace.paperclip']).toBe('not_connected');
  });

  test('a server error marks the request span as failed', async () => {
    gateway.macro.stop();
    await call(gateway, 'GET', '/workspace/me');
    const request = exporter
      .getFinishedSpans()
      .find((span) => span.name === 'workspace.request');
    expect(request?.attributes['http.response.status_code']).toBe(502);
    expect(request?.status.code).toBe(2);
  });
});
