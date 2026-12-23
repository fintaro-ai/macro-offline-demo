// What an act's picture is made of: sheets, lines, chips and icons that come
// in one after the other while the card is on. A show puts them together in
// a few lines (`../../scripts/kira-tag-pictures.tsx`). Every piece rests
// where it ends, so a viewer who asked for less motion sees the picture whole.
import CheckIcon from '@icon/system/regular/check.svg';
import { cn } from '@ui';
import type { Component, JSX, ParentProps } from 'solid-js';
import './pictures.css';

type Icon = Component<{ class?: string }>;

/** How a piece comes in: from below, popping up, from a side, or drawn. */
type Entrance = 'rise' | 'pop' | 'left' | 'right' | 'draw';

type PieceProps = ParentProps<{
  /** Its turn: pieces come in one step after the other. */
  at: number;
  class?: string;
  style?: JSX.CSSProperties;
}>;

/** Any part of a picture, with its turn. */
export function Piece(props: PieceProps & { enter?: Entrance }) {
  return (
    <div
      class={cn('demo-pic-piece', props.class)}
      data-enter={props.enter ?? 'rise'}
      style={{ '--at': props.at, ...props.style }}
    >
      {props.children}
    </div>
  );
}

/** The whole picture; its height is the card's. */
export function Picture(props: ParentProps<{ class?: string }>) {
  return (
    <div class={cn('demo-pic', props.class)} aria-hidden="true">
      {props.children}
    </div>
  );
}

/** A sheet of paper: a mail, a document, a task. */
export function Sheet(props: PieceProps & { enter?: Entrance }) {
  return (
    <Piece
      at={props.at}
      enter={props.enter}
      class={cn('demo-pic-sheet', props.class)}
      style={props.style}
    >
      {props.children}
    </Piece>
  );
}

/** A sheet's first line: what it is, and from whom. */
export function SheetHead(props: { icon: Icon; children: JSX.Element }) {
  return (
    <div class="demo-pic-head">
      <props.icon class="demo-pic-head-icon" />
      <span class="truncate">{props.children}</span>
    </div>
  );
}

/** Written lines nobody has to read: `width` is a share of the sheet. */
export function Scribble(props: { width: number }) {
  return (
    <span
      class="demo-pic-scribble"
      style={{ width: `${Math.round(props.width * 100)}%` }}
    />
  );
}

/** A round mark that is ticked when its turn comes. */
export function Tick(props: { at: number }) {
  return (
    <span class="demo-pic-tick" style={{ '--at': props.at }}>
      <CheckIcon class="size-[0.95em] shrink-0" />
    </span>
  );
}

/** A word on a coloured ground. */
export function Tag(props: PieceProps & { tone?: 'light' | 'done' | 'quiet' }) {
  return (
    <Piece
      at={props.at}
      enter="pop"
      class={cn('demo-pic-tag', props.class)}
      style={props.style}
    >
      <span class="demo-pic-tag-ground" data-tone={props.tone ?? 'light'}>
        {props.children}
      </span>
    </Piece>
  );
}

/** An icon on a tile. */
export function Tile(props: {
  at: number;
  icon: Icon;
  tone?: 'plain' | 'light' | 'done';
  label?: JSX.Element;
  class?: string;
}) {
  return (
    <Piece at={props.at} enter="pop" class={cn('demo-pic-stop', props.class)}>
      <span class="demo-pic-tile" data-tone={props.tone ?? 'plain'}>
        <props.icon class="size-[1.5em] shrink-0" />
      </span>
      {props.label}
    </Piece>
  );
}

/** The way from one piece to the next. */
export function Way(props: { at: number; class?: string }) {
  return (
    <Piece at={props.at} enter="draw" class={cn('demo-pic-way', props.class)}>
      <span />
    </Piece>
  );
}
