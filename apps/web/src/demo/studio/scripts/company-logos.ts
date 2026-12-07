// Logo marks for the fictional companies of the demo world (demo-world.md).
// The companies are invented, so they get designed marks; real brands in the
// presets only ever use their own verified files or their name as text.
//
// Each mark is drawn on a 64×64 grid from plain shapes, so it stays crisp in
// the app's 24px slots and needs no font. `markSvg` paints it in the brand's
// colours; `monoMarkSvg` paints every shape in `currentColor` for one-colour
// use; `appIconSvg` sets the mono mark in white on a brand-coloured tile.

export type MarkColors = {
  /** The main shape. */
  primary: string;
  /** Details and highlights. */
  accent: string;
  /** Knock-outs (snow, cut lines); usually white. */
  paper: string;
};

type MarkShape = {
  /** SVG markup of the shapes, using `{primary}`, `{accent}` and `{paper}` as paint. */
  body: string;
  /**
   * How accent shapes read in one colour: `fill` when they stand on their own
   * (a sun beside the peaks), `cut` when they sit on the main shape (a bolt
   * on a drop), where they become holes.
   */
  monoAccent: 'fill' | 'cut';
};

const SVG_OPEN = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">';

// Alpenblick: two peaks with snow caps and a low sun, the alpine view.
const ALPENBLICK: MarkShape = {
  body: [
    '<circle cx="46" cy="19" r="7" fill="{accent}"/>',
    '<path d="M2 54 L22 16 L33 36 L39 26 L62 54 Z" fill="{primary}"/>',
    '<path d="M22 16 L28.6 28.5 L25.2 26.6 L22 30 L18.8 26.6 L15.4 28.5 Z" fill="{paper}"/>',
    '<path d="M39 26 L43.4 33.4 L41 32.2 L38.6 34.6 L36.4 31.6 Z" fill="{paper}"/>',
  ].join(''),
  monoAccent: 'fill',
};

// Donautal: a D whose bowl is crossed by the river's two currents.
const DONAUTAL: MarkShape = {
  body: [
    '<path d="M10 8 H30 C46.6 8 58 18.8 58 32 C58 45.2 46.6 56 30 56 H10 Z" fill="{primary}"/>',
    '<path d="M6 30 C14 24 22 24 30 30 C38 36 46 36 60 28" fill="none" stroke="{paper}" stroke-width="5" stroke-linecap="round"/>',
    '<path d="M6 42 C14 36 22 36 30 42 C38 48 46 48 60 40" fill="none" stroke="{accent}" stroke-width="5" stroke-linecap="round"/>',
  ].join(''),
  monoAccent: 'cut',
};

// Kaltenbach: a round brewery seal with a hop cone over the cold brook.
const KALTENBACH: MarkShape = {
  body: [
    '<circle cx="32" cy="32" r="30" fill="{primary}"/>',
    '<circle cx="32" cy="32" r="25.5" fill="none" stroke="{accent}" stroke-width="1.8"/>',
    '<path d="M32 12 C36 15 37 19 32 22 C27 19 28 15 32 12 Z" fill="{accent}"/>',
    '<path d="M25 21 C31 21 33 27 32 31 C27 30 23 26 25 21 Z" fill="{accent}"/>',
    '<path d="M39 21 C33 21 31 27 32 31 C37 30 41 26 39 21 Z" fill="{accent}"/>',
    '<path d="M26 30 C31 31 33 36 32 40 C27 38 24 35 26 30 Z" fill="{accent}"/>',
    '<path d="M38 30 C33 31 31 36 32 40 C37 38 40 35 38 30 Z" fill="{accent}"/>',
    '<path d="M32 40 C35 42 35 45 32 47 C29 45 29 42 32 40 Z" fill="{accent}"/>',
    '<path d="M14 47 C19 44 24 44 29 47 C34 50 39 50 44 47 C46.5 45.5 48 45 50 45" fill="none" stroke="{paper}" stroke-width="2.6" stroke-linecap="round"/>',
  ].join(''),
  monoAccent: 'cut',
};

// Stadtwerke Feldkirch: a water drop carrying an energy bolt.
const FELDKIRCH: MarkShape = {
  body: [
    '<path d="M32 4 C32 4 12 27 12 40 C12 51.6 21 60 32 60 C43 60 52 51.6 52 40 C52 27 32 4 32 4 Z" fill="{primary}"/>',
    '<path d="M35 22 L23 41 H31 L28 54 L41 34 H33 Z" fill="{accent}"/>',
  ].join(''),
  monoAccent: 'cut',
};

