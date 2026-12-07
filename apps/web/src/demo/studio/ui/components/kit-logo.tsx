import { cn } from '@ui';
import { createMemo, createUniqueId, Match, Switch } from 'solid-js';
import { fontFamilyValue, monogramOf, svgParts } from '../../engine';
import type { BrandKit, BrandLogo } from '../../engine/types';

function letterCase(
  text: string,
  mode: 'as-is' | 'upper' | 'lower' | undefined
) {
  if (mode === 'upper') return text.toLocaleUpperCase();
  if (mode === 'lower') return text.toLocaleLowerCase();
  return text;
}

/** One logo file: sanitized SVG inline (so `currentColor` follows the text), or an image. */
export function LogoFile(props: {
  logo: BrandLogo;
  label: string;
  class?: string;
}) {
  const prefix = `${createUniqueId()}-`;
  const parts = createMemo(() =>
    props.logo.svg ? svgParts(props.logo.svg, prefix) : null
  );
  return (
    <Switch>
      <Match when={parts()}>
        {(svg) => (
          <svg
            role="img"
            aria-label={props.label}
            viewBox={svg().viewBox}
            preserveAspectRatio="xMidYMid meet"
            class={props.class}
          >
            <g {...svg().rootAttributes} innerHTML={svg().inner} />
          </svg>
        )}
      </Match>
      <Match when={props.logo.dataUrl}>
        {(url) => (
          <img
            src={url()}
            alt={props.label}
            class={cn('object-contain', props.class)}
          />
        )}
      </Match>
    </Switch>
  );
}

/** A kit's square mark: its icon file, else its monogram in the heading font. */
export function KitMark(props: { kit: BrandKit; class?: string }) {
  const icon = () => {
    const logo = props.kit.logos.icon;
    return logo?.svg || logo?.dataUrl ? logo : undefined;
  };
  return (
    <Switch
      fallback={
        <svg
          role="img"
          aria-label={props.kit.appName}
          viewBox="0 0 24 24"
          fill="currentColor"
          class={props.class}
        >
          <text
            x="12"
            y="12.5"
            text-anchor="middle"
            dominant-baseline="central"
            font-size="19"
            font-weight={props.kit.typography.headingWeight ?? 700}
            font-family={fontFamilyValue(props.kit.typography.heading)}
          >
            {monogramOf(props.kit.appName)}
          </text>
        </svg>
      }
    >
      <Match when={icon()}>
        {(logo) => (
          <LogoFile
            logo={logo()}
            label={props.kit.appName}
            class={props.class}
          />
        )}
      </Match>
    </Switch>
  );
}

/**
 * A kit's wordmark: its wordmark file (its inverted file in dark mode, when
 * it has one), else its name set in the heading font.
 */
export function KitWordmark(props: { kit: BrandKit; class?: string }) {
  const file = () => {
    const logo = props.kit.logos.wordmark;
    return logo?.svg || logo?.dataUrl ? logo : undefined;
  };
  const inverted = () => {
    const logo = props.kit.logos.inverted;
    return logo?.svg || logo?.dataUrl ? logo : undefined;
  };
  const settings = () => props.kit.logos.wordmark?.wordmark;
  return (
    <Switch
      fallback={
        <span
          class={cn('whitespace-nowrap leading-none', props.class)}
          style={{
            'font-family':
              settings()?.fontFamily ??
              fontFamilyValue(props.kit.typography.heading),
            'font-weight':
              settings()?.weight ?? props.kit.typography.headingWeight ?? 700,
            'letter-spacing':
              settings()?.letterSpacing === undefined
                ? undefined
                : `${settings()?.letterSpacing}em`,
          }}
        >
          {letterCase(settings()?.text ?? props.kit.appName, settings()?.case)}
        </span>
      }
    >
      <Match when={file() && inverted()}>
        {(dark) => (
          <>
            <LogoFile
              logo={file() ?? dark()}
              label={props.kit.appName}
              class={cn(props.class, 'dark-mode:hidden')}
            />
            <LogoFile
              logo={dark()}
              label={props.kit.appName}
              class={cn(props.class, 'hidden dark-mode:inline')}
            />
          </>
        )}
      </Match>
      <Match when={file()}>
        {(logo) => (
          <LogoFile
            logo={logo()}
            label={props.kit.appName}
            class={props.class}
          />
        )}
      </Match>
    </Switch>
  );
}
