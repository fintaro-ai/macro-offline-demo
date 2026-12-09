/**
 * German search words for the picker's icons. The icon names are the set's own
 * (English) and stay as they are; this only lets a German presenter find them
 * ("stern" finds `star`). Search keywords, not displayed text, so they are not
 * translated messages.
 */
const GERMAN_ALIASES: Readonly<Record<string, readonly string[]>> = {
  stern: ['star', 'sparkle'],
  haus: ['house'],
  startseite: ['house'],
  gebäude: ['building'],
  diagramm: ['chart', 'graph'],
  grafik: ['chart', 'graph'],
  balken: ['bar'],
  zahnrad: ['gear'],
  einstellung: ['gear', 'sliders'],
  uhr: ['clock'],
  zeit: ['clock', 'timer'],
  kalender: ['calendar'],
  termin: ['calendar'],
  ordner: ['folder'],
  datei: ['file'],
  dokument: ['file', 'article', 'note'],
  glocke: ['bell'],
  benachrichtigung: ['bell'],
  herz: ['heart'],
  blitz: ['lightning'],
  rakete: ['rocket'],
  lupe: ['magnifying-glass'],
  suche: ['magnifying-glass'],
  karte: ['map', 'credit-card'],
  geld: ['currency'],
  dollar: ['currency'],
  euro: ['currency'],
  benutzer: ['user'],
  nutzer: ['user'],
  person: ['user'],
  gruppe: ['users'],
  team: ['users'],
  schloss: ['lock'],
  schlüssel: ['key'],
  tabelle: ['table'],
  pfeil: ['arrow'],
  kreis: ['circle'],
  warnung: ['warning'],
  nachricht: ['chat', 'envelope'],
  unterhaltung: ['chat'],
  brief: ['envelope'],
  telefon: ['phone'],
  anruf: ['phone'],
  ziel: ['crosshair'],
  flagge: ['flag'],
  welt: ['globe'],
  globus: ['globe'],
  internet: ['globe'],
  bild: ['image'],
  foto: ['image'],
  kamera: ['video-camera'],
  stift: ['pencil'],
  bearbeiten: ['pencil'],
  haken: ['check'],
  löschen: ['trash'],
  papierkorb: ['trash'],
  herunterladen: ['download'],
  hochladen: ['upload'],
  verknüpfung: ['link'],
  pinsel: ['paint-brush'],
  farbe: ['palette', 'swatches', 'drop'],
  projekt: ['kanban'],
  aufgabe: ['task', 'check'],
  liste: ['list'],
  stecker: ['plug'],
  roboter: ['robot'],
  gehirn: ['brain'],
  idee: ['lightbulb'],
  glühbirne: ['lightbulb'],
  sonne: ['sun'],
  wolke: ['cloud'],
  baum: ['tree'],
  etikett: ['tag'],
  drucker: ['printer'],
  mikrofon: ['microphone'],
  lautsprecher: ['speaker'],
  tastatur: ['keyboard'],
  computer: ['laptop', 'desktop'],
  rechner: ['calculator'],
  handy: ['device-mobile'],
  daumen: ['thumbs'],
  fragezeichen: ['question'],
  information: ['info'],
  schutz: ['shield'],
  sicherheit: ['shield'],
  datenbank: ['database'],
  server: ['hard-drives'],
  netzwerk: ['share-network'],
  puls: ['pulse'],
  tropfen: ['drop'],
  stecknadel: ['push-pin'],
  vertrag: ['signature'],
  unterschrift: ['signature'],
  zeitung: ['newspaper'],
  buch: ['book-open'],
  prozent: ['percent'],
  schere: ['scissors'],
  lineal: ['ruler'],
  tacho: ['gauge'],
  folie: ['presentation'],
  werkzeug: ['wrench'],
  labor: ['flask'],
};

const MIN_LENGTH = 3;

/**
 * English words a typed word may stand for: the aliases of every German word
 * it starts ("ste" while typing "stern") or continues ("sterne"). Words under
 * three letters stand for nothing.
 */
export function aliasWords(word: string): string[] {
  if (word.length < MIN_LENGTH) return [];
  const found = new Set<string>();
  for (const [german, english] of Object.entries(GERMAN_ALIASES)) {
    if (german.startsWith(word) || word.startsWith(german)) {
      for (const entry of english) found.add(entry);
    }
  }
  return [...found];
}
