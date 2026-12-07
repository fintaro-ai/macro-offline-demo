/**
 * Where every window goes, as a pure function of the workspace size and the
 * space's arrangement: the stage (one window in focus, the rest as tilted
 * thumbnails on the left), duo (two side by side), free (where they were
 * put), maximized, the overview grid, and the desktop (all put away). The
 * shell animates between the targets with CSS transitions.
 */
import type { WtFraction, WtSnap, WtSpace, WtWindowState } from './state';

export type Rect = { x: number; y: number; w: number; h: number };

export type TargetType = 'active' | 'free' | 'stage' | 'overview' | 'hidden';

export type Target = Rect & {
  scale: number;
  ry: number;
  rz: number;
  opacity: number;
  type: TargetType;
  z: number;
};

export type CaptionTarget = {
  x: number;
  y: number;
  w: number;
  overview: boolean;
};

export type LayoutEnv = {
  /** The workspace's size. */
  W: number;
  H: number;
  /** The browser window's width, for the side columns. */
  viewportWidth: number;
  /** Phone layout (≤ 700px). */
  compact: boolean;
};

export type LayoutInput = {
  env: LayoutEnv;
  space: WtSpace;
  overview: boolean;
  gap: number;
  stageLabels: boolean;
  stagePage: number;
};

export type LayoutResult = {
  targets: Map<string, Target>;
  captions: Map<string, CaptionTarget>;
  /** Windows waiting on the stage, over all pages. */
  stageCount: number;
  pages: number;
  page: number;
};

export const COMPACT_MAX_WIDTH = 700;

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

/** Where the focused window sits. */
export function baseBox(env: LayoutEnv): Rect {
  const { W, H, viewportWidth: vw } = env;
  if (env.compact)
    return { x: 14, y: 112, w: W - 28, h: Math.max(170, H - 302) };
  const left = vw >= 1700 ? 253 : vw < 970 ? 183 : 209;
  const right = vw >= 1700 ? 330 : vw < 970 ? 39 : vw < 1200 ? 229 : 292;
  const aw = W - left - right;
  const w = Math.min(1080, aw);
  const h = Math.min(H - 235, w * 0.66 + 4);
  return {
    x: left + (aw - w) / 2,
    y: Math.max(108, (H - 194 - h) / 2 + 82),
    w: Math.max(300, w),
    h: Math.max(200, h),
  };
}

/** The area a maximized window fills: inside the cut-outs, clear of chrome. */
export function safeBox(env: LayoutEnv): Rect {
  const { W, H } = env;
  return env.compact
    ? { x: 12, y: 106, w: W - 24, h: H - 169 }
    : { x: 21, y: 80, w: W - 42, h: H - 173 };
}

/** Keeps a free window inside the workspace and at a usable size. */
export function constrain(env: LayoutEnv, g: Rect): Rect {
  const { W, H } = env;
  const minW = Math.min(env.compact ? 210 : 270, W - 20);
  const minH = Math.min(150, H - 25);
  const top = env.compact ? 66 : 61;
  const w = clamp(g.w, minW, W - 20);
  const h = clamp(g.h, minH, Math.max(minH, H - top - 9));
  return {
    x: clamp(g.x, 8, Math.max(8, W - w - 8)),
    y: clamp(g.y, top, Math.max(top, H - h - 9)),
    w,
    h,
  };
}

export function splitBox(zone: WtSnap, area: Rect, gap: number): Rect {
  const half = (area.w - gap) / 2;
  return zone === 'left'
    ? { x: area.x, y: area.y, w: half, h: area.h }
    : { x: area.x + half + gap, y: area.y, w: half, h: area.h };
}

export function fitBox(cell: Rect, ratio: number): Rect {
  const w = Math.min(cell.w, cell.h * ratio);
  const h = w / ratio;
  return { x: cell.x + (cell.w - w) / 2, y: cell.y + (cell.h - h) / 2, w, h };
}

export function toFraction(env: LayoutEnv, rect: Rect): WtFraction {
  return {
    x: rect.x / env.W,
    y: rect.y / env.H,
    w: rect.w / env.W,
    h: rect.h / env.H,
  };
}

/** Where a window was put in free mode, or the stage's box. */
export function windowBox(env: LayoutEnv, win: WtWindowState): Rect {
  const stored = win.geo[env.compact ? 'compact' : 'wide'];
  if (!stored) return baseBox(env);
  return constrain(env, {
    x: stored.x * env.W,
    y: stored.y * env.H,
    w: stored.w * env.W,
    h: stored.h * env.H,
  });
}

