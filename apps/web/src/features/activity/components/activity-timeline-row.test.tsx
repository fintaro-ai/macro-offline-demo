import { interfaceLanguageReady, setInterfaceLanguage } from '@app/lib/i18n';
import { cleanup, render } from '@solidjs/testing-library';
import type { ComponentProps } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EntityDisplay } from '../context/activity-context';
import {
  formatDayLabel,
  formatMonthName,
  formatStreak,
} from '../core/activity-stats';
import type { ActivityAction, ActivityEvent } from '../core/event';
import { ActivityTimelineRow } from './activity-timeline-row';

vi.mock('@property/component/propertyValue/PropertyValueIcon', () => ({
  PropertyValueIcon: () => null,
}));
vi.mock('@property/tags/TagDot', () => ({ TagDot: () => null }));
vi.mock('./action-glyph', () => ({ ActionGlyph: () => null }));
vi.mock('./entity-mention', () => ({
  EntityMention: (props: { display: EntityDisplay }) => (
    <span>{props.display.name()}</span>
  ),
}));

const NOW = new Date('2026-08-21T12:00:00.000Z');

const display: EntityDisplay = {
  name: () => 'Vertrieb',
  icon: () => null,
  isLoading: () => false,
  blockOrFileType: () => 'channel',
  linkParams: () => undefined,
};

function event(action: ActivityAction, id = 'a'): ActivityEvent {
  return {
    id,
    actorId: 'macro|anna@example.com',
    entityId: 'channel-1',
    entityType: 'channel',
    occurredAt: '2026-08-21T11:55:00.000Z',
    action,
  };
}

/** The row's words in the order they are drawn, one space between them. */
function words(props: ComponentProps<typeof ActivityTimelineRow>): string {
  const { container, unmount } = render(() => (
    <ActivityTimelineRow {...props} />
  ));
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  const texts: string[] = [];
  while (walker.nextNode()) texts.push(walker.currentNode.textContent ?? '');
  unmount();
  return texts
    .map((text) => text.trim())
    .filter(Boolean)
    .join(' ');
}

const messaged = {
  kind: 'single',
  event: event({ kind: 'messaged' }),
} as const;
const statusChanged = {
  kind: 'single',
  event: event({
    kind: 'property-changed',
    property: 'status',
    from: null,
    to: { type: 'String', value: 'Fertig' },
  }),
} as const;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  setInterfaceLanguage('en');
});

describe('a row in English', () => {
  it('reads name, verb, connector, item and age', () => {
    expect(
      words({ entry: messaged, actorName: 'You', actorIsViewer: true, display })
    ).toBe('You sent a message in Vertrieb · 5m');
    expect(words({ entry: messaged, showActor: false, display })).toBe(
      'Sent a message in Vertrieb · 5m'
    );
    expect(words({ entry: statusChanged, actorName: 'Anna', display })).toBe(
      'Anna changed a property to Fertig on Vertrieb · 5m'
    );
  });
});

describe('a row in German', () => {
  beforeEach(async () => {
    setInterfaceLanguage('de');
    await interfaceLanguageReady(10_000);
  });

  it('closes on the verb, with the helper verb the subject needs', () => {
    expect(
      words({ entry: messaged, actorName: 'Sie', actorIsViewer: true, display })
    ).toBe('Sie haben eine Nachricht in Vertrieb gesendet · 5 Min.');
    expect(words({ entry: messaged, actorName: 'Anna', display })).toBe(
      'Anna hat eine Nachricht in Vertrieb gesendet · 5 Min.'
    );
    expect(words({ entry: messaged, showActor: false, display })).toBe(
      'Eine Nachricht in Vertrieb gesendet · 5 Min.'
    );
  });

  it('names a changed property before the verb, with or without an item', () => {
    expect(words({ entry: statusChanged, actorName: 'Anna', display })).toBe(
      'Anna hat eine Eigenschaft auf Fertig bei Vertrieb geändert · 5 Min.'
    );
    expect(words({ entry: statusChanged, showActor: false })).toBe(
      'Eine Eigenschaft auf Fertig geändert · 5 Min.'
    );
  });

  it('writes the overview’s dates and streaks', () => {
    expect(formatMonthName('2026-10')).toBe('Oktober');
    expect(formatDayLabel('2026-10-05')).toBe('5. Okt. 2026');
    expect(formatStreak(1)).toBe('1 Tag');
    expect(formatStreak(2)).toBe('2 Tage');
  });
});
