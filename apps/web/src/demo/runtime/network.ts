import { isModelProviderUrl } from '../agent/backend/provider-host';
import { isFontCatalogUrl } from '../studio/fonts/catalog';
import { trackDemoWork } from './activity';
import { demoWindowUrl, strayAppUrl, toDemoAppUrl } from './app-url';
import { classifyUrl } from './classify';
import { notifyBlockedNavigation } from './notify';
import { announceDemoWindow } from './opened-windows';
import { DemoEventSource, DemoWebSocket } from './realtime';
import { handleDemoRequest } from './router';
import { detach } from './timing';

/**
 * Replaces the page's network entry points so that demo URLs are answered
 * by the in-page router, the page's own assets load as usual, and nothing
 * else is ever contacted. Must run before any app module evaluates: some
 * capture `fetch` or `WebSocket` when they load.
 */

const NATIVE_FETCH = window.fetch.bind(window);
const NATIVE_OPEN = window.open.bind(window);
const NativeXMLHttpRequest = window.XMLHttpRequest;
const NativeWebSocket = window.WebSocket;
const NativeEventSource = window.EventSource;
const nativeSendBeacon = navigator.sendBeacon?.bind(navigator);

function withAbort<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) {
    // The work rejects too (the router checks the signal); nobody awaits it.
    work.catch(() => undefined);
    return Promise.reject(signal.reason);
  }
  return new Promise<T>((resolve, reject) => {
    const abort = () => reject(signal.reason);
    signal.addEventListener('abort', abort, { once: true });
    work.then(
      (value) => {
        signal.removeEventListener('abort', abort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener('abort', abort);
        reject(error);
      }
    );
  });
}

const STREAMING_TYPES = /^(text\/event-stream|application\/x-ndjson)\b/;

/**
 * A streamed body (`sse`, `ndjson`) that errors with the abort reason when
 * the request's signal aborts, as a network body does: "Stop generating"
 * aborts the fetch, and the stream must stop with it.
 */
function abortableBody(response: Response, signal: AbortSignal): Response {
  const contentType = response.headers.get('content-type') ?? '';
  if (!response.body || !STREAMING_TYPES.test(contentType)) return response;
  const reader = response.body.getReader();
  let onAbort = () => {};
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      onAbort = () => {
        try {
          controller.error(signal.reason);
        } catch {
          // Already closed.
        }
        reader.cancel(signal.reason).catch(() => undefined);
      };
      if (signal.aborted) onAbort();
      else signal.addEventListener('abort', onAbort, { once: true });
    },
    async pull(controller) {
      const { done, value } = await reader.read();
      if (signal.aborted) return;
      if (done) {
        signal.removeEventListener('abort', onAbort);
        controller.close();
      } else {
        controller.enqueue(value);
      }
    },
    cancel(reason) {
      signal.removeEventListener('abort', onAbort);
      return reader.cancel(reason);
    },
  });
  return new Response(body, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
}

/** Answers a demo or third-party request in the page. */
export async function fetchInPage(request: Request): Promise<Response> {
  const response = abortableBody(
    await trackDemoWork(withAbort(handleDemoRequest(request), request.signal)),
    request.signal
  );
  // A constructed Response has an empty url; callers read it like a fetched
  // one. Configurable, as on a native response: the app's response observers
  // copy a response whose own properties they cannot redefine, and that copy
  // would lose the headers.
  Object.defineProperty(response, 'url', {
    value: request.url,
    configurable: true,
  });
  return response;
}

async function demoFetch(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  const target = input instanceof Request ? input.url : input;
  if (classifyUrl(target).kind === 'local') return NATIVE_FETCH(input, init);
  return fetchInPage(new Request(input, init));
}

/**
 * The one request that leaves the page: the live agent's call to the model
 * provider the presenter gave a key (`agent/backend/anthropic.ts`). Anything
 * but the provider's endpoints is refused before a request starts; no
 * cookies or referrer go with it. Every other caller keeps `demoFetch`.
 */
