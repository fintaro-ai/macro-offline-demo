import { t } from '@app/lib/i18n';
import UploadIcon from '@icon/system/regular/upload-simple.svg';
import { Button, cn } from '@ui';
import { createSignal, type JSX, Show } from 'solid-js';

/** A button that opens the file picker; the input stays attached (iOS). */
export function FileButton(props: {
  accept: string;
  onFile: (file: File) => void;
  children: JSX.Element;
  variant?: 'secondary' | 'ghost';
  size?: 'sm' | 'md';
  disabled?: boolean;
}) {
  let input: HTMLInputElement | undefined;
  return (
    <>
      <Button
        variant={props.variant ?? 'secondary'}
        size={props.size ?? 'sm'}
        disabled={props.disabled}
        onClick={() => input?.click()}
      >
        {props.children}
      </Button>
      <input
        ref={input}
        type="file"
        class="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        accept={props.accept}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) props.onFile(file);
        }}
      />
    </>
  );
}

/**
 * A dashed area that takes a dropped file, plus a button that opens the
 * file picker. The zone is a named group, so tests and assistive tech can
 * tell several zones apart. The input stays in the document while the
 * picker is open (iOS loses a detached input's result).
 */
export function DropZone(props: {
  /** Names the zone. */
  label: string;
  title: string;
  hint?: string;
  accept: string;
  onFile: (file: File) => void;
  disabled?: boolean;
  children?: JSX.Element;
  class?: string;
}) {
  let input: HTMLInputElement | undefined;
  const [over, setOver] = createSignal(false);

  const take = (files: FileList | null | undefined) => {
    const file = files?.[0];
    if (file && !props.disabled) props.onFile(file);
  };

  return (
    <div
      role="group"
      aria-label={props.label}
      class={cn(
        'flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-edge-muted px-4 py-6 text-center',
        over() && 'border-accent bg-accent-bg',
        props.class
      )}
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        take(event.dataTransfer?.files);
      }}
    >
      <UploadIcon class="size-5 text-ink-muted" />
      <p class="text-sm font-medium text-ink">{props.title}</p>
      <Show when={props.hint}>
        <p class="max-w-md text-xs text-ink-muted">{props.hint}</p>
      </Show>
      {props.children}
      <Button
        variant="secondary"
        size="sm"
        disabled={props.disabled}
        onClick={() => input?.click()}
      >
        {t('brandingStudio.chooseFile')}
      </Button>
      <input
        ref={input}
        type="file"
        class="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        accept={props.accept}
        onChange={(event) => {
          take(event.currentTarget.files);
          event.currentTarget.value = '';
        }}
      />
    </div>
  );
}
