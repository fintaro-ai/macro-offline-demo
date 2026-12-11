/**
 * A plausible body for a Markdown document that has no seeded content (a
 * task or document another domain seeded by name only): a short business
 * note built from its title, in the world's language.
 */
import { checklists } from '../../../finance/accounts/checklists';
import { ids } from '../../../store/ids';
import type { DemoLocale } from '../../../store/types';
import type { DocInfo } from '../model';
import { personName } from '../model';

const financeNotes = new Map(
  Object.entries(checklists).map(([key, body]) => [ids.uuid(key), body] as const)
);

export function generatedMarkdown(doc: DocInfo, locale: DemoLocale): string {
  const checklist = locale === 'de' && financeNotes.get(doc.id);
  if (checklist) return checklist;
  const owner = personName(doc.ownerId);
  if (doc.subType === 'task') {
    return locale === 'de'
      ? `## Ziel\n\n${doc.name} – bitte bis zur nächsten Sprint-Review abschließen.\n\n## Akzeptanzkriterien\n\n- [ ] Anforderungen mit dem Fachbereich abgestimmt\n- [ ] Umsetzung im Staging geprüft\n- [ ] Dokumentation und Release Notes aktualisiert\n\n## Notizen\n\nRückfragen bitte direkt hier kommentieren. Ansprechperson: ${owner}.`
      : `## Goal\n\n${doc.name} – please finish by the next sprint review.\n\n## Acceptance criteria\n\n- [ ] Requirements agreed with the business team\n- [ ] Verified on staging\n- [ ] Documentation and release notes updated\n\n## Notes\n\nPlease ask questions as comments here. Contact: ${owner}.`;
  }
  if (doc.subType === 'snippet') return doc.name;
  return locale === 'de'
    ? `# ${doc.name}\n\n**Verantwortlich:** ${owner} · **Stand:** in Bearbeitung\n\n## Zusammenfassung\n\nDieses Dokument bündelt den aktuellen Stand zu „${doc.name}“ für das Team der Alpenblick Software GmbH. Änderungen bitte direkt hier einarbeiten oder als Kommentar vorschlagen.\n\n## Nächste Schritte\n\n- [ ] Offene Punkte mit den Beteiligten klären\n- [ ] Entwurf im Jour fixe vorstellen\n- [ ] Freigabe durch die Geschäftsführung einholen`
    : `# ${doc.name}\n\n**Owner:** ${owner} · **Status:** in progress\n\nThis document collects the current state of “${doc.name}” for the Alpenblick Software GmbH team. Edit it here directly or suggest changes as comments.\n\n## Next steps\n\n- [ ] Clarify open points with everyone involved\n- [ ] Present the draft in the jour fixe\n- [ ] Get sign-off from management`;
}