export function fetchModelProvider(
  url: string,
  init: RequestInit
): Promise<Response> {
  if (!isModelProviderUrl(url)) {
    return Promise.reject(new Error('[demo] not a model provider endpoint'));
  }
  return NATIVE_FETCH(url, {
    ...init,
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
  });
}

/**
 * The Branding Studio's optional font catalog (`studio/fonts/catalog.ts`):
 * the Fontsource family list and latin woff2 files on jsDelivr, fetched only
 * after a presenter turns the catalog on. Anything but those exact addresses
 * is refused before a request starts; no cookies or referrer go with it.
 */
export function fetchFontCatalog(
  url: string,
  signal?: AbortSignal
): Promise<Response> {
  if (!isFontCatalogUrl(url)) {
    return Promise.reject(new Error('[demo] not a font catalog address'));
  }
  return NATIVE_FETCH(url, {
    signal,
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    mode: 'cors',
  });
}

type DemoXhrState = {
  method: string;
  url: string;
  headers: Headers;
  readyState: number;
  status: number;
  statusText: string;
  responseHeaders: Headers;
  body: ArrayBuffer | undefined;
  responseURL: string;
  aborted: boolean;
  abort: AbortController;
};

function decodeText(body: ArrayBuffer | undefined): string {
  return body ? new TextDecoder().decode(body) : '';
}

/** Per-instance state of XMLHttpRequests the demo answers. */
const XHR_STATE = new WeakMap<XMLHttpRequest, DemoXhrState>();

/**
 * XMLHttpRequest whose demo requests never reach the network. Local URLs
 * keep the native behavior; the native object is still the instance, so
 * `upload` events and handler properties work for both.
 */
class DemoXMLHttpRequest extends NativeXMLHttpRequest {
  override open(
    method: string,
    url: string | URL,
    async = true,
    username?: string | null,
    password?: string | null
  ): void {
    if (classifyUrl(url).kind === 'local') {
      XHR_STATE.delete(this);
      super.open(method, url, async, username, password);
      return;
    }
    if (!async) {
      throw new DOMException(
        'Synchronous requests to the demo backend are not supported',
        'InvalidAccessError'
      );
    }
    XHR_STATE.set(this, {
      method: method.toUpperCase(),
      url: new URL(String(url), document.baseURI).href,
      headers: new Headers(),
      readyState: NativeXMLHttpRequest.OPENED,
      status: 0,
      statusText: '',
      responseHeaders: new Headers(),
      body: undefined,
      responseURL: '',
      aborted: false,
      abort: new AbortController(),
    });
    this.dispatchEvent(new Event('readystatechange'));
  }

  override setRequestHeader(name: string, value: string): void {
    const state = XHR_STATE.get(this);
    if (state) state.headers.append(name, value);
    else super.setRequestHeader(name, value);
  }

  override send(body?: Document | XMLHttpRequestBodyInit | null): void {
    const state = XHR_STATE.get(this);
    if (!state) {
      super.send(body);
      return;
    }
    detach(sendInPage(this, state, body), `XHR ${state.method} ${state.url}`);
  }

  override abort(): void {
    const state = XHR_STATE.get(this);
    if (!state) {
      super.abort();
      return;
    }
    if (state.aborted || state.readyState === NativeXMLHttpRequest.DONE) return;
    state.aborted = true;
    state.abort.abort();
    state.readyState = NativeXMLHttpRequest.UNSENT;
    this.dispatchEvent(new ProgressEvent('abort'));
    this.dispatchEvent(new ProgressEvent('loadend'));
  }

  override getResponseHeader(name: string): string | null {
    const state = XHR_STATE.get(this);
    return state
      ? state.responseHeaders.get(name)
      : super.getResponseHeader(name);
  }

