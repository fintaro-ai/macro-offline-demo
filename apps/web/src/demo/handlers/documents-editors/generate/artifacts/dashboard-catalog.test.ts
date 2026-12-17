import { describe, expect, it } from 'vitest';
import { metricUnit } from './dashboard-catalog';

describe('metricUnit', () => {
  it('names what a module count measures, singular for one', () => {
    expect(metricUnit('tasks', '19', 'de')).toBe('Aufgaben');
    expect(metricUnit('tasks', '1', 'de')).toBe('Aufgabe');
    expect(metricUnit('calendar', '1.234', 'de')).toBe('Termine');
    expect(metricUnit('calendar', '1', 'en')).toBe('event');
    expect(metricUnit('companies', '0', 'en')).toBe('companies');
  });

  it('leaves unknown blocks and unavailable values without a unit', () => {
    expect(metricUnit('cashflow', '12', 'de')).toBe('');
    expect(metricUnit('tasks', '–', 'de')).toBe('');
  });
});
