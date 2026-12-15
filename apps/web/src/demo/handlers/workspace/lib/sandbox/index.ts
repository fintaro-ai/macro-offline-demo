/**
 * Sandbox: watch agents at work. In operation each session would have a live
 * view from a browser or Windows sandbox; the demo replays a scene per agent
 * (`szenen.ts`) with the same controls. Mode `lokal`: a visible window on the
 * person's PC; `sandbox`: invisible on the server.
 */
import {
  afterApproval,
  pauseClock,
  rememberWaiting,
  resumeClock,
  type SandboxAction,
  type SandboxSession,
  type Scene,
  type SceneClock,
  type SessionStatus,
  sceneProgress,
} from '@app/features/workspace-shell/components/work/model/sandbox';
import { match } from 'ts-pattern';
import { darfSandboxFreigeben } from '../insel';
import { agentMeta, type PcAgent, paperclip } from '../paperclip';
import type { Persona } from '../personas';
import { readJson, updateJson } from '../store';
import { teamAgentenRoh } from '../team';
import { sceneFor } from './szenen';

interface DemoEntry {
  zeit: SceneClock;
  uebernommen?: { wer: string; seit: string };
  protokoll: { wann: string; wer: string; text: string }[];
}
type DemoState = { sitzungen: Record<string, DemoEntry> };

const KEY = 'sandbox';
const EMPTY: DemoState = { sitzungen: {} };
/** Five, six, seven screens at once. */
const MAX = 7;
const GONE = ['terminated', 'pending_approval', 'archived'];

/** Whose agents the person sees: the IT all, everyone else their team's. */
function visibleAgents(person: Persona): PcAgent[] {
  const pc = paperclip();
  const company = pc.firma();
  if (!company) return [];
  if (person.rolle === 'it-admin') {
    return pc.agenten(company.id).filter((a) => !GONE.includes(a.status));
  }
  return teamAgentenRoh(person);
}

function sceneOf(agent: PcAgent): Scene {
  const meta = agentMeta(agent);
  return sceneFor({
    role: agent.role,
    name: agent.name,
    vorlage: meta.vorlage,
    team: meta.team,
  });
}

export { darfSandboxFreigeben };

function statusOf(entry: DemoEntry, scene: Scene, now: number): SessionStatus {
  if (entry.uebernommen) return 'uebernommen';
  const progress = sceneProgress(entry.zeit, scene, now);
  if (progress.wartet) return 'wartet';
  if (progress.pausiert) return 'pausiert';
  return 'laeuft';
}

function taskText(agent: PcAgent, scene: Scene): string {
  return (agent.capabilities ?? '').trim() || scene.schritte[0]!.text;
}

const approvalOf = (scene: Scene) =>
  scene.schritte.find((step) => step.freigabe)?.freigabe;

export function sitzungen(person: Persona): SandboxSession[] {
  const agents = visibleAgents(person).slice(0, MAX);
  const now = Date.now();
  let state = readJson<DemoState>(KEY, EMPTY);
  // New agents get a session (started apart, so they don't run in step);
  // approvals reached are remembered. Written only when something changes.
  const missing = agents.filter((a) => !state.sitzungen[a.id]);
  const newlyWaiting = agents.filter((a) => {
    const entry = state.sitzungen[a.id];
    return (
      entry &&
      !entry.zeit.wartetSeit &&
      sceneProgress(entry.zeit, sceneOf(a), now).wartet
    );
  });
  if (missing.length || newlyWaiting.length) {
    state = updateJson<DemoState>(KEY, EMPTY, (s) => {
      missing.forEach((agent, index) => {
        if (s.sitzungen[agent.id]) return;
        s.sitzungen[agent.id] = {
          zeit: {
            start: now - (index * 7 + 3) * 1000,
            pauseSumme: 0,
            freigegebenZyklus: -1,
          },
          protokoll: [
            {
              wann: new Date(now).toISOString(),
              wer: agent.name,
              text: 'Sitzung gestartet',
            },
          ],
        };
      });
      for (const agent of newlyWaiting) {
        const entry = s.sitzungen[agent.id];
        if (!entry) continue;
        const scene = sceneOf(agent);
        entry.zeit = rememberWaiting(entry.zeit, scene, now);
        const approval = approvalOf(scene);
        if (approval) {
          entry.protokoll.unshift({
            wann: new Date(entry.zeit.wartetSeit ?? now).toISOString(),
            wer: agent.name,
            text: `Wartet auf Freigabe: ${approval}`,
          });
        }
        entry.protokoll = entry.protokoll.slice(0, 30);
      }
      return s;
    });
  }
  return agents.flatMap((agent): SandboxSession[] => {
    const scene = sceneOf(agent);
    const entry = state.sitzungen[agent.id];
    if (!entry) return [];
    const status = statusOf(entry, scene, now);
    return [
      {
        id: agent.id,
        agent: {
          id: agent.id,
          name: agent.name,
          titel: agent.title ?? agent.name,
        },
        art: scene.art,
        modus: scene.modus,
        ...(scene.modus === 'lokal' ? { lokalBei: person.name } : {}),
        status,
        aufgabe: taskText(agent, scene),
        ...(status === 'wartet' ? { freigabe: approvalOf(scene) } : {}),
        ...(entry.uebernommen ? { uebernommen: entry.uebernommen } : {}),
        ansicht: { typ: 'demo', szene: scene, zeit: entry.zeit },
        protokoll: entry.protokoll,
      },
    ];
  });
}

