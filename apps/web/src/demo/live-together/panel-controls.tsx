// The session's controls inside the demo controls, loaded only while a
// session runs (`panel.tsx`), so the controls never load the bridge for nothing.
import { liveTogether } from './bridge';
import { LiveSessionControls } from './session-controls';

export function LiveTogetherPanelControls() {
  return <LiveSessionControls live={liveTogether} class="px-2" compact />;
}
