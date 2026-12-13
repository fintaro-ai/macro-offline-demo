/** The event surface the offline meeting view consumes from meeting-engine.mjs. */
export type MeetingInsight = {
  suggestion?: string;
  task?: string;
  decision?: string;
};

export type MeetingLine = {
  speaker: string;
  text: string;
  insight: MeetingInsight;
};

export type MeetingStatus =
  | 'running'
  | 'paused'
  | 'ended'
  | 'stopped'
  | 'revoked';

export type MeetingEvent =
  | { type: 'line'; speaker: string; text: string; index: number }
  | ({ type: 'insight'; index: number } & MeetingInsight)
  | { type: 'status'; status: MeetingStatus }
  | { type: 'error'; code: string };

export function createMeetingEngine(options: {
  onEvent: (event: MeetingEvent) => void;
}): {
  start(config: {
    id: string;
    mode: 'demo';
    consent: true;
    lines: readonly MeetingLine[];
    intervalMs: number;
  }): boolean;
  pause(): boolean;
  resume(): boolean;
  stop(): boolean;
  revoke(): boolean;
};