/** The snap zone a window dragged to this point would take, if any. */
export function snapZoneAt(env: LayoutEnv, x: number): WtSnap | null {
  if (env.compact) return null;
  if (x < 36) return 'left';
  if (x > env.W - 36) return 'right';
  return null;
}

/** Windows that are open and not minimized. */
export function shownWindows(space: WtSpace): WtWindowState[] {
  return space.windows.filter((win) => !win.closed && !win.minimized);
}

/** The ids duo shows: the active window and the next one shown. */
export function duoIds(space: WtSpace): string[] {
  const shown = shownWindows(space).map((win) => win.id);
  if (!shown.includes(space.active)) return shown.slice(0, 2);
  return [space.active, ...shown.filter((id) => id !== space.active)].slice(
    0,
    2
  );
}

/**
 * The windows shown in full, the active one first and then front to back.
 * The active window leads whatever its z: phone duo puts the second window
 * above it, and with one live frame allowed the active window must get it.
 */
export function frontIds(
  targets: ReadonlyMap<string, Target>,
  active: string
): string[] {
  return [...targets.entries()]
    .filter(([, target]) => target.type === 'active' || target.type === 'free')
    .sort(
      ([a, ta], [b, tb]) =>
        Number(b === active) - Number(a === active) || tb.z - ta.z
    )
    .map(([id]) => id);
}

function at(rect: Rect, type: TargetType, z: number): Target {
  return { ...rect, scale: 1, ry: 0, rz: 0, opacity: 1, type, z };
}

export function computeLayout(input: LayoutInput): LayoutResult {
  const { env, space, overview } = input;
  const { W, H, compact } = env;
  const targets = new Map<string, Target>();
  const captions = new Map<string, CaptionTarget>();
  const shown = shownWindows(space);
  const active = space.windows.find((win) => win.id === space.active);
  const activeShown = active && !active.closed && !active.minimized;
  let waiting: WtWindowState[] = [];

  for (const win of space.windows) {
    targets.set(win.id, {
      ...windowBox(env, win),
      x: W / 2 - 10,
      y: 7,
      scale: 0.024,
      ry: 0,
      rz: 0,
      opacity: 0,
      type: 'hidden',
      z: 1,
    });
  }

  if (overview) {
    const open = space.windows.filter((win) => !win.closed);
    const cols = compact ? 2 : Math.min(3, open.length || 1);
    const rows = Math.ceil(open.length / cols);
    const area = compact
      ? { x: 20, y: 174, w: W - 40, h: H - 227 }
      : { x: 65, y: 176, w: W - 130, h: H - 292 };
    const gx = compact ? 17 : 37;
    const gy = compact ? 30 : 42;
    const cw = (area.w - (cols - 1) * gx) / cols;
    const ch = Math.max(48, (area.h - (rows - 1) * gy) / Math.max(1, rows));
    open.forEach((win, i) => {
      const cell = {
        x: area.x + (i % cols) * (cw + gx),
        y: area.y + Math.floor(i / cols) * (ch + gy),
        w: cw,
        h: ch,
      };
      const g = fitBox(cell, 1.56);
      targets.set(win.id, at(g, 'overview', 10 + i));
      captions.set(win.id, {
        x: g.x,
        y: g.y + g.h + 6,
        w: g.w,
        overview: true,
      });
    });
    return { targets, captions, stageCount: 0, pages: 1, page: 0 };
  }

  if (space.desktop || shown.length === 0) {
    waiting = shown;
  } else if (space.view === 'max' && activeShown) {
    targets.set(space.active, at(safeBox(env), 'active', 40));
  } else if (space.mode === 'free') {
    const normal = baseBox(env);
    shown.forEach((win, i) => {
      let g: Rect;
      if (win.snap) g = splitBox(win.snap, safeBox(env), input.gap);
      else if (win.geo[compact ? 'compact' : 'wide']) g = windowBox(env, win);
      else if (compact)
        g = {
          ...normal,
          x: normal.x + (i % 3) * 7,
          y: normal.y + (i % 3) * 16,
          w: normal.w - (i % 3) * 14,
        };
      else {
        const cw = Math.min(850, W * 0.68);
        const ch = Math.min(H - 260, cw * 0.61);
        g = { x: 55 + (i % 6) * 36, y: 94 + (i % 6) * 32, w: cw, h: ch };
      }
      const isActive = win.id === space.active;
      targets.set(
        win.id,
        at(
          constrain(env, g),
          isActive ? 'active' : 'free',
          isActive ? 39 : 8 + i
        )
      );
    });
  } else if (space.mode === 'duo') {
    const ids = duoIds(space);
    if (ids.length < 2) {
      if (ids[0]) targets.set(ids[0], at(baseBox(env), 'active', 30));
    } else if (compact) {
      const gap = 12;
      const area = { ...baseBox(env), h: H - 282 };
      ids.forEach((id, i) => {
        const h = (area.h - gap) / 2;
        targets.set(
          id,
          at(
            { x: area.x, y: area.y + i * (h + gap), w: area.w, h },
            id === space.active ? 'active' : 'free',
            10 + i
          )
        );
      });
    } else {
      ids.forEach((id, i) => {
        const zone = i === 0 ? 'left' : 'right';
        targets.set(
          id,
          at(
            splitBox(zone, baseBox(env), input.gap),
            id === space.active ? 'active' : 'free',
            10 + i
          )
        );
      });
    }
    waiting = shown.filter((win) => !ids.includes(win.id));
  } else {
    if (activeShown && active) {
      const g = active.snap
        ? splitBox(active.snap, safeBox(env), input.gap)
        : windowBox(env, active);
      targets.set(active.id, at(g, 'active', 35));
    }
    waiting = shown.filter((win) => win.id !== space.active);
  }

  const pageSize = compact
    ? 3
    : Math.max(2, Math.min(5, Math.floor((H - 160) / 108)));
  const pages = Math.max(1, Math.ceil(waiting.length / pageSize));
  const page = clamp(input.stagePage, 0, pages - 1);
  const onPage = waiting.slice(page * pageSize, (page + 1) * pageSize);

  onPage.forEach((win, i) => {
    let original = windowBox(env, win);
    let x: number;
    let y: number;
    let tw: number;
    let th: number;
    let ry: number;
    if (compact) {
      original = { ...original, w: 600, h: 400 };
      const gap = 18;
      tw = (W - 48 - gap * 2) / 3;
      th = Math.min(62, tw / 1.5);
      x = 24 + i * (tw + gap);
      y = H - 140;
      ry = 0;
    } else {
      const row = Math.min(132, (H - 219) / Math.max(onPage.length, 1));
      th = Math.min(97, row - 29);
      tw = Math.min(170, th * 1.6);
      x = 25;
      y = 133 + i * row;
      ry = 17;
    }
    let scale = tw / original.w;
    if (original.h * scale > th) {
      scale = th / original.h;
      tw = original.w * scale;
    }
    targets.set(win.id, {
      ...original,
      x,
      y,
      scale,
      ry,
      rz: compact ? 0 : -0.8,
      opacity: 1,
      type: 'stage',
      z: 4 + i,
    });
    if (input.stageLabels) {
      captions.set(win.id, {
        x: compact ? x - 3 : x,
        y: compact ? y + original.h * scale + 6 : y - 25,
        w: compact ? tw + 6 : Math.max(110, tw),
        overview: false,
      });
    }
  });

  return { targets, captions, stageCount: waiting.length, pages, page };
}

