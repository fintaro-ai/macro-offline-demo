/**
 * Puts the local AI section into the demo controls (`ui/extensions.ts`), on
 * desktop and in the phone sheet.
 */
import { registerDemoPanelSection } from '../../ui/extensions';
import { LocalAiSection } from './local-ai-section';

export function registerLocalAiPanelSection(): () => void {
  return registerDemoPanelSection({
    id: 'local-ai-webgpu',
    order: 600,
    render: () => <LocalAiSection compact />,
  });
}
