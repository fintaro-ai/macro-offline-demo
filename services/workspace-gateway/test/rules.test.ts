import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import type { BrainToolCall } from '../src/domain/commands';
import type { Caller } from '../src/identity/caller';
import { RECHTE_KEY, standardRechte } from '../src/identity/rights';
import { NotConnectedBrain } from '../src/ports/brain';
import { call, type Gateway, startGateway } from './harness';

let gateway: Gateway;
beforeEach(() => {
  gateway = startGateway();
});
afterEach(() => gateway.stop());

/** A brain that records what reaches it. */
class RecordingBrain extends NotConnectedBrain {
  calls: BrainToolCall[] = [];
  override tool = async (_caller: Caller, toolCall: BrainToolCall) => {
    this.calls.push(toolCall);
    return { ok: true };
  };
}

/** Gives the sales person the sandbox screen without the cockpit. */
function sandboxWithoutCockpit() {
  const stand = standardRechte();
  stand.personen.vertrieb1 = {
    rechtegruppen: ['mitarbeitende', 'leitung'],
    bereiche: ['vertrieb', 'alle'],
  };
  const leitung = stand.gruppen.find((g) => g.id === 'leitung');
  if (leitung) leitung.rechte = ['screen:sandbox'];
  gateway.store('acme').write(RECHTE_KEY, stand);
}

describe('POST /workspace/insel decides per action before Paperclip', () => {
  test('403 approving a sandbox step without darfSandboxFreigeben', async () => {
    for (const aktion of ['freigeben', 'ablehnen']) {
      const response = await call(gateway, 'POST', '/workspace/insel', {
        body: { aktion, sitzung: 's1' },
      });
      expect(response.status).toBe(403);
    }
  });

  test('403 closing an IT request when not IT', async () => {
    const response = await call(gateway, 'POST', '/workspace/insel', {
      body: { aktion: 'anfrage-erledigt', id: 'a1' },
    });
    expect(response.status).toBe(403);
  });

  test('400 for an unknown action, empty text or missing fields', async () => {
    for (const body of [
      { aktion: 'zaubern' },
      { aktion: 'delegieren', ziel: 'it', text: '   ' },
      { aktion: 'freigeben' },
    ]) {
      const response = await call(gateway, 'POST', '/workspace/insel', {
        body,
      });
      expect(response.status).toBe(400);
    }
  });

  test('allowed actions reach Paperclip (503 without it)', async () => {
    for (const body of [
      { aktion: 'freigeben', sitzung: 's1' },
      { aktion: 'anfrage-erledigt', id: 'a1' },
    ]) {
      const response = await call(gateway, 'POST', '/workspace/insel', {
        session: 'it',
        body,
      });
      expect(response.status).toBe(503);
    }
  });
});

describe('POST /workspace/sandbox approval rights', () => {
  test('400 approving with the wall but without darfSandboxFreigeben', async () => {
    sandboxWithoutCockpit();
    const approve = await call(gateway, 'POST', '/workspace/sandbox', {
      body: { id: 's1', tun: 'freigeben' },
    });
    expect(approve.status).toBe(400);
    const pause = await call(gateway, 'POST', '/workspace/sandbox', {
      body: { id: 's1', tun: 'pausieren' },
    });
    expect(pause.status).toBe(503);
  });

  test('the IT may approve', async () => {
    const response = await call(gateway, 'POST', '/workspace/sandbox', {
      session: 'it',
      body: { id: 's1', tun: 'ablehnen' },
    });
    expect(response.status).toBe(503);
  });
});

describe('B–D bodies follow the spec before reaching a system', () => {
  test('a proposal reaches the brain with only the allowed fields', async () => {
    const brain = new RecordingBrain();
    gateway.stop();
    gateway = startGateway({ brain });
    const response = await call(
      gateway,
      'POST',
      '/workspace/brain/vorschlagen',
      {
        body: {
          bereich: 'vertrieb',
          titel: 'Neue Preisliste',
          inhalt: 'Gilt ab Jänner.',
          geprueftVon: { id: 'x', name: 'y' },
          status: 'uebernommen',
        },
      }
    );
    expect(response.status).toBe(200);
    expect(brain.calls).toEqual([
      {
        tool: 'vorschlagen',
        bereich: 'vertrieb',
        titel: 'Neue Preisliste',
        inhalt: 'Gilt ab Jänner.',
      },
    ]);
  });

  test('limits answer 400', async () => {
    const cases: [string, string, 'vertrieb' | 'it', unknown][] = [
      [
        'POST',
        '/workspace/brain/vorschlagen',
        'vertrieb',
        { bereich: 'v', titel: 'x'.repeat(201), inhalt: 'y' },
      ],
      [
        'POST',
        '/workspace/brain/vorschlagen',
        'vertrieb',
        { bereich: 'v', titel: 't', inhalt: 'y'.repeat(10_001) },
      ],
      [
        'POST',
        '/workspace/brain/vorschlagen',
        'vertrieb',
        {
          bereich: 'v',
          titel: 't',
          inhalt: 'y',
          begruendung: 'b'.repeat(1001),
        },
      ],
      [
        'POST',
        '/workspace/brain/vorschlagen',
        'vertrieb',
        {
          bereich: 'v',
          titel: 't',
          inhalt: 'y',
          projekte: Array(11).fill('p'),
        },
      ],
      [
        'POST',
        '/workspace/chat/raum',
        'vertrieb',
        { id: 'c'.repeat(200), text: 'x' },
      ],
      [
        'POST',
        '/workspace/chat/raum',
        'vertrieb',
        { id: 'c', text: 'x'.repeat(4001) },
      ],
      [
        'POST',
        '/workspace/it/freigaben',
        'it',
        { id: 'f', aktion: 'approve', notiz: 'n'.repeat(501) },
      ],
      [
        'POST',
        '/workspace/it/freigaben',
        'it',
        { id: 'f', aktion: 'approve', bestaetigt: 'Irgendwie' },
      ],
      ['POST', '/workspace/it/agent', 'it', { id: 'a', budgetEuro: -1 }],
      ['POST', '/workspace/it/ceo', 'it', { text: '  ' }],
      ['POST', '/workspace/it/einrichten', 'it', { firma: { name: '' } }],
      [
        'POST',
        '/workspace/manufaktur',
        'it',
        {
          tun: 'speichern',
          art: 'agent',
          name: 'ab',
          auftrag: 'zu kurz',
          ausloeser: 'taeglich',
          werkzeuge: [],
        },
      ],
      ['POST', '/workspace/manufaktur', 'it', { tun: 'zurueckgeben', id: 'e' }],
      [
        'POST',
        '/workspace/team/delegieren',
        'vertrieb',
        { agentId: 'a', text: ' ' },
      ],
      [
        'PUT',
        '/workspace/it/rechte',
        'it',
        { gruppen: [{ id: 'erfunden', rechte: [] }], personen: {} },
      ],
    ];
    for (const [method, path, session, body] of cases) {
      const response = await call(gateway, method, path, { session, body });
      expect(`${path} ${response.status}`).toBe(`${path} 400`);
    }
  });

  test('a long delegation text is cut to 300, not refused', async () => {
    const response = await call(gateway, 'POST', '/workspace/team/delegieren', {
      body: { agentId: 'a', text: 'x'.repeat(400) },
    });
    expect(response.status).toBe(503);
  });
});
