/**
 * "Describe a routine" (`POST /scheduled-actions/drafts`): reads the schedule
 * and the task out of the request, in German or English, and drafts a
 * routine with one AI step.
 */
import type { Draft } from '@service-scheduled-action/generated/schemas';
import type { DemoLocale } from '../../../store/types';
import { fold } from '../shared/corpus';

const DAYS: [RegExp, string][] = [
  [/montag|monday|mondays/, 'MON'],
  [/dienstag|tuesday/, 'TUE'],
  [/mittwoch|wednesday/, 'WED'],
  [/donnerstag|thursday/, 'THU'],
  [/freitag|friday/, 'FRI'],
  [/samstag|saturday/, 'SAT'],
  [/sonntag|sunday/, 'SUN'],
];

export function scheduleFrom(text: string): string {
  const folded = fold(text);
  const time = /(\d{1,2})(?::|\.)(\d{2})|(\d{1,2})\s*(uhr|h\b|am|pm)/.exec(folded);
  let hour = 9;
  let minute = 0;
  if (time) {
    hour = Number(time[1] ?? time[3]);
    minute = Number(time[2] ?? 0);
    if (time[4] === 'pm' && hour < 12) hour += 12;
  }
  const day = DAYS.find(([pattern]) => pattern.test(folded))?.[1];
  if (day) return `0 ${minute} ${hour} * * ${day}`;
  if (/werktag|weekday|wochentag/.test(folded)) return `0 ${minute} ${hour} * * 2-6`;
  if (/monat|month/.test(folded)) return `0 ${minute} ${hour} 1 * *`;
  return `0 ${minute} ${hour} * * *`;
}

function nameFrom(text: string, locale: DemoLocale): string {
  const cleaned = text
    .replace(/\b(jeden|jede|jeder|every|each|um|at|uhr|morgens|abends|bitte|please)\b/gi, ' ')
    .replace(/\b\d{1,2}([:.]\d{2})?\b/g, ' ')
    .replace(/\b(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|monday|tuesday|wednesday|thursday|friday|saturday|sunday|tag|day|morgen|morning)s?\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const words = cleaned.split(' ').slice(0, 5).join(' ');
  if (!words) return locale === 'de' ? 'Neue Routine' : 'New routine';
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function draftRoutine(description: string, locale: DemoLocale): Draft {
  const text = description.trim();
  if (!text) {
    return {
      outcome: 'failed',
      message:
        locale === 'de'
          ? 'Beschreiben Sie, was die Routine tun soll und wann, z. B. „Jeden Montag um 8 Uhr einen Wochenbericht für den Vertrieb erstellen“.'
          : 'Describe what the routine should do and when, e.g. “Create a weekly sales report every Monday at 8”.',
    } as Draft;
  }
  return {
    outcome: 'routine',
    name: nameFrom(text, locale),
    steps: [
      {
        type: 'agent',
        instructions: text,
      },
    ],
    trigger: { type: 'cron', schedule: scheduleFrom(text), timezone: 'Europe/Vienna' },
    problems: [],
    created: [],
  } as unknown as Draft;
}
