import { formatHex, rgbaOf } from './color';
import type { ColorHex } from './types';

/** Colour vision deficiencies the studio simulates (full severity). */
export type CvdKind =
  | 'protanopia'
  | 'deuteranopia'
  | 'tritanopia'
  | 'achromatopsia';

export const CVD_KINDS: readonly CvdKind[] = [
  'protanopia',
  'deuteranopia',
  'tritanopia',
  'achromatopsia',
];

type Matrix3 = readonly [
  readonly [number, number, number],
  readonly [number, number, number],
  readonly [number, number, number],
];

/**
 * Linear-RGB simulation matrices: Machado, Oliveira & Fernandes (2009) at
 * severity 1.0 for the dichromacies; achromatopsia maps every channel to
 * Rec. 709 luminance.
 */
export const CVD_MATRICES: Readonly<Record<CvdKind, Matrix3>> = {
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritanopia: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
  achromatopsia: [
    [0.2126, 0.7152, 0.0722],
    [0.2126, 0.7152, 0.0722],
    [0.2126, 0.7152, 0.0722],
  ],
};

function toLinear(channel: number): number {
  return channel <= 0.04045
    ? channel / 12.92
    : ((channel + 0.055) / 1.055) ** 2.4;
}

function toGamma(channel: number): number {
  const clamped = Math.min(1, Math.max(0, channel));
  return clamped <= 0.0031308
    ? clamped * 12.92
    : 1.055 * clamped ** (1 / 2.4) - 0.055;
}

/** How `color` looks with `kind` (the same matrix the page filter applies). */
export function simulateCvd(color: string, kind: CvdKind): ColorHex {
  const rgba = rgbaOf(color);
  const linear = [
    toLinear(rgba.r),
    toLinear(rgba.g),
    toLinear(rgba.b),
  ] as const;
  const [r, g, b] = CVD_MATRICES[kind].map(
    (row) => row[0] * linear[0] + row[1] * linear[1] + row[2] * linear[2]
  );
  return formatHex({
    r: toGamma(r ?? 0),
    g: toGamma(g ?? 0),
    b: toGamma(b ?? 0),
    alpha: rgba.alpha,
  });
}

/** `feColorMatrix` values (4×5, row-major) for `kind`. */
export function cvdFilterValues(kind: CvdKind): string {
  const rows = CVD_MATRICES[kind].map((row) => [...row, 0, 0].join(' '));
  return [...rows, '0 0 0 1 0'].join(' ');
}

const FILTERS_ID = 'brand-cvd-filters';
const SVG_NS = 'http://www.w3.org/2000/svg';

export function cvdFilterId(kind: CvdKind): string {
  return `brand-cvd-${kind}`;
}

function ensureFilters(doc: Document): void {
  if (doc.getElementById(FILTERS_ID)) return;
  const svg = doc.createElementNS(SVG_NS, 'svg');
  svg.id = FILTERS_ID;
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.setAttribute(
    'style',
    'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none'
  );
  const defs = doc.createElementNS(SVG_NS, 'defs');
  for (const kind of CVD_KINDS) {
    const filter = doc.createElementNS(SVG_NS, 'filter');
    filter.id = cvdFilterId(kind);
    // Machado's matrices are defined on linear RGB, the filter default.
    filter.setAttribute('color-interpolation-filters', 'linearRGB');
    const matrix = doc.createElementNS(SVG_NS, 'feColorMatrix');
    matrix.setAttribute('type', 'matrix');
    matrix.setAttribute('values', cvdFilterValues(kind));
    filter.append(matrix);
    defs.append(filter);
  }
  svg.append(defs);
  doc.body.append(svg);
}

/**
 * Shows the whole app as someone with `kind` sees it (an SVG filter on
 * `<html>`, which keeps fixed elements in place), or normally for `null`.
 */
export function setCvdSimulation(
  kind: CvdKind | null,
  doc: Document = document
): void {
  const root = doc.documentElement;
  if (!kind) {
    root.style.removeProperty('filter');
    delete root.dataset.brandCvd;
    return;
  }
  ensureFilters(doc);
  root.style.setProperty('filter', `url(#${cvdFilterId(kind)})`);
  root.dataset.brandCvd = kind;
}
