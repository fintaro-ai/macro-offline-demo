import {
  createMemo,
  createUniqueId,
  type JSX,
  Match,
  Show,
  Switch,
} from 'solid-js';
// Imported by path, not as `@icon/macro-logo.svg`: demo builds point that
// specifier at this file (see `../vite-plugin.ts`).
import OriginalMark from '../../../components/icon/macro-logo.svg';
import { type AppliedIdentity, appliedIdentity, monogramOf } from './identity';
import { svgParts } from './svg';
import type { BrandLogo } from './types';

type SvgProps = JSX.SvgSVGAttributes<SVGSVGElement>;

function Monogram(props: { svg: SvgProps; brand: AppliedIdentity }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" {...props.svg}>
      <text
        x="12"
        y="12.5"
        text-anchor="middle"
        dominant-baseline="central"
        font-size="19"
        font-weight={props.brand.headingWeight ?? 700}
        font-family={props.brand.headingFamily}
      >
        {monogramOf(props.brand.appName)}
      </text>
    </svg>
  );
}

/**
 * The name a wordmark file spells, for assistive technology: `svgParts` drops
 * the file's own `<title>`. A square mark stays unnamed, as Macro's own is:
 * the label beside it or the button around it says the name.
 */
function wordmarkName(logo: BrandLogo): SvgProps {
  const brand = appliedIdentity();
  return brand && (logo === brand.wordmark || logo === brand.inverted)
    ? { role: 'img', 'aria-label': brand.appName }
    : {};
}

/** One logo file rendered into the caller's `<svg>` slot (sanitized markup or an image). */
function LogoSvg(props: {
  svg: SvgProps;
  logo: BrandLogo;
  fallback: JSX.Element;
}) {
  const idPrefix = `${createUniqueId()}-`;
  const parts = createMemo(() =>
    props.logo.svg ? svgParts(props.logo.svg, idPrefix) : null
  );
  const name = () => wordmarkName(props.logo);

  return (
    <Switch fallback={props.fallback}>
      <Match when={parts()}>
        {(svg) => (
          <svg
            viewBox={svg().viewBox}
            preserveAspectRatio="xMidYMid meet"
            {...name()}
            {...props.svg}
          >
            <g {...svg().rootAttributes} innerHTML={svg().inner} />
          </svg>
        )}
      </Match>
      <Match when={props.logo.dataUrl}>
        {(url) => (
          <svg viewBox="0 0 24 24" {...name()} {...props.svg}>
            <image
              href={url()}
              width="24"
              height="24"
              preserveAspectRatio="xMidYMid meet"
            />
          </svg>
        )}
      </Match>
    </Switch>
  );
}

/**
 * The app's square mark (`@icon/macro-logo.svg` in demo builds): the applied
 * kit's icon, its monogram when it has no icon file, Macro's own otherwise.
 * Takes the same props as the SVG component it replaces.
 */
export default function BrandMark(props: SvgProps) {
  return (
    <Switch fallback={<OriginalMark {...props} />}>
      <Match when={appliedIdentity()}>
        {(brand) => (
          <Switch fallback={<Monogram svg={props} brand={brand()} />}>
            <Match when={brand().icon}>
              {(icon) => (
                <LogoSvg
                  svg={props}
                  logo={icon()}
                  fallback={<Monogram svg={props} brand={brand()} />}
                />
              )}
            </Match>
          </Switch>
        )}
      </Match>
    </Switch>
  );
}

function letterCase(
  text: string,
  mode: 'as-is' | 'upper' | 'lower' | undefined
): string {
  if (mode === 'upper') return text.toLocaleUpperCase();
  if (mode === 'lower') return text.toLocaleLowerCase();
  return text;
}

/** A wordmark set as text: the kit's wordmark settings, else its name in the heading font. */
function WordmarkText(props: { brand: AppliedIdentity; class?: string }) {
  const settings = () => props.brand.wordmark?.wordmark;
  const spacing = () => settings()?.letterSpacing;
  return (
    <span
      class={props.class}
      style={{
        'font-family': settings()?.fontFamily ?? props.brand.headingFamily,
        'font-weight': settings()?.weight ?? props.brand.headingWeight ?? 700,
        'letter-spacing':
          spacing() === undefined ? undefined : `${spacing()}em`,
      }}
    >
      {letterCase(settings()?.text ?? props.brand.appName, settings()?.case)}
    </span>
  );
}

function withClass(base: string | undefined, extra: string): string {
  return base ? `${base} ${extra}` : extra;
}

/** A logo file that exists (SVG or image), else `undefined`. */
function logoFile(logo: BrandLogo | undefined): BrandLogo | undefined {
  return logo?.svg || logo?.dataUrl ? logo : undefined;
}

/**
 * The applied kit's wordmark: its wordmark file (its inverted file in dark
 * mode, when it has one), else its name set in the heading font (the rule
 * for brands without verified logo files); "Macro" while no kit is applied.
 * `ground="dark"` asks for the inverted file whatever the theme, for a mark on
 * a dark surface of its own. Sized by the caller's font size.
 */
export function BrandWordmark(props: { class?: string; ground?: 'dark' }) {
  return (
    <Show
      when={appliedIdentity()}
      fallback={<span class={props.class}>Macro</span>}
    >
      {(brand) => {
        const onDark = () => props.ground === 'dark';
        const file = () =>
          (onDark() ? logoFile(brand().inverted) : undefined) ??
          logoFile(brand().wordmark);
        const text = () => <WordmarkText brand={brand()} class={props.class} />;
        return (
          <Show when={file()} fallback={text()}>
            {(logo) => (
              <Show
                when={onDark() ? undefined : logoFile(brand().inverted)}
                fallback={
                  <LogoSvg
                    svg={{ class: props.class, height: '1em' }}
                    logo={logo()}
                    fallback={text()}
                  />
                }
              >
                {(inverted) => (
                  <>
                    <LogoSvg
                      svg={{
                        class: withClass(props.class, 'dark-mode:hidden'),
                        height: '1em',
                      }}
                      logo={logo()}
                      fallback={text()}
                    />
                    <LogoSvg
                      svg={{
                        class: withClass(
                          props.class,
                          'hidden dark-mode:inline'
                        ),
                        height: '1em',
                      }}
                      logo={inverted()}
                      fallback={text()}
                    />
                  </>
                )}
              </Show>
            )}
          </Show>
        );
      }}
    </Show>
  );
}
