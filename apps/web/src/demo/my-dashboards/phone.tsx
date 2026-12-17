import { interfaceLanguage } from '@app/lib/i18n';
import { useSplitLayout } from '@components/app/split-layout/layout';
import { useUserId } from '@core/context/user';
import Chart from '@icon/system/regular/chart-bar.svg';
import Grid from '@icon/system/regular/squares-four.svg';
import { Button } from '@ui';
import {
  createEffect,
  createResource,
  createSignal,
  For,
  type JSX,
  Show,
} from 'solid-js';
import { Portal } from 'solid-js/web';
import { DEMO_ORIGIN } from '../mode';
import { handleDemoRequest } from '../runtime/router';
import Generator from './generator';
import { takeBuilderLaunch } from './launch';
import DashboardPublish from './publish';
import type { Dashboard } from './state';

const tr = (de: string, en: string) => (interfaceLanguage() === 'de' ? de : en);

// Keep Macro's mobile editor mounted. The sheet keeps its own draft, so a
// dismissal cannot replace a message. Only an explicit tap stages or sends it.
export default function PhoneGenerator(props: {
  children: JSX.Element;
  draft: string;
  setDraft: (text: string) => void;
  focus: () => void;
  send: (prompt: string) => void;
}) {
  let dialog!: HTMLDialogElement;
  const layout = useSplitLayout();
  const user = useUserId();
  const [opened, open] = createSignal(false);
  const [text, change] = createSignal('');
  const [owner, chooseOwner] = createSignal<string>();
  const [saved] = createResource(
    () => opened() && user(),
    async (who) => {
      const r = await handleDemoRequest(
        new Request(DEMO_ORIGIN + '/dss/my-dashboards')
      ).catch(() => undefined);
      if (!r?.ok) return [];
      const result: { dashboards: Dashboard[] } = await r.json();
      return who === user() ? result.dashboards : [];
    }
  );
  /** "Adjust in chat": the generator has just written the prompt to `text`. */
  const stage = () => {
    if (owner() !== user() || !user() || !text()) return;
    props.setDraft(text());
    dialog.close();
    queueMicrotask(props.focus);
  };
  const show = () => {
    chooseOwner(user());
    change('');
    open(true);
    dialog.showModal();
  };
  createEffect(() => {
    // At startup the composer may mount before the demo identity is ready.
    // Wait for that identity and for the dialog portal to be connected.
    const who = user();
    if (!who) return;
    queueMicrotask(() => {
      if (
        who === user() &&
        dialog?.isConnected &&
        !dialog.open &&
        takeBuilderLaunch()
      )
        show();
    });
  });
  return (
    <div class="db-mobile">
      <div class="db-mobile-composer">{props.children}</div>
      <Button
        variant="ghost"
        finish="island"
        size="icon-lg"
        class="db-mobile-launch"
        aria-label={tr('Dashboard erstellen', 'Create dashboard')}
        onClick={show}
      >
        <Grid class="size-6" />
      </Button>
      <Portal>
        <dialog
          class="db-phone elevated-surface"
          ref={dialog}
          onClose={() => open(false)}
          aria-label={tr('Meine Dashboards', 'My dashboards')}
        >
          <Show when={opened() && owner() === user()}>
            <div class="db-phone-scroll">
              <Generator
                draft={text()}
                setDraft={change}
                focus={stage}
                send={(prompt) => {
                  if (owner() !== user() || !user()) return;
                  dialog.close();
                  props.send(prompt);
                }}
                onClose={() => dialog.close()}
              />
              <Show when={!saved.loading && saved()?.length}>
                <h3>{tr('Meine Dashboards', 'My dashboards')}</h3>
                <For each={saved()}>
                  {(board) => (
                    <div class="db-line">
                      <button
                        type="button"
                        class="db-phone-board"
                        onClick={() => {
                          dialog.close();
                          layout.openWithSplit(
                            { type: 'artifact', id: board.id },
                            { referredFrom: 'sidebar' }
                          );
                        }}
                      >
                        <Chart />
                        {board.title}
                      </button>
                      <DashboardPublish id={board.id} title={board.title} />
                    </div>
                  )}
                </For>
              </Show>
            </div>
            <Show when={props.draft.trim()}>
              <div class="db-catalog-foot">
                <span>
                  {tr(
                    'Im Chat liegt ein Entwurf. „Im Chat anpassen“ ersetzt ihn.',
                    'A draft is in the chat. “Adjust in chat” replaces it.'
                  )}
                </span>
              </div>
            </Show>
          </Show>
        </dialog>
      </Portal>
    </div>
  );
}
