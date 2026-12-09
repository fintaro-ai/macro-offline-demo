/**
 * The HTML artifacts the Drive seeds (`fileType: 'html'`, catalog keys
 * below): self-contained dashboards that Agents > Artifacts lists and the
 * Code block renders in its sandboxed frame. Each is generated per locale.
 */
import type { DemoLocale } from '../../../../store/types';
import { registerAssetGenerator } from '../../files/assets';
import { cashflowArtifact } from './cashflow';
import { pipelineArtifact } from './pipeline';
import { pollArtifact } from './poll';
import { projectsArtifact } from './projects';
import { regionsArtifact } from './regions';
import { roiArtifact } from './roi';
import { supportArtifact } from './support';

/** Drive item key (`doc:<key>`) → page builder. */
export const HTML_ARTIFACTS: Readonly<
  Record<string, (locale: DemoLocale) => string>
> = {
  'artefakt-pipeline': pipelineArtifact,
  'artefakt-support-kpis': supportArtifact,
  'artefakt-projektstatus': projectsArtifact,
  'artefakt-liquiditaet': cashflowArtifact,
  'artefakt-roi-rechner': roiArtifact,
  'artefakt-regionen': regionsArtifact,
  'artefakt-umfrage': pollArtifact,
};

for (const [key, build] of Object.entries(HTML_ARTIFACTS)) {
  registerAssetGenerator(
    key,
    (locale) => new Blob([build(locale)], { type: 'text/html' })
  );
}
