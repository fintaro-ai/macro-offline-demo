/**
 * The test brain's bundled notes (`data/**.md`) and its departments and
 * projects (`data/_bereiche.json`). Departments are the top folders: every
 * note belongs to exactly one. Projects come from the `projekte:` line of a
 * note's header (none to several).
 */
import bereiche from './data/_bereiche.json';

/** Departments: whoever is in one of the groups sees every note of it. */
export const BEREICHE: Record<
  string,
  { titel: string; gruppen: string[]; freigeber: string[] }
> = bereiche.abteilungen;

/** Projects: members also see every note assigned to the project, from any department. */
export const PROJEKTE: Record<string, { titel: string; gruppen: string[] }> =
  bereiche.projekte;

const RAW = import.meta.glob<string>('./data/**/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
});

export const DATEIEN: { pfad: string; inhalt: string }[] = Object.entries(RAW)
  .map(([key, inhalt]) => ({ pfad: key.slice('./data/'.length), inhalt }))
  .sort((a, b) => a.pfad.localeCompare(b.pfad));
