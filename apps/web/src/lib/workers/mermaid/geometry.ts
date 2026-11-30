/**
 * @file Geometry the renderer asks the DOM for (`getBBox`, text widths, path
 * lengths), worked out from the SVG's attributes, because a worker has no
 * layout engine. The numbers only need to be plausible: they place boxes and
 * labels, they are not read back for anything else.
 */

export type Box = { x: number; y: number; width: number; height: number };
export type Point = { x: number; y: number };
/** `[a, b, c, d, e, f]` as in the SVG `matrix()` transform. */
export type Matrix = [number, number, number, number, number, number];

export const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

export function multiply(m: Matrix, n: Matrix): Matrix {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}

function numbers(text: string): number[] {
  return (text.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? []).map(
    Number
  );
}

/** The matrix of a `transform` attribute, e.g. `translate(1,2) scale(2)`. */
export function parseTransform(transform: string | null | undefined): Matrix {
  let result = IDENTITY;
  if (!transform) return result;
  for (const match of transform.matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
    const v = numbers(match[2] ?? '');
    const a = v[0] ?? 0;
    let m: Matrix | undefined;
    switch (match[1]) {
      case 'translate':
        m = [1, 0, 0, 1, a, v[1] ?? 0];
        break;
      case 'scale':
        m = [a, 0, 0, v[1] ?? a, 0, 0];
        break;
      case 'matrix':
        if (v.length === 6) m = v as Matrix;
        break;
      case 'rotate': {
        const r = (a * Math.PI) / 180;
        const [cos, sin] = [Math.cos(r), Math.sin(r)];
        const [cx, cy] = [v[1] ?? 0, v[2] ?? 0];
        m = [
          cos,
          sin,
          -sin,
          cos,
          cx - cos * cx + sin * cy,
          cy - sin * cx - cos * cy,
        ];
        break;
      }
      case 'skewX':
        m = [1, 0, Math.tan((a * Math.PI) / 180), 1, 0, 0];
        break;
      case 'skewY':
        m = [1, Math.tan((a * Math.PI) / 180), 0, 1, 0, 0];
        break;
    }
    if (m) result = multiply(result, m);
  }
  return result;
}

const ARGUMENT_COUNT: Record<string, number> = {
  m: 2,
  l: 2,
  h: 1,
  v: 1,
  c: 6,
  s: 4,
  q: 4,
  t: 2,
  a: 7,
  z: 0,
};

/**
 * The points a path passes through or is pulled towards (end points and
 * control points), for absolute and relative `M L H V C S Q T A Z` commands.
 * A curve's control points can lie outside it, so a box of these points is
 * slightly generous; an arc contributes its end point only.
 */
export function pathPoints(d: string): Point[] {
  const points: Point[] = [];
  let x = 0;
  let y = 0;
  let startX = 0;
  let startY = 0;
  for (const part of d.matchAll(/([a-z])([^a-z]*)/gi)) {
    const command = part[1] as string;
    const lower = command.toLowerCase();
    const relative = command === lower;
    const count = ARGUMENT_COUNT[lower];
    if (count === undefined) continue;
    const args = numbers(part[2] ?? '');
    if (lower === 'z') {
      x = startX;
      y = startY;
      continue;
    }
    for (let i = 0; i + count <= args.length; i += count) {
      const a = args.slice(i, i + count);
      const ox = relative ? x : 0;
      const oy = relative ? y : 0;
      switch (lower) {
        case 'h':
          x = (a[0] as number) + ox;
          break;
        case 'v':
          y = (a[0] as number) + oy;
          break;
        case 'c':
        case 's':
        case 'q':
        case 't':
        case 'a': {
          if (lower !== 'a') {
            for (let k = 0; k + 2 < count; k += 2) {
              points.push({
                x: (a[k] as number) + ox,
                y: (a[k + 1] as number) + oy,
              });
            }
          }
          x = (a[count - 2] as number) + ox;
          y = (a[count - 1] as number) + oy;
          break;
        }
        default:
          x = (a[0] as number) + ox;
          y = (a[1] as number) + oy;
          if (lower === 'm') {
            startX = x;
            startY = y;
          }
      }
      points.push({ x, y });
    }
  }
  return points;
}

export function pointsBox(points: Point[]): Box | null {
  if (points.length === 0) return null;
  let [minX, minY, maxX, maxY] = [
    Number.POSITIVE_INFINITY,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
  ];
  for (const p of points) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/** The length of the polyline through a path's points. */
export function polylineLength(points: Point[]): number {
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1] as Point, points[i] as Point];
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return length;
}

/** The point `distance` along a polyline, clamped to its ends. */
export function polylinePointAt(points: Point[], distance: number): Point {
  const first = points[0] ?? { x: 0, y: 0 };
  let left = Math.max(0, distance);
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1] as Point, points[i] as Point];
    const segment = Math.hypot(b.x - a.x, b.y - a.y);
    if (left <= segment && segment > 0) {
      const t = left / segment;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    }
    left -= segment;
  }
  return points[points.length - 1] ?? first;
}

export function transformBox(box: Box, m: Matrix): Box {
  const corners: Point[] = [
    [box.x, box.y],
    [box.x + box.width, box.y],
    [box.x, box.y + box.height],
    [box.x + box.width, box.y + box.height],
  ].map(([px, py]) => ({
    x: m[0] * (px as number) + m[2] * (py as number) + m[4],
    y: m[1] * (px as number) + m[3] * (py as number) + m[5],
  }));
  return pointsBox(corners) as Box;
}

export function unionBox(a: Box | null, b: Box | null): Box | null {
  if (!a) return b;
  if (!b) return a;
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  };
}