// Hofmann Maschinenbau: a twelve-tooth gear with an H cut through its hub.
const HOFMANN: MarkShape = {
  body: (() => {
    const teeth: string[] = [];
    for (let index = 0; index < 12; index++) {
      const angle = (index * 30 * Math.PI) / 180;
      const x = 32 + Math.cos(angle) * 26;
      const y = 32 + Math.sin(angle) * 26;
      const rotation = index * 30 + 90;
      teeth.push(
        `<rect x="${(x - 4.5).toFixed(2)}" y="${(y - 5).toFixed(2)}" width="9" height="10" rx="1.5" transform="rotate(${rotation} ${x.toFixed(2)} ${y.toFixed(2)})" fill="{primary}"/>`
      );
    }
    return [
      ...teeth,
      '<circle cx="32" cy="32" r="24" fill="{primary}"/>',
      '<circle cx="32" cy="32" r="16" fill="{paper}"/>',
      '<path d="M24 22 H29 V29.5 H35 V22 H40 V42 H35 V34.5 H29 V42 H24 Z" fill="{accent}"/>',
    ].join('');
  })(),
  monoAccent: 'fill',
};

// Bäckerei Steinbauer: a pretzel under the arch of a stone oven.
const STEINBAUER: MarkShape = {
  body: [
    '<path d="M6 58 V30 C6 15.6 17.6 4 32 4 C46.4 4 58 15.6 58 30 V58 Z" fill="{primary}"/>',
    '<path d="M22 46 C14 42 13 30 21 26 C28 22.5 34 29 32 36 C30 29 36 22.5 43 26 C51 30 50 42 42 46 M24 41 L40 31 M40 41 L24 31" fill="none" stroke="{accent}" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>',
    '<circle cx="27.5" cy="27" r="1.1" fill="{paper}"/><circle cx="36.5" cy="27" r="1.1" fill="{paper}"/><circle cx="21" cy="37" r="1.1" fill="{paper}"/><circle cx="43" cy="37" r="1.1" fill="{paper}"/>',
  ].join(''),
  monoAccent: 'cut',
};

// --- Example brands (one per industry, not in the demo world's data) --------

// Grauwald Rechtsanwälte: a portico with three columns and a seal in the gable.
const GRAUWALD: MarkShape = {
  body: [
    '<path d="M4 22 L32 5 L60 22 Z" fill="{primary}"/>',
    '<rect x="6" y="25" width="52" height="5" fill="{primary}"/>',
    '<rect x="11" y="33" width="8" height="17" fill="{primary}"/>',
    '<rect x="28" y="33" width="8" height="17" fill="{primary}"/>',
    '<rect x="45" y="33" width="8" height="17" fill="{primary}"/>',
    '<rect x="4" y="53" width="56" height="6" fill="{primary}"/>',
    '<circle cx="32" cy="16" r="3.4" fill="{accent}"/>',
  ].join(''),
  monoAccent: 'cut',
};

// Praxisklinik Auenfeld: a rounded cross with a meadow leaf at its centre.
const AUENFELD: MarkShape = {
  body: [
    '<rect x="22" y="4" width="20" height="56" rx="7" fill="{primary}"/>',
    '<rect x="4" y="22" width="56" height="20" rx="7" fill="{primary}"/>',
    '<path d="M23 41 C23 30 30 23 41 23 C41 34 34 41 23 41 Z" fill="{accent}"/>',
    '<path d="M25.5 38.5 L36 28" fill="none" stroke="{paper}" stroke-width="1.6" stroke-linecap="round"/>',
  ].join(''),
  monoAccent: 'cut',
};

// Tischlerei Fichtenried: a log's end grain, one growth ring and a fir.
const FICHTENRIED: MarkShape = {
  body: [
    '<circle cx="32" cy="32" r="29" fill="{primary}"/>',
    '<circle cx="31" cy="33" r="22.5" fill="none" stroke="{paper}" stroke-width="2.2"/>',
    '<path d="M30 15 L39 29 H34.5 L41 40 H32.5 V47 H27.5 V40 H19 L25.5 29 H21 Z" fill="{accent}"/>',
  ].join(''),
  monoAccent: 'cut',
};

