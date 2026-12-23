/**
 * The mark on the figure's chest: the applied kit's own wordmark (the one
 * for dark ground, as its suit is dark), else the persona's first letter. It
 * is drawn on a canvas once and worn as a texture (`renderer.ts`).
 */
import type { AppliedIdentity } from '../../../studio/engine/identity';
import type { BrandLogo } from '../../../studio/engine/types';

export type ChestMark = {
  picture: HTMLCanvasElement;
  /** On the body, in the figure's own units (its body is about 0.53 wide). */
  size: { width: number; height: number };
};

/** Powers of two: the texture has smaller copies for a small figure. */
const PICTURE = { width: 1024, height: 256 };
const LOGO_WIDTH = 0.43;
const LOGO_TALLEST = 0.2;
const LETTER_HEIGHT = 0.21;
const LETTER_COLOR = '#ffae00';

function logoSource(logo: BrandLogo | undefined): string | undefined {
  if (!logo?.svg) return logo?.dataUrl;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(logo.svg)}`;
}

/** The picture at `source`, or nothing where it cannot be read. */
function readImage(source: string): Promise<HTMLImageElement | undefined> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(undefined);
    image.src = source;
  });
}

function letterMark(letter: string, family: string): ChestMark | undefined {
  const picture = document.createElement('canvas');
  picture.width = PICTURE.height;
  picture.height = PICTURE.height;
  const pen = picture.getContext('2d');
  if (!pen) return undefined;
  pen.font = `700 ${PICTURE.height * 0.86}px ${family}`;
  pen.fillStyle = LETTER_COLOR;
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.fillText(letter, PICTURE.height / 2, PICTURE.height * 0.54);
  return { picture, size: { width: LETTER_HEIGHT, height: LETTER_HEIGHT } };
}

export async function chestMark(
  brand: AppliedIdentity | undefined,
  letter: string
): Promise<ChestMark | undefined> {
  const source = logoSource(brand?.inverted) ?? logoSource(brand?.wordmark);
  const image = source ? await readImage(source) : undefined;
  if (!image?.naturalWidth || !image.naturalHeight) {
    return letterMark(letter, brand?.headingFamily ?? 'sans-serif');
  }

  const picture = document.createElement('canvas');
  picture.width = PICTURE.width;
  picture.height = PICTURE.height;
  // Stretched over the whole picture; `size` gives it back its own shape.
  picture
    .getContext('2d')
    ?.drawImage(image, 0, 0, PICTURE.width, PICTURE.height);
  const shape = image.naturalHeight / image.naturalWidth;
  const height = Math.min(LOGO_WIDTH * shape, LOGO_TALLEST);
  return { picture, size: { width: height / shape, height } };
}
