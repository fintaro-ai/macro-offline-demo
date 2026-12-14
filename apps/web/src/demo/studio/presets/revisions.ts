// Written by scripts/build-presets.ts: each bundled preset's revision (its
// `updatedAt`). Boot reads it to skip a snapshot of an older revision
// (`engine/boot.ts`); regenerate it with the presets, never by hand.

export const PRESET_REVISIONS: Readonly<Record<string, string>> = {
  alpenblick: '2026-11-29T00:00:00.000Z',
  auenfeld: '2026-12-07T15:00:00.000Z',
  brueckwerk: '2026-12-07T15:00:00.000Z',
  donautal: '2026-11-29T00:00:00.000Z',
  feldkirch: '2026-11-29T00:00:00.000Z',
  fichtenried: '2026-12-07T15:00:00.000Z',
  'fintaro-finance': '2026-12-12T00:00:00.000Z',
  'fintaro-website': '2026-11-29T02:38:51.720Z',
  'fintaro-workspace': '2026-12-07T00:00:00.000Z',
  grauwald: '2026-12-07T15:00:00.000Z',
  hangweg: '2026-12-07T15:00:00.000Z',
  hofmann: '2026-11-29T00:00:00.000Z',
  kaltenbach: '2026-11-29T00:00:00.000Z',
  kira: '2026-12-07T13:00:00.000Z',
  'kira-bento': '2026-12-07T13:00:00.000Z',
  'kira-editorial': '2026-12-07T13:00:00.000Z',
  'kira-sculptural': '2026-12-07T13:00:00.000Z',
  'macro-website': '2026-11-29T02:38:54.455Z',
  mirensee: '2026-12-07T15:00:00.000Z',
  servas: '2026-11-29T02:38:53.311Z',
  steinbauer: '2026-11-29T00:00:00.000Z',
};
