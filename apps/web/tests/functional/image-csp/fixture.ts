// A real font file of the app, served from its own origin.
import ownOriginFont from '../../../src/features/onboarding/assets/roboto-slab-variable.woff2?no-inline';
import {
  currentImageCspOptions,
  installImageCsp,
} from '../../../src/lib/core/security/image-csp';
// `no-inline` keeps it a file on the app's own origin, not a data URL.
import ownOriginImage from './pixel.svg?no-inline';

// Exactly what the app's entry point does before it renders anything.
// `?remote=<origin>` stands in for a service host the app trusts, such as the
// image proxy, which the harness cannot reach on a separate origin.
const remote = new URLSearchParams(location.search).get('remote');
const options = currentImageCspOptions();
installImageCsp(
  remote
    ? { ...options, remoteHosts: [...options.remoteHosts, remote] }
    : options
);

type ImageOutcome = {
  loaded: boolean;
  naturalWidth: number;
  /** Directives of the `securitypolicyviolation` events the image raised. */
  violations: string[];
};

/** Loads `src` as an `<img>` and reports whether the browser let it through. */
function probeImage(src: string): Promise<ImageOutcome> {
  return new Promise((resolve) => {
    const violations: string[] = [];
    const onViolation = (event: SecurityPolicyViolationEvent) => {
      if (event.blockedURI === src || src.startsWith(event.blockedURI)) {
        violations.push(event.violatedDirective);
      }
    };
    document.addEventListener('securitypolicyviolation', onViolation);
    const img = document.createElement('img');
    const finish = (loaded: boolean) => {
      // The violation event is queued before `error`, but allow a tick.
      setTimeout(() => {
        document.removeEventListener('securitypolicyviolation', onViolation);
        resolve({ loaded, naturalWidth: img.naturalWidth, violations });
      }, 50);
    };
    img.onload = () => finish(true);
    img.onerror = () => finish(false);
    img.src = src;
    document.body.append(img);
  });
}

async function blobImageUrl(): Promise<string> {
  const response = await fetch(ownOriginImage);
  return URL.createObjectURL(await response.blob());
}

type Outcome = { loaded: boolean; violations: string[] };

/**
 * Runs `start`, which begins a load of `url` and settles with whether it
 * worked, and collects the directives of the `securitypolicyviolation` events
 * raised for that URL.
 */
async function watchLoad(
  url: string,
  start: () => Promise<boolean>
): Promise<Outcome> {
  const violations: string[] = [];
  const onViolation = (event: SecurityPolicyViolationEvent) => {
    if (
      event.blockedURI !== '' &&
      (event.blockedURI === url || url.startsWith(event.blockedURI))
    ) {
      violations.push(event.violatedDirective);
    }
  };
  document.addEventListener('securitypolicyviolation', onViolation);
  const loaded = await start();
  // The violation event is queued before the failure; allow a tick.
  await new Promise((resolve) => setTimeout(resolve, 50));
  document.removeEventListener('securitypolicyviolation', onViolation);
  return { loaded, violations };
}

let probeCount = 0;

/** Loads a font through the `FontFace` API, as the design editor does. */
function probeFontFace(url: string): Promise<Outcome> {
  return watchLoad(url, async () => {
    const font = new FontFace(`probe-face-${probeCount++}`, `url(${url})`);
    try {
      await font.load();
      return true;
    } catch {
      return false;
    }
  });
}

/** Loads a font through an `@font-face` rule in a `<style>` element. */
function probeFontRule(url: string): Promise<Outcome> {
  return watchLoad(url, async () => {
    const family = `probe-rule-${probeCount++}`;
    const style = document.createElement('style');
    style.textContent = `@font-face { font-family: "${family}"; src: url("${url}"); }`;
    document.head.append(style);
    try {
      const faces = await document.fonts.load(`16px "${family}"`);
      return faces.length > 0 && faces[0]?.status === 'loaded';
    } catch {
      return false;
    }
  });
}

/** Loads a stylesheet through a `<link rel="stylesheet">`. */
function probeStylesheetLink(url: string): Promise<Outcome> {
  return watchLoad(
    url,
    () =>
      new Promise<boolean>((resolve) => {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.onload = () => resolve(true);
        link.onerror = () => resolve(false);
        link.href = url;
        document.head.append(link);
      })
  );
}

/** Loads a stylesheet through an `@import` inside an inline `<style>`. */
function probeStylesheetImport(base: string): Promise<Outcome> {
  // A fresh URL, so an earlier probe of the same sheet cannot count as a load.
  const url = `${base}${base.includes('?') ? '&' : '?'}import=${probeCount++}`;
  return watchLoad(url, async () => {
    const style = document.createElement('style');
    style.textContent = `@import url("${url}");`;
    document.head.append(style);
    // The served sheet sets `--sheet` to its own URL. The rules of a foreign
    // sheet are unreadable, so ask the computed style whether it applied.
    const applied = () =>
      getComputedStyle(document.documentElement)
        .getPropertyValue('--sheet')
        .includes(url);
    for (let attempt = 0; attempt < 20; attempt++) {
      if (applied()) return true;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    return false;
  });
}

/** An inline `<style>` element and a `style` attribute, which Solid and Lexical use. */
function probeInlineStyle(): { element: boolean; attribute: boolean } {
  const style = document.createElement('style');
  style.textContent = '#inline-probe-element { width: 7px; }';
  document.head.append(style);
  const element = document.createElement('div');
  element.id = 'inline-probe-element';
  const attribute = document.createElement('div');
  attribute.setAttribute('style', 'height: 9px');
  document.body.append(element, attribute);
  return {
    element: getComputedStyle(element).width === '7px',
    attribute: getComputedStyle(attribute).height === '9px',
  };
}

Object.assign(window, {
  imageCspHarness: {
    probeImage,
    blobImageUrl,
    ownOriginImage,
    ownOriginFont,
    probeFontFace,
    probeFontRule,
    probeStylesheetLink,
    probeStylesheetImport,
    probeInlineStyle,
  },
});