/** The workspace's outline with the two soft cut-outs for dock and command bar. */
export function sceneClipPath(
  env: LayoutEnv,
  dockWidth: number,
  commandWidth: number
): string | undefined {
  if (env.compact) return undefined;
  const { W, H } = env;
  const nw = clamp(dockWidth + 29, 260, W - 40);
  const cx = W / 2;
  const nr = 25;
  const nd = 61;
  const r = 35;
  const a = cx - nw / 2;
  const b = cx + nw / 2;
  let path = `M ${r} 0 H ${a - nr} Q ${a} 0 ${a} ${nr} Q ${a} ${nd} ${a + nr} ${nd} H ${b - nr} Q ${b} ${nd} ${b} ${nr} Q ${b} 0 ${b + nr} 0 H ${W - r} Q ${W} 0 ${W} ${r} V ${H - r} Q ${W} ${H} ${W - r} ${H}`;
  const bn = Math.min(commandWidth || 440, W - 140);
  const l = cx - bn / 2;
  const rr = cx + bn / 2;
  const dep = 70;
  path += ` H ${rr + nr} Q ${rr} ${H} ${rr} ${H - nr} Q ${rr} ${H - dep} ${rr - nr} ${H - dep} H ${l + nr} Q ${l} ${H - dep} ${l} ${H - nr} Q ${l} ${H} ${l - nr} ${H}`;
  path += ` H ${r} Q 0 ${H} 0 ${H - r} V ${r} Q 0 0 ${r} 0 Z`;
  return `path("${path}")`;
}
