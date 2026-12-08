/** Small pieces the work pages share: a teammate's face and the alert line. */
import { cn } from '@ui/utils/classname';
import { Show } from 'solid-js';

export type Presence = 'da' | 'besprechung' | 'fokus' | 'weg';

const PRESENCE_COLOR: Record<Presence, string> = {
  da: '#30a46c',
  besprechung: '#e8890c',
  fokus: '#7c5cff',
  weg: '#9aa1ad',
};

/** A teammate's photo or initials with their presence dot. */
export function Face(props: {
  name: string;
  photo?: string;
  color: string;
  presence: Presence;
  size?: number;
}) {
  const size = () => props.size ?? 40;
  const initials = () =>
    props.name
      .split(/\s+/)
      .map((part) => part[0] ?? '')
      .slice(0, 2)
      .join('')
      .toUpperCase();
  return (
    <span
      class="relative inline-flex shrink-0"
      style={{ width: `${size()}px`, height: `${size()}px` }}
    >
      <Show
        when={props.photo}
        fallback={
          <span
            class="grid h-full w-full place-items-center rounded-full font-semibold text-[#fff] ring-2 ring-ws-card-solid"
            style={{
              background: props.color,
              'font-size': `${size() * 0.36}px`,
            }}
          >
            {initials()}
          </span>
        }
      >
        {(photo) => (
          <img
            src={photo()}
            alt=""
            class="h-full w-full rounded-full object-cover shadow-[0_2px_8px_rgba(31,38,60,.18)] ring-2 ring-ws-card-solid"
          />
        )}
      </Show>
      <span
        class="-bottom-0.5 -right-0.5 absolute rounded-full ring-2 ring-ws-card-solid"
        style={{
          width: `${size() * 0.3}px`,
          height: `${size() * 0.3}px`,
          background: PRESENCE_COLOR[props.presence],
        }}
        aria-hidden="true"
      />
    </span>
  );
}

/** The warning line under a form or list (`role="alert"`). */
export function WorkAlert(props: { message: string; class?: string }) {
  return (
    <p
      class={cn(
        'rounded-xl bg-ws-warn-soft px-3 py-2 text-sm text-ws-warn',
        props.class
      )}
      role="alert"
    >
      {props.message}
    </p>
  );
}
