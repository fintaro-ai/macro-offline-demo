/**
 * The stage's pure rules: how the frame's windows become a deck, how a deck
 * becomes window ops, how a card swaps, pairs and separates, and what is
 * saved of it.
 */
import { interfaceLanguageReady, setInterfaceLanguage } from '@app/lib/i18n';
import { afterEach, describe, expect, it } from 'vitest';
import type { VariantWindowInfo } from '../frame-messages';
import {
  cardsOf,
  type Deck,
  deckFromSaved,
  EMPTY_DECK,
  endStageOps,
  frontPanes,
  goBack,
  groupKey,
  localWindowTitle,
  pairFront,
  paneForModule,
  planStage,
  readSavedDeck,
  rotate,
  sameDeck,
  savedDeck,
  savedIds,
  splitCard,
  splitFront,
  stageKeyDeck,
  stageTitles,
  swapFront,
  syncDeck,
} from './stage';

const RECT = { left: 0, top: 0, width: 1, height: 1 };

function win(
  pane: string,
  patch: Partial<VariantWindowInfo> = {}
): VariantWindowInfo {
  return {
    pane,
    viewId: pane,
    title: pane.toUpperCase(),
    href: `/${pane}`,
    rect: RECT,
    state: 'normal',
    snap: 'none',
    active: false,
    z: 0,
    ...patch,
  };
}

const FOLLOW = { follow: true, frontWasShown: false };
const HOLD = { follow: false, frontWasShown: false };

const deck = (front: string[], ...strip: string[][]): Deck => ({
  front,
  strip,
});

describe('syncDeck', () => {
  it('takes the active window of the first report as the front', () => {
    const next = syncDeck(
      EMPTY_DECK,
      [
        win('a', { z: 0 }),
        win('b', { z: 1, active: true }),
        win('c', { z: 2, state: 'min' }),
      ],
      FOLLOW
    );
    expect(next.front).toEqual(['b']);
    expect(next.strip.flat().sort()).toEqual(['a', 'c']);
  });

  it('puts a new window on the stage and the old front on top of the strip', () => {
    const next = syncDeck(
      deck(['a'], ['b']),
      [win('a'), win('b'), win('c', { z: 3 })],
      HOLD
    );
    expect(next.front).toEqual(['c']);
    expect(next.strip).toEqual([['a'], ['b']]);
  });

  it('drops closed panes and promotes the top card when the front closes', () => {
    const next = syncDeck(
      deck(['a'], ['b'], ['c']),
      [win('b'), win('c')],
      HOLD
    );
    expect(next.front).toEqual(['b']);
    expect(next.strip).toEqual([['c']]);
    expect(syncDeck(next, [], HOLD).front).toEqual([]);
  });

  it('follows the window the frame made active when asked to', () => {
    const windows = [win('a'), win('b', { active: true })];
    expect(syncDeck(deck(['a'], ['b']), windows, HOLD).front).toEqual(['a']);
    const followed = syncDeck(deck(['a'], ['b']), windows, FOLLOW);
    expect(followed.front).toEqual(['b']);
    expect(followed.strip).toEqual([['a']]);
  });

  it('steps a front that was minimized from outside aside', () => {
    const windows = [win('a', { state: 'min' }), win('b', { state: 'min' })];
    const next = syncDeck(deck(['a'], ['b']), windows, {
      follow: false,
      frontWasShown: true,
    });
    expect(next.front).toEqual(['b']);
    expect(next.strip).toEqual([['a']]);
  });

  it('lets Escape go back to the window a new one took the stage from', () => {
    const next = syncDeck(
      deck(['a'], ['b']),
      [win('a', { z: 1 }), win('b', { z: 0 }), win('c', { z: 5 })],
      { follow: false, frontWasShown: true }
    );
    expect(next.front).toEqual(['c']);
    expect(next.prev).toBe('a');
    expect(goBack(next).front).toEqual(['a']);
  });

  it('returns the same deck when nothing changed', () => {
    const before = deck(['a'], ['b']);
    expect(syncDeck(before, [win('a'), win('b')], FOLLOW)).toBe(before);
  });
});

