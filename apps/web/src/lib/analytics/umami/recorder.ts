/**
 * Umami heatmap recorder, shipped with the app. Click coordinates and scroll
 * depth per route pattern; no element text, no session replay.
 *
 * Adapted from `src/recorder/index.js` of Umami v3.5.0
 * (https://github.com/umami-software/umami, MIT; see UMAMI-LICENSE.txt,
 * Copyright (c) 2022 Umami Software, Inc.). rrweb and the replay half are
 * removed. Upstream sends `location.href` (lines 523 and 572); this sends the
 * route pattern, because Macro paths contain ids.
 */

import { fireAndForget } from '@core/util/fireAndForget';

export interface UmamiRecorderConfig {
  hostUrl: string;
  websiteId: string;
  /** The cache token `/api/send` returned; `/api/record` refuses without it. */
  sessionCache: () => string | undefined;
  currentPattern: () => string;
}

type HeatmapEvent = Record<string, unknown>;

const FLUSH_EVENT_COUNT = 20;
const FLUSH_INTERVAL_MS = 5000;
const SCROLL_DELAY_MS = 400;
const MAX_SESSION_WAIT_ATTEMPTS = 50;

const measure = (element: Element | null): { w: number; h: number } => {
  if (!element) return { w: 0, h: 0 };
  const rect = element.getBoundingClientRect();
  return {
    w: Math.max(element.scrollWidth, rect.width),
    h: Math.max(element.scrollHeight, rect.height),
  };
};

async function postHeatmap(
  endpoint: string,
  body: string,
  cache: string,
  keepalive: boolean
) {
  try {
    await fetch(endpoint, {
      keepalive,
      method: 'POST',
      body,
      headers: { 'Content-Type': 'application/json', 'x-umami-cache': cache },
      credentials: 'omit',
    });
  } catch {
    // Reporting never disturbs the app.
  }
}

/** Starts recording once umami has a session; returns a stop function. */
export function startUmamiRecorder(config: UmamiRecorderConfig): () => void {
  const hostBase = config.hostUrl.replace(/\/$/, '');
  const endpoint = `${hostBase}/api/record`;
  const configEndpoint = `${hostBase}/api/websites/${config.websiteId}/recorder`;

  let stopped = false;
  let teardown: (() => void) | undefined;

  const begin = () => {
    if (stopped) return;
    let buffer: HeatmapEvent[] = [];
    let flushTimer: ReturnType<typeof setTimeout> | undefined;
    let scrollTimer: ReturnType<typeof setTimeout> | undefined;
    let scrollPattern = config.currentPattern();
    let maxScrollPct = 0;
    let flushedScrollPct = 0;

    const flush = (keepalive = false) => {
      if (flushTimer) clearTimeout(flushTimer);
      flushTimer = undefined;
      const cache = config.sessionCache();
      if (buffer.length === 0 || !cache) return;
      const events = buffer;
      buffer = [];
      const body = JSON.stringify({
        type: 'heatmap',
        payload: {
          website: config.websiteId,
          events,
          timestamp: Math.floor(Date.now() / 1000),
        },
      });
      fireAndForget(
        postHeatmap(endpoint, body, cache, keepalive && body.length < 60_000),
        'umami.heatmap'
      );
    };

    const queue = (event: HeatmapEvent) => {
      buffer.push({ ...event, timestamp: Date.now() });
      if (buffer.length >= FLUSH_EVENT_COUNT) {
        flush();
        return;
      }
      if (flushTimer) clearTimeout(flushTimer);
      flushTimer = setTimeout(() => flush(), FLUSH_INTERVAL_MS);
    };

    const page = () => {
      const scrolling = document.scrollingElement ?? document.documentElement;
      const size = measure(scrolling);
      return {
        pageW: Math.max(size.w, measure(document.body).w),
        pageH: Math.max(size.h, measure(document.body).h),
        scrollLeft: scrolling.scrollLeft,
        scrollTop: scrolling.scrollTop,
      };
    };

    const flushScroll = () => {
      if (maxScrollPct <= 0 || maxScrollPct <= flushedScrollPct) return;
      const { pageW, pageH } = page();
      queue({
        type: 'scroll',
        url: scrollPattern,
        scrollPct: maxScrollPct,
        viewportW: window.innerWidth,
        viewportH: window.innerHeight,
        pageW,
        pageH,
      });
      flushedScrollPct = maxScrollPct;
      maxScrollPct = 0;
    };

    const onClick = (event: MouseEvent) => {
      if (!event.isTrusted || event.button !== 0) return;
      const { pageW, pageH, scrollLeft, scrollTop } = page();
      const pageX = Number.isFinite(event.pageX)
        ? event.pageX
        : event.clientX + scrollLeft;
      const pageY = Number.isFinite(event.pageY)
        ? event.pageY
        : event.clientY + scrollTop;
      queue({
        type: 'click',
        url: config.currentPattern(),
        x: Math.round(event.clientX),
        y: Math.round(event.clientY),
        pageX: Math.round(pageX),
        pageY: Math.round(pageY),
        pageW: Math.max(pageW, Math.ceil(pageX)),
        pageH: Math.max(pageH, Math.ceil(pageY)),
        viewportW: window.innerWidth,
        viewportH: window.innerHeight,
      });
    };

    const onScroll = () => {
      if (scrollTimer) return;
      scrollTimer = setTimeout(() => {
        scrollTimer = undefined;
        const { pageH, scrollTop } = page();
        const pct = Math.max(
          0,
          Math.min(
            100,
            Math.round(
              ((scrollTop + window.innerHeight) / Math.max(1, pageH)) * 100
            )
          )
        );
        if (pct > maxScrollPct) maxScrollPct = pct;
        // A new route pattern starts a new scroll record.
        const pattern = config.currentPattern();
        if (pattern !== scrollPattern) {
          flushScroll();
          scrollPattern = pattern;
          flushedScrollPct = 0;
        }
        flushScroll();
      }, SCROLL_DELAY_MS);
    };

    const onHidden = () => {
      if (document.visibilityState !== 'hidden') return;
      flushScroll();
      flush(true);
    };

    window.addEventListener('scroll', onScroll, {
      passive: true,
      capture: true,
    });
    document.addEventListener('click', onClick, {
      capture: true,
      passive: true,
    });
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('pagehide', onHidden);

    teardown = () => {
      window.removeEventListener('scroll', onScroll, true);
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('pagehide', onHidden);
      if (scrollTimer) clearTimeout(scrollTimer);
      if (flushTimer) clearTimeout(flushTimer);
      buffer = [];
    };
  };

  const waitForSession = (attempts = 0) => {
    if (stopped || attempts > MAX_SESSION_WAIT_ATTEMPTS) return;
    if (config.sessionCache()) {
      begin();
      return;
    }
    setTimeout(() => waitForSession(attempts + 1), 100);
  };

  const bootstrap = async () => {
    try {
      const response = await fetch(configEndpoint, { credentials: 'omit' });
      if (!response.ok) return;
      const data = (await response.json()) as {
        enabled?: boolean;
        heatmapEnabled?: boolean;
        heatmapSampleRate?: number;
      } | null;
      if (!data?.enabled || data.heatmapEnabled !== true) return;
      const rate =
        typeof data.heatmapSampleRate === 'number'
          ? data.heatmapSampleRate
          : 0.15;
      if (rate < 1 && Math.random() > rate) return;
    } catch {
      return;
    }
    waitForSession();
  };

  fireAndForget(bootstrap(), 'umami.recorder');

  return () => {
    stopped = true;
    teardown?.();
  };
}
