/**
 * Text files the Drive shows in the code editor (CSV exports, a script, a
 * TypeScript module, an OpenAPI excerpt), generated per locale.
 */
import { emailDocument } from '../../../assets/email/documents';
import { invoice } from '../../../seed/email/invoice';
import { runtimeWorldText } from '../../../seed/world/rewrite';
import type { DemoLocale } from '../../../store/types';
import { registerAssetGenerator } from '../files/assets';
import './artifacts';
import './web-links';

function textBlob(text: string, type: string): Blob {
  return new Blob([runtimeWorldText(text)], { type });
}

const PIPELINE: Record<DemoLocale, string> = {
  de: `Firma;Ort;Phase;Wert_EUR_pa;Wahrscheinlichkeit;Nächster_Schritt;Verantwortlich
Donautal Logistik AG;Regensburg;Angebot;113760;60%;Rückfragen zum SLA klären;Sophie Wagner
Stadtwerke Feldkirch;Feldkirch;Verhandlung;84000;45%;Angebot bis 18.12. abgeben;Sophie Wagner
Hofmann Maschinenbau GmbH;Stuttgart;Qualifiziert;66000;35%;Pilot mit zwei Kunden planen;Sophie Wagner
Nordlicht Energie GmbH;Hamburg;Lead;30000;15%;Erstgespräch vereinbaren;Clara Neumann
Bergwerk Outdoor GmbH;Innsbruck;Qualifiziert;18960;40%;Demo Filial-App;Jonas Berger
Bäckerei Steinbauer GmbH;Linz;Upgrade;9480;80%;Upgrade-Angebot nachfassen;Jonas Berger
Praxisgemeinschaft Dr. Weber;Graz;Lead;5400;20%;DSGVO-Unterlagen schicken;Tobias Schmid
`,
  en: `Company,City,Stage,Value_EUR_pa,Probability,Next_step,Owner
Donautal Logistik AG,Regensburg,Proposal,113760,60%,Clarify SLA questions,Sophie Wagner
Stadtwerke Feldkirch,Feldkirch,Negotiation,84000,45%,Submit bid by 18 Dec,Sophie Wagner
Hofmann Maschinenbau GmbH,Stuttgart,Qualified,66000,35%,Plan pilot with two customers,Sophie Wagner
Nordlicht Energie GmbH,Hamburg,Lead,30000,15%,Book first call,Clara Neumann
Bergwerk Outdoor GmbH,Innsbruck,Qualified,18960,40%,Store app demo,Jonas Berger
Bäckerei Steinbauer GmbH,Linz,Upgrade,9480,80%,Follow up on upgrade offer,Jonas Berger
Praxisgemeinschaft Dr. Weber,Graz,Lead,5400,20%,Send GDPR documents,Tobias Schmid
`,
};

function tickets(locale: DemoLocale): string {
  const header =
    locale === 'de'
      ? 'Datum;Neu;Gelöst;Erstreaktion_h;Kategorie_häufigste'
      : 'Date,New,Resolved,First_response_h,Top_category';
  const categories =
    locale === 'de'
      ? ['Login/SSO', 'Mobile App', 'Plantafel', 'Schnittstellen', 'Abrechnung']
      : [
          'Login/SSO',
          'Mobile app',
          'Planning board',
          'Integrations',
          'Billing',
        ];
  const separator = locale === 'de' ? ';' : ',';
  const rows = [header];
  for (let day = 1; day <= 30; day += 1) {
    // 0 = Sunday: November 1, 2026 is a Sunday.
    const weekday = (day + 6) % 7;
    if (weekday === 0 || weekday === 6) continue;
    const created = 14 + ((day * 7) % 11);
    const resolved = created - 2 + ((day * 3) % 5);
    const response = (2 + ((day * 13) % 23) / 10).toFixed(1);
    const date =
      locale === 'de'
        ? `${String(day).padStart(2, '0')}.11.2026`
        : `2026-11-${String(day).padStart(2, '0')}`;
    rows.push(
      [
        date,
        created,
        resolved,
        locale === 'de' ? response.replace('.', ',') : response,
        categories[day % categories.length],
      ].join(separator)
    );
  }
  return `${rows.join('\n')}\n`;
}