  override getAllResponseHeaders(): string {
    const state = XHR_STATE.get(this);
    if (!state) return super.getAllResponseHeaders();
    let headers = '';
    state.responseHeaders.forEach((value, name) => {
      headers += `${name}: ${value}\r\n`;
    });
    return headers;
  }
}

function progress(type: string, loaded = 0, total = loaded): ProgressEvent {
  return new ProgressEvent(type, {
    lengthComputable: true,
    loaded,
    total,
  });
}

async function sendInPage(
  xhr: XMLHttpRequest,
  state: DemoXhrState,
  body?: Document | XMLHttpRequestBodyInit | null
): Promise<void> {
  const hasBody = state.method !== 'GET' && state.method !== 'HEAD';
  const requestBody =
    body instanceof Document ? undefined : (body ?? undefined);
  const request = new Request(state.url, {
    method: state.method,
    headers: state.headers,
    body: hasBody ? requestBody : undefined,
    signal: state.abort.signal,
    credentials: xhr.withCredentials ? 'include' : 'same-origin',
  });

  // Upload events fire only for a request body, as on the network.
  const uploadSize =
    hasBody && requestBody !== undefined
      ? (await request.clone().arrayBuffer()).byteLength
      : undefined;
  if (state.aborted) return;

  xhr.dispatchEvent(progress('loadstart'));
  if (uploadSize !== undefined) {
    xhr.upload.dispatchEvent(progress('loadstart', 0, uploadSize));
  }

  let response: Response;
  try {
    response = await fetchInPage(request);
  } catch (error) {
    if (state.aborted) return;
    state.readyState = NativeXMLHttpRequest.DONE;
    xhr.dispatchEvent(new Event('readystatechange'));
    xhr.dispatchEvent(progress('error'));
    xhr.dispatchEvent(progress('loadend'));
    console.warn('[demo] XHR failed', error);
    return;
  }

  // Uploads finish at once: report them complete before the response.
  if (uploadSize !== undefined) {
    for (const type of ['progress', 'load', 'loadend']) {
      xhr.upload.dispatchEvent(progress(type, uploadSize, uploadSize));
    }
  }

  const buffer = await response.arrayBuffer();
  if (state.aborted) return;
  state.status = response.status;
  state.statusText = response.statusText;
  state.responseHeaders = response.headers;
  state.responseURL = state.url;
  state.body = buffer;

  for (const readyState of [
    NativeXMLHttpRequest.HEADERS_RECEIVED,
    NativeXMLHttpRequest.LOADING,
  ]) {
    state.readyState = readyState;
    xhr.dispatchEvent(new Event('readystatechange'));
  }
  xhr.dispatchEvent(progress('progress', buffer.byteLength));
  state.readyState = NativeXMLHttpRequest.DONE;
  xhr.dispatchEvent(new Event('readystatechange'));
  xhr.dispatchEvent(progress('load', buffer.byteLength));
  xhr.dispatchEvent(progress('loadend', buffer.byteLength));
}

function demoResponse(xhr: XMLHttpRequest, state: DemoXhrState): unknown {
  const type = xhr.responseType;
  if (state.readyState !== NativeXMLHttpRequest.DONE || !state.body) {
    return type === '' || type === 'text' ? '' : null;
  }
  if (type === 'arraybuffer') return state.body;
  if (type === 'blob') {
    return new Blob([state.body], {
      type: state.responseHeaders.get('content-type') ?? '',
    });
  }
  if (type === 'json') {
    try {
      return JSON.parse(decodeText(state.body));
    } catch {
      return null;
    }
  }
  if (type === 'document') return null;
  return decodeText(state.body);
}

// The response accessors are native properties, so they are redefined on
// the subclass prototype rather than overridden in the class body.
const XHR_ACCESSORS: Record<
  string,
  (xhr: XMLHttpRequest, state: DemoXhrState) => unknown
