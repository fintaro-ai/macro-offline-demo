// The start dialog: language, how to start, and the brand. Shown once on a
// visitor's first launch and again from „Demo neu starten“.
import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import { ActionDialogShell, Button, Dialog, RadioGroup, Tabs } from '@ui';
import { createSignal, For } from 'solid-js';
import { match } from 'ts-pattern';
import { rememberAfterReload } from '../agent/runtime/resume';
import { setOpenLesson } from '../agent/runtime/tour-link';
import { useOfferedLiveAgent } from '../agent/ui/context';
import { MeetingEntry } from '../meeting-live/entry';
import { detach } from '../runtime/timing';
import { DEMO_PACK, worldPackForKit } from '../seed/world';
import type { DemoStartFlow } from '../store/meta';
import type { DemoLocale } from '../store/types';
import { useBrandStudio } from '../studio/engine';
import {
  setDemoWorkspaceTheme,
  storeDemoWorkspaceThemeOffFor,
} from '../workspace-theme/state';
import { applyStartChoice, demoLocale, startNeedsReload } from './actions';
import { BrandSelect } from './brand-select';
import { useDemoShell } from './context';

/** One of the start flows, or signed in with the live agent's tutorial or tour. */
type StartChoice = DemoStartFlow | 'lesson' | 'agent';

type StartMode = {
  value: StartChoice;
  label: () => string;
  description: () => string;
};

/** The first one offered is the one picked when the dialog opens. */
const START_MODES: readonly StartMode[] = [
  {
    value: 'lesson',
    label: () => t('demo.learnMenuItem'),
    description: () => t('demo.learnMenuItemDescription'),
  },
  {
    value: 'signed-in',
    label: () => t('demo.startWorkspace'),
    description: () => t('demo.startWorkspaceDescription'),
  },
  {
    value: 'agent',
    label: () => t('demo.startAgent'),
    description: () => t('demo.startAgentDescription'),
  },
  {
    value: 'onboarding',
    label: () => t('demo.startOnboarding'),
    description: () => t('demo.startOnboardingDescription'),
  },
  {
    value: 'signed-out',
    label: () => t('demo.startSignIn'),
    description: () => t('demo.startSignInDescription'),
  },
];

