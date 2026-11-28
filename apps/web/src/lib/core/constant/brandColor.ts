/** Interpret the optional brand color consistently in HTML and app styles. */
export function brandColor(value: string | undefined): string | undefined {
  const color = value?.trim();
  return color && /^#[\da-f]{6}$/i.test(color) ? color : undefined;
}