const PYTHON: Record<DemoLocale, string> = {
  de: `"""Auswertung der Support-Tickets (monatlich).

Liest den Export aus dem Support-Tool und berechnet Erstreaktionszeiten
je Kategorie. Autor: Felix Brandstätter, Werkstudent Data.
"""

import csv
from collections import defaultdict
from statistics import mean

ZIEL_ERSTREAKTION_H = 2.0


def lade_tickets(pfad: str) -> list[dict]:
    with open(pfad, encoding="utf-8") as datei:
        return list(csv.DictReader(datei, delimiter=";"))


def auswerten(tickets: list[dict]) -> dict[str, float]:
    je_kategorie: dict[str, list[float]] = defaultdict(list)
    for ticket in tickets:
        stunden = float(ticket["Erstreaktion_h"].replace(",", "."))
        je_kategorie[ticket["Kategorie_häufigste"]].append(stunden)
    return {kategorie: round(mean(werte), 1) for kategorie, werte in je_kategorie.items()}


if __name__ == "__main__":
    ergebnis = auswerten(lade_tickets("Ticket-Statistik_November.csv"))
    for kategorie, stunden in sorted(ergebnis.items(), key=lambda item: item[1], reverse=True):
        status = "OK" if stunden <= ZIEL_ERSTREAKTION_H else "über Ziel"
        print(f"{kategorie:<16} {stunden:>4} h  {status}")
`,
  en: `"""Support ticket analysis (monthly).

Reads the export from the support tool and computes first response times
per category. Author: Felix Brandstätter, working student data.
"""

import csv
from collections import defaultdict
from statistics import mean

TARGET_FIRST_RESPONSE_H = 2.0


def load_tickets(path: str) -> list[dict]:
    with open(path, encoding="utf-8") as handle:
        return list(csv.DictReader(handle))


def analyse(tickets: list[dict]) -> dict[str, float]:
    per_category: dict[str, list[float]] = defaultdict(list)
    for ticket in tickets:
        per_category[ticket["Top_category"]].append(float(ticket["First_response_h"]))
    return {category: round(mean(values), 1) for category, values in per_category.items()}


if __name__ == "__main__":
    result = analyse(load_tickets("Ticket_statistics_November.csv"))
    for category, hours in sorted(result.items(), key=lambda item: item[1], reverse=True):
        status = "OK" if hours <= TARGET_FIRST_RESPONSE_H else "above target"
        print(f"{category:<16} {hours:>4} h  {status}")
`,
};

const TYPESCRIPT = `/**
 * Offline sync for the technician app (release 4.3 "Gletscher").
 * Jobs edited without a connection are queued and replayed in order;
 * conflicts on the same field are resolved by the most recent edit, except
 * for status changes, which only move forward.
 */
export type JobStatus = 'planned' | 'on_the_way' | 'on_site' | 'done';

const STATUS_ORDER: readonly JobStatus[] = ['planned', 'on_the_way', 'on_site', 'done'];

export type JobEdit = {
  jobId: string;
  field: 'status' | 'notes' | 'parts' | 'signature';
  value: unknown;
  editedAt: number;
  deviceId: string;
};

export function mergeEdits(server: JobEdit, local: JobEdit): JobEdit {
  if (server.field === 'status' && local.field === 'status') {
    const serverRank = STATUS_ORDER.indexOf(server.value as JobStatus);
    const localRank = STATUS_ORDER.indexOf(local.value as JobStatus);
    return localRank > serverRank ? local : server;
  }
  return local.editedAt >= server.editedAt ? local : server;
}

export class OfflineQueue {
  private readonly pending: JobEdit[] = [];

  push(edit: JobEdit): void {
    this.pending.push(edit);
  }

  async flush(send: (edits: JobEdit[]) => Promise<void>): Promise<number> {
    const batch = this.pending.splice(0, 50);
    if (batch.length === 0) return 0;
    try {
      await send(batch);
      return batch.length;
    } catch (error) {
      this.pending.unshift(...batch);
      throw error;
    }
  }
}
`;

function openApi(locale: DemoLocale): string {
  const de = locale === 'de';
  return `${JSON.stringify(
    {
      openapi: '3.1.0',
      info: {
        title: de
          ? 'Alpenblick Kundenportal API'
          : 'Alpenblick customer portal API',
        version: '4.3.0',
        description: de
          ? 'Schnittstelle für Störungsmeldungen und Auftragsstatus im Kundenportal.'
          : 'API for fault reports and job status in the customer portal.',
      },
      servers: [{ url: 'https://api.alpenblick.example/portal/v4' }],
      paths: {
        '/meldungen': {
          post: {
            summary: de ? 'Störung melden' : 'Report a fault',
            requestBody: {
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/Meldung' },
                },
              },
            },
            responses: { '201': { description: de ? 'Angelegt' : 'Created' } },
          },
        },
        '/auftraege/{id}': {
          get: {
            summary: de ? 'Auftragsstatus abrufen' : 'Get job status',
            parameters: [
              {
                name: 'id',
                in: 'path',
                required: true,
                schema: { type: 'string' },
              },
            ],
            responses: { '200': { description: 'OK' } },
          },
        },
      },
      components: {
        schemas: {
          Meldung: {
            type: 'object',
            required: ['anlageId', 'beschreibung'],
            properties: {
              anlageId: { type: 'string', example: 'TRAFO-FK-0815' },
              beschreibung: {
                type: 'string',
                example: de
                  ? 'Kühlung fällt sporadisch aus'
                  : 'Cooling fails intermittently',
              },
              prioritaet: { type: 'string', enum: ['P1', 'P2', 'P3', 'P4'] },
            },
          },
        },
      },
    },
    null,
    2
  )}\n`;
}

// Drive and the customer's attachment must open the very same invoice.
registerAssetGenerator(invoice.document, (locale) => {
  const file = emailDocument(invoice.attachment, locale);
  if (!file) throw new Error('Missing invoice attachment');
  return new Blob([new Uint8Array(file.bytes)], { type: 'application/pdf' });
});
registerAssetGenerator('pipeline-export', (locale) =>
  textBlob(PIPELINE[locale], 'text/csv')
);
registerAssetGenerator('ticket-statistik', (locale) =>
  textBlob(tickets(locale), 'text/csv')
);
registerAssetGenerator('auswertung-tickets', (locale) =>
  textBlob(PYTHON[locale], 'text/x-python')
);
registerAssetGenerator('offline-sync', () =>
  textBlob(TYPESCRIPT, 'text/typescript')
);
registerAssetGenerator('openapi-kundenportal', (locale) =>
  textBlob(openApi(locale), 'application/json')
);
