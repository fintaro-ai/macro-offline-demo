import { describe, expect, it } from 'vitest';
import { DRIVE_FAVORITES } from '../seed/storage-drive-projects/favorites';
import { DEMO_PARTS } from '../settings/parts';
import { GALLERY_CARDS } from './cards';
import {
  cardOffered,
  FILE_PARTS,
  FILE_TEXT,
  filterOverview,
  isHostedPage,
  LEAD_HUNT_PATH,
  OVERVIEW_CARDS,
  OVERVIEW_SECTIONS,
  type OverviewEnv,
  pageHref,
  shotOf,
} from './overview-cards';

const ALL_ON: OverviewEnv = {
  agent: true,
  hosted: true,
  live: true,
  part: () => true,
};

function card(id: string) {
  const found = OVERVIEW_CARDS.find((entry) => entry.id === id);
  if (!found) throw new Error(`no card ${id}`);
  return found;
}

describe('overview cards', () => {
  it('have unique ids in known sections', () => {
    const ids = OVERVIEW_CARDS.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const entry of OVERVIEW_CARDS) {
      expect(OVERVIEW_SECTIONS).toContain(entry.section);
    }
  });

  it('keep every gallery look under its gallery id, so they share its shots', () => {
    for (const look of GALLERY_CARDS) {
      expect(card(look.id).action).toEqual({ kind: 'look', card: look });
    }
    expect(card('kits-macro-kira-dark').section).toBe('brands');
    expect(card('kits-warmthunder-kira-dark').section).toBe('variants');
    expect(card('kits-warmthunder-tabs-macro-light').section).toBe('variants');
    expect(card('logo-classic-fintaro-light').section).toBe('logo');
    expect(card('start-onboarding-stage-macro-light').section).toBe('start');
  });

  it('give every favourite kind a file card with its own words', () => {
    for (const favorite of DRIVE_FAVORITES) {
      const entry = card(`file-${favorite.kind}`);
      expect(entry.section).toBe('files');
      expect(entry.action).toEqual({ kind: 'file', file: favorite.kind });
      expect(FILE_TEXT[favorite.kind]?.title).toBe(entry.title);
    }
  });

  it('mark the cards added in this release as new, and no others', () => {
    const newIds = OVERVIEW_CARDS.filter((entry) => entry.isNew).map(
      (entry) => entry.id
    );
    expect(newIds.sort()).toEqual(
      [
        'dashboard-agent',
        'dashboard-builder',
        'dashboard-cashflow',
        'dashboard-live',
        'dashboard-pipeline',
        'dashboard-roi',
        'dashboard-workspace',
        'feature-agent-call',
        'feature-desktop-tabs',
        'feature-lead-hunt',
        'feature-netzplan',
        'feature-live-together',
        'feature-workspace-theme',
        'file-agent-page',
        'file-figma',
        'file-html',
        'file-illustrator',
        'file-photoshop',
        'file-svg',
      ].sort()
    );
  });

  it('list the main features and the demo options', () => {
    for (const id of [
      'feature-agent-tour',
      'feature-agent-call',
      'feature-booking',
      'feature-netzplan',
      'feature-studio',
      'feature-studio-fonts',
      'feature-crm',
      'feature-contracts',
      'feature-boards',
      'option-options',
      'option-reset',
      'option-live-events',
    ]) {
      expect(card(id)).toBeDefined();
    }
    expect(card('feature-studio-fonts').action).toEqual({
      kind: 'route',
      route: '/branding-studio/typography',
    });
  });

  it('open the lead hunt scene by its link, in a page of its own', () => {
    const entry = card('feature-lead-hunt');
    expect(entry.section).toBe('features');
    expect(entry.action).toEqual({ kind: 'page', path: LEAD_HUNT_PATH });
    expect(
      pageHref('https://demo.example.test/macro/app/', LEAD_HUNT_PATH)
    ).toBe('https://demo.example.test/macro/app/?demo-live=lead-hunt');
    expect(entry.needs).toEqual([
      { part: 'agents' },
      { part: 'mail' },
      { part: 'databases' },
    ]);
    // A new tab shows nothing worth a shot; the gate's own shot is placed by hand.
    expect(shotOf(entry)).toBeUndefined();
  });

  it('offer Desktop tabs as a switch, in every demo, whatever parts are hidden', () => {
    const entry = card('feature-desktop-tabs');
    expect(entry.section).toBe('features');
    expect(entry.action).toEqual({ kind: 'command', command: 'desktop-tabs' });
    expect(entry.needs).toBeUndefined();
    expect(shotOf(entry)).toBe('app');
  });

  it('offer Zusammen live where its transport is on the page, shot with its start screen', () => {
    const entry = card('feature-live-together');
    expect(entry.section).toBe('features');
    expect(entry.action).toEqual({ kind: 'command', command: 'live-together' });
    expect(entry.needs).toEqual(['live']);
    expect(cardOffered(entry, ALL_ON)).toBe(true);
    expect(cardOffered(entry, { ...ALL_ON, live: false })).toBe(false);
    expect(shotOf(entry)).toBe('app');
  });

  it('offer the workspace theme as a switch, in every demo, whatever parts are hidden', () => {
    const entry = card('feature-workspace-theme');
    expect(entry.section).toBe('features');
    expect(entry.action).toEqual({
      kind: 'command',
      command: 'workspace-theme',
    });
    expect(entry.needs).toBeUndefined();
    expect(shotOf(entry)).toBe('app');
  });

  it('offer each card only where the page has what it needs', () => {
    const none: OverviewEnv = {
      agent: false,
      hosted: false,
      live: false,
      part: () => false,
    };
    expect(cardOffered(card('feature-agent-tour'), ALL_ON)).toBe(true);
    expect(cardOffered(card('feature-agent-tour'), none)).toBe(false);
    expect(cardOffered(card('variant-warmthunder-original'), none)).toBe(false);
    expect(
      cardOffered(card('variant-warmthunder-original'), {
        ...none,
        hosted: true,
        part: (id) => id === 'demo-variants',
      })
    ).toBe(true);
    expect(
      cardOffered(card('feature-crm'), { ...none, part: (id) => id === 'crm' })
    ).toBe(true);
    expect(cardOffered(card('feature-crm'), ALL_ON)).toBe(true);
    expect(cardOffered(card('file-crm-company'), none)).toBe(false);
    expect(
      cardOffered(card('file-call'), { ...none, part: (id) => id === 'calls' })
    ).toBe(true);
    expect(cardOffered(card('kits-macro-macro-light'), none)).toBe(true);
    expect(cardOffered(card('file-pdf'), none)).toBe(true);
    // The chat session needs the Agents part, and is the first file card.
    expect(cardOffered(card('file-chat'), none)).toBe(false);
    expect(
      cardOffered(card('file-chat'), { ...none, part: (id) => id === 'agents' })
    ).toBe(true);
    expect(OVERVIEW_CARDS.find((entry) => entry.section === 'files')?.id).toBe(
      'file-chat'
    );
  });

  it('name only parts the demo settings have', () => {
    const parts = new Set(DEMO_PARTS.map((part) => part.id));
    for (const entry of OVERVIEW_CARDS) {
      for (const need of entry.needs ?? []) {
        if (typeof need === 'object') expect(parts).toContain(need.part);
      }
    }
    for (const part of Object.values(FILE_PARTS)) {
      expect(parts).toContain(part);
    }
  });

  it('find the original Warmthunder copy beside the hosted demo only', () => {
    expect(isHostedPage('https://demo.example.test/app/')).toBe(true);
    expect(isHostedPage('http://localhost:3071/')).toBe(false);
    expect(isHostedPage('http://127.0.0.1:4173/app/')).toBe(false);
    expect(isHostedPage('file:///tmp/demo/index.html')).toBe(false);
    expect(
      pageHref(
        'https://demo.example.test/macro/app/',
        card('variant-warmthunder-original').action.kind === 'page'
          ? '../warmthunder-original/?demo-tools#/variants/warmthunder'
          : ''
      )
    ).toBe(
      'https://demo.example.test/macro/warmthunder-original/?demo-tools#/variants/warmthunder'
    );
  });

  it('filter by section and by every typed word', () => {
    const text = (entry: (typeof OVERVIEW_CARDS)[number]) =>
      `${entry.title} ${entry.subtitle ?? ''} ${entry.theme ?? ''}`;
    const files = filterOverview(
      OVERVIEW_CARDS,
      { section: 'files', query: '' },
      text
    );
    expect(files.every((entry) => entry.section === 'files')).toBe(true);
    expect(files).toHaveLength(DRIVE_FAVORITES.length);
    const kiraDark = filterOverview(
      OVERVIEW_CARDS,
      { section: 'all', query: 'brandKira THEMEDARK' },
      text
    );
    expect(kiraDark.length).toBeGreaterThan(0);
    expect(
      kiraDark.every(
        (entry) =>
          entry.subtitle === 'demoGallery.brandKira' &&
          entry.theme === 'demoGallery.themeDark'
      )
    ).toBe(true);
  });

  it('photograph looks by link and app cards by their button', () => {
    expect(shotOf(card('kits-macro-kira-dark'))).toBe('look');
    expect(shotOf(card('file-pdf'))).toBe('app');
    expect(shotOf(card('feature-booking'))).toBe('app');
    expect(shotOf(card('option-reset'))).toBe('app');
    expect(shotOf(card('option-restart'))).toBeUndefined();
    expect(shotOf(card('variant-warmthunder-original'))).toBeUndefined();
  });
});
