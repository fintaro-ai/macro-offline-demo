import { DEMO_MODE } from '@app/demo/mode';
import { t } from '@app/lib/i18n';
import { fireAndForget } from '@core/util/fireAndForget';
import { Telemetry } from '@macro-inc/observability';
import { queryReadyGate } from '@queries/gate';
import { useQuery } from '@tanstack/solid-query';
import { Dialog } from '@ui';
import { createSignal, For, Show } from 'solid-js';
import { match } from 'ts-pattern';
import { Avatar } from '../../components/avatar';
import { Marke } from '../../components/kugel';
import type { Persona, Rolle } from '../../core/shell-types';
import {
  switchPersona,
  workspacePersonasOptions,
} from '../../queries/shell/shell';

function roleText(rolle: Rolle) {
  return match(rolle)
    .with('it-admin', () => t('workspaceShell.roleIt'))
    .with('mitarbeiter', () => t('workspaceShell.roleEmployee'))
    .with('hr', () => t('workspaceShell.roleHr'))
    .with('ausscheidend', () => t('workspaceShell.roleLeaver'))
    .exhaustive(() => '');
}

/**
 * Signs in as the person and opens the app afresh, so they land on their
 * start page. False when the switch failed (nothing changed).
 */
async function signInAs(persona: Persona): Promise<boolean> {
  const span = Telemetry.span('workspace_shell.switch_person');
  try {
    // A category only: persona ids are first names in the demo
    span.setAttr('workspace_shell.persona_role', persona.rolle);
    const result = await switchPersona(persona.userId ?? persona.id);
    if (result.isErr()) {
      span.setAttr('workspace_shell.outcome', 'failed');
      span.error(result.error.map((e) => e.code).join(','));
      return false;
    }
    span.setAttr('workspace_shell.outcome', 'switched');
    location.assign(`${location.pathname}${location.search}`);
    return true;
  } finally {
    span.end();
  }
}

/**
 * "Switch person": the demo's sign-in picker as a dialog. Each person's
 * groups decide what they see and may do; choosing one signs in as them and
 * reloads the app.
 */
export function PersonSwitchDialog(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const personas = useQuery(() => ({
    ...workspacePersonasOptions(),
    enabled: DEMO_MODE && props.open,
  }));
  const list = () => (queryReadyGate(personas) ? personas.data : []);
  const [busy, setBusy] = createSignal<string>();
  const [failed, setFailed] = createSignal(false);
  const choose = async (p: Persona) => {
    setBusy(p.id);
    setFailed(false);
    if (await signInAs(p)) return;
    setBusy(undefined);
    setFailed(true);
  };
  return (
    <Dialog
      open={props.open}
      onOpenChange={props.onOpenChange}
      position="center"
      class="w-[min(64rem,94vw)]"
    >
      <div class="max-h-[88dvh] overflow-y-auto rounded-[28px] bg-ws-card-solid p-6 text-ws-ink md:p-8">
        <Marke size={32} />
        <Dialog.Title class="mt-6 text-3xl font-semibold tracking-tight">
          {t('workspaceShell.switchTitle')}
        </Dialog.Title>
        <Dialog.Description class="mt-2 max-w-2xl text-ws-muted">
          {t('workspaceShell.switchText')}
        </Dialog.Description>
        <Show when={personas.isError}>
          <p class="mt-6 text-sm text-ws-muted">
            {t('workspaceShell.switchUnavailable')}
          </p>
        </Show>
        <Show when={failed()}>
          <p role="alert" class="mt-6 text-sm text-ws-muted">
            {t('workspaceShell.switchFailed')}
          </p>
        </Show>
        <div class="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <For each={list()}>
            {(p) => (
              <button
                type="button"
                disabled={busy() !== undefined}
                onClick={() =>
                  fireAndForget(choose(p), 'workspace-shell.switch-person')
                }
                aria-current={p.aktiv ? 'true' : undefined}
                class="ws-card ws-fade-up group flex flex-col items-start gap-3 p-5 text-left transition hover:-translate-y-0.5"
                classList={{
                  'outline-2 outline-ws-accent': p.aktiv === true,
                  'opacity-60': busy() !== undefined && busy() !== p.id,
                }}
              >
                <div class="flex items-center gap-3">
                  <Show
                    when={p.avatarUrl}
                    fallback={
                      <Avatar name={p.name} farbe={p.farbe} size={44} />
                    }
                  >
                    {(src) => (
                      <img
                        src={src()}
                        alt=""
                        class="size-11 shrink-0 rounded-full object-cover"
                      />
                    )}
                  </Show>
                  <div>
                    <div class="font-semibold">{p.name}</div>
                    <div class="text-sm text-ws-muted">{p.titel}</div>
                  </div>
                </div>
                <Show when={p.beschreibung}>
                  <p class="text-sm text-ws-muted">{p.beschreibung}</p>
                </Show>
                <div class="mt-auto flex flex-wrap gap-1.5">
                  <span class="ws-pill">{roleText(p.rolle)}</span>
                  <For each={(p.gruppen ?? []).filter((g) => g !== 'alle')}>
                    {(g) => <span class="ws-pill ws-pill-muted">{g}</span>}
                  </For>
                </div>
              </button>
            )}
          </For>
        </div>
      </div>
    </Dialog>
  );
}
