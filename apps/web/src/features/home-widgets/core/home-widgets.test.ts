import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TILE_HEIGHT,
  DESKTOP_WIDGET_MAX_HEIGHT,
  desktopWidgetHeight,
  homeItem,
  moveWidget,
  resizeTile,
  TILE_HEIGHT_STEPS,
  widgetView,
} from './home-widgets';

describe('widgetView', () => {
  it('shows each kind of item its own way', () => {
    expect(widgetView({ itemType: 'database' })).toBe('database');
    expect(widgetView({ itemType: 'document', fileType: 'md' })).toBe('editor');
    expect(widgetView({ itemType: 'document', fileType: 'canvas' })).toBe(
      'editor'
    );
    expect(widgetView({ itemType: 'document', fileType: 'pdf' })).toBe('card');
    expect(widgetView({ itemType: 'document', fileType: null })).toBe('card');
  });

  it('shows an HTML page live in its frame, whatever the case of its type', () => {
    expect(widgetView({ itemType: 'document', fileType: 'html' })).toBe('html');
    expect(widgetView({ itemType: 'document', fileType: 'htm' })).toBe('html');
    expect(widgetView({ itemType: 'document', fileType: 'HTML' })).toBe('html');
  });
});

describe('homeItem', () => {
  const entity = (fileType: string) =>
    ({ type: 'document', id: 'd1', fileType }) as Parameters<
      typeof homeItem
    >[0];

  it('takes an HTML page as a document and leaves out published artifacts', () => {
    expect(homeItem(entity('html'))).toEqual({
      itemType: 'document',
      itemId: 'd1',
      fileType: 'html',
    });
    expect(homeItem(entity('artifact'))).toBeUndefined();
  });
});

describe('desktopWidgetHeight', () => {
  const tile = (height?: number | null) => ({
    itemType: 'document' as const,
    fileType: 'html',
    settings: { height },
  });

  it('gives other widgets the fixed maximum, whatever is stored', () => {
    expect(
      desktopWidgetHeight({
        itemType: 'document',
        fileType: 'md',
        settings: { height: 240 },
      })
    ).toBe(DESKTOP_WIDGET_MAX_HEIGHT);
  });

  it('gives a tile that was never resized the default', () => {
    expect(desktopWidgetHeight(tile())).toBe(DEFAULT_TILE_HEIGHT);
    expect(desktopWidgetHeight(tile(null))).toBe(DEFAULT_TILE_HEIGHT);
    expect(desktopWidgetHeight(tile(Number.NaN))).toBe(DEFAULT_TILE_HEIGHT);
  });

  it('snaps a stored height to the nearest step', () => {
    expect(desktopWidgetHeight(tile(480))).toBe(480);
    expect(desktopWidgetHeight(tile(300))).toBe(240);
    expect(desktopWidgetHeight(tile(421))).toBe(480);
    expect(desktopWidgetHeight(tile(5000))).toBe(640);
    expect(desktopWidgetHeight(tile(0))).toBe(240);
  });
});

describe('resizeTile', () => {
  it('steps through the heights and stops at either end', () => {
    expect(resizeTile(360, 1)).toBe(480);
    expect(resizeTile(360, -1)).toBe(240);
    expect(resizeTile(240, -1)).toBeUndefined();
    expect(resizeTile(640, 1)).toBeUndefined();
  });

  it('keeps the default among the steps', () => {
    expect(TILE_HEIGHT_STEPS).toContain(DEFAULT_TILE_HEIGHT);
  });
});

describe('moveWidget', () => {
  it('moves a widget one place up or down', () => {
    expect(moveWidget(['a', 'b', 'c'], 'c', -1)).toEqual(['a', 'c', 'b']);
    expect(moveWidget(['a', 'b', 'c'], 'a', 1)).toEqual(['b', 'a', 'c']);
  });

  it('refuses to move past either end or a widget not on Home', () => {
    expect(moveWidget(['a', 'b'], 'a', -1)).toBeUndefined();
    expect(moveWidget(['a', 'b'], 'b', 1)).toBeUndefined();
    expect(moveWidget(['a', 'b'], 'z', 1)).toBeUndefined();
  });
});