> = {
  readyState: (_xhr, state) => state.readyState,
  status: (_xhr, state) => state.status,
  statusText: (_xhr, state) => state.statusText,
  responseURL: (_xhr, state) => state.responseURL,
  responseText: (_xhr, state) => decodeText(state.body),
  responseXML: () => null,
  response: demoResponse,
};

for (const [name, read] of Object.entries(XHR_ACCESSORS)) {
  const native = Object.getOwnPropertyDescriptor(
    NativeXMLHttpRequest.prototype,
    name
  );
  Object.defineProperty(DemoXMLHttpRequest.prototype, name, {
    configurable: true,
    get(this: XMLHttpRequest) {
      const state = XHR_STATE.get(this);
      return state ? read(this, state) : native?.get?.call(this);
    },
  });
}

function patchSockets(): void {
  window.WebSocket = new Proxy(NativeWebSocket, {
    construct(target, args: [string | URL, (string | string[])?]) {
      if (classifyUrl(args[0]).kind === 'local')
        return Reflect.construct(target, args);
      // A DemoWebSocket is a WebSocket to callers that check.
      return new DemoWebSocket(args[0], args[1]);
    },
  });
  Object.setPrototypeOf(DemoWebSocket.prototype, NativeWebSocket.prototype);

  if (NativeEventSource) {
    window.EventSource = new Proxy(NativeEventSource, {
      construct(target, args: [string | URL, EventSourceInit?]) {
        if (classifyUrl(args[0]).kind === 'local')
          return Reflect.construct(target, args);
        return new DemoEventSource(args[0], args[1]);
      },
    });
  }
}

function patchBeaconAndPopups(): void {
  if (nativeSendBeacon) {
    Object.defineProperty(navigator, 'sendBeacon', {
      configurable: true,
      value(url: string | URL, data?: BodyInit | null): boolean {
        if (classifyUrl(url).kind === 'local')
          return nativeSendBeacon(url, data);
        const request = new Request(new URL(String(url), document.baseURI), {
          method: 'POST',
          body: data ?? undefined,
        });
        detach(fetchInPage(request), 'sendBeacon');
        return true;
      },
    });
  }

  window.open = (url?: string | URL, target?: string, features?: string) => {
    if (url === undefined || url === '' || classifyUrl(url).kind === 'local') {
      const stray = url ? demoWindowUrl(String(url)) : undefined;
      const child = NATIVE_OPEN(stray ?? url, target, features);
      // `noopener` opens return null; the tab is open all the same.
      if (url) announceDemoWindow(stray ?? String(url));
      return child ? guardChildWindow(child) : child;
    }
    const href = String(url);
    if (classifyUrl(href).kind === 'demo') {
      detach(openDemoResource(href, false), 'open demo resource');
    } else {
      notifyBlockedNavigation('OPEN', href);
    }
    return null;
  };
}

/**
 * The demo's one deliberate way out: a new tab on a page of the web that the
 * visitor asked for with a click or key press (a web link file in the Drive,
 * `web-link/web-link-preview.tsx`). The tab opens without `opener` and
 * `referrer`, so it learns nothing of the demo, and the demo itself never
 * loads the page. Without a user gesture, or for anything but an http(s) page
 * outside the demo, it opens nothing and answers false.
 */
export function openExternalSite(href: string): boolean {
  const { kind, url } = classifyUrl(href);
  if (kind !== 'external' || !url) return false;
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
  if (navigator.userActivation && !navigator.userActivation.isActive) {
    return false;
  }
  NATIVE_OPEN(url.href, '_blank', 'noopener,noreferrer');
  return true;
}

/** Opens or downloads a demo-served file through a blob URL. */
async function openDemoResource(
  href: string,
  download: boolean | string
): Promise<void> {
  const response = await fetchInPage(new Request(href));
  if (!response.ok) {
    notifyBlockedNavigation('LINK', href);
    return;
  }
  const blobUrl = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = blobUrl;
  if (download !== false)
    link.download = typeof download === 'string' ? download : '';
  else link.target = '_blank';
  link.rel = 'noopener';
  link.click();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
}

