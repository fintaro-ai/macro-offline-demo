/**
 * The one module that talks to `public/demo-live/client.js` (`window.MacroLive`):
 * it mirrors the transport's status and events into a Solid store, owns the
 * live spans and clears everything when a session ends (README.md).
 *
 * Spans never record tokens, codes or note text: only route, network, role,
 * reason, code length and counts.
 */
import { t } from '@app/lib/i18n';
import { beginInteraction, type Interaction } from '@app/observability/flow';
import { fireAndForget } from '@core/util/fireAndForget';
import { ResultAsync } from 'neverthrow';
import { createRoot, untrack } from 'solid-js';
import { createStore, produce } from 'solid-js/store';
import { match } from 'ts-pattern';
import { whenAppShown } from './app-shown';
import { installHostGuard } from './host-guard';
import { notices } from './notices';
import {
  type LiveBoot,
  type LiveRequestScreen,
  publishLiveTogetherSession,
} from './request';

export type LiveReason =
  | 'peer-left'
  | 'lost'
  | 'self'
  | 'expired'
  | 'in-use'
  | 'invalid'
  | 'over'
  | 'unreachable'
  | 'not-private'
  | 'no-path'
  | 'no-webrtc'
  | 'interrupted'
  | 'bad-code'
  | 'not-reply'
  | 'not-invite'
  | 'stale-reply';

export type LiveStatus = {
  state: 'offline' | 'connecting' | 'waiting' | 'connected' | 'ended' | 'error';
  role: 'a' | 'b' | null;
  route: 'host' | 'direct' | null;
  network: 'wlan' | 'tailscale' | 'local' | 'direct' | null;
  invite: string | null;
  expiresAt: number | null;
  reason: LiveReason | null;
};

export type LiveEvent =
  | { type: 'note'; text: string }
  | { type: 'point'; x: number; y: number }
  | { type: 'clear' };

/** `window.MacroLive`, the frozen API of `client.js`. */
export type MacroLiveApi = {
  readonly boot: LiveBoot | null;
  mount(handlers: {
    status: (status: LiveStatus) => void;
    receive: (event: LiveEvent) => void;
  }): void;
  offer(): Promise<string>;
  answer(code?: string): Promise<string>;
  accept(code: string): Promise<void>;
  send(event: LiveEvent): boolean;
  close(): void;
  status(): LiveStatus;
};

/** S0 start, S1 invite, S3a scanned invite, S3b paste, S4 reply, S5 host invite. */
export type LiveScreen =
  | 'start'
  | 'invite'
  | 'scan'
  | 'paste'
  | 'reply'
  | 'host';

export type LiveNote = {
  id: number;
  from: 'me' | 'peer';
  text: string;
  at: number;
};

export const NOTE_LIMIT = 600;
/** The note's counter shows from this many characters on. */
export const NOTE_COUNTER_FROM = 500;
export const NOTES_KEPT = 20;
/** How long the rail button or island says "Getrennt" after a session. */
export const LINGER_MS = 6000;

const REASON_KEYS = {
  'peer-left': 'demoLiveTogether.reasonPeerLeft',
  lost: 'demoLiveTogether.reasonLost',
  self: 'demoLiveTogether.reasonSelf',
  expired: 'demoLiveTogether.reasonExpired',
  'in-use': 'demoLiveTogether.reasonInUse',
  invalid: 'demoLiveTogether.reasonInvalid',
  over: 'demoLiveTogether.reasonOver',
  unreachable: 'demoLiveTogether.reasonUnreachable',
  'not-private': 'demoLiveTogether.reasonNotPrivate',
  'no-path': 'demoLiveTogether.reasonNoPath',
  'no-webrtc': 'demoLiveTogether.reasonNoWebrtc',
  interrupted: 'demoLiveTogether.reasonInterrupted',
  'bad-code': 'demoLiveTogether.reasonBadCode',
  'not-reply': 'demoLiveTogether.reasonNotReply',
  'not-invite': 'demoLiveTogether.reasonNotInvite',
  'stale-reply': 'demoLiveTogether.reasonStaleReply',
} as const satisfies Record<LiveReason, string>;

export const LIVE_REASONS = Object.keys(REASON_KEYS) as LiveReason[];

