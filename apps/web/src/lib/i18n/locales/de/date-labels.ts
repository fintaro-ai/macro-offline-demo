import type { PartialDictionary } from '../../dictionary';

export default {
  today: 'Heute',
  yesterday: 'Gestern',
  yesterdayAt: 'Gestern um {{time}}',
  yesterdayAtShort: 'Gestern {{time}}',
  dayAt: '{{day}} um {{time}}',
  dateAt: '{{date}}, {{time}}',
} satisfies NonNullable<PartialDictionary['dateLabels']>;
