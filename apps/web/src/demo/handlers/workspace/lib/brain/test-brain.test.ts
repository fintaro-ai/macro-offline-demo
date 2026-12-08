import { beforeEach, expect, it } from 'vitest';
import { seedWorld } from '../../../../seed';
import { setDemoStore } from '../../../../store/current';
import { DemoStore } from '../../../../store/store';
import { testBrain } from './test-brain';
import { wissensnetz } from './wissensnetz';

const SALES = {
  id: 'sophie',
  name: 'Sales',
  gruppen: ['vertrieb', 'polarwerk', 'alle'],
};
const PROJECTS = {
  id: 'jonas',
  name: 'Projects',
  gruppen: ['projekte', 'nordlicht', 'polarwerk', 'alle'],
};
const OTHER_SALES = { id: 'x', name: 'Other', gruppen: ['vertrieb', 'alle'] };

beforeEach(async () => {
  const store = new DemoStore('de');
  const world = seedWorld('de', new Date());
  await store.load({
    locale: 'de',
    version: world.version,
    seed: () => world,
    hooks: [],
  });
  setDemoStore(store);
}, 120_000);

it('shows a person their departments and the notes of their projects only', () => {
  const start = testBrain.start(SALES);
  expect(start.bereiche.map((b) => [b.id, b.dateien, b.voll])).toEqual([
    ['allgemein', 3, true],
    ['vertrieb', 5, true],
    ['projekte', 1, false],
  ]);
  expect(start.projekte?.map((p) => [p.id, p.dateien])).toEqual([
    ['polarwerk', 2],
  ]);
  expect(testBrain.lesen(SALES, 'it/zugaenge.md')).toBeNull();
  expect(
    testBrain.lesen(SALES, 'projekte/polarwerk/vorplanung')?.titel
  ).toContain('Polarwerk');
  expect(testBrain.lesen(SALES, 'projekte/nordlicht/risiken.md')).toBeNull();
  expect(
    testBrain.suche(SALES, 'Leitstand Linie 3').every((t) => t.bereich !== 'it')
  ).toBe(true);
  expect(
    testBrain.suche(SALES, 'Polarwerk', 6, { abteilung: 'vertrieb' }).length
  ).toBeGreaterThan(0);
});

it('lets another approver release a proposal, and only them', () => {
  const offen = testBrain
    .vorschlaege(OTHER_SALES)
    .filter((v) => v.status === 'offen');
  const eigen = offen.find((v) => v.autor.id === 'sophie');
  if (!eigen) throw new Error('seeded proposal missing');
  expect(() => testBrain.entscheiden(SALES, eigen.id, 'uebernehmen')).toThrow(
    /Vier-Augen/
  );
  const v = testBrain.entscheiden(OTHER_SALES, eigen.id, 'uebernehmen');
  expect(v.status).toBe('uebernommen');
  expect(testBrain.lesen(SALES, v.pfad)?.inhalt).toContain('3,9 Mio');
  expect(
    testBrain.entscheiden(OTHER_SALES, eigen.id, 'zuruecknehmen').status
  ).toBe('offen');
  expect(testBrain.lesen(SALES, v.pfad)?.inhalt).not.toContain('3,9 Mio');
});

it('flags a contradicting amount and suggests fitting projects', () => {
  const v = testBrain.vorschlagen(SALES, {
    bereich: 'vertrieb',
    titel: 'Polarwerk Volumen',
    inhalt:
      'Die Kühlanlage Graz-Süd für Polarwerk hat jetzt 4,9 Mio € Volumen.',
    quelle: 'chat',
  });
  expect(v.einschaetzung.art).toBe('widerspruch');
  expect(v.projektVorschlaege).toContain('polarwerk');
  expect(() =>
    testBrain.vorschlagen(SALES, {
      bereich: 'it',
      titel: 'x',
      inhalt: 'y',
      quelle: 'chat',
    })
  ).toThrow(/Kein Zugriff/);
});

it('builds the knowledge net from visible notes only', () => {
  const net = wissensnetz(PROJECTS);
  expect(
    net.knoten.some(
      (k) => k.bereich === 'vertrieb' && k.projekte.includes('polarwerk')
    )
  ).toBe(true);
  expect(net.knoten.some((k) => k.bereich === 'it')).toBe(false);
  expect(net.kanten.some((e) => e.art === 'link')).toBe(true);
});
