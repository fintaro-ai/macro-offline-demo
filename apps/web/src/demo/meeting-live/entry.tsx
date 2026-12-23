import { interfaceLanguage } from '@app/lib/i18n';
import PlayIcon from '@icon/system/regular/play.svg';
import { Button } from '@ui';
import { type DemoLocale, demoLocaleFor } from '../store/types';
import { meetingAiName } from './ai-name';

/** Preserve the deployment path, including the single-file build. */
export function MeetingEntry(props: { locale?: DemoLocale }) {
  const language = () => props.locale ?? demoLocaleFor(interfaceLanguage());
  const open = () => {
    const url = new URL(location.href);
    // demo-locale would also reset the workspace's app storage.
    url.searchParams.set('meeting-live', language());
    location.assign(url.href);
  };

  return (
    <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-edge-muted bg-surface p-3">
      <div class="min-w-0 flex-1 text-sm">
        <p class="font-medium text-ink">Meeting Live</p>
        <p class="text-xs leading-5 text-ink-muted">
          {language() === 'de'
            ? `${meetingAiName()} in einem simulierten Gespräch mit Sprache und Ton testen.`
            : `Try ${meetingAiName()} in a simulated meeting with voice and audio.`}
        </p>
      </div>
      <Button data-testid="meeting-open" variant="secondary" onClick={open}>
        <PlayIcon class="size-4" />
        {language() === 'de' ? 'Meeting öffnen' : 'Open meeting'}
      </Button>
    </div>
  );
}
