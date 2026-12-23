import type { PartialDictionary } from '../../dictionary';

export default {
  today: 'Heute',
  yesterday: 'Gestern',
  yesterdayAt: 'Gestern um {{time}}',
  yesterdayAtShort: 'Gestern {{time}}',
  dayAt: '{{day}} um {{time}}',
  dateAt: '{{date}}, {{time}}',
  justNow: 'gerade eben',
  minutesAgo: { one: 'vor {{count}} Minute', other: 'vor {{count}} Minuten' },
  minutesAgoShort: { one: 'vor {{count}} Min.', other: 'vor {{count}} Min.' },
  hoursAgo: { one: 'vor {{count}} Stunde', other: 'vor {{count}} Stunden' },
  hoursAgoShort: { one: 'vor {{count}} Std.', other: 'vor {{count}} Std.' },
  timeYesterday: 'gestern um {{time}}',
  yesterdayShort: 'gestern',
} satisfies NonNullable<PartialDictionary['dateLabels']>;
