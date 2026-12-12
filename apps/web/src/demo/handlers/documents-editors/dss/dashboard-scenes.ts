import type { DemoLocale } from '../../../store/types';
import { cashflowArtifact } from '../generate/artifacts/cashflow';
import { pipelineArtifact } from '../generate/artifacts/pipeline';
import { pollArtifact } from '../generate/artifacts/poll';
import { projectsArtifact } from '../generate/artifacts/projects';
import { regionsArtifact } from '../generate/artifacts/regions';
import { roiArtifact } from '../generate/artifacts/roi';
import { supportArtifact } from '../generate/artifacts/support';

const pages = [
  {
    id: 'pipeline',
    title: { de: 'Vertrieb', en: 'Sales' },
    build: pipelineArtifact,
  },
  {
    id: 'regionen',
    title: { de: 'Regionen', en: 'Regions' },
    build: regionsArtifact,
  },
  {
    id: 'projekte',
    title: { de: 'Projekte', en: 'Projects' },
    build: projectsArtifact,
  },
  {
    id: 'support',
    title: { de: 'Support', en: 'Support' },
    build: supportArtifact,
  },
  {
    id: 'cashflow',
    title: { de: 'Liquidität', en: 'Cash flow' },
    build: cashflowArtifact,
  },
  {
    id: 'roi',
    title: { de: 'ROI-Rechner', en: 'ROI calculator' },
    build: roiArtifact,
  },
  {
    id: 'umfrage',
    title: { de: 'Teamumfrage', en: 'Team poll' },
    build: pollArtifact,
  },
];

// Snapshot only the original Macro pages behind the user's selection.
// The main HTML export always stays a standalone overview.
export function dashboardScenes(locale: DemoLocale, blocks: readonly string[]) {
  const unique = new Set(
    blocks.map((id) => (id === 'umsatz' ? 'pipeline' : id))
  );
  return [...unique].flatMap((id) => {
    const page = pages.find((candidate) => candidate.id === id);
    return page
      ? [
          {
            id,
            title: page.title,
            path: id + '.html',
            html: page.build(locale),
          },
        ]
      : [];
  });
}
