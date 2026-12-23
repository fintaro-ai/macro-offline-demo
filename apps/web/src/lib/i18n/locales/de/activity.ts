import type { PartialDictionary } from '../../dictionary';

export default {
  you: 'Sie',
  team: 'Team',
  whoseActivity: 'Wessen Aktivität',
  unavailable:
    'Die Aktivität ist gerade nicht verfügbar. Versuchen Sie es gleich noch einmal.',
  overviewUnavailable: 'Die Aktivitätsübersicht ist gerade nicht verfügbar.',
  empty: 'Noch keine Aktivität.',
  teamEmpty: 'Noch keine Aktivität von Ihrem Team.',
  loadMoreFailed: 'Weitere Einträge konnten nicht geladen werden.',
  mostActive: 'Am aktivsten',
  item: 'Element',

  actions: 'Aktionen',
  fewer: 'Weniger',
  more: 'Mehr',
  actionsOnDay: {
    one: '{{count}} Aktion am {{date}}',
    other: '{{count}} Aktionen am {{date}}',
  },
  mondayLetter: 'M',
  wednesdayLetter: 'M',
  fridayLetter: 'F',
  mostActiveMonth: 'Aktivster Monat',
  mostActiveDay: 'Aktivster Tag',
  longestStreak: 'Längste Serie',
  currentStreak: 'Aktuelle Serie',
  streakDays: { one: '{{count}} Tag', other: '{{count}} Tage' },

  ageNow: 'jetzt',
  ageMinutes: { one: '{{count}} Min.', other: '{{count}} Min.' },
  ageHours: { one: '{{count}} Std.', other: '{{count}} Std.' },
  ageDays: { one: '{{count}} Tag', other: '{{count}} Tage' },
  ageWeeks: { one: '{{count}} Wo.', other: '{{count}} Wo.' },
  ageMonths: { one: '{{count}} Mon.', other: '{{count}} Mon.' },
  ageYears: { one: '{{count}} Jahr', other: '{{count}} Jahre' },

  viewerActs: '{{name}} haben',
  actorActs: '{{name}} hat',

  createdEntity: '{{entity}} erstellt',
  editedEntity: '{{entity}} bearbeitet',
  openedEntity: '{{entity}} geöffnet',
  deletedEntity: '{{entity}} gelöscht',
  taskAddedTo: 'eine Aufgabe zu {{entity}} hinzugefügt',
  taskRemovedFrom: 'eine Aufgabe aus {{entity}} entfernt',
  messagedIn: 'eine Nachricht in {{entity}} gesendet',
  emailedIn: 'eine E-Mail in {{entity}} gesendet',
  propertyChangedOn: 'eine Eigenschaft bei {{entity}} geändert',
  participantAddedTo: 'eine Person zu {{entity}} hinzugefügt',
  participantRemovedFrom: 'eine Person aus {{entity}} entfernt',
  callStartedIn: 'einen Anruf in {{entity}} gestartet',
  respondedTo: 'auf {{entity}} geantwortet',
  timeLoggedOn: '{{length}} für {{entity}} erfasst',
  mergedInto: '{{names}} mit {{entity}} zusammengeführt',
  otherActionOn: '{{action}} bei {{entity}}',

  created: { one: 'dies erstellt', other: 'dies {{count}}-mal erstellt' },
  edited: {
    one: 'eine Änderung vorgenommen',
    other: '{{count}} Änderungen vorgenommen',
  },
  opened: { one: 'dies geöffnet', other: 'dies {{count}}-mal geöffnet' },
  deleted: { one: 'dies gelöscht', other: 'dies {{count}}-mal gelöscht' },
  taskAdded: {
    one: 'eine Aufgabe hinzugefügt',
    other: '{{count}} Aufgaben hinzugefügt',
  },
  taskRemoved: {
    one: 'eine Aufgabe entfernt',
    other: '{{count}} Aufgaben entfernt',
  },
  messaged: {
    one: 'eine Nachricht gesendet',
    other: '{{count}} Nachrichten gesendet',
  },
  emailed: {
    one: 'eine E-Mail gesendet',
    other: '{{count}} E-Mails gesendet',
  },
  propertyChanges: {
    one: 'eine Eigenschaft geändert',
    other: '{{count}} Eigenschaften geändert',
  },
  participantAdded: {
    one: 'eine Person hinzugefügt',
    other: '{{count}} Personen hinzugefügt',
  },
  participantRemoved: {
    one: 'eine Person entfernt',
    other: '{{count}} Personen entfernt',
  },
  callStarted: {
    one: 'einen Anruf gestartet',
    other: '{{count}} Anrufe gestartet',
  },
  responded: { one: 'geantwortet', other: '{{count}}-mal geantwortet' },
  timeLogged: {
    one: '{{length}} erfasst',
    other: '{{length}} in {{count}} Einträgen erfasst',
  },
  merged: {
    one: '{{names}} hiermit zusammengeführt',
    other: '{{count}} Zusammenführungen vorgenommen',
  },
  otherAction: { one: '{{action}}', other: '{{action}} {{count}}-mal' },

  times: { one: '{{count}}-mal', other: '{{count}}-mal' },
  changes: { one: '{{count}} Änderung', other: '{{count}} Änderungen' },
  entries: { one: 'in {{count}} Eintrag', other: 'in {{count}} Einträgen' },

  propertyChanged: '{{property}} geändert',
  propertyCleared: '{{property}} geleert',
  propertyFrom: 'von',
  propertyTo: 'auf',
  someProperty: 'eine Eigenschaft',
  someItems: { one: 'ein Element', other: '{{count}} Elemente' },

  someCompany: 'ein Unternehmen',
  namesAnd: '{{names}} und {{last}}',
  namesAndMore: {
    one: '{{names}} und {{count}} weitere',
    other: '{{names}} und {{count}} weitere',
  },

  sectionUnavailable: 'Aktivität ist nicht verfügbar',
  viewAll: 'Alle Aktivitäten anzeigen',
  droppedProperty: 'Eine Eigenschaft',
  droppedValue: 'ein Wert',
  droppedFrom: 'aus {{name}} verworfen',
  mergedCompany: 'einem zusammengeführten Unternehmen',
} satisfies NonNullable<PartialDictionary['activity']>;