export function StartDialog(props: {
  open: boolean;
  /** Closed without starting: keep the demo as it is. */
  onDismiss: () => void;
  /** Started without a reload: the page already shows the choice. */
  onStarted: () => void;
}) {
  const shell = useDemoShell();
  const studio = useBrandStudio();
  // Undefined without `?demo-tools`: no guided start is offered then.
  const agent = useOfferedLiveAgent();
  /** The tutorial tells of this world: not with a brand of another one. */
  const lesson = () =>
    worldPackForKit(studio.activeKit().id).id === DEMO_PACK.id
      ? agent?.lesson()
      : undefined;
  const offered = ({ value }: StartMode): boolean =>
    match(value)
      .with('lesson', () => lesson() !== undefined)
      .with('agent', () => agent !== undefined)
      .with('signed-in', 'onboarding', 'signed-out', () => true)
      .exhaustive();
  const modes = () => START_MODES.filter(offered);

  const [locale, setLocale] = createSignal<DemoLocale>(demoLocale());
  const [picked, setPicked] = createSignal<StartChoice>();
  const mode = (): StartChoice => {
    const [first] = modes();
    const stillOffered = modes().find(({ value }) => value === picked());
    return (stillOffered ?? first)?.value ?? 'signed-in';
  };
  const [pickedKit, setPickedKit] = createSignal<string>();

  const start = () =>
    shell.run(async () => {
      const chosen = mode();
      const chapterId = chosen === 'lesson' ? lesson() : undefined;
      const guided = chosen === 'lesson' || chosen === 'agent';
      const choice = {
        locale: locale(),
        mode: guided ? ('signed-in' as const) : chosen,
      };
      // Original Macro leaves the workspace theme, which takes a reload.
      const kit = pickedKit();
      const leaving = kit !== undefined && storeDemoWorkspaceThemeOffFor(kit);
      // A start that reloads the page hands the run to the next load.
      if (guided && (leaving || startNeedsReload(choice))) {
        const learn = chapterId !== undefined;
        rememberAfterReload({ kind: 'run', chapterId, learn });
      }

      const reloading = await applyStartChoice(choice, {
        brandChanged: kit !== undefined,
      });
      if (reloading) return;
      props.onStarted();
      if (leaving) {
        setOpenLesson(undefined);
        setDemoWorkspaceTheme(false, false);
        return;
      }
      if (agent && guided) {
        const run = chapterId
          ? agent.runChapter(chapterId, { learn: true })
          : agent.runTour();
        detach(run, 'the live agent tour');
        return;
      }
      toast.success(
        isTouchDevice() ? t('demo.startTipTouch') : t('demo.startTipDesktop')
      );
    });

  return (
    <Dialog
      open={props.open}
      onOpenChange={(open) => {
        if (!open && !shell.busy()) props.onDismiss();
      }}
      position="center"
      class="w-140"
    >
      <ActionDialogShell data-demo-start-dialog>
        <ActionDialogShell.Body class="space-y-5">
          <ActionDialogShell.Header>
            <ActionDialogShell.Title>
              {t('demo.startTitle')}
            </ActionDialogShell.Title>
            <ActionDialogShell.Description>
              {t('demo.startDescription')}
            </ActionDialogShell.Description>
          </ActionDialogShell.Header>

          <div class="grid grid-cols-2 gap-4 max-sm:grid-cols-1">
            <section class="flex min-w-0 flex-col gap-2">
              <h3 class="text-[13px] font-medium text-ink">
                {t('demo.startLanguage')}
              </h3>
              <Tabs<DemoLocale>
                aria-label={t('demo.startLanguage')}
                options={[
                  { value: 'de', label: t('demo.languageGerman') },
                  { value: 'en', label: t('demo.languageEnglish') },
                ]}
                value={locale()}
                onChange={setLocale}
                size="md"
                fullWidth
              />
            </section>
            <section class="flex min-w-0 flex-col gap-2">
              <h3 class="text-[13px] font-medium text-ink">
                {t('demo.startBrand')}
              </h3>
              <BrandSelect
                label={t('demo.startBrand')}
                onPicked={(picked) => setPickedKit(picked.id)}
              />
              <p class="text-xs text-ink-muted">{t('demo.startBrandHint')}</p>
            </section>
          </div>

          <MeetingEntry locale={locale()} />

          <section class="flex flex-col gap-2">
            <RadioGroup
              variant="cards"
              value={mode()}
              onChange={(value) => setPicked(value as StartChoice)}
            >
              <RadioGroup.Label class="text-[13px] font-medium text-ink">
                {t('demo.startMode')}
              </RadioGroup.Label>
              <For each={modes()}>
                {(option) => (
                  <RadioGroup.Item value={option.value}>
                    <RadioGroup.ItemControl class="mt-0.5" />
                    <span class="flex min-w-0 flex-col gap-0.5">
                      <RadioGroup.ItemLabel class="text-sm font-medium text-ink">
                        {option.label()}
                      </RadioGroup.ItemLabel>
                      <RadioGroup.ItemDescription class="text-xs leading-5 text-ink-muted">
                        {option.description()}
                      </RadioGroup.ItemDescription>
                    </span>
                  </RadioGroup.Item>
                )}
              </For>
            </RadioGroup>
          </section>
        </ActionDialogShell.Body>
        <ActionDialogShell.Footer>
          <p class="mr-auto min-w-0 flex-1 text-xs leading-5 text-ink-muted max-sm:basis-full">
            {t('demo.startPrivacy')}
          </p>
          <Button
            type="button"
            variant="primary"
            disabled={shell.busy()}
            onClick={start}
          >
            {shell.busy() ? t('demo.panelPreparing') : t('demo.startConfirm')}
          </Button>
        </ActionDialogShell.Footer>
      </ActionDialogShell>
    </Dialog>
  );
}