/**
 * Where a navigation to a demo URL lands: a redirect answer (`redirect()`
 * in `reply.ts`, e.g. an SSO start that returns to the app) is followed
 * into the page; a file is shown from a blob URL; anything else is blocked.
 */
async function demoNavigationTarget(href: string): Promise<string | undefined> {
  const response = await fetchInPage(new Request(href));
  const location = response.headers.get('location');
  if (response.status >= 300 && response.status < 400 && location) {
    const next = toDemoAppUrl(new URL(location, href).href);
    if (classifyUrl(next).kind === 'local') return next;
    notifyBlockedNavigation('NAVIGATE', next);
    return undefined;
  }
  if (!response.ok) {
    notifyBlockedNavigation('NAVIGATE', href);
    return undefined;
  }
  const blobUrl = URL.createObjectURL(await response.blob());
  setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
  return blobUrl;
}

/**
 * Sends `win` to `url` (as the app wrote it) if it stays in the demo;
 * `onBlocked` otherwise.
 */
function navigateWithin(win: Window, url: string, onBlocked: () => void): void {
  const href = new URL(url, document.baseURI).href;
  const { kind } = classifyUrl(href);
  if (kind === 'local') {
    // An app path (`/app/form/<id>/respond`, the Forms preview) is no file
    // on a static host or on disk: it lands on this page's hash route. The
    // URL as written counts, since `null/app/…` (a page opened from disk
    // where the origin is `null`) resolves into the page's folder.
    const next = demoWindowUrl(url) ?? href;
    announceDemoWindow(next);
    win.location.assign(next);
    return;
  }
  if (kind === 'external') {
    notifyBlockedNavigation('NAVIGATE', href);
    onBlocked();
    return;
  }
  detach(
    demoNavigationTarget(href).then((next) => {
      if (next) win.location.assign(next);
      else onBlocked();
    }),
    'demo navigation'
  );
}

type DemoNavigateEvent = Event & {
  readonly destination: {
    readonly url: string;
    readonly sameDocument: boolean;
  };
  readonly hashChange: boolean;
  readonly downloadRequest: string | null;
};

/**
 * Loads the demo page at `next`, a URL of this page with another hash route.
 * The caller asked for a new document (an error page's "back to the app"),
 * and a hash change alone would keep the old one.
 */
function loadDemoPage(next: string): void {
  const page = location.href.split('#', 1)[0];
  window.location.assign(next);
  if (next.split('#', 1)[0] === page) window.location.reload();
}

/**
 * Script navigations (`location.href = …`, `location.assign`, checkout and
 * OAuth redirects) never leave the page: the Navigation API cancels those
 * to other hosts. Link clicks and form posts are stopped earlier, by
 * `guardLinks` and `guardForms`. Browsers without the Navigation API rely
 * on the handlers answering with in-app URLs (`demoAppUrl`).
 */
function guardNavigations(): void {
  const navigation = (window as { navigation?: EventTarget }).navigation;
  navigation?.addEventListener('navigate', (event) => {
    const navigate = event as DemoNavigateEvent;
    const href = navigate.destination.url;
    const { kind } = classifyUrl(href);
    if (!navigate.cancelable) return;
    if (kind === 'local') {
      // The app's own web paths (`/app/…`) are not files on a static host.
      const stray =
        navigate.destination.sameDocument || navigate.downloadRequest !== null
          ? undefined
          : strayAppUrl(href);
      if (!stray) return;
      navigate.preventDefault();
      loadDemoPage(stray);
      return;
    }
    navigate.preventDefault();
    if (kind === 'external') {
      notifyBlockedNavigation('NAVIGATE', href);
      return;
    }
    // A redirect into the app is followed; a file opens beside the app.
    detach(
      demoNavigationTarget(href).then((next) => {
        if (!next) return;
        if (!next.startsWith('blob:')) {
          window.location.assign(next);
          return;
        }
        const link = document.createElement('a');
        link.href = next;
        link.target = '_blank';
        link.rel = 'noopener';
        link.click();
      }),
      'demo navigation'
    );
  });
}

