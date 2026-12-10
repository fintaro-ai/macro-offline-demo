import type { PartialDictionary } from '../../dictionary';

export default {
  sceneFormFeedbackTitle: 'Agent baut ein Feedback-Formular',
  sceneFormFeedbackDescription:
    'Mara baut im Formular-Editor ein Feedback-Formular: Sie schreibt Titel und Einleitung, fügt die Fragen nacheinander mit Antwortmöglichkeiten und Hilfetexten hinzu und markiert zwei als Pflicht. Am Ende wird das Layout gespeichert, damit die Vorschau es zeigt. Das Formular wird weder geteilt noch gesendet.',
  sceneDatabaseCustomersTitle: 'Zwei Agenten füllen eine Datenbank',
  sceneDatabaseCustomersDescription:
    'Mara legt eine Kundentabelle mit Spalten an und füllt sie Zeile für Zeile, während Jonas in demselben Raster die Werte bereinigt: Schreibweisen, Ländercodes und Telefonnummern.',
  sceneEmailReplyTitle: 'Agent entwirft eine E-Mail-Antwort',
  sceneEmailReplyDescription:
    'Elias schreibt im echten Mail-Editor eine Antwort: Empfänger, Betreff und Text erscheinen wie getippt. Der Entwurf wird nie gesendet.',
  sceneChannelUpdateTitle: 'Agent schreibt eine lange Kanalnachricht',
  sceneChannelUpdateDescription:
    'Noor schreibt ein Wochenupdate in das Nachrichtenfeld eines Kanals, Absatz für Absatz. Es wird nur gesendet, wenn Sie auf Senden drücken.',
} satisfies PartialDictionary;
