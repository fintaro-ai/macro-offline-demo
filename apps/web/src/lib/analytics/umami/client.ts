/**
 * Umami tracker, shipped with the app instead of loaded from the Umami host.
 *
 * Adapted from `src/tracker/index.ts` of Umami v3.5.0
 * (https://github.com/umami-software/umami, MIT; see UMAMI-LICENSE.txt,
 * Copyright (c) 2022 Umami Software, Inc.).
 *
 * Why a module and not a script: in the desktop app, script code has access to
 * Tauri IPC, so a script loaded from another host would be an entry point. The
 * only thing that leaves the app is `POST /api/send` to the configured host.
 *
 * Differences from upstream: no script tag or `data-*` configuration, no error
 * collector, no history hooks (the app reports page views itself, as route
 * patterns), no title, referrer or URL of the page. The click hook only reads
 * `data-umami-event` attributes.
 */

import { fireAndForget } from '@core/util/fireAndForget';
import { allowedProperties } from './properties';

export interface UmamiClientConfig {
  hostUrl: string;
  websiteId: string;
  /** The channel: `web`, `windows`, `macos`, `linux`. */
  tag: string;
  /** Host name reported to Umami (the desktop app reports the web origin's). */
  hostname: string;
  /** Pseudonymous id; never an email or the plain account id. */
  distinctId: string;
  /** The build's version, so usage can be split by release. */
  appVersion: string;
  /** Collect Web Vitals. */
  performance: boolean;
}

type Payload = Record<string, unknown>;
type EventValue = string | number | boolean;
type MetricEntry = PerformanceEntry & {
  activationStart: number;
  hadRecentInput: boolean;
  interactionId: number;
  responseStart: number;
  value: number;
};

const EVENT_ATTRIBUTE = 'data-umami-event';
const EVENT_DATA_PREFIX = /^data-umami-event-([\w-]+)$/;

export interface UmamiClient {
  /** Reports a page view for this route pattern. */
  pageView(pattern: string): Promise<void>;
  event(
    pattern: string,
    name: string,
    data?: Record<string, EventValue>
  ): Promise<void>;
  /** The cache token `/api/send` returned; `/api/record` requires it. */
  sessionCache(): string | undefined;
  /** Stops all reporting and removes listeners. */
  stop(): void;
}

export function createUmamiClient(
  config: UmamiClientConfig,
  currentPattern: () => string
): UmamiClient {
  const endpoint = `${config.hostUrl.replace(/\/$/, '')}/api/send`;
  const screenSize = `${window.screen.width}x${window.screen.height}`;
  const appVersion = /^[\w.+-]{1,50}$/.test(config.appVersion)
    ? config.appVersion
    : 'unknown';
  let cache: string | undefined;
  let disabled = false;
  let stopped = false;
  let identified = false;

  const payload = (pattern: string): Payload => ({
    website: config.websiteId,
    screen: screenSize,
    language: navigator.language,
    hostname: config.hostname,
    url: pattern,
    tag: config.tag,
    id: config.distinctId,
    data: { appVersion },
  });

  const send = async (body: Payload, type: string): Promise<void> => {
    if (stopped || disabled) return;
    try {
      const response = await fetch(endpoint, {
        keepalive: true,
        method: 'POST',
        body: JSON.stringify({ type, payload: body }),
        headers: {
          'Content-Type': 'application/json',
          'x-umami-website-id': config.websiteId,
          'x-umami-hostname': config.hostname,
          ...(cache !== undefined && { 'x-umami-cache': cache }),
        },
        credentials: 'omit',
      });
      const data = (await response.json()) as {
        cache?: string;
        disabled?: boolean;
      } | null;
      if (data) {
        disabled = !!data.disabled;
        cache = data.cache;
      }
    } catch {
      // Reporting never disturbs the app.
    }
  };

  const identify = async (pattern: string) => {
    if (identified) return;
    identified = true;
    // No data: the id alone links the visits; nothing about the person.
    await send(payload(pattern), 'identify');
  };

  const onClick = (event: MouseEvent) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const element = target.closest(`[${EVENT_ATTRIBUTE}]`);
    const name = element?.getAttribute(EVENT_ATTRIBUTE);
    if (!element || !name) return;
    const data: Record<string, EventValue> = {};
    for (const attribute of element.getAttributeNames()) {
      const match = EVENT_DATA_PREFIX.exec(attribute);
      const value = match && element.getAttribute(attribute);
      if (match?.[1] && value !== null) data[match[1]] = value;
    }
    fireAndForget(client.event(currentPattern(), name, data), 'umami.click');
  };
  document.addEventListener('click', onClick, true);

  const stopPerformance = config.performance
    ? initPerformance((metrics) =>
        send({ ...payload(currentPattern()), ...metrics }, 'performance')
      )
    : undefined;

  const client: UmamiClient = {
    async pageView(pattern) {
      await identify(pattern);
      await send(payload(pattern), 'event');
    },
    async event(pattern, name, data) {
      await identify(pattern);
      await send(
        {
          ...payload(pattern),
          name,
          data: { ...allowedProperties(data, name), appVersion },
        },
        'event'
      );
    },
    sessionCache: () => cache,
    stop() {
      stopped = true;
      document.removeEventListener('click', onClick, true);
      stopPerformance?.();
    },
  };
  return client;
}

