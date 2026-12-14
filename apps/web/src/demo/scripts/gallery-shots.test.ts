import { describe, expect, it } from 'vitest';
import { GALLERY_CARDS } from '../gallery/cards';
import { DASHBOARD_CARDS } from '../gallery/dashboard-cards';
import { MODULE_SHOTS } from '../gallery/module-cards';
import { DRIVE_FAVORITES } from '../seed/storage-drive-projects/favorites';
import {
  overviewShotUrl,
  pageShotUrl,
  pickCards,
  routeShotUrl,
  SHOT_CARDS,
  shotUrl,
} from './gallery-shots';

describe('gallery-shots', () => {
  it('shoots the card’s own link, without simulated delays', () => {
    const card = GALLERY_CARDS.find(
      (entry) => entry.id === 'kits-warmthunder-tabs-macro-dark'
    );
    if (!card) throw new Error('card missing');
    const url = new URL(shotUrl('http://localhost:3006/app/', card, 'en'));
    expect(`${url.origin}${url.pathname}`).toBe('http://localhost:3006/app/');
    expect(url.searchParams.get('demo-ui')).toBe('warmthunder-tabs');
    expect(url.searchParams.get('demo-theme')).toBe('dark');
    expect(url.searchParams.get('demo-locale')).toBe('en');
    expect(url.searchParams.has('demo-fast')).toBe(true);
    expect(url.href).not.toContain('demo-fast=');
  });

  it('opens overview cards from the plain demo with its tools', () => {
    const url = new URL(overviewShotUrl('http://localhost:3006/app/', 'de'));
    expect(url.searchParams.get('demo-ui')).toBe('macro');
    expect(url.searchParams.get('demo-theme')).toBe('light');
    expect(url.searchParams.has('demo-tools')).toBe(true);
    expect(url.searchParams.has('demo-clean')).toBe(false);
    expect(url.searchParams.has('demo-fast')).toBe(true);
    expect(url.href).not.toContain('demo-fast=');
  });

  it('opens a page card’s own page in the language, signed in, without delays', () => {
    const url = new URL(
      pageShotUrl(
        'http://localhost:3006/app/?demo-tools#/mail',
        '?demo-dashboard-builder=1&workspace-shell=off#/agents',
        'en'
      )
    );
    expect(`${url.origin}${url.pathname}`).toBe('http://localhost:3006/app/');
    expect(url.searchParams.get('demo-dashboard-builder')).toBe('1');
    expect(url.searchParams.get('workspace-shell')).toBe('off');
    expect(url.searchParams.get('demo-locale')).toBe('en');
    expect(url.searchParams.get('demo-start')).toBe('signed-in');
    expect(url.searchParams.has('demo-tools')).toBe(false);
    expect(url.searchParams.has('demo-fast')).toBe(true);
    expect(url.href).not.toContain('demo-fast=');
    expect(url.hash).toBe('#/agents');
    // A parameter without a value stays without one.
    expect(
      pageShotUrl('http://localhost:3006/app/', '?workspace-shell#/x', 'de')
    ).toContain('?workspace-shell&');
  });

  it('shoots every dashboard card on its page or in the app', () => {
    const dashboards = pickCards(undefined, ['dashboards']);
    expect(dashboards.map((card) => card.id).sort()).toEqual(
      DASHBOARD_CARDS.map((card) => card.id).sort()
    );
    const builder = dashboards.find((card) => card.id === 'dashboard-builder');
    expect(builder && 'page' in builder).toBe(true);
    const cashflow = dashboards.find(
      (card) => card.id === 'dashboard-cashflow'
    );
    expect(cashflow && 'app' in cashflow).toBe(true);
    // The original Warmthunder copy lives on the hosted site only.
    expect(
      SHOT_CARDS.some((card) => card.id === 'variant-warmthunder-original')
    ).toBe(false);
  });

  it('shoots every look and every app card of the overview', () => {
    for (const look of GALLERY_CARDS) {
      expect(SHOT_CARDS.some((card) => card.id === look.id)).toBe(true);
    }
    for (const favorite of DRIVE_FAVORITES) {
      expect(
        SHOT_CARDS.some((card) => card.id === `file-${favorite.kind}`)
      ).toBe(true);
    }
    expect(SHOT_CARDS.some((card) => card.id === 'feature-booking')).toBe(true);
  });

  it('shoots each Modules route no card covers on the plain demo', () => {
    const modules = pickCards(undefined, ['modules']);
    expect(modules.map((card) => card.id).sort()).toEqual(
      MODULE_SHOTS.map((shot) => shot.id).sort()
    );
    expect(modules.every((card) => 'route' in card)).toBe(true);
    const url = new URL(
      routeShotUrl('http://localhost:3006/app/', '/settings/billing', 'en')
    );
    expect(url.hash).toBe('#/settings/billing');
    expect(url.searchParams.get('demo-locale')).toBe('en');
    expect(url.searchParams.get('demo-start')).toBe('signed-in');
    expect(url.searchParams.has('demo-clean')).toBe(true);
    expect(url.searchParams.has('demo-tools')).toBe(false);
    expect(url.href).not.toContain('demo-fast=');
  });

  it('picks cards by id, by section, or all', () => {
    expect(pickCards(undefined, undefined)).toHaveLength(SHOT_CARDS.length);
    const logos = pickCards(undefined, ['logo']);
    expect(logos.length).toBeGreaterThan(0);
    expect(
      logos.every((card) => 'look' in card && card.look.section === 'logo')
    ).toBe(true);
    const files = pickCards(undefined, ['files']);
    expect(files).toHaveLength(DRIVE_FAVORITES.length);
    expect(
      pickCards(['logo-classic-kira-dark'], ['kits']).map((card) => card.id)
    ).toEqual(['logo-classic-kira-dark']);
    expect(() => pickCards(['no-such-card'], undefined)).toThrow(
      /no-such-card/
    );
  });
});
