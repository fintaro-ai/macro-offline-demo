import { describe, expect, it } from 'vitest';
import { inquiryText, matchNote, type PurchaseOrder } from './delivery-notes';
import {
  afterApproval,
  pauseClock,
  resumeClock,
  type Scene,
  sceneProgress,
} from './sandbox';

const SCENE: Scene = {
  id: 'test',
  art: 'browser',
  app: 'App',
  adresse: 'app.example',
  modus: 'sandbox',
  schritte: [
    {
      text: 'one',
      dauer: 2,
      cursor: [0, 0],
      ansicht: { typ: 'mail', an: '', betreff: '', text: '' },
    },
    {
      text: 'wait',
      dauer: 2,
      cursor: [0, 0],
      freigabe: 'Send it',
      ansicht: { typ: 'mail', an: '', betreff: '', text: '' },
    },
    {
      text: 'three',
      dauer: 2,
      cursor: [0, 0],
      ansicht: { typ: 'mail', an: '', betreff: '', text: '' },
    },
  ],
};

describe('sceneProgress', () => {
  const clock = { start: 0, pauseSumme: 0, freigegebenZyklus: -1 };

  it('stops at the approval step until that cycle is approved', () => {
    expect(sceneProgress(clock, SCENE, 1000)).toMatchObject({
      schritt: 0,
      wartet: false,
    });
    const waiting = sceneProgress(clock, SCENE, 5000);
    expect(waiting).toMatchObject({ schritt: 1, wartet: true, wartetAb: 2000 });
    const approved = afterApproval(clock, SCENE, 5000);
    expect(approved.pauseSumme).toBe(3000);
    expect(sceneProgress(approved, SCENE, 5500)).toMatchObject({
      schritt: 1,
      wartet: false,
    });
    expect(sceneProgress(approved, SCENE, 7500)).toMatchObject({ schritt: 2 });
  });

  it('does not move while paused', () => {
    const paused = pauseClock(clock, 1000);
    expect(sceneProgress(paused, SCENE, 1900)).toMatchObject({
      schritt: 0,
      pausiert: true,
    });
    const resumed = resumeClock(paused, 1900);
    expect(resumed.pauseSumme).toBe(900);
    expect(sceneProgress(resumed, SCENE, 1900).pausiert).toBe(false);
  });
});

describe('matchNote', () => {
  const ORDERS: PurchaseOrder[] = [
    {
      nummer: 'B-1',
      lieferant: 'Supplier',
      datum: '2026-11-01',
      positionen: [
        { artikel: 'A-1', bezeichnung: 'Screw', menge: 10, einheit: 'Stk' },
        { artikel: 'A-2', bezeichnung: 'Washer', menge: 5, einheit: 'Stk' },
      ],
    },
  ];

  it('marks too few, not ordered and missing lines', () => {
    const result = matchNote(
      {
        bestellnummer: 'b 1',
        positionen: [
          { artikel: 'a-1', bezeichnung: 'Screw', menge: 8, einheit: 'Stk' },
          { artikel: 'X', bezeichnung: 'Extra', menge: 1, einheit: 'Stk' },
        ],
      },
      ORDERS
    );
    expect(result.bestellung?.nummer).toBe('B-1');
    expect(result.zeilen.map((row) => row.art)).toEqual([
      'zu-wenig',
      'nicht-bestellt',
      'fehlt',
    ]);
    expect(result.abweichungen).toBe(3);
  });

  it('writes an inquiry naming each deviation', () => {
    const text = inquiryText(
      {
        nummer: 'LS-1',
        bestellnummer: 'B-1',
        positionen: [
          { artikel: 'A-1', bezeichnung: 'Screw', menge: 10, einheit: 'Stk' },
        ],
      },
      ORDERS
    );
    expect(text).toContain('Lieferschein LS-1');
    expect(text).toContain('Washer (A-2): bestellt 5 Stk, nicht geliefert');
    expect(text).not.toContain('Screw');
  });

  it('asks only about the kind of deviation the note has', () => {
    const inquiry = (menge: number, extra: boolean) =>
      inquiryText(
        {
          nummer: 'LS-1',
          bestellnummer: 'B-1',
          positionen: [
            { artikel: 'A-1', bezeichnung: 'Screw', menge, einheit: 'Stk' },
            { artikel: 'A-2', bezeichnung: 'Washer', menge: 5, einheit: 'Stk' },
            ...(extra
              ? [
                  {
                    artikel: 'X',
                    bezeichnung: 'Extra',
                    menge: 1,
                    einheit: 'Stk',
                  },
                ]
              : []),
          ],
        },
        ORDERS
      );

    const short = inquiry(8, false);
    expect(short).toContain('ob die fehlende Ware nachgeliefert wird.');
    expect(short).not.toContain('Mehrlieferung');

    const surplus = inquiry(10, true);
    expect(surplus).toContain(
      'wie wir mit der Mehrlieferung verfahren sollen.'
    );
    expect(surplus).not.toContain('fehlende Ware');

    expect(inquiry(8, true)).toContain(
      'ob die fehlende Ware nachgeliefert wird und wie wir mit der Mehrlieferung verfahren sollen.'
    );
  });
});
