/**
 * Kulisse's stage, as pure rules over the panes of the one floating frame.
 *
 * The page keeps a **deck**: the group on the stage (one pane, or two side
 * by side as a pair) and the strip, the groups waiting at the side, in a
 * stable order (a swap puts the old front where the card was). The frame
 * keeps the windows. Two directions join them:
 *
 * - `syncDeck`: the frame's report to the deck. Closed panes drop out, a new
 *   pane takes the stage (the old front goes to the top of the strip), the
 *   window the frame made active takes the stage (`follow`), and a front that
 *   was minimized from outside (a title bar button, Alt+M) steps aside.
 * - `planStage`: the deck to window ops. The front fills the stage (a lone
 *   pane maximized, a pair as halves), every other window is minimized. Every
 *   op is safe to send twice (`focus`, `snap`, `minimize`), so a stale report
 *   costs a message, never a flicker.
 *
 * Panes are Macro's pane ids as `VARIANT_WINDOWS` reports them; they change
 * with every load, so what is saved is the modules (`SavedDeck`).
 */
import { inEnglish } from '@app/lib/i18n';
import { SIDEBAR_NEXT_NAV_ITEMS } from '@components/app/sidebar-next/nav-items';
import type {
  VariantRect,
  VariantWindowInfo,
  VariantWindowKey,
  VariantWindowOp,
} from '../frame-messages';
import { WINDOW_SOFT_CAP } from '../kit/desk-layout';
import type { SnapZone } from '../kit/float/geometry';
import { navItemOf } from '../kit/launcher';

/** One card or the stage: one pane, or two side by side (left, right). */
export type Group = readonly string[];

export type Deck = {
  /** The group on the stage; empty only while there is no window. */
  front: Group;
  /** The groups waiting at the side, top to bottom. */
  strip: readonly Group[];
  /** A pane of the group that was on the stage before (Escape goes back). */
  prev?: string;
};

export const EMPTY_DECK: Deck = { front: [], strip: [] };

/** The most panes a pair holds. */
export const PAIR_SIZE = 2;

/** A stable key for a group of panes. */
export function groupKey(group: Group): string {
  return group.join('~');
}

const sameGroup = (a: Group, b: Group) =>
  a.length === b.length && a.every((pane, index) => pane === b[index]);

/** Whether two decks are the same, so a signal need not change. */
export function sameDeck(a: Deck, b: Deck): boolean {
  return (
    a.prev === b.prev &&
    sameGroup(a.front, b.front) &&
    a.strip.length === b.strip.length &&
    a.strip.every((group, index) => {
      const other = b.strip[index];
      return other !== undefined && sameGroup(group, other);
    })
  );
}

/** Every pane of the deck, front first. */
export function deckPanes(deck: Deck): string[] {
  return [...deck.front, ...deck.strip.flat()];
}

/** The strip group that holds `pane`, as its index. */
function stripIndexOf(deck: Deck, pane: string): number {
  return deck.strip.findIndex((group) => group.includes(pane));
}

/** The first pane of the group in front, which a swap remembers. */
function primaryOf(group: Group): string | undefined {
  return group[0];
}

export type SyncOptions = {
  /** Take the window the frame made active as the front. */
  follow: boolean;
  /** A window of the front group showed at the last report. */
  frontWasShown: boolean;
};

/** Whether any window of `group` is shown (not minimized). */
export function groupShown(
  group: Group,
  windows: readonly VariantWindowInfo[]
): boolean {
  return windows.some((win) => group.includes(win.pane) && win.state !== 'min');
}

/**
 * The deck as the frame's windows leave it. A deck never shrinks to nothing
 * while a window exists, and never holds a pane the frame does not.
 */
