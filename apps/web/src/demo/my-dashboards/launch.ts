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

export function takeBuilderLaunch() {
  if (!requested) return false;
  requested = false;
  const url = new URL(location.href);
  if (!agents() || url.searchParams.get(param) !== '1') return false;
  url.searchParams.delete(param);
  history.replaceState(history.state, '', url.href);
  preset = true;
  return true;
}

/** A remount or a subsequent click on + must not reset the selection. */
export function takeDayTemplate() {
  const select = preset;
  preset = false;
  return select && agents();
}
