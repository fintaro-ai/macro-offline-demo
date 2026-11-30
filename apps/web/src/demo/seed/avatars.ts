import { hashString } from '../runtime/timing';

/** Muted brand-neutral tones that read well in light and dark themes. */
const AVATAR_COLORS = [
  '#4f6d8f',
  '#6b5b95',
  '#88664d',
  '#3f7f6e',
  '#9a5b62',
  '#5d7a3a',
  '#7a6a3f',
  '#4d6f7a',
  '#8a5a8a',
  '#5a6b8a',
];

function initialsOf(name: string): string {
  const words = name
    .replace(/^(Dr\.|Mag\.|Prof\.)\s+/u, '')
    .split(/\s+/u)
    .filter(Boolean);
  const first = words[0]?.[0] ?? '?';
  const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? '') : '';
  return `${first}${last}`.toUpperCase();
}

/**
 * A round avatar with the person's initials as a `data:` SVG. `<img>` loads
 * bypass the fetch router, so demo pictures must never be remote URLs.
 */
export function initialsAvatar(name: string): string {
  const color = AVATAR_COLORS[hashString(name) % AVATAR_COLORS.length];
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">` +
    `<rect width="128" height="128" rx="64" fill="${color}"/>` +
    `<text x="64" y="64" dy=".35em" text-anchor="middle" fill="#ffffff" ` +
    `font-family="Inter, system-ui, sans-serif" font-size="52" font-weight="600">` +
    `${initialsOf(name)}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