export function syncDeck(
  deck: Deck,
  windows: readonly VariantWindowInfo[],
  options: SyncOptions
): Deck {
  const present = new Map(windows.map((win) => [win.pane, win]));
  const alive = (group: Group) => group.filter((pane) => present.has(pane));
  let front = alive(deck.front);
  let strip = deck.strip.map(alive).filter((group) => group.length > 0);

  const known = new Set([...front, ...strip.flat()]);
  const fresh = windows
    .filter((win) => !known.has(win.pane))
    .sort((a, b) => b.z - a.z);
  const [newest, ...others] = fresh;
  let before = deck.prev;
  if (newest) {
    if (front.length === 0 && strip.length === 0) {
      // The first report: the active window, else the topmost one shown.
      const lead =
        fresh.find((win) => win.active && win.state !== 'min') ??
        fresh.find((win) => win.state !== 'min') ??
        newest;
      front = [lead.pane];
      strip = fresh.filter((win) => win !== lead).map((win) => [win.pane]);
    } else {
      // A new window takes the stage; the old front waits on top.
      const aside = front.length > 0 ? [front] : [];
      // Escape goes back to the window the new one took the stage from.
      if (front.length > 0) before = primaryOf(front);
      strip = [...aside, ...others.map((win) => [win.pane]), ...strip];
      front = [newest.pane];
    }
  }
  const [promoted, ...rest] = strip;
  if (front.length === 0 && promoted) {
    front = promoted;
    strip = rest;
  }

  const prev =
    before !== undefined && strip.some((group) => group.includes(before ?? ''))
      ? before
      : undefined;
  let next: Deck = { front, strip, prev };

  if (options.follow) {
    const active = windows.find((win) => win.active && win.state !== 'min');
    const at = active ? stripIndexOf(next, active.pane) : -1;
    const group = next.strip[at];
    if (group) next = swapFront(next, groupKey(group));
  }
  if (
    options.frontWasShown &&
    next.strip.length > 0 &&
    next.front.length > 0 &&
    !groupShown(next.front, windows)
  )
    next = rotate(next, false);

  return sameDeck(deck, next) ? deck : next;
}

/** The strip group `key` comes to the stage and the old front takes its place. */
export function swapFront(deck: Deck, key: string): Deck {
  const at = deck.strip.findIndex((group) => groupKey(group) === key);
  const group = deck.strip[at];
  if (!group) return deck;
  const strip = deck.strip.map((each, index) =>
    index === at && deck.front.length > 0 ? deck.front : each
  );
  const kept =
    deck.front.length > 0 ? strip : deck.strip.filter((_, i) => i !== at);
  return { front: group, strip: kept, prev: primaryOf(deck.front) };
}

/**
 * The single pane waiting as `key` joins the stage beside the front pane
 * (the front on the left). A front that is a pair swaps its right pane for
 * it; a waiting pair swaps whole.
 */
export function pairFront(deck: Deck, key: string): Deck {
  const at = deck.strip.findIndex((group) => groupKey(group) === key);
  const group = deck.strip[at];
  const left = deck.front[0];
  if (!group || left === undefined) return deck;
  const pane = group[0];
  if (group.length !== 1 || pane === undefined) return swapFront(deck, key);
  const right = deck.front[1];
  if (right === undefined)
    return {
      front: [left, pane],
      strip: deck.strip.filter((_, index) => index !== at),
      prev: deck.prev,
    };
  return {
    front: [left, pane],
    strip: deck.strip.map((each, index) => (index === at ? [right] : each)),
    prev: deck.prev,
  };
}

/** A pair on the stage separates: the left pane stays, the right waits on top. */
export function splitFront(deck: Deck): Deck {
  const [left, right] = deck.front;
  if (left === undefined || right === undefined) return deck;
  return { front: [left], strip: [[right], ...deck.strip], prev: deck.prev };
}

/** A waiting pair `key` becomes two cards, in place. */
export function splitCard(deck: Deck, key: string): Deck {
  const strip = deck.strip.flatMap((group) =>
    groupKey(group) === key && group.length === PAIR_SIZE
      ? group.map((pane) => [pane])
      : [group]
  );
  return strip.length === deck.strip.length ? deck : { ...deck, strip };
}

/**
 * The next group comes to the stage and the front goes to the end of the
 * strip; backwards, the last one comes and the front goes to the top.
 */
export function rotate(deck: Deck, back: boolean): Deck {
  if (deck.strip.length === 0 || deck.front.length === 0) return deck;
  const prev = primaryOf(deck.front);
  if (back) {
    const last = deck.strip.at(-1);
    if (!last) return deck;
    return {
      front: last,
      strip: [deck.front, ...deck.strip.slice(0, -1)],
      prev,
    };
  }
  const [first, ...rest] = deck.strip;
  if (!first) return deck;
  return { front: first, strip: [...rest, deck.front], prev };
}

/** Back to the group that was on the stage before, if it still waits. */
export function goBack(deck: Deck): Deck {
  const at = deck.prev === undefined ? -1 : stripIndexOf(deck, deck.prev);
  const group = deck.strip[at];
  return group ? swapFront(deck, groupKey(group)) : deck;
}

/** The panes the stage shows: a pair needs room, else only its left pane. */
export function frontPanes(deck: Deck, canPair: boolean): string[] {
  const [left] = deck.front;
  if (left !== undefined && deck.front.length === PAIR_SIZE && !canPair)
    return [left];
  return [...deck.front];
}