/**
 * Web Vitals, as upstream measures them: TTFB, FCP, LCP, CLS and INP once per
 * page load, sent when the page is hidden or after ten seconds.
 */
function initPerformance(
  report: (metrics: Record<string, number>) => void
): () => void {
  const metrics: Record<string, number> = {};
  const observers: PerformanceObserver[] = [];
  let sent = false;
  const started = performance.now();
  let timeout: ReturnType<typeof setTimeout> | undefined;

  const observe = (
    type: string,
    callback: (entry: MetricEntry) => void,
    extra: Record<string, unknown> = {}
  ) => {
    try {
      const observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as MetricEntry[]) callback(entry);
      });
      observer.observe({ type, buffered: true, ...extra });
      observers.push(observer);
    } catch {
      // Not supported in this webview.
    }
  };

  observe('navigation', (entry) => {
    metrics.ttfb = Math.max(
      entry.responseStart - (entry.activationStart || 0),
      0
    );
  });
  observe('paint', (entry) => {
    if (entry.name === 'first-contentful-paint') metrics.fcp = entry.startTime;
  });
  observe('largest-contentful-paint', (entry) => {
    metrics.lcp = entry.startTime;
  });

  // CLS: worst session window (gap under 1 s, at most 5 s long).
  let windowValue = 0;
  let windowEntries: MetricEntry[] = [];
  observe('layout-shift', (entry) => {
    if (entry.hadRecentInput) return;
    const first = windowEntries[0];
    const last = windowEntries[windowEntries.length - 1];
    if (
      first &&
      last &&
      entry.startTime - last.startTime - last.duration < 1000 &&
      entry.startTime - first.startTime < 5000
    ) {
      windowValue += entry.value;
      windowEntries.push(entry);
    } else {
      windowValue = entry.value;
      windowEntries = [entry];
    }
    if (windowValue > (metrics.cls ?? 0)) metrics.cls = windowValue;
  });

  // INP: 98th percentile of interaction durations.
  const interactions = new Map<number, number>();
  observe(
    'event',
    (entry) => {
      if (!entry.interactionId) return;
      const known = interactions.get(entry.interactionId) ?? 0;
      if (entry.duration > known) {
        interactions.set(entry.interactionId, entry.duration);
      }
    },
    { durationThreshold: 40 }
  );

  const flush = () => {
    if (sent) return;
    sent = true;
    if (timeout) clearTimeout(timeout);
    const durations = [...interactions.values()].sort((a, b) => b - a);
    if (durations.length > 0) {
      const index = Math.floor(Math.max(durations.length, 10) * 0.02);
      metrics.inp = durations[Math.min(index, durations.length - 1)] ?? 0;
    }
    metrics.duration = Math.round(performance.now() - started);
    report({ ...metrics });
  };
  const onHidden = () => {
    if (document.visibilityState === 'hidden') flush();
  };
  timeout = setTimeout(flush, 10_000);
  document.addEventListener('visibilitychange', onHidden, true);
  window.addEventListener('pagehide', flush);

  return () => {
    sent = true;
    if (timeout) clearTimeout(timeout);
    for (const observer of observers) observer.disconnect();
    document.removeEventListener('visibilitychange', onHidden, true);
    window.removeEventListener('pagehide', flush);
  };
}