describe('cards: swap, pair, split, rotate, back', () => {
  it('swaps the front with a card, in the card’s place', () => {
    const next = swapFront(deck(['a'], ['b'], ['c']), 'c');
    expect(next).toEqual({ front: ['c'], strip: [['b'], ['a']], prev: 'a' });
    expect(swapFront(next, 'nope')).toBe(next);
  });

  it('pairs a waiting window beside the front, the front on the left', () => {
    const next = pairFront(deck(['a'], ['b'], ['c']), 'c');
    expect(next.front).toEqual(['a', 'c']);
    expect(next.strip).toEqual([['b']]);
  });

  it('swaps the right half of a pair for the pressed card', () => {
    const next = pairFront(deck(['a', 'b'], ['c']), 'c');
    expect(next.front).toEqual(['a', 'c']);
    expect(next.strip).toEqual([['b']]);
  });

  it('swaps a waiting pair whole instead of pairing it', () => {
    const next = pairFront(deck(['a'], ['b', 'c']), groupKey(['b', 'c']));
    expect(next.front).toEqual(['b', 'c']);
    expect(next.strip).toEqual([['a']]);
  });

  it('separates a pair on the stage and a pair card in the strip', () => {
    const split = splitFront(deck(['a', 'b'], ['c']));
    expect(split.front).toEqual(['a']);
    expect(split.strip).toEqual([['b'], ['c']]);
    expect(splitFront(split)).toBe(split);
    const card = splitCard(deck(['a'], ['b', 'c'], ['d']), 'b~c');
    expect(card.strip).toEqual([['b'], ['c'], ['d']]);
    expect(splitCard(card, 'b~c')).toBe(card);
  });

  it('rotates forward and back through the strip', () => {
    const start = deck(['a'], ['b'], ['c']);
    expect(rotate(start, false)).toMatchObject({
      front: ['b'],
      strip: [['c'], ['a']],
    });
    expect(rotate(start, true)).toMatchObject({
      front: ['c'],
      strip: [['a'], ['b']],
    });
    expect(rotate(deck(['a']), false).front).toEqual(['a']);
  });

  it('goes back to the window that was on the stage before', () => {
    const swapped = swapFront(deck(['a'], ['b']), 'b');
    expect(goBack(swapped).front).toEqual(['a']);
    expect(goBack(deck(['a'], ['b'])).front).toEqual(['a']);
  });

  it('shows only the left window of a pair where there is no room', () => {
    expect(frontPanes(deck(['a', 'b']), true)).toEqual(['a', 'b']);
    expect(frontPanes(deck(['a', 'b']), false)).toEqual(['a']);
  });

  it('compares decks by content', () => {
    expect(sameDeck(deck(['a'], ['b']), deck(['a'], ['b']))).toBe(true);
    expect(sameDeck(deck(['a'], ['b']), deck(['b'], ['a']))).toBe(false);
  });
});

describe('planStage', () => {
  const options = {
    canPair: true,
    from: () => undefined,
    overview: false,
    desktop: false,
  };

  it('maximizes a lone front and minimizes every other shown window', () => {
    const ops = planStage(
      deck(['a'], ['b']),
      [win('a'), win('b'), win('c', { state: 'min' })],
      options
    );
    expect(ops).toEqual([
      { op: 'minimize', pane: 'b', from: undefined },
      { op: 'snap', pane: 'a', zone: 'max' },
    ]);
  });

  it('is empty once the frame shows the deck', () => {
    expect(
      planStage(
        deck(['a'], ['b']),
        [win('a', { state: 'max' }), win('b', { state: 'min' })],
        options
      )
    ).toEqual([]);
  });

  it('brings a minimized front back as it was, then places it', () => {
    const ops = planStage(deck(['a']), [win('a', { state: 'min' })], {
      ...options,
      from: () => RECT,
    });
    expect(ops).toEqual([
      { op: 'focus', pane: 'a', from: RECT },
      { op: 'snap', pane: 'a', zone: 'max' },
    ]);
  });

  it('puts a pair in halves, and one window where a pair does not fit', () => {
    const windows = [win('a'), win('b')];
    expect(planStage(deck(['a', 'b']), windows, options)).toEqual([
      { op: 'snap', pane: 'a', zone: 'left' },
      { op: 'snap', pane: 'b', zone: 'right' },
    ]);
    const narrow = planStage(deck(['a', 'b']), windows, {
      ...options,
      canPair: false,
    });
    expect(narrow).toContainEqual({ op: 'snap', pane: 'a', zone: 'max' });
    expect(narrow).toContainEqual({
      op: 'minimize',
      pane: 'b',
      from: undefined,
    });
  });

  it('ends the overview and the show-desktop first', () => {
    const ops = planStage(deck(['a']), [win('a', { state: 'max' })], {
      ...options,
      overview: true,
      desktop: true,
    });
    expect(ops).toEqual([
      { op: 'overview', on: false },
      { op: 'desktop', on: false },
    ]);
  });

  it('ends the stage by restoring maximized and snapped windows only', () => {
    expect(
      endStageOps([
        win('a', { state: 'max' }),
        win('b', { snap: 'left' }),
        win('c'),
        win('d', { state: 'min', snap: 'right' }),
      ])
    ).toEqual([
      { op: 'restore', pane: 'a' },
      { op: 'restore', pane: 'b' },
    ]);
  });
});