/** Whether a window of module `id` (or a kit view) is the one `win` shows. */
function moduleOf(win: VariantWindowInfo): string | undefined {
  return win.native ?? win.viewId;
}

/**
 * The pane a press on module `id` brings forward: its window on the stage
 * (the active one first), else its most recently used waiting window.
 */
export function paneForModule(
  deck: Deck,
  windows: readonly VariantWindowInfo[],
  id: string
): string | undefined {
  const mine = windows.filter((win) => moduleOf(win) === id);
  const onStage = mine.filter((win) => deck.front.includes(win.pane));
  const pick = onStage.find((win) => win.active) ?? onStage[0];
  if (pick) return pick.pane;
  return [...mine].sort((a, b) => b.z - a.z)[0]?.pane;
}

export type StagePlanOptions = {
  /** Whether the page is wide enough for two windows side by side. */
  canPair: boolean;
  /** Where a window flies from or to: its card's box in the frame's pixels. */
  from: (pane: string) => VariantRect | undefined;
  /** The report's overview and show-desktop flags, which the stage ends. */
  overview: boolean;
  desktop: boolean;
};

/** The zone a stage pane fills: the whole stage, or its half of a pair. */
function stageZone(count: number, index: number): SnapZone {
  if (count < PAIR_SIZE) return 'max';
  return index === 0 ? 'left' : 'right';
}

/** Whether `win` already fills `zone`. */
function fills(win: VariantWindowInfo, zone: SnapZone): boolean {
  if (zone === 'max') return win.state === 'max';
  return win.state === 'normal' && win.snap === zone;
}

/** The ops that make the frame's windows show the deck. */
export function planStage(
  deck: Deck,
  windows: readonly VariantWindowInfo[],
  options: StagePlanOptions
): VariantWindowOp[] {
  const ops: VariantWindowOp[] = [];
  if (options.overview) ops.push({ op: 'overview', on: false });
  if (options.desktop) ops.push({ op: 'desktop', on: false });

  const stage = frontPanes(deck, options.canPair);
  const byPane = new Map(windows.map((win) => [win.pane, win]));
  for (const win of windows) {
    if (stage.includes(win.pane) || win.state === 'min') continue;
    ops.push({ op: 'minimize', pane: win.pane, from: options.from(win.pane) });
  }
  stage.forEach((pane, index) => {
    const win = byPane.get(pane);
    if (!win) return;
    const zone = stageZone(stage.length, index);
    if (win.state === 'min') {
      // It comes back as it was, then takes its place on the stage.
      ops.push({ op: 'focus', pane, from: options.from(pane) });
      ops.push({ op: 'snap', pane, zone });
    } else if (!fills(win, zone)) {
      ops.push({ op: 'snap', pane, zone });
    }
  });
  return ops;
}

/** The ops that let the stage's windows float again: their free boxes back. */
export function endStageOps(
  windows: readonly VariantWindowInfo[]
): VariantWindowOp[] {
  return windows
    .filter(
      (win) =>
        win.state !== 'min' && (win.state === 'max' || win.snap !== 'none')
    )
    .map((win): VariantWindowOp => ({ op: 'restore', pane: win.pane }));
}

/**
 * What a window key does to the deck on the stage, or undefined when it is
 * not the stage's: cycling and minimizing rotate, Alt+→ shows the next
 * waiting window beside the front, Alt+← separates the pair.
 */
export function stageKeyDeck(
  key: VariantWindowKey,
  deck: Deck,
  canPair: boolean
): Deck | undefined {
  if (key.key === 'cycle') return rotate(deck, key.back);
  if (key.key === 'minimize') return rotate(deck, false);
  if (key.key !== 'snap') return undefined;
  if (key.dir === 'left') return splitFront(deck);
  if (key.dir !== 'right' || !canPair) return deck;
  const next = deck.strip[0];
  if (!next || deck.front.length === 0) return deck;
  return pairFront(deck, groupKey(next));
}

/**
 * What a window is called on a card or in the top line: Macro's own name for
 * its module (in the interface language), else the window's own title. A
 * window's title can come from Macro's English split names.
 */
export function windowName(id: string | undefined, title: string): string {
  return (id ? navItemOf(id)?.label : undefined) ?? title;
}

/**
 * Macro names a few split roots in English whatever the language; one is not
 * the English name of its module ("Channels" is the Chat module's).
 */
const ROOT_TITLE_MODULE: Readonly<Record<string, string>> = {
  Channels: 'channels',
};

