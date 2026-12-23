/**
 * The files the demo writes on request (mail PDFs, HTML dashboards, Drive's
 * text files) name the active world's team: none of the default cast's words
 * under the Kira brand, and the same bytes as before everywhere else.
 *
 *   bunx vitest run --project demo src/demo/seed/world/kira-files.test.ts
 */
import { afterEach, describe, expect, it } from 'vitest';
import {
  EMAIL_DOCUMENT_KEYS,
  emailDocument,
} from '../../assets/email/documents';
import { assetBlob } from '../../handlers/documents-editors/files/assets';
import { cashflowArtifact } from '../../handlers/documents-editors/generate/artifacts/cashflow';
import { pipelineArtifact } from '../../handlers/documents-editors/generate/artifacts/pipeline';
import { projectsArtifact } from '../../handlers/documents-editors/generate/artifacts/projects';
import { regionsArtifact } from '../../handlers/documents-editors/generate/artifacts/regions';
import { roiArtifact } from '../../handlers/documents-editors/generate/artifacts/roi';
import { supportArtifact } from '../../handlers/documents-editors/generate/artifacts/support';
import '../../handlers/documents-editors/generate';
import type { DemoLocale } from '../../store/types';
import { KIRA_PACK } from './kira';
import { createRewriter, setRuntimeWorldRewriter } from './rewrite';

const PAGES = {
  cashflow: cashflowArtifact,
  pipeline: pipelineArtifact,
  projects: projectsArtifact,
  regions: regionsArtifact,
  roi: roiArtifact,
  support: supportArtifact,
};
const TEXT_FILES = ['pipeline-export', 'openapi-kundenportal'];
const OLD_WORDS =
  /alpenblick|fintaro|\bMacro\b|Lena Hofer|Sophie Wagner|Tobias Schmid|Geschäftsführerin|Mariahilfer|512345a/i;

function pdfText(key: string, locale: DemoLocale): string {
  const bytes = emailDocument(key, locale)?.bytes ?? new Uint8Array();
  // Text outside ASCII is written as octal escapes.
  return new TextDecoder('latin1')
    .decode(bytes)
    .replace(/\\(\d{3})/g, (_match, code: string) =>
      String.fromCharCode(Number.parseInt(code, 8))
    );
}

/** jsdom's Blob has no `text()`. */
function blobText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

afterEach(() => setRuntimeWorldRewriter(undefined));

describe.each(['de', 'en'] as const)(
  'files in the Kira world (%s)',
  (locale) => {
    const openKira = () =>
      setRuntimeWorldRewriter(createRewriter(KIRA_PACK, locale));

    it.each(EMAIL_DOCUMENT_KEYS)('the PDF %s names the brand’s team', (key) => {
      const before = pdfText(key, locale);
      openKira();
      expect(pdfText(key, locale)).not.toMatch(OLD_WORDS);
      setRuntimeWorldRewriter(undefined);
      expect(pdfText(key, locale)).toBe(before);
    });

    it.each(Object.entries(PAGES))(
      'the dashboard %s names the brand’s team and still runs',
      (_name, build) => {
        expect(build(locale)).toContain('Alpenblick Software GmbH');
        openKira();
        const html = build(locale);
        expect(html).not.toMatch(OLD_WORDS);
        expect(html).toContain(KIRA_PACK.team.name);
        const script = /<script>([\s\S]*)<\/script>/.exec(html)?.[1] ?? '';
        expect(() => new Function(script)).not.toThrow();
      }
    );

    it.each(TEXT_FILES)(
      'the text file %s names the brand’s team',
      async (key) => {
        openKira();
        const blob = await assetBlob(key, locale, 'text/plain');
        if (!blob) throw new Error(`no file ${key}`);
        const text = await blobText(blob);
        expect(text).toContain(key === 'pipeline-export' ? 'Donautal' : 'KIRA');
        expect(text).not.toMatch(OLD_WORDS);
      }
    );
  }
);
