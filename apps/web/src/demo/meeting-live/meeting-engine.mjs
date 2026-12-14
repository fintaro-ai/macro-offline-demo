// Meeting-only engine. The caller owns consent checks, capture and disposal.
// Never bind handle() to a public message event. Use trusted meeting events.
// Demo input stays in this module and never calls either live adapter.
const clean = value => typeof value === 'string' ? value.trim() : '';

/**
 * onEvent receives status, line, insight and error objects. Render as text.
 * transcribe({audio, signal, meetingId, sequence}) returns {speaker, text}.
 * assist({speaker, text, model, reasoning, signal, meetingId, sequence})
 * returns {suggestion?, task?, decision?}. Both adapters must honor abort.
 * Final transcript events can bypass audio when using the demo's local Whisper.
 */
export function createMeetingEngine({ onEvent, transcribe, assist }) {
  if (typeof onEvent !== 'function') throw new TypeError('onEvent is required');
  let session;
  let status = 'idle';

  function report(next) {
    status = next;
    onEvent({ type: 'status', status });
  }

  function fail(code) {
    onEvent({ type: 'error', code });
    return false;
  }

  function cancelWork(s) {
    clearTimeout(s.timer);
    s.controller.abort();
    s.queue.length = 0;
  }

  function finish(next) {
    if (!session) return false;
    const s = session;
    session = undefined;
    cancelWork(s);
    report(next);
    return true;
  }

  function active(s, signal) {
    return session === s && status === 'running' && !signal.aborted;
  }

  function insight(data, index) {
    const suggestion = clean(data?.suggestion);
    const task = clean(data?.task);
    const decision = clean(data?.decision);
    if (suggestion || task || decision) {
      onEvent({ type: 'insight', index, suggestion, task, decision });
    }
  }

  function tick(s, signal) {
    if (!active(s, signal)) return;
    if (s.index >= s.lines.length) {
      finish('ended');
      return;
    }
    const index = s.index++;
    const line = s.lines[index];
    onEvent({ type: 'line', index, speaker: line.speaker, text: line.text });
    if (active(s, signal)) insight(line.insight, index);
    if (active(s, signal)) {
      s.timer = setTimeout(() => tick(s, signal), s.interval);
    }
  }

  function begin(id, demo) {
    if (session) return fail('already-running');
    if (!clean(id)) return fail('meeting-required');
    const s = {
      id, demo: Boolean(demo), index: 0, last: -1,
      controller: new AbortController(), queue: [], ...demo,
    };
    session = s;
    const { signal } = s.controller;
    report('running');
    if (s.demo) tick(s, signal);
    return true;
  }

  function start({ id, mode, consent, lines, intervalMs = 5000 } = {}) {
    if (mode !== 'demo' || consent !== true) return fail('demo-consent-required');
    if (!Array.isArray(lines) || !lines.length ||
        !lines.every(line => clean(line?.text)) ||
        !Number.isFinite(intervalMs) || intervalMs <= 0) {
      return fail('invalid-demo');
    }
    return begin(id, {
      lines: lines.map(line => ({
        speaker: clean(line.speaker), text: clean(line.text), insight: line.insight,
      })),
      interval: intervalMs,
    });
  }

  function pause() {
    if (!session || status !== 'running') return false;
    status = 'paused';
    cancelWork(session);
    report('paused');
    return true;
  }

  function resume() {
    if (!session || status !== 'paused') return false;
    const s = session;
    s.controller = new AbortController();
    const { signal } = s.controller;
    report('running');
    if (s.demo) tick(s, signal);
    return true;
  }

  // Serial delivery keeps turns ordered. Only final text reaches assist.
  // Never send stored history, clipped audio or a previous meeting's context.
  async function processTurn(s, signal, turn) {
    const { sequence, audio } = turn;
    const meta = { meetingId: s.id, sequence, signal };
    let stage = 'transcription';
    try {
      const result = audio ? await transcribe({ ...meta, audio }) : turn;
      if (!active(s, signal)) return false;
      const text = clean(result?.text);
      if (!text) return false;
      const speaker = clean(result.speaker);
      const index = s.index++;
      onEvent({ type: 'line', index, speaker, text });
      if (!active(s, signal)) return false;

      stage = 'assistance';
      const answer = await assist({
        ...meta, text, speaker, model: 'astra', reasoning: 'low',
      });
      if (!active(s, signal)) return false;
      insight(answer, index);
      return true;
    } catch {
      return active(s, signal) && fail(stage + '-failed');
    }
  }

  async function drain(s, signal) {
    while (active(s, signal) && s.queue.length) {
      const item = s.queue[0];
      const accepted = await processTurn(s, signal, item.turn);
      if (!active(s, signal)) return;
      s.queue.shift();
      signal.removeEventListener('abort', item.cancel);
      item.resolve(accepted);
    }
  }

  function handle(event) {
    if (!event || !clean(event.id)) return false;
    if (event.type === 'meeting:start') {
      if (event.consent !== true) return fail('consent-required');
      if (typeof assist !== 'function') return fail('assistance-unavailable');
      return begin(event.id);
    }

    const s = session;
    if (!s || s.demo || s.id !== event.id) return false;
    if (event.type === 'meeting:revoke') return finish('revoked');
    if (event.type === 'meeting:end') return finish('ended');
    if (status !== 'running') return false;

    const { sequence } = event;
    if (!Number.isSafeInteger(sequence) || sequence <= s.last) return false;
    const turn = { sequence };
    if (event.type === 'meeting:audio') {
      if (typeof transcribe !== 'function') return fail('transcription-unavailable');
      const audio = event.audio;
      if (!(audio instanceof Uint8Array) || !audio.byteLength ||
          audio.byteLength > 1048576) return fail('invalid-audio');
      turn.audio = audio.slice();
    } else if (event.type === 'meeting:transcript' && event.final === true) {
      turn.text = clean(event.text);
      turn.speaker = clean(event.speaker);
      if (!turn.text) return false;
    } else {
      return false;
    }

    if (s.queue.length >= 8) return fail('queue-full');
    s.last = sequence;
    const { signal } = s.controller;
    return new Promise(resolve => {
      const cancel = () => resolve(false);
      signal.addEventListener('abort', cancel, { once: true });
      s.queue.push({ turn, resolve, cancel });
      if (s.queue.length === 1) {
        drain(s, signal).catch(() => {
          if (active(s, signal)) finish('stopped');
        });
      }
    });
  }

  return {
    start, handle, pause, resume,
    stop: () => finish('stopped'),
    revoke: () => finish('revoked'),
    get status() { return status; },
  };
}