/**
 * A window's title for the title bar: a root window's English name becomes
 * Macro's name for its module in the interface language; any other title (a
 * document, a thread) stays as it is. Read where it renders, so it follows
 * the language.
 */
export function localWindowTitle(title: string): string {
  const id = Object.hasOwn(ROOT_TITLE_MODULE, title)
    ? ROOT_TITLE_MODULE[title]
    : undefined;
  const item = SIDEBAR_NEXT_NAV_ITEMS.find(
    (each) => each.id === id || inEnglish(() => each.label) === title
  );
  return item?.label ?? title;
}

/** A window's place on a card. */
export type CardMember = {
  pane: string;
  /** Its module (a Macro view id), when it has one. */
  id?: string;
  title: string;
  /** Its route, as a small hint. */
  href: string;
};

export type Card = { key: string; members: CardMember[] };

/** The strip as cards: each waiting group with what its windows show. */
export function cardsOf(
  deck: Deck,
  windows: readonly VariantWindowInfo[]
): Card[] {
  const byPane = new Map(windows.map((win) => [win.pane, win]));
  return deck.strip.flatMap((group) => {
    const members = group.flatMap((pane): CardMember[] => {
      const win = byPane.get(pane);
      if (!win) return [];
      return [{ pane, id: moduleOf(win), title: win.title, href: win.href }];
    });
    return members.length > 0 ? [{ key: groupKey(group), members }] : [];
  });
}

/** The stage's windows' titles, left to right, for the top line. */
export function stageTitles(
  deck: Deck,
  windows: readonly VariantWindowInfo[]
): string[] {
  const byPane = new Map(windows.map((win) => [win.pane, win]));
  return deck.front.flatMap((pane) => {
    const win = byPane.get(pane);
    return win ? [windowName(moduleOf(win), win.title)] : [];
  });
}

/** What the page saves of a deck: modules, never pane ids. */
export type SavedDeck = { front: string[]; strip: string[][] };

export const EMPTY_SAVED_DECK: SavedDeck = { front: [], strip: [] };

/** An entry id as a saved link could carry it; the one source of the kit. */
export const ENTRY_ID = /^[a-z][a-z0-9-]{0,47}$/;

function readIds(value: unknown, limit: number): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((id): id is string => typeof id === 'string' && ENTRY_ID.test(id))
    .slice(0, limit);
}

/** A stored deck made safe: ids checked, groups of one or two, capped. */
export function readSavedDeck(value: unknown): SavedDeck {
  if (typeof value !== 'object' || value === null) return EMPTY_SAVED_DECK;
  const raw = value as Partial<Record<keyof SavedDeck, unknown>>;
  const front = readIds(raw.front, PAIR_SIZE);
  if (front.length === 0) return EMPTY_SAVED_DECK;
  let room = WINDOW_SOFT_CAP - front.length;
  const strip: string[][] = [];
  for (const group of Array.isArray(raw.strip) ? raw.strip : []) {
    const ids = readIds(group, Math.min(PAIR_SIZE, room));
    if (ids.length === 0) continue;
    strip.push(ids);
    room -= ids.length;
    if (room <= 0) break;
  }
  return { front, strip };
}

/** The deck in modules, for saving; panes without a module are left out. */
export function savedDeck(
  deck: Deck,
  windows: readonly VariantWindowInfo[]
): SavedDeck {
  const idOf = new Map(
    windows.flatMap((win): [string, string][] => {
      const id = moduleOf(win);
      return id ? [[win.pane, id]] : [];
    })
  );
  const ids = (group: Group) =>
    group.flatMap((pane) => {
      const id = idOf.get(pane);
      return id ? [id] : [];
    });
  return readSavedDeck({
    front: ids(deck.front),
    strip: deck.strip.map(ids),
  });
}

/** Every module of a saved deck in pane order: front first, then the strip. */
export function savedIds(saved: SavedDeck): string[] {
  return [...saved.front, ...saved.strip.flat()];
}

/**
 * The saved deck put over the panes a frame started with (in the order the
 * start route named them), or undefined when the count does not match.
 */
export function deckFromSaved(
  saved: SavedDeck,
  panes: readonly string[]
): Deck | undefined {
  if (saved.front.length === 0 || savedIds(saved).length !== panes.length)
    return undefined;
  let at = 0;
  const take = (count: number) => {
    const group = panes.slice(at, at + count);
    at += count;
    return group;
  };
  const front = take(saved.front.length);
  const strip = saved.strip.map((group) => take(group.length));
  return { front, strip };
}