/** Thrown for a refused action; the route answers 400 with its message. */
export class SandboxRefusal extends Error {}

export function aktion(
  person: Persona,
  id: string,
  action: SandboxAction
): void {
  if (
    (action === 'freigeben' || action === 'ablehnen') &&
    !darfSandboxFreigeben(person)
  ) {
    throw new SandboxRefusal(
      'Freigeben darf die Leitung (Admin-Cockpit) oder die IT.'
    );
  }
  const agent = visibleAgents(person).find((a) => a.id === id);
  if (!agent) throw new SandboxRefusal('Diese Sitzung gibt es für Sie nicht.');
  const scene = sceneOf(agent);
  const now = Date.now();
  const when = new Date(now).toISOString();
  updateJson<DemoState>(KEY, EMPTY, (s) => {
    const entry = s.sitzungen[id];
    if (!entry) throw new SandboxRefusal('Sitzung nicht gefunden');
    entry.zeit = rememberWaiting(entry.zeit, scene, now);
    const progress = sceneProgress(entry.zeit, scene, now);
    const log = (text: string) => {
      entry.protokoll.unshift({ wann: when, wer: person.name, text });
      entry.protokoll = entry.protokoll.slice(0, 30);
    };
    match(action)
      .with('pausieren', () => {
        if (progress.wartet)
          throw new SandboxRefusal(
            'Wartet schon auf eine Freigabe – nichts zu pausieren.'
          );
        if (entry.uebernommen)
          throw new SandboxRefusal('Sie steuern gerade selbst.');
        entry.zeit = pauseClock(entry.zeit, now);
        log('pausiert');
      })
      .with('fortsetzen', () => {
        if (entry.uebernommen)
          throw new SandboxRefusal('Erst die Steuerung zurückgeben.');
        entry.zeit = resumeClock(entry.zeit, now);
        log('fortgesetzt');
      })
      .with('uebernehmen', () => {
        if (entry.uebernommen)
          throw new SandboxRefusal(`${entry.uebernommen.wer} steuert gerade.`);
        if (progress.wartet)
          throw new SandboxRefusal(
            'Wartet auf Freigabe – bitte freigeben oder ablehnen.'
          );
        entry.zeit = pauseClock(entry.zeit, now);
        entry.uebernommen = { wer: person.name, seit: when };
        log('Steuerung übernommen – der Agent wartet');
      })
      .with('zurueckgeben', () => {
        if (!entry.uebernommen)
          throw new SandboxRefusal('Niemand steuert gerade.');
        entry.uebernommen = undefined;
        entry.zeit = resumeClock(entry.zeit, now);
        log('Steuerung an den Agenten zurückgegeben');
      })
      .with('freigeben', 'ablehnen', () => {
        if (!progress.wartet)
          throw new SandboxRefusal(
            'Hier wartet gerade nichts auf eine Freigabe.'
          );
        entry.zeit = afterApproval(entry.zeit, scene, now);
        log(
          action === 'freigeben'
            ? 'freigegeben'
            : 'abgelehnt – der Agent macht ohne diesen Schritt weiter'
        );
      })
      .exhaustive();
    return s;
  });
}
