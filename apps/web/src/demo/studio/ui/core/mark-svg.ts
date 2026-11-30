// SVG marks made offline from a name: monograms, wordmarks and icon marks
// on a shape, in the kit's colors and bundled fonts.
import BuildingsIcon from '@icon/system/regular/buildings.svg?raw';
import CubeIcon from '@icon/system/regular/cube.svg?raw';
import DiamondIcon from '@icon/system/regular/diamond.svg?raw';
import DropIcon from '@icon/system/regular/drop.svg?raw';
import GearIcon from '@icon/system/regular/gear.svg?raw';
import GlobeIcon from '@icon/system/regular/globe.svg?raw';
import HeartIcon from '@icon/system/regular/heart.svg?raw';
import HouseIcon from '@icon/system/regular/house.svg?raw';
import LightbulbIcon from '@icon/system/regular/lightbulb.svg?raw';
import LightningIcon from '@icon/system/regular/lightning.svg?raw';
import RocketIcon from '../../../assets/icons/rocket.svg?raw';
import ShapesIcon from '@icon/system/regular/shapes.svg?raw';
import SparkleIcon from '@icon/system/regular/sparkle.svg?raw';
import StarIcon from '@icon/system/regular/star.svg?raw';
import SunIcon from '@icon/system/regular/sun.svg?raw';
import WrenchIcon from '@icon/system/regular/wrench.svg?raw';
import { svgParts } from '../../engine/svg';
import type { ColorHex } from '../../engine/types';

/** Glyphs from the app's own icon set a mark can carry. */
export const MARK_ICON_IDS = [
  'sparkle',
  'star',
  'heart',
  'globe',
  'shapes',
  'lightning',
  'rocket',
  'sun',
  'drop',
  'buildings',
  'house',
  'cube',
  'diamond',
  'gear',
  'lightbulb',
  'wrench',
] as const;

export type MarkIcon = (typeof MARK_ICON_IDS)[number];

const MARK_ICONS: Readonly<Record<MarkIcon, string>> = {
  sparkle: SparkleIcon,
  star: StarIcon,
  heart: HeartIcon,
  globe: GlobeIcon,
  shapes: ShapesIcon,
  lightning: LightningIcon,
  rocket: RocketIcon,
  sun: SunIcon,
  drop: DropIcon,
  buildings: BuildingsIcon,
  house: HouseIcon,
  cube: CubeIcon,
  diamond: DiamondIcon,
  gear: GearIcon,
  lightbulb: LightbulbIcon,
  wrench: WrenchIcon,
};

/** The glyph's own markup, for previews. */
export function markIconSvg(icon: MarkIcon): string {
  return MARK_ICONS[icon];
}

export type MarkShape = 'none' | 'circle' | 'rounded' | 'square' | 'hexagon';

export type MarkStyle = 'monogram' | 'wordmark' | 'icon';

export type MarkOptions = {
  text: string;
  style: MarkStyle;
  /** CSS font-family value (a bundled family with its fallbacks). */
  fontFamily: string;
  weight: number;
  /** Letter spacing in em. */
  spacing: number;
  shape: MarkShape;
  fill: 'solid' | 'gradient';
  /** The shape's color. */
  color: ColorHex;
  /** Second gradient stop. */
  color2: ColorHex;
  /** Text and glyph color on the shape (or alone, without one). */
  ink: ColorHex;
  icon: MarkIcon;
  /** Width of the wordmark's text at font size 64, measured by the caller. */
  textWidth?: number;
};

const SIZE = 128;

