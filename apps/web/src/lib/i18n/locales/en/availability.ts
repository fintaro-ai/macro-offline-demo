export default {
  focus: 'In focus',
  break: 'On a break',
  dnd: 'Do not disturb',
  free: 'Available',
  /** The end of a status, e.g. "In focus · until 15:30". */
  until: '{{status}} · until {{time}}',
  /** A status with the person's own words, e.g. "In focus · Release branch". */
  withNote: '{{status}} · {{note}}',
  /** Both, e.g. "In focus · Release branch · until 15:30". */
  withNoteUntil: '{{status}} · {{note}} · until {{time}}',
  /** Said of someone sitting in a room, whatever they set. */
  inRoom: 'In a room',
};
