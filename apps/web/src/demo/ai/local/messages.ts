/**
 * The local AI's own wording, German and English, chosen by the demo's
 * content locale (which follows the interface language). Kept here rather
 * than in the app's locale files: it is demo-only text that ships with this
 * folder.
 */
import type { DemoLocale } from '../../store/types';

const MESSAGES = {
  title: { de: 'Lokale KI (WebGPU)', en: 'Local AI (WebGPU)' },
  description: {
    de: 'Freie Fragen beantwortet ein Sprachmodell direkt im Browser auf Ihrer GPU – mit Ihren Demo-Dokumenten, E-Mails, Aufgaben und CRM-Daten als Grundlage. Nichts verlässt den Rechner. Vorbereitete Antworten bleiben der Standard.',
    en: 'A language model answers free-form questions right in the browser on your GPU, grounded in the demo’s documents, emails, tasks and CRM data. Nothing leaves the machine. Prepared answers stay the default.',
  },
  toggle: { de: 'Lokale KI verwenden', en: 'Use local AI' },
  toggleHint: {
    de: 'Aus: Die KI antwortet mit vorbereiteten Beispieltexten.',
    en: 'Off: the AI answers with prepared sample texts.',
  },
  statusLabel: { de: 'Status', en: 'Status' },
  gpuLabel: { de: 'Grafikkarte', en: 'Graphics' },
  modelLabel: { de: 'Modell', en: 'Model' },
  folderLabel: { de: 'Modellordner', en: 'Model folder' },
  checking: { de: 'WebGPU wird geprüft …', en: 'Checking WebGPU …' },
  unsupported: { de: 'Nicht unterstützt', en: 'Not supported' },
  'unsupported.insecure-context': {
    de: 'WebGPU braucht eine sichere Umgebung (https, localhost oder eine lokale Datei in Chrome/Edge).',
    en: 'WebGPU needs a secure context (https, localhost or a local file in Chrome/Edge).',
  },
  'unsupported.no-webgpu': {
    de: 'Dieser Browser unterstützt kein WebGPU. Verwenden Sie Chrome oder Edge ab Version 113.',
    en: 'This browser does not support WebGPU. Use Chrome or Edge 113 or later.',
  },
  'unsupported.no-adapter': {
    de: 'Keine kompatible GPU gefunden (WebGPU ist deaktiviert oder der Treiber wird nicht unterstützt).',
    en: 'No compatible GPU found (WebGPU is turned off or the driver is not supported).',
  },
  'unsupported.limits': {
    de: 'Die GPU erfüllt die Mindestanforderungen des Modells nicht ({{detail}}).',
    en: 'The GPU does not meet the model’s minimum limits ({{detail}}).',
  },
  notLoaded: { de: 'Nicht geladen', en: 'Not loaded' },
  noModelShort: { de: 'Kein Modell', en: 'No model' },
  noModel: {
    de: 'Noch kein Modell: Wählen Sie den Ordner „models“ aus dem Demo-Paket.',
    en: 'No model yet: choose the “models” folder from the demo package.',
  },
  folderReady: {
    de: 'Ordner „{{name}}“ bereit – Modell noch nicht geladen.',
    en: 'Folder “{{name}}” ready – model not loaded yet.',
  },
  hostedReady: {
    de: 'Das Modell liegt auf dieser Website bereit ({{size}}). „Modell laden“ kopiert es einmal in den Speicher dieses Browsers.',
    en: 'The model is hosted on this site ({{size}}). “Load model” copies it into this browser’s storage once.',
  },
  hostedFolder: { de: 'Diese Website ({{path}})', en: 'This site ({{path}})' },
  cached: {
    de: 'Im Browser gespeichert – lädt ohne Ordner.',
    en: 'Stored in the browser – loads without the folder.',
  },
  loading: { de: 'Lädt {{percent}} %', en: 'Loading {{percent}}%' },
  ready: { de: 'Bereit', en: 'Ready' },
  readyDetail: {
    de: '{{model}} läuft lokal. Freie Fragen im KI-Chat beantwortet jetzt das lokale Modell.',
    en: '{{model}} runs locally. Free-form questions in the AI chat are now answered by the local model.',
  },
  fallback: {
    de: 'Fallback: vorbereitete Antworten aktiv',
    en: 'Fallback: prepared answers active',
  },
  error: { de: 'Fehler beim Laden', en: 'Failed to load' },
  'error.needs-f16': {
    de: 'Diese GPU kann keine f16-Shader. Liefern Sie die q4f32-Variante mit (fetch-model.ts --variants=f16,f32).',
    en: 'This GPU has no f16 shaders. Ship the q4f32 variant too (fetch-model.ts --variants=f16,f32).',
  },
  'error.no-manifest': {
    de: 'In diesem Ordner liegt kein Modell (manifest.json fehlt). Wählen Sie den Ordner „models“.',
    en: 'This folder holds no model (manifest.json is missing). Choose the “models” folder.',
  },
  'error.incomplete': {
    de: 'Der Ordner ist unvollständig: {{count}} Dateien fehlen oder sind beschädigt.',
    en: 'The folder is incomplete: {{count}} files are missing or damaged.',
  },
  'error.load': {
    de: 'Das Modell konnte nicht geladen werden: {{detail}}',
    en: 'The model could not be loaded: {{detail}}',
  },
  'error.runtime': {
    de: 'Die lokale KI wurde beendet ({{detail}}). Vorbereitete Antworten sind aktiv.',
    en: 'The local AI stopped ({{detail}}). Prepared answers are active.',
  },
  softwareGpu: {
    de: 'Software-Renderer erkannt: funktioniert, ist aber sehr langsam.',
    en: 'Software renderer detected: works, but very slow.',
  },
  f16Yes: { de: 'shader-f16: ja', en: 'shader-f16: yes' },
  f16No: { de: 'shader-f16: nein', en: 'shader-f16: no' },
  chooseFolder: { de: 'Modellordner wählen …', en: 'Choose model folder …' },
  chooseFiles: { de: 'Ordner hochladen …', en: 'Upload folder …' },
  reconnectFolder: { de: 'Ordner erneut freigeben', en: 'Allow folder again' },
  load: { de: 'Modell laden', en: 'Load model' },
  unload: { de: 'Entladen', en: 'Unload' },
  remove: { de: 'Modell entfernen', en: 'Remove model' },
  removed: {
    de: 'Das lokale Modell wurde aus dem Browser entfernt.',
    en: 'The local model was removed from the browser.',
  },
  storage: {
    de: '{{used}} von {{quota}} Browser-Speicher belegt',
    en: '{{used}} of {{quota}} browser storage used',
  },
  speed: {
    de: 'Letzte Antwort: {{tokens}} Tokens, {{rate}} Tokens/s',
    en: 'Last answer: {{tokens}} tokens, {{rate}} tokens/s',
  },
  privacy: {
    de: 'Datenschutz: Prompt, Antwort und Modell bleiben auf diesem Gerät.',
    en: 'Privacy: prompt, answer and model stay on this device.',
  },
  modelName: {
    de: '{{name}} · lokal (WebGPU)',
    en: '{{name}} · local (WebGPU)',
  },
  modelGroup: { de: 'Lokal', en: 'Local' },
  modelDescription: {
    de: 'Läuft im Browser auf Ihrer GPU, ohne Server',
    en: 'Runs in the browser on your GPU, no server',
  },
  // In answers.
  searching: {
    de: 'Durchsuche Ihre Unterlagen …',
    en: 'Searching your workspace …',
  },
  generating: {
    de: 'Lokales Modell schreibt …',
    en: 'Local model is writing …',
  },
  thoughtSources: {
    de: 'Lokales Modell ({{model}}). Gefundene Auszüge: {{sources}}.',
    en: 'Local model ({{model}}). Excerpts found: {{sources}}.',
  },
  thoughtNoSources: {
    de: 'Lokales Modell ({{model}}). Keine passenden Auszüge im Arbeitsbereich gefunden.',
    en: 'Local model ({{model}}). No matching excerpts in the workspace.',
  },
  sources: { de: 'Quellen', en: 'Sources' },
  footer: {
    de: '_Lokal erzeugt mit {{model}} · keine Daten verlassen den Browser._',
    en: '_Generated locally with {{model}} · no data left the browser._',
  },
} as const satisfies Record<string, Record<DemoLocale, string>>;

export type LocalAiMessage = keyof typeof MESSAGES;

export function localAiText(
  locale: DemoLocale,
  key: LocalAiMessage,
  values: Record<string, string | number> = {}
): string {
  return MESSAGES[key][locale].replace(
    /\{\{(\w+)\}\}/g,
    (_match, name: string) => String(values[name] ?? '')
  );
}

/** `1.2 GB`, `880 MB` in the locale's number format. */
export function formatBytes(locale: DemoLocale, bytes: number): string {
  const format = new Intl.NumberFormat(locale === 'de' ? 'de-AT' : 'en-GB', {
    maximumFractionDigits: 1,
  });
  if (bytes >= 1e9) return `${format.format(bytes / 1e9)} GB`;
  return `${format.format(Math.round(bytes / 1e6))} MB`;
}
