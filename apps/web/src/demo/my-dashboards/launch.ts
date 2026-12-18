/** A one-shot link into the native composer. Never take over an artifact,
 * existing conversation, or a split addressed by a different URL. */
export const DASHBOARD_BUILDER_PARAM = 'demo-dashboard-builder';
const param = DASHBOARD_BUILDER_PARAM;
const agents = () => /^#\/agents\/?$/.test(location.hash);
let requested =
  typeof location !== 'undefined' &&
  agents() &&
  new URLSearchParams(location.search).get(param) === '1';
let preset = false;

/** Takes the one-shot out of the address (the router's history state kept),
 * so a copied or reloaded address never opens the builder again. The installer
 * calls it at boot; the request itself was read when this module loaded. */
export function releaseBuilderParam() {
  if (typeof location === 'undefined') return;
  const url = new URL(location.href);
  if (!url.searchParams.has(param)) return;
  url.searchParams.delete(param);
  history.replaceState(history.state, '', url.href);
}

export function takeBuilderLaunch() {
  if (!requested) return false;
  requested = false;
  if (!agents()) return false;
  releaseBuilderParam();
  preset = true;
  return true;
}

/** A remount or a subsequent click on + must not reset the selection. */
export function takeDayTemplate() {
  const select = preset;
  preset = false;
  return select && agents();
}
