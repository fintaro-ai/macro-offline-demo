import {
  type BackendCspOrigins,
  currentConnectMediaCspOptions,
  installConnectMediaCsp,
} from '../../../src/lib/core/security/connect-media-csp';

// Exactly what the app's entry point does, except that the backend's answer
// comes from the query string instead of the document storage service:
// `?connect=<origin>&media=<origin>` stand in for the storage and call-server
// origins, and `?fail=1` for an endpoint that cannot be reached.
const query = new URLSearchParams(location.search);
const answer: BackendCspOrigins = {
  connectOrigins: query.getAll('connect'),
  mediaOrigins: query.getAll('media'),
};

const installed = installConnectMediaCsp(async () => {
  if (query.has('fail')) throw new Error('csp origins unreachable');
  return answer;
});

type Outcome = { loaded: boolean; violations: string[] };

/** Runs `start` and collects the directives violated for `url`. */
async function watch(
  url: string,
  start: () => Promise<boolean>
): Promise<Outcome> {
  const violations: string[] = [];
  const onViolation = (event: SecurityPolicyViolationEvent) => {
    if (event.blockedURI !== '' && url.startsWith(event.blockedURI)) {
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

/** A `fetch`, as a presigned upload or download makes it. */
function probeFetch(url: string, init?: RequestInit): Promise<Outcome> {
  return watch(url, async () => {
    try {
      await fetch(url, { mode: 'cors', ...init });
      return true;
    } catch {
      return false;
    }
  });
}

/** A WebSocket, as the LiveKit client opens it. */
function probeWebSocket(url: string): Promise<Outcome> {
  return watch(
    url,
    () =>
      new Promise<boolean>((resolve) => {
        try {
          const socket = new WebSocket(url);
          socket.onopen = () => {
            socket.close();
            resolve(true);
          };
          socket.onerror = () => resolve(false);
        } catch {
          resolve(false);
        }
      })
  );
}

/** A `<video>` or `<audio>` element loading `src`. */
function probeMedia(tag: 'video' | 'audio', src: string): Promise<Outcome> {
  return watch(
    src,
    () =>
      new Promise<boolean>((resolve) => {
        const element = document.createElement(tag);
        element.preload = 'auto';
        element.onloadedmetadata = () => resolve(true);
        element.onerror = () => resolve(false);
        element.src = src;
        document.body.append(element);
      })
  );
}

window.connectMediaCspHarness = {
  installed,
  probeFetch,
  probeWebSocket,
  probeMedia,
  fixedOptions: () => currentConnectMediaCspOptions(),
};

declare global {
  interface Window {
    connectMediaCspHarness: {
      installed: Promise<'loaded' | 'failed'>;
      probeFetch(url: string, init?: RequestInit): Promise<Outcome>;
      probeWebSocket(url: string): Promise<Outcome>;
      probeMedia(tag: 'video' | 'audio', src: string): Promise<Outcome>;
      fixedOptions(): ReturnType<typeof currentConnectMediaCspOptions>;
    };
  }
}