// Brückwerk Pay: an arch bridge on a rounded tile, a coin rising above it.
const BRUECKWERK: MarkShape = {
  body: [
    '<rect x="4" y="4" width="56" height="56" rx="16" fill="{primary}"/>',
    '<path d="M13 44 C17 27 47 27 51 44" fill="none" stroke="{paper}" stroke-width="5" stroke-linecap="round"/>',
    '<path d="M10 44 H54" fill="none" stroke="{paper}" stroke-width="4" stroke-linecap="round"/>',
    '<path d="M22 37 V44 M32 32.5 V44 M42 37 V44" fill="none" stroke="{paper}" stroke-width="2.4"/>',
    '<circle cx="32" cy="17" r="5" fill="{accent}"/>',
  ].join(''),
  monoAccent: 'cut',
};

// Hotel Mirensee: the sun on the lake's horizon and its reflection.
const MIRENSEE: MarkShape = {
  body: [
    '<circle cx="32" cy="32" r="29" fill="{primary}"/>',
    '<path d="M17 33 A15 15 0 0 1 47 33 Z" fill="{accent}"/>',
    '<path d="M14 39 H50 M20 45.5 H44 M26 52 H38" fill="none" stroke="{paper}" stroke-width="3" stroke-linecap="round"/>',
  ].join(''),
  monoAccent: 'cut',
};

// Hangweg Architekten: three houses stepping up a slope, the path across them.
const HANGWEG: MarkShape = {
  body: [
    '<path d="M5 59 V42 L13.5 35 L22 42 V59 Z" fill="{primary}"/>',
    '<path d="M24 59 V30 L32.5 22 L41 30 V59 Z" fill="{primary}"/>',
    '<path d="M43 59 V16 L51 9 L59 16 V59 Z" fill="{primary}"/>',
    '<path d="M5 55 L59 21" fill="none" stroke="{accent}" stroke-width="3.5"/>',
  ].join(''),
  monoAccent: 'cut',
};

export const COMPANY_MARKS = {
  alpenblick: ALPENBLICK,
  donautal: DONAUTAL,
  kaltenbach: KALTENBACH,
  feldkirch: FELDKIRCH,
  hofmann: HOFMANN,
  steinbauer: STEINBAUER,
  grauwald: GRAUWALD,
  auenfeld: AUENFELD,
  fichtenried: FICHTENRIED,
  brueckwerk: BRUECKWERK,
  mirensee: MIRENSEE,
  hangweg: HANGWEG,
} satisfies Record<string, MarkShape>;

export type CompanyMark = keyof typeof COMPANY_MARKS;

function paint(body: string, colors: MarkColors): string {
  return body
    .replaceAll('{primary}', colors.primary)
    .replaceAll('{accent}', colors.accent)
    .replaceAll('{paper}', colors.paper);
}

/** The mark in its brand colours. */
export function markSvg(mark: CompanyMark, colors: MarkColors): string {
  return `${SVG_OPEN}${paint(COMPANY_MARKS[mark].body, colors)}</svg>`;
}

/** A mask that shows the mark's shapes in one colour, with knock-outs as holes. */
function monoMask(mark: CompanyMark, id: string): string {
  const shape = COMPANY_MARKS[mark];
  const visible = paint(shape.body, {
    primary: 'white',
    accent: shape.monoAccent === 'fill' ? 'white' : 'black',
    paper: 'black',
  });
  return [
    `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64">`,
    `<rect width="64" height="64" fill="black"/>${visible}`,
    '</mask>',
  ].join('');
}

/** The mark in `currentColor`, for one-colour use (the app paints it in the theme). */
export function monoMarkSvg(mark: CompanyMark): string {
  const id = `${mark}-mono`;
  return [
    SVG_OPEN,
    `<defs>${monoMask(mark, id)}</defs>`,
    `<rect width="64" height="64" fill="currentColor" mask="url(#${id})"/>`,
    '</svg>',
  ].join('');
}

/** The app icon: the one-colour mark in white on a rounded tile of the brand colour. */
export function appIconSvg(mark: CompanyMark, tile: string): string {
  const id = `${mark}-app`;
  return [
    SVG_OPEN,
    `<defs>${monoMask(mark, id)}</defs>`,
    `<rect width="64" height="64" rx="14" fill="${tile}"/>`,
    `<g transform="translate(12 12) scale(0.625)"><rect width="64" height="64" fill="#ffffff" mask="url(#${id})"/></g>`,
    '</svg>',
  ].join('');
}