/** The i18n key for a reason code (every code has exactly one). */
export function reasonKey(reason: LiveReason) {
  return REASON_KEYS[reason];
}

function isReason(value: unknown): value is LiveReason {
  return typeof value === 'string' && Object.hasOwn(REASON_KEYS, value);
}

/** A thrown transport error's code, or `bad-code` for anything else. */
export function reasonOf(error: unknown): LiveReason {
  const code = (error as { code?: unknown } | null)?.code;
  return isReason(code) ? code : 'bad-code';
}

/** Text that may be a code or a whole invite link (before it is parsed for real). */
export function looksLikeCode(text: string): boolean {
  const code = text.trim().replace(/^.*#offer=/s, '');
  return /^ML[12]\.\S{16,}$/.test(code);
}

/**
 * Whether `next` came from `previous` by more than one typed character: a
 * paste, a drop or autofill, even one that replaces a code of the same length.
 */
export function insertedMoreThanTyping(
  previous: string,
  next: string
): boolean {
  let start = 0;
  const shortest = Math.min(previous.length, next.length);
  while (start < shortest && previous[start] === next[start]) start += 1;
  let end = 0;
  while (
    end < shortest - start &&
    previous[previous.length - 1 - end] === next[next.length - 1 - end]
  )
    end += 1;
  return next.length - start - end > 1;
}

export function reasonText(reason: LiveReason, device: string): string {
  return t(reasonKey(reason), { device });
}

/**
 * How the two devices reach each other, for the session's sub-line, or null
 * while a host link has not heard from the host yet (only its answer names
 * the network).
 */
export function routeLabel(
  status: Pick<LiveStatus, 'route' | 'network'>
): string | null {
  if (status.network === 'tailscale') return t('demoLiveTogether.viaTailscale');
  if (status.network === 'local') return t('demoLiveTogether.viaLocal');
  if (status.network === 'wlan') return t('demoLiveTogether.viaWlan');
  if (status.route === 'direct') return t('demoLiveTogether.viaDirect');
  return null;
}

/**
 * The same route in a few words, for the phone island's second line, which
 * has about 120px beside its three buttons on a 390px phone.
 */
export function shortRouteLabel(
  status: Pick<LiveStatus, 'route' | 'network'>
): string | null {
  if (status.network === 'tailscale')
    return t('demoLiveTogether.shortViaTailscale');
  if (status.network === 'local') return t('demoLiveTogether.shortViaLocal');
  if (status.network === 'wlan') return t('demoLiveTogether.shortViaWlan');
  if (status.route === 'direct') return t('demoLiveTogether.shortViaDirect');
  return null;
}

const IDLE: LiveStatus = {
  state: 'offline',
  role: null,
  route: null,
  network: null,
  invite: null,
  expiresAt: null,
  reason: null,
};

type LiveState = {
  status: LiveStatus;
  dialogOpen: boolean;
  screen: LiveScreen;
  /** This device's code: the invite on A, the reply on B. */
  code: string | null;
  /** What A pasted as B's reply to the invite on screen (S1). */
  replyText: string;
  /** What B pasted as A's invite (S3b). */
  pasteText: string;
  busy: boolean;
  inlineError: LiveReason | null;
  notes: LiveNote[];
  draft: string;
  unread: number;
  controlsOpen: boolean;
  /** "Antworten" or the island's note button asked for the note field. */
  noteFocus: boolean;
  pointerOn: boolean;
  peerPoint: { x: number; y: number; at: number } | null;
  /** "Getrennt" on the rail button or island, for LINGER_MS after an end. */
  lingering: boolean;
};

const INITIAL: LiveState = {
  status: IDLE,
  dialogOpen: false,
  screen: 'start',
  code: null,
  replyText: '',
  pasteText: '',
  busy: false,
  inlineError: null,
  notes: [],
  draft: '',
  unread: 0,
  controlsOpen: false,
  noteFocus: false,
  pointerOn: false,
  peerPoint: null,
  lingering: false,
};

function macroLive(): MacroLiveApi | undefined {
  return (window as unknown as { MacroLive?: MacroLiveApi }).MacroLive;
}

/**
 * The live session's state and actions. One per page (`liveTogether`); tests
 * create their own over a fake transport.
 */
export function createLiveTogether(api: () => MacroLiveApi | undefined) {
  const [state, setState] = createStore<LiveState>(structuredClone(INITIAL));
  let mounted = false;
  let noteId = 0;
  let session: { interaction: Interaction; release: () => void } | undefined;
  let counts = { notes: 0, points: 0 };
  let lingerTimer: ReturnType<typeof setTimeout> | undefined;
  let cancelConnectedNotice = () => undefined as void;
  let hostGuarded = false;

  /**
   * A host link's page loads the rest of the app from the host: once this tab
   * has seen one, a chunk that fails because the host stopped must not reload
   * into an error page (`host-guard.ts`).
   */
  function guardHostChunks() {
    if (hostGuarded) return;
    hostGuarded = true;
    installHostGuard({
      unreachable: () => whenAppShown(() => notices.hostGone()),
    });
  }

  const peerName = () =>
    state.status.role === 'b'
      ? t('demoLiveTogether.deviceA')
      : t('demoLiveTogether.deviceB');

  const publish = () =>
    publishLiveTogetherSession(
      ['connecting', 'waiting', 'connected'].includes(state.status.state) &&
        (state.status.route === 'host' || state.status.state === 'connected'),
      state.unread
    );

  function routeAttributes() {
    return {
      route: state.status.route ?? 'none',
      network: state.status.network ?? 'none',
      role: state.status.role ?? 'none',
    };
  }

  function clearSession() {
    setState({
      notes: [],
      draft: '',
      unread: 0,
      pointerOn: false,
      peerPoint: null,
      controlsOpen: false,
      noteFocus: false,
      code: null,
      replyText: '',
      pasteText: '',
      inlineError: null,
    });
  }

  function beginSession() {
    const interaction = beginInteraction('demo.live.session', {
      attributes: routeAttributes(),
    });
    session = { interaction, release: interaction.hold() };
    interaction.end();
    counts = { notes: 0, points: 0 };
  }

  function endSession(reason: LiveReason | null) {
    if (!session) return;
    const { interaction, release } = session;
    session = undefined;
    interaction.span.setAttr('reason', reason ?? 'none');
    interaction.span.setAttr('notes_sent', counts.notes);
    interaction.span.setAttr('points_sent', counts.points);
    release();
  }

  function onStatus(status: LiveStatus) {
    // A copy: the store merges the new status into the same object.
    const before = { ...state.status };
    setState('status', status);
    if (status.route === 'host') guardHostChunks();
    match(status.state)
      .with('connected', () => {
        if (before.state === 'connected') return;
        setState({
          dialogOpen: false,
          inlineError: null,
          code: null,
          replyText: '',
          pasteText: '',
        });
        beginSession();
        // A guest link connects while the app still boots: say so once it shows.
        cancelConnectedNotice();
        cancelConnectedNotice = whenAppShown(() => {
          if (state.status.state === 'connected') notices.connected(peerName());
        });
      })
      .with('ended', () => {
        cancelConnectedNotice();
        endSession(status.reason);
        clearSession();
        setState({ lingering: true, dialogOpen: false });
        clearTimeout(lingerTimer);
        lingerTimer = setTimeout(() => setState('lingering', false), LINGER_MS);
        const device = peerName();
        whenAppShown(() =>
          notices.ended(status.reason ?? 'lost', {
            device,
            route: status.route ?? 'direct',
            onNewInvite: () => openDialog('start'),
          })
        );
      })
      .with('error', () => {
        const reason = status.reason ?? 'unreachable';
        if (status.route === 'host') {
          setState({ dialogOpen: false });
          // A refused link (in use, over) is known before the app shows.
          const device = peerName();
          whenAppShown(() => notices.linkError(reason, device));
          return;
        }
        setState({ inlineError: reason, busy: false });
      })
      .with('waiting', () => {
        // S5 opens once the host has answered: a link it refuses (in use,
        // over) never shows an invite, only the toast that says why.
        const first =
          before.state === 'offline' || before.state === 'connecting';
        if (status.route === 'host' && status.role === 'a' && first)
          setState({ dialogOpen: true, screen: 'host' });
      })
      .with('connecting', () => undefined)
      .with('offline', () => undefined)
      .exhaustive();
    publish();
  }

  function onReceive(event: LiveEvent) {
    match(event)
      .with({ type: 'note' }, (note) => {
        setState(
          produce((draft) => {
            draft.notes.push({
              id: ++noteId,
              from: 'peer',
              text: note.text,
              at: Date.now(),
            });
            if (draft.notes.length > NOTES_KEPT)
              draft.notes.splice(0, draft.notes.length - NOTES_KEPT);
            if (!draft.controlsOpen) draft.unread += 1;
          })
        );
        if (!state.controlsOpen)
          notices.note(peerName(), note.text, () => openControls(true));
      })
      .with({ type: 'point' }, (point) =>
        setState('peerPoint', { x: point.x, y: point.y, at: Date.now() })
      )
      .with({ type: 'clear' }, () => setState('peerPoint', null))
      .exhaustive();
    publish();
  }

  /** Mounts the transport once; a link's waiting host or guest reports at once. */
  function connect() {
    const live = api();
    if (!live || mounted) return;
    mounted = true;
    live.mount({ status: onStatus, receive: onReceive });
    match(live.boot?.kind)
      .with('open', () => openDialog('start'))
      .with('offer', () => setState({ dialogOpen: true, screen: 'scan' }))
      .otherwise(() => undefined);
  }

  function openDialog(screen: LiveRequestScreen | LiveScreen = 'start') {
    if (['connected'].includes(state.status.state)) return openControls();
    if (state.status.route === 'host' && state.status.state !== 'ended') {
      if (state.status.role === 'a')
        return setState({ dialogOpen: true, screen: 'host' });
      return undefined;
    }
    const active =
      state.status.route === 'direct' &&
      ['connecting', 'waiting'].includes(state.status.state);
    if (active) return setState('dialogOpen', true);
    // A fresh screen: nothing pasted for an earlier invite stays behind.
    setState({
      dialogOpen: true,
      screen: screen === 'join' ? 'paste' : (screen as LiveScreen),
      inlineError: null,
      replyText: '',
      pasteText: '',
    });
  }

  function closeDialog() {
    setState('dialogOpen', false);
  }

  function openControls(focusNote = false) {
    setState(
      produce((draft) => {
        draft.controlsOpen = true;
        draft.unread = 0;
        if (focusNote) draft.noteFocus = true;
      })
    );
    publish();
  }

  /**
   * Whether a request for the note field is still open; the controls that
   * answer it (their opener's autofocus, or the open controls) clear it.
   */
  function claimNoteFocus(): boolean {
    // Untracked: overlays call this from their focus scope's effect, which
    // would otherwise rerun (and hand focus back to its trigger) on the write.
    if (!untrack(() => state.noteFocus)) return false;
    setState('noteFocus', false);
    return true;
  }

  function setControlsOpen(open: boolean) {
    if (open) return openControls();
    setState('controlsOpen', false);
  }

  /** S0 → S1: device A creates a direct invite. */
  async function start() {
    const live = api();
    if (!live) return;
    const interaction = beginInteraction('demo.live.invite', {
      attributes: { route: 'direct', role: 'a' },
    });
    // Each invite starts with an empty reply field: a reply belongs to one invite.
    setState({
      busy: true,
      inlineError: null,
      screen: 'invite',
      code: null,
      replyText: '',
    });
    const result = await ResultAsync.fromPromise(live.offer(), reasonOf);
    setState('busy', false);
    if (result.isErr()) {
      interaction.span.setAttr('reason', result.error);
      setState('inlineError', result.error);
    } else {
      interaction.span.setAttr('code_len', result.value.length);
      setState('code', result.value);
    }
    interaction.end();
  }

  /** S3a/S3b → S4: device B answers an invite (the scanned one without a code). */
  async function join(code?: string) {
    const live = api();
    if (!live) return;
    const interaction = beginInteraction('demo.live.join', {
      attributes: { route: 'direct', role: 'b', code_len: code?.length ?? 0 },
    });
    setState({ busy: true, inlineError: null });
    const result = await ResultAsync.fromPromise(live.answer(code), reasonOf);
    setState('busy', false);
    if (result.isErr()) {
      interaction.span.setAttr('reason', result.error);
      setState('inlineError', result.error);
    } else {
      interaction.span.setAttr('code_len', result.value.length);
      setState({ screen: 'reply', code: result.value });
    }
    interaction.end();
  }

  /** S1: device A pastes B's reply; connecting follows from the status. */
  async function accept(code: string) {
    const live = api();
    if (!live || state.busy) return;
    const interaction = beginInteraction('demo.live.accept', {
      attributes: { route: 'direct', role: 'a', code_len: code.length },
    });
    setState({ busy: true, inlineError: null });
    const result = await ResultAsync.fromPromise(live.accept(code), reasonOf);
    setState('busy', false);
    if (result.isErr()) {
      interaction.span.setAttr('reason', result.error);
      setState('inlineError', result.error);
    }
    interaction.end();
  }

  /**
   * Says at once when typed or pasted text cannot be a code (`final` on
   * blur). Only an edit clears that error, once the text looks right: on blur
   * the text is unchanged, and text that only looks like a code may already
   * have been refused for real.
   */
  function checkCode(text: string, final: boolean) {
    const bad = text.trim() !== '' && !looksLikeCode(text);
    if (bad && final) setState('inlineError', 'bad-code');
    else if (!bad && !final && state.inlineError === 'bad-code')
      setState('inlineError', null);
  }

  /** Abbrechen: drop a pending invite or reply and go back to the start. */
  function cancel() {
    if (state.status.state !== 'connected') api()?.close();
    setState({
      screen: 'start',
      code: null,
      replyText: '',
      pasteText: '',
      inlineError: null,
      busy: false,
    });
  }

  /**
   * S1: the reply field changed. A paste of a whole valid code (not typing)
   * connects at once, also over an earlier reply of the same length.
   */
  function setReply(text: string) {
    const pasted = insertedMoreThanTyping(state.replyText, text);
    setState('replyText', text);
    checkCode(text, false);
    if (pasted && looksLikeCode(text))
      fireAndForget(accept(text.trim()), 'live-together-accept');
  }

  /** S3b: the pasted invite changed; Join connects. */
  function setPaste(text: string) {
    setState('pasteText', text);
    checkCode(text, false);
  }

  function end() {
    api()?.close();
    setState('dialogOpen', false);
  }

  function sendNote(text: string): boolean {
    const note = text.trim().slice(0, NOTE_LIMIT);
    if (!note) return false;
    if (!api()?.send({ type: 'note', text: note })) return false;
    counts.notes += 1;
    setState(
      produce((draft) => {
        draft.notes.push({
          id: ++noteId,
          from: 'me',
          text: note,
          at: Date.now(),
        });
        if (draft.notes.length > NOTES_KEPT)
          draft.notes.splice(0, draft.notes.length - NOTES_KEPT);
        draft.draft = '';
      })
    );
    return true;
  }

  function setDraft(text: string) {
    setState('draft', text.slice(0, NOTE_LIMIT));
  }

  function setPointer(on: boolean) {
    setState('pointerOn', on);
    if (!on) api()?.send({ type: 'clear' });
  }

  /** A point as fractions of `#root`; the caller limits the rate. */
  function sendPoint(x: number, y: number) {
    if (!state.pointerOn || state.status.state !== 'connected') return;
    if (api()?.send({ type: 'point', x, y })) counts.points += 1;
  }

  return {
    state,
    peerName,
    connect,
    openDialog,
    closeDialog,
    openControls,
    claimNoteFocus,
    setControlsOpen,
    start,
    join,
    accept,
    checkCode,
    setReply,
    setPaste,
    cancel,
    end,
    sendNote,
    setDraft,
    setPointer,
    sendPoint,
  };
}

export type LiveTogether = ReturnType<typeof createLiveTogether>;

// Tests and the baseline e2e check read this: the module is never on a page
// that did not ask for it.
document.documentElement.dataset.demoLiveTogether = 'loaded';

/** The page's live session, over the real transport. */
export const liveTogether: LiveTogether = createRoot(() =>
  createLiveTogether(macroLive)
);
