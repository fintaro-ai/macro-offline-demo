import type { DemoLocale } from '../store/types';

const copy = {
  de: {
    title: 'Alpenblick Software · Projektübersicht',
    tasks: 'Offene Aufgaben',
    projects: ['Kundenportal', 'Wissensdatenbank', 'Angebotsprozess'],
    note: 'Projektnotiz',
    placeholder: 'Notiz eingeben',
    review: 'Prüfung bestätigen',
    pending: 'Prüfung offen',
    reviewed: 'Prüfung bestätigt',
  },
  en: {
    title: 'Alpenblick Software · Project overview',
    tasks: 'Open tasks',
    projects: ['Customer portal', 'Knowledge base', 'Sales proposals'],
    note: 'Project note',
    placeholder: 'Enter a note',
    review: 'Confirm review',
    pending: 'Review pending',
    reviewed: 'Review confirmed',
  },
};

export function demoOpenUISource(locale: DemoLocale) {
  const t = copy[locale];
  const quote = JSON.stringify;
  const openTaskCounts = [3, 2, 5];
  const rows = t.projects.map((project, index) => {
    const summary = project + ' · ' + t.tasks + ': ' + openTaskCounts[index];
    return 'TextContent(' + quote(summary) + ')';
  });
  const dashboard =
    'Card([CardHeader(' + quote(t.title) + '), ' + rows.join(', ') + '])';
  const note = `FormControl(${quote(t.note)}, Input("note", ${quote(t.placeholder)}, "text", null, $note))`;
  const review = `Button(${quote(t.review)}, @Set($review, ${quote(t.reviewed)}))`;
  return [
    `root = Stack([${dashboard}, ${note}, TextContent($note), ${review}, TextContent($review)])`,
    '$note = ""',
    `$review = ${quote(t.pending)}`,
  ].join('\n');
}