describe('keys on the stage', () => {
  it('cycles and minimizes by rotating', () => {
    const start = deck(['a'], ['b'], ['c']);
    expect(
      stageKeyDeck({ key: 'cycle', back: false }, start, true)?.front
    ).toEqual(['b']);
    expect(
      stageKeyDeck({ key: 'cycle', back: true }, start, true)?.front
    ).toEqual(['c']);
    expect(stageKeyDeck({ key: 'minimize' }, start, true)?.front).toEqual([
      'b',
    ]);
  });

  it('pairs with Alt+Right where there is room and separates with Alt+Left', () => {
    const start = deck(['a'], ['b']);
    expect(
      stageKeyDeck({ key: 'snap', dir: 'right' }, start, true)?.front
    ).toEqual(['a', 'b']);
    expect(stageKeyDeck({ key: 'snap', dir: 'right' }, start, false)).toBe(
      start
    );
    expect(
      stageKeyDeck({ key: 'snap', dir: 'left' }, deck(['a', 'b']), true)?.front
    ).toEqual(['a']);
  });

  it('leaves the other keys to the shell', () => {
    expect(stageKeyDeck({ key: 'close' }, deck(['a']), true)).toBeUndefined();
    const single = deck(['a']);
    expect(stageKeyDeck({ key: 'snap', dir: 'up' }, single, true)).toBe(single);
  });
});

describe('what the page shows of a deck', () => {
  const windows = [
    win('a', { title: 'Alpha', href: '/mail' }),
    win('b', { title: 'Beta', native: 'x-view', viewId: undefined }),
    win('c', { title: 'Gamma' }),
  ];

  it('makes cards of the strip, a pair as one', () => {
    const cards = cardsOf(deck(['a'], ['b', 'c']), windows);
    expect(cards).toHaveLength(1);
    expect(cards[0]?.key).toBe('b~c');
    expect(cards[0]?.members.map((member) => member.title)).toEqual([
      'Beta',
      'Gamma',
    ]);
    expect(cards[0]?.members[0]?.id).toBe('x-view');
  });

  it('lists the titles of the stage left to right', () => {
    expect(stageTitles(deck(['a', 'c']), windows)).toEqual(['Alpha', 'Gamma']);
  });

  it('finds the pane a press on a module brings forward', () => {
    const wins = [
      win('a', { viewId: 'mail', z: 1 }),
      win('b', { viewId: 'mail', z: 2 }),
      win('c', { viewId: 'tasks', z: 0 }),
    ];
    expect(paneForModule(deck(['c'], ['a'], ['b']), wins, 'mail')).toBe('b');
    expect(paneForModule(deck(['a'], ['b']), wins, 'mail')).toBe('a');
    expect(paneForModule(deck(['a']), wins, 'home')).toBeUndefined();
  });
});

describe('window title bar names', () => {
  afterEach(() => setInterfaceLanguage('en'));

  it('names a root window in the interface language, and leaves other titles', async () => {
    setInterfaceLanguage('de');
    await interfaceLanguageReady(5000);
    expect(localWindowTitle('Tasks')).toBe('Aufgaben');
    expect(localWindowTitle('Home')).toBe('Start');
    expect(localWindowTitle('Email')).toBe('E-Mail');
    expect(localWindowTitle('Channels')).toBe('Chat');
    expect(localWindowTitle('Quarterly plan')).toBe('Quarterly plan');
    setInterfaceLanguage('en');
    expect(localWindowTitle('Tasks')).toBe('Tasks');
    expect(localWindowTitle('Channels')).toBe('Chat');
  });
});

describe('saved deck', () => {
  it('reads only safe ids, in groups of one or two, up to the window cap', () => {
    expect(readSavedDeck(null)).toEqual({ front: [], strip: [] });
    expect(readSavedDeck({ front: [], strip: [['mail']] })).toEqual({
      front: [],
      strip: [],
    });
    const saved = readSavedDeck({
      front: ['mail', 'tasks', 'home'],
      strip: [['<x>', 'chat'], 'nope', ['a', 'b', 'c']],
    });
    expect(saved.front).toEqual(['mail', 'tasks']);
    expect(saved.strip).toEqual([['chat'], ['a', 'b']]);
    const many = readSavedDeck({
      front: ['a'],
      strip: Array.from({ length: 20 }, (_, index) => [`m${index}`]),
    });
    expect(savedIds(many).length).toBeLessThanOrEqual(8);
  });

  it('saves modules, not pane ids, and puts them back over new panes', () => {
    const wins = [
      win('p1', { viewId: 'mail' }),
      win('p2', { viewId: 'tasks' }),
      win('p3', { viewId: 'home' }),
    ];
    const saved = savedDeck(deck(['p1', 'p2'], ['p3']), wins);
    expect(saved).toEqual({ front: ['mail', 'tasks'], strip: [['home']] });
    expect(savedIds(saved)).toEqual(['mail', 'tasks', 'home']);
    expect(deckFromSaved(saved, ['x', 'y', 'z'])).toEqual({
      front: ['x', 'y'],
      strip: [['z']],
    });
    expect(deckFromSaved(saved, ['x', 'y'])).toBeUndefined();
    expect(deckFromSaved({ front: [], strip: [] }, [])).toBeUndefined();
  });
});
