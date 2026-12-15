import { expect, it } from 'vitest';
import { notizTitel } from './notiz-titel';

it('keeps dates and numbers whole in a note title', () => {
  expect(notizTitel('Betriebsurlaub 2027 ist vom 27.12. bis 6.1.')).toBe(
    'Betriebsurlaub 2027 ist vom 27.12. bis 6.1.'
  );
  expect(notizTitel('Das Fest ist am 3. Juli. Alle sind eingeladen.')).toBe(
    'Das Fest ist am 3. Juli'
  );
  expect(notizTitel('Der Umzug ist im März 2027. Bitte packen.')).toBe(
    'Der Umzug ist im März 2027'
  );
  expect(notizTitel('Der Preis steigt auf 4.50 €! Ab sofort.')).toBe(
    'Der Preis steigt auf 4.50 €'
  );
});

it('ends the title at the first sentence, a colon or a line break', () => {
  expect(notizTitel('Neue Ansprechperson bei Polarwerk. Sie heißt Eva.')).toBe(
    'Neue Ansprechperson bei Polarwerk'
  );
  expect(notizTitel('Wichtig: das Lager schließt früher')).toBe('Wichtig');
  expect(notizTitel('Erste Zeile\nzweite Zeile')).toBe('Erste Zeile');
});