/**
 * A window the app opened empty to navigate later (`window.open('')`, then
 * `tab.location.href = url`, so popup blockers allow it). The new window's
 * first document fires no navigate event, so its `location` is wrapped:
 * demo and third-party destinations go through `navigateWithin`, and a
 * blocked one closes the window.
 */
function guardChildWindow(child: Window): Window {
  const send = (url: unknown) =>
    navigateWithin(child, String(url), () => child.close());
  const bound = (target: object, property: PropertyKey) => {
    const value: unknown = Reflect.get(target, property);
    return typeof value === 'function' ? value.bind(target) : value;
  };
  // Location's own members cannot be proxied (they are unforgeable), so the
  // window hands out a stand-in that reads through to the real one.
  const location = new Proxy(
    {
      assign: send,
      replace: send,
      get href() {
        return child.location.href;
      },
      set href(value: string) {
        send(value);
      },
      toString: () => child.location.href,
    },
    {
      get(target, property) {
        return property in target
          ? Reflect.get(target, property)
          : bound(child.location, property);
      },
      set(_target, property, value) {
        if (property === 'href') send(value);
        else Reflect.set(child.location, property, value);
        return true;
      },
    }
  );
  return new Proxy(child, {
    get(target, property) {
      if (property === 'location') return location;
      return bound(target, property);
    },
    set(target, property, value) {
      if (property === 'location') send(value);
      else Reflect.set(target, property, value);
      return true;
    },
  });
}

function anchorOf(
  target: EventTarget | null
): HTMLAnchorElement | SVGAElement | null {
  if (!(target instanceof Element)) return null;
  const anchor = target.closest('a[href]');
  return anchor instanceof HTMLAnchorElement || anchor instanceof SVGAElement
    ? anchor
    : null;
}

function guardLinks(event: MouseEvent): void {
  const anchor = anchorOf(event.target);
  if (!anchor) return;
  const href =
    anchor instanceof HTMLAnchorElement ? anchor.href : anchor.href.baseVal;
  const { kind } = classifyUrl(href);
  if (kind === 'local') {
    const stray =
      anchor instanceof HTMLAnchorElement && anchor.hasAttribute('download')
        ? undefined
        : strayAppUrl(href);
    if (!stray) return;
    event.preventDefault();
    const newTab =
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      (anchor instanceof HTMLAnchorElement && anchor.target === '_blank');
    if (newTab) NATIVE_OPEN(stray, '_blank', 'noopener');
    else window.location.assign(stray);
    return;
  }

  event.preventDefault();
  if (kind === 'demo') {
    const download =
      anchor instanceof HTMLAnchorElement && anchor.hasAttribute('download')
        ? anchor.download
        : false;
    detach(openDemoResource(href, download), 'open demo link');
    return;
  }
  notifyBlockedNavigation('LINK', href);
}

function guardForms(event: SubmitEvent): void {
  const form = event.target;
  if (!(form instanceof HTMLFormElement)) return;
  if (classifyUrl(form.action).kind === 'local') return;
  event.preventDefault();
  notifyBlockedNavigation('FORM', form.action);
}

/** Installs every network replacement. Idempotent per page. */
export function installDemoNetwork(): void {
  window.fetch = demoFetch;
  window.XMLHttpRequest = DemoXMLHttpRequest;
  patchSockets();
  patchBeaconAndPopups();
  document.addEventListener('click', guardLinks, true);
  document.addEventListener('auxclick', guardLinks, true);
  document.addEventListener('submit', guardForms, true);
  guardNavigations();
}
