import { classifyUrl } from './classify';
import { normalizeIssuePath, recordDemoIssue } from './diagnostics';
import { fetchInPage } from './network';
import { hasExternalRoutes } from './router';
import { detach } from './timing';

/**
 * `<img src>`, `<video src>` and friends load without fetch, so demo URLs in
 * them would reach DNS. Setting such a source through a property or
 * `setAttribute` shows a blank placeholder, then the file the demo router
 * serves (as a blob URL); third-party sources stay blank. The CSP in demo
 * builds blocks whatever arrives another way (parsed HTML).
 */

const BLANK_IMAGE =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

const SOURCE_ATTRIBUTES = new Set(['src', 'srcset', 'poster']);

const RESOLVED = new Map<string, Promise<string | undefined>>();

/** The source each element last asked for, so a late blob never overwrites a newer one. */
const REQUESTED = new WeakMap<Element, Map<string, string>>();

const nativeSetAttribute = Element.prototype.setAttribute;

function isMediaElement(element: Element): boolean {
  return (
    element instanceof HTMLImageElement ||
    element instanceof HTMLMediaElement ||
    element instanceof HTMLSourceElement ||
    element instanceof HTMLIFrameElement ||
    element instanceof HTMLEmbedElement
  );
}

/**
 * What an element shows until the demo serves its file. Audio and video get
 * no source at all: `about:blank` is not a media source the demo's
 * Content-Security-Policy allows, and any unplayable source fires the
 * element's error event, which players report.
 */
function placeholderFor(element: Element): string | undefined {
  if (element instanceof HTMLImageElement) return BLANK_IMAGE;
  if (element instanceof HTMLSourceElement) {
    return element.parentElement instanceof HTMLPictureElement
      ? BLANK_IMAGE
      : undefined;
  }
  if (element instanceof HTMLMediaElement) return undefined;
  return 'about:blank';
}

async function resolveDemoMedia(href: string): Promise<string | undefined> {
  const response = await fetchInPage(new Request(href));
  if (!response.ok) return undefined;
  return URL.createObjectURL(await response.blob());
}

function srcsetUrls(value: string): string[] {
  return value
    .split(',')
    .map((candidate) => candidate.trim().split(/\s+/)[0] ?? '')
    .filter(Boolean);
}

/** Writes `value`, or a placeholder and later the demo-served file. */
function applySource(
  element: Element,
  attribute: string,
  value: string,
  write: (next: string) => void
): void {
  if (attribute === 'srcset') {
    const blocked = srcsetUrls(value).some(
      (url) => classifyUrl(url).kind !== 'local'
    );
    // A srcset with demo or third-party entries falls back to `src`.
    write(blocked ? '' : value);
    return;
  }

  const { kind, url } = classifyUrl(value);
  if (kind === 'local' || !url) {
    write(value);
    return;
  }

  const requested = REQUESTED.get(element) ?? new Map<string, string>();
  requested.set(attribute, value);
  REQUESTED.set(element, requested);
  const placeholder = placeholderFor(element);
  if (placeholder !== undefined) write(placeholder);
  else if (element.hasAttribute(attribute)) element.removeAttribute(attribute);

  // A third-party host a domain stubs (GitHub avatars) is served like a demo URL.
  if (kind === 'external' && !hasExternalRoutes(url.host)) {
    recordDemoIssue(
      'external',
      element.tagName,
      `${url.host}${normalizeIssuePath(url.pathname)}`,
      url.href
    );
    return;
  }

  let resolving = RESOLVED.get(url.href);
  if (!resolving) {
    resolving = resolveDemoMedia(url.href);
    RESOLVED.set(url.href, resolving);
  }
  detach(
    (async () => {
      const blobUrl = await resolving;
      if (blobUrl && REQUESTED.get(element)?.get(attribute) === value) {
        write(blobUrl);
      }
    })(),
    `media ${url.pathname}`
  );
}

function patchProperty(prototype: object, property: string): void {
  const native = Object.getOwnPropertyDescriptor(prototype, property);
  if (!native?.set || !native.get) return;
  const nativeGet = native.get;
  const nativeSet = native.set;
  Object.defineProperty(prototype, property, {
    configurable: true,
    enumerable: native.enumerable,
    get(this: Element) {
      return nativeGet.call(this);
    },
    set(this: Element, value: unknown) {
      applySource(this, property, String(value), (next) =>
        nativeSet.call(this, next)
      );
    },
  });
}

export function installDemoMedia(): void {
  Element.prototype.setAttribute = function setAttribute(
    this: Element,
    name: string,
    value: string
  ) {
    const attribute = name.toLowerCase();
    if (SOURCE_ATTRIBUTES.has(attribute) && isMediaElement(this)) {
      applySource(this, attribute, String(value), (next) =>
        nativeSetAttribute.call(this, name, next)
      );
      return;
    }
    nativeSetAttribute.call(this, name, value);
  };

  patchProperty(HTMLImageElement.prototype, 'src');
  patchProperty(HTMLImageElement.prototype, 'srcset');
  patchProperty(HTMLMediaElement.prototype, 'src');
  patchProperty(HTMLVideoElement.prototype, 'poster');
  patchProperty(HTMLSourceElement.prototype, 'src');
  patchProperty(HTMLSourceElement.prototype, 'srcset');
  patchProperty(HTMLIFrameElement.prototype, 'src');
}
