import { bootHousePersona } from '@app/demo/agent/persona/current';
import { KIRA_PERSONA } from '@app/demo/agent/persona/persona';
import { DEMO_MODE } from '@app/demo/mode';
import { ProviderIcon } from '@core/component/AI/component/ProviderIcon';
import MacroLogo from '@icon/macro-logo.svg';

/** What stands before a session's title: the logo of its model's maker. */
export function SessionMark(props: { model: string | null | undefined }) {
  // In the Kira kits the answers are Kira's: her brand's mark, no maker's.
  if (DEMO_MODE && bootHousePersona()?.id === KIRA_PERSONA.id) {
    return <MacroLogo class="size-4 shrink-0" />;
  }
  return <ProviderIcon model={props.model} class="size-4 shrink-0" />;
}
