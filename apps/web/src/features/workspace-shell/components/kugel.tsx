import { DEMO_MODE } from '@app/demo/mode';
import { brandAppName } from '@app/demo/studio/engine/identity';
import { t } from '@app/lib/i18n';
import BrandMark from '@icon/macro-logo.svg';
import { Show } from 'solid-js';
import { workspaceShellName } from '../request';

/**
 * The sphere ("liquid glass"): a clear glass ball with a liquid, glowing core.
 * States: `ruhe` (breathes slowly) · `hoert` (waves outwards, larger core) ·
 * `arbeitet` (the core spins fast, a ring of light). `size` in px; the inner
 * measures scale with the font size (em).
 */
export type KugelZustand = 'ruhe' | 'hoert' | 'arbeitet';

export function Kugel(props: {
  size?: number;
  zustand?: KugelZustand;
  schein?: boolean;
  class?: string;
}) {
  const size = () => props.size ?? 40;
  const zustand = () => props.zustand ?? 'ruhe';
  return (
    <span
      class={`ws-kugel ${props.class ?? ''}`}
      data-zustand={zustand()}
      style={{
        width: `${size()}px`,
        height: `${size()}px`,
        'font-size': `${size()}px`,
      }}
      aria-hidden="true"
    >
      <Show when={zustand() === 'hoert'}>
        <span class="ws-kugel-welle" />
        <span class="ws-kugel-welle" />
      </Show>
      <Show when={zustand() === 'arbeitet'}>
        <span class="ws-kugel-ring" />
      </Show>
      <Show when={props.schein ?? true}>
        <span
          class="absolute rounded-full"
          style={{
            left: '12%',
            right: '12%',
            bottom: '-.12em',
            height: '.28em',
            background:
              zustand() === 'arbeitet'
                ? 'rgba(90,169,255,.5)'
                : 'rgba(255,140,40,.45)',
            filter: 'blur(.13em)',
          }}
        />
      </Show>
      <span class="ws-kugel-glas">
        <span class="ws-kugel-kern">
          <span class="ws-kugel-bahn">
            <span
              class="ws-kugel-tropfen"
              style={{
                top: 0,
                left: '8%',
                width: '72%',
                height: '72%',
                background: '#ff9f0a',
              }}
            />
          </span>
          <span class="ws-kugel-bahn">
            <span
              class="ws-kugel-tropfen"
              style={{
                bottom: 0,
                right: '4%',
                width: '62%',
                height: '62%',
                background: '#ff5e8a',
                opacity: 0.85,
              }}
            />
          </span>
          <span class="ws-kugel-bahn">
            <span
              class="ws-kugel-tropfen"
              style={{
                bottom: '8%',
                left: 0,
                width: '56%',
                height: '56%',
                background: '#5aa9ff',
                opacity: 0.9,
              }}
            />
          </span>
          <span
            class="absolute rounded-full"
            style={{
              top: '34%',
              left: '34%',
              width: '32%',
              height: '32%',
              background: '#fff6e6',
            }}
          />
        </span>
        <Show when={size() >= 28}>
          <span class="ws-kugel-rand" />
        </Show>
        <span class="ws-kugel-glanz" />
      </span>
    </span>
  );
}

/**
 * The applied brand's name in a demo (Kira, Fintaro), else undefined. The
 * demo's Branding Studio is the only brand a build of this shell can take.
 */
function brandName() {
  return DEMO_MODE ? brandAppName() : undefined;
}

/**
 * The wordmark's name: the build's or the demo URL's, else the applied
 * brand's, else the default.
 */
export function wordmarkName() {
  return workspaceShellName() ?? brandName() ?? t('workspaceShell.defaultName');
}

/** The applied brand's name when the wordmark follows it (the link names none). */
function followedBrand() {
  return workspaceShellName() ? undefined : brandName();
}

/**
 * Wordmark: the brand's mark under an applied brand (and no name in the
 * link), else the sphere, then the name, letter-spaced. A brand's name is
 * cut to its first word ("Kira Secure Suite" is "Kira"): the sidebar's row
 * is narrow and the full name is the label's.
 */
export function Marke(props: { size?: number; text?: boolean }) {
  const size = () => props.size ?? 26;
  return (
    <span
      class="inline-flex max-w-full min-w-0 items-center gap-2.5"
      role="img"
      aria-label={wordmarkName()}
    >
      <Show
        when={followedBrand()}
        fallback={<Kugel size={size()} schein={false} />}
      >
        <BrandMark
          class="shrink-0 text-ws-ink"
          style={{ width: `${size()}px`, height: `${size()}px` }}
          aria-hidden="true"
        />
      </Show>
      <Show when={props.text ?? true}>
        <span
          class="min-w-0 truncate font-semibold"
          style={{
            'font-size': `${size() * 0.68}px`,
            'letter-spacing': followedBrand() ? '.08em' : '.16em',
          }}
          aria-hidden="true"
        >
          {followedBrand()?.split(/\s+/)[0] ?? wordmarkName()}
        </span>
      </Show>
    </span>
  );
}
