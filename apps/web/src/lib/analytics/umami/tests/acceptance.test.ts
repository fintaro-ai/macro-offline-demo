import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createUmamiClient } from '../client';
import { allowedProperties } from '../properties';
import { startUmamiRecorder } from '../recorder';

const hostUrl = 'https://umami.test';
const fetchMock = vi.fn<typeof fetch>();
let stop: (() => void) | undefined;

beforeEach(() => {
  vi.useFakeTimers();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  stop?.();
  stop = undefined;
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('Umami event properties', () => {
  it('keeps known labels and drops free text even when it is one word', () => {
    expect(
      allowedProperties({ entityType: 'md', source: 'Confidential' })
    ).toEqual({
      entityType: 'md',
    });
  });

  it('keeps email, UUID and free text out of attributed clicks', async () => {
    fetchMock.mockImplementation(async () =>
      Response.json({ cache: 'test-cache' })
    );
    const client = createUmamiClient(
      {
        hostUrl,
        websiteId: '00000000-0000-4000-8000-000000000001',
        tag: 'web',
        hostname: 'macro.test',
        distinctId: 'test-pseudonym',
        appVersion: 'test',
        performance: false,
      },
      () => '/channel/:id'
    );
    stop = () => client.stop();

    const button = document.createElement('button');
    button.setAttribute('data-umami-event', 'open_view');
    button.setAttribute('data-umami-event-source', 'launcher');
    button.setAttribute('data-umami-event-email', 'test@example.test');
    button.setAttribute(
      'data-umami-event-id',
      '00000000-0000-4000-8000-000000000002'
    );
    button.setAttribute(
      'data-umami-event-title',
      'Synthetic confidential title'
    );
    document.body.append(button);
    button.click();
    await vi.advanceTimersByTimeAsync(0);

    const eventBody = fetchMock.mock.calls
      .map(([, options]) => JSON.parse(String(options?.body)))
      .find((body) => body.type === 'event');
    expect(eventBody?.payload.data).toEqual({
      source: 'launcher',
      appVersion: 'test',
    });
  });
});

describe('Umami heatmaps', () => {
  beforeEach(() => {
    fetchMock.mockImplementation(async () =>
      Response.json({
        enabled: true,
        heatmapEnabled: true,
        heatmapSampleRate: 1,
      })
    );
  });

  it('uses only the allowed collection POST endpoints', async () => {
    stop = startUmamiRecorder({
      hostUrl,
      websiteId: '00000000-0000-4000-8000-000000000001',
      sessionCache: () => 'test-cache',
      currentPattern: () => '/channel/:id',
    });
    await vi.advanceTimersByTimeAsync(0);
    window.dispatchEvent(new Event('scroll'));
    await vi.advanceTimersByTimeAsync(5400);

    const requests = fetchMock.mock.calls.map(([url, options]) => ({
      method: options?.method ?? 'GET',
      path: new URL(String(url)).pathname,
    }));
    expect(requests).toContainEqual({ method: 'POST', path: '/api/record' });
    expect(requests).toEqual(
      requests.filter(
        ({ method, path }) =>
          method === 'POST' &&
          ['/api/send', '/api/batch', '/api/record'].includes(path)
      )
    );
  });

  it('attributes the first scroll after navigation to the new route pattern', async () => {
    let pattern = '/channel/:id';
    stop = startUmamiRecorder({
      hostUrl,
      websiteId: '00000000-0000-4000-8000-000000000001',
      sessionCache: () => 'test-cache',
      currentPattern: () => pattern,
    });
    await vi.advanceTimersByTimeAsync(0);

    pattern = '/task/:id';
    window.dispatchEvent(new Event('scroll'));
    await vi.advanceTimersByTimeAsync(5400);

    const request = fetchMock.mock.calls.find(
      ([url, options]) =>
        url === `${hostUrl}/api/record` && options?.method === 'POST'
    );
    const body = request && JSON.parse(String(request[1]?.body));
    expect(body?.type).toBe('heatmap');
    expect(body?.payload.events).toMatchObject([
      { type: 'scroll', url: '/task/:id' },
    ]);
  });
});
