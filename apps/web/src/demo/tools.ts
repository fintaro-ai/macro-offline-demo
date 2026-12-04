/**
 * Whether the demo's own tools (Branding Studio entry points) show inside the
 * product UI. Off by default so the main UI stays identical to production;
 * `?demo-tools` turns them on for the tab (and remembers it), `?demo-tools=off`
 * turns them off again. The demo shell panel always links to them.
 */
const KEY = 'macro-demo-tools';

function read(): boolean {
  try {
    const param = new URLSearchParams(location.search).get('demo-tools');
    if (param !== null) {
      const on = param !== 'off' && param !== '0' && param !== 'false';
      if (on) localStorage.setItem(KEY, '1');
      else localStorage.removeItem(KEY);
      return on;
    }
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export const DEMO_TOOLS = read();