function escapeXml(value: string): string {
  return value.replace(/[<>&"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

function shapeMarkup(
  shape: MarkShape,
  x: number,
  size: number,
  paint: string
): string {
  const r = size / 2;
  if (shape === 'circle') {
    return `<circle cx="${x + r}" cy="${r}" r="${r}" fill="${paint}"/>`;
  }
  if (shape === 'rounded' || shape === 'square') {
    const radius = shape === 'rounded' ? size * 0.24 : 0;
    return `<rect x="${x}" y="0" width="${size}" height="${size}" rx="${radius}" fill="${paint}"/>`;
  }
  if (shape === 'hexagon') {
    const points = Array.from({ length: 6 }, (_, index) => {
      const angle = (Math.PI / 3) * index - Math.PI / 2;
      return `${(x + r + r * Math.cos(angle)).toFixed(2)},${(r + r * Math.sin(angle)).toFixed(2)}`;
    }).join(' ');
    return `<polygon points="${points}" fill="${paint}"/>`;
  }
  return '';
}

function glyphMarkup(
  icon: MarkIcon,
  x: number,
  size: number,
  ink: string
): string {
  const parts = svgParts(MARK_ICONS[icon], `mark-${icon}-`);
  if (!parts) return '';
  const inset = size * 0.22;
  const attributes = Object.entries(parts.rootAttributes)
    .map(([name, value]) => ` ${name}="${escapeXml(value)}"`)
    .join('');
  return `<svg x="${x + inset}" y="${inset}" width="${size - inset * 2}" height="${size - inset * 2}" viewBox="${escapeXml(parts.viewBox)}" color="${ink}"${attributes}>${parts.inner}</svg>`;
}

function letterMarkup(
  options: MarkOptions,
  x: number,
  size: number,
  ink: string
): string {
  const letter = [...options.text.trim()][0]?.toLocaleUpperCase() ?? 'K';
  return `<text x="${x + size / 2}" y="${size / 2}" text-anchor="middle" dominant-baseline="central" font-size="${size * 0.58}" font-weight="${options.weight}" font-family="${escapeXml(options.fontFamily)}" fill="${ink}">${escapeXml(letter)}</text>`;
}

/** The mark as standalone SVG markup. */
export function buildMarkSvg(options: MarkOptions): string {
  const gradient =
    options.fill === 'gradient'
      ? `<defs><linearGradient id="mark-fill" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${options.color}"/><stop offset="1" stop-color="${options.color2}"/></linearGradient></defs>`
      : '';
  const paint = options.fill === 'gradient' ? 'url(#mark-fill)' : options.color;
  const withShape = options.shape !== 'none';
  // Without a shape, the letter or glyph takes the shape's color itself.
  const ink = withShape ? options.ink : options.color;

  if (options.style !== 'wordmark') {
    const content =
      options.style === 'icon'
        ? glyphMarkup(options.icon, 0, SIZE, ink)
        : letterMarkup(options, 0, SIZE, ink);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}" width="${SIZE}" height="${SIZE}">${gradient}${shapeMarkup(options.shape, 0, SIZE, paint)}${content}</svg>`;
  }

  // Wordmark: an optional mark on the left, then the name.
  const fontSize = 64;
  const textWidth =
    (options.textWidth ?? options.text.length * fontSize * 0.6) +
    Math.max(0, options.text.length - 1) * options.spacing * fontSize;
  const markWidth = withShape ? SIZE : 0;
  const gap = withShape ? 28 : 0;
  const width = Math.ceil(markWidth + gap + textWidth + 8);
  const mark = withShape
    ? `${shapeMarkup(options.shape, 0, SIZE, paint)}${letterMarkup(options, 0, SIZE, options.ink)}`
    : '';
  const text = `<text x="${markWidth + gap}" y="${SIZE / 2}" dominant-baseline="central" font-size="${fontSize}" font-weight="${options.weight}" font-family="${escapeXml(options.fontFamily)}" letter-spacing="${options.spacing}em" fill="${options.color}">${escapeXml(options.text)}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${SIZE}" width="${width}" height="${SIZE}">${gradient}${mark}${text}</svg>`;
}

/** The name's width at 64 px in the font, for sizing the wordmark (canvas measure). */
export function measureText(
  text: string,
  fontFamily: string,
  weight: number
): number {
  const context = document.createElement('canvas').getContext('2d');
  if (!context) return text.length * 38;
  context.font = `${weight} 64px ${fontFamily}`;
  return context.measureText(text).width;
}

/**
 * The mark with its text fonts inlined as data: URLs, so the file renders
 * the same anywhere (and as an image, where page fonts are not available).
 */
export function withEmbeddedFont(svg: string, fontCss: string): string {
  if (!fontCss) return svg;
  return svg.replace(/^(<svg[^>]*>)/, `$1<style>${fontCss}</style>`);
}
