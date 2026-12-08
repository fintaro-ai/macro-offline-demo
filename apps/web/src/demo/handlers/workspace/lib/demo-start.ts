/**
 * The demo starts set up, like the reference installation: on the first
 * workspace read of a world that has nothing yet, the backend fills itself
 * once (the digital team with a working day, IT requests, dashboards) and
 * adds the finished server order. Not a seed: the shell's data stays out of
 * worlds that never open the shell, and the seed version stays unchanged.
 * After an explicit reset nothing refills, so the setup can be shown.
 */
import { getDemoStore } from '../../../store/current';
import { demoBefuellen } from './demo-befuellen';
import { bestellen, bestellung, SCHRITTE, weiter } from './it/bestellung';
import { kalkulieren } from './it/preise';
import { paperclip } from './paperclip';
import { personaById } from './personas';
import { readJson, resetJson, writeJson } from './store';

const KEY = 'demo-start';

interface DemoStart {
  /** When the demo filled itself */
  befuellt?: string;
  /** Emptied on purpose: stays empty until the setup or "fill demo" runs */
  geleert?: boolean;
}

/** Days before now each order step happened (ordered … invited). */
const BESTELL_TAGE = [19, 14, 14, 14, 13] as const;

const vorTagen = (tage: number) => new Date(Date.now() - tage * 86_400_000);

/** The finished server order of the set-up installation. */
function bestellungAbschliessen(): void {
  const pc = paperclip();
  const firma = pc.firma();
  if (!firma || bestellung()) return;
  const wer = personaById('max')?.name ?? 'IT';
  const agentenBudget = pc
    .agenten(firma.id)
    .reduce((s, a) => s + a.budgetMonthlyCents / 100, 0);
  bestellen(
    firma.name,
    kalkulieren(100, 500, agentenBudget),
    wer,
    vorTagen(BESTELL_TAGE[0])
  );
  for (let i = 1; i < SCHRITTE.length; i++) {
    weiter(wer, vorTagen(BESTELL_TAGE[i] ?? 0));
  }
}

let laeuft = false;

/** Fills an untouched world once; a no-op after a fill, a setup or a reset. */
export function demoSicherstellen(): void {
  if (laeuft) return;
  const stand = readJson<DemoStart>(KEY, {});
  if (stand.befuellt || stand.geleert) return;
  laeuft = true;
  try {
    if (!paperclip().firma()) {
      demoBefuellen();
      bestellungAbschliessen();
    }
    writeJson<DemoStart>(KEY, { befuellt: new Date().toISOString() });
  } finally {
    laeuft = false;
  }
}

/**
 * Empties the workspace's state (all of it, or keys with these prefixes)
 * and remembers it, so the next read does not fill it again. Returns how
 * many keys were removed.
 */
export function demoLeeren(praefixe?: readonly string[]): number {
  const vorher = zaehlen();
  resetJson(praefixe?.length ? praefixe : undefined);
  const geloescht = vorher - zaehlen();
  writeJson<DemoStart>(KEY, { geleert: true });
  return geloescht;
}

/** Number of workspace keys in the store. */
function zaehlen(): number {
  return Object.keys(getDemoStore().world.kv).filter((k) =>
    k.startsWith('workspace:')
  ).length;
}
