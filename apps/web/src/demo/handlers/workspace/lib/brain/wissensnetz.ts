/**
 * The knowledge net over the notes a person may see (department or
 * project): links (`[[…]]`) and shared tags.
 */
import { testBrain } from './test-brain';
import type { BrainNutzer } from './types';

export interface NetzKnoten {
  /** path */
  id: string;
  titel: string;
  /** department */
  bereich: string;
  projekte: string[];
  tags: string[];
}
export interface NetzKante {
  von: string;
  zu: string;
  art: 'link' | 'tag';
  grund: string;
}

/** Tags too general to connect notes. */
const ALLGEMEIN = new Set(['assistent', 'projekt', 'kunde']);
const MAX_KNOTEN = 80;

export function wissensnetz(u: BrainNutzer): {
  knoten: NetzKnoten[];
  kanten: NetzKante[];
} {
  const b = testBrain;
  const pfade: string[] = [];
  const sammeln = (pfad: string, tiefe: number) => {
    if (tiefe > 3 || pfade.length >= MAX_KNOTEN) return;
    for (const e of b.ls(u, pfad)) {
      if (e.typ === 'datei') pfade.push(e.pfad);
      else sammeln(e.pfad, tiefe + 1);
    }
  };
  for (const bereich of b.start(u).bereiche) sammeln(bereich.id, 0);
  const dateien = pfade
    .slice(0, MAX_KNOTEN)
    .map((pf) => b.lesen(u, pf))
    .filter((d) => d !== null);
  const knoten: NetzKnoten[] = dateien.map((d) => ({
    id: d.pfad,
    titel: d.titel,
    bereich: d.bereich,
    projekte: d.projekte ?? [],
    tags: d.tags,
  }));
  const ids = new Set(knoten.map((k) => k.id.replace(/\.md$/, '')));
  const kanten: NetzKante[] = [];
  const schluessel = new Set<string>();
  const add = (a: string, z: string, art: NetzKante['art'], grund: string) => {
    const k = [a, z].sort().join('|');
    if (a === z || schluessel.has(k)) return;
    schluessel.add(k);
    kanten.push({ von: a, zu: z, art, grund });
  };
  for (const d of dateien) {
    for (const m of d.inhalt.matchAll(/\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g)) {
      const ziel = m[1].trim();
      if (ids.has(ziel)) add(d.pfad, `${ziel}.md`, 'link', 'verweist darauf');
    }
  }
  for (let i = 0; i < knoten.length; i++)
    for (let j = i + 1; j < knoten.length; j++) {
      const gemeinsam = knoten[i].tags.filter(
        (t) => knoten[j].tags.includes(t) && !ALLGEMEIN.has(t)
      );
      if (gemeinsam.length)
        add(
          knoten[i].id,
          knoten[j].id,
          'tag',
          gemeinsam.map((t) => `#${t}`).join(' ')
        );
    }
  return { knoten, kanten };
}
