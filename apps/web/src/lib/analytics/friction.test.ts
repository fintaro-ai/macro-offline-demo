import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FrictionEvent } from './app-events';
import {
  countReversals,
  createThrottle,
  frictionField,
  frictionTarget,
  isBackAndForth,
  isRageClick,
  startFriction,
} from './friction';
import { allowedProperties } from './umami/properties';

const click = (t: number, x = 10, y = 10, key: unknown = 'a') => ({
  t,
  x,
  y,
  key,
});

describe('rules', () => {
  it('rage click: 3 clicks in 1 s within 30 px on one element', () => {
    expect(isRageClick([click(0), click(300)], click(600, 20, 15))).toBe(true);
  });
  it('rage click: not too slow, too far apart or on another element', () => {
    expect(isRageClick([click(0), click(300)], click(1100))).toBe(false);
    expect(isRageClick([click(0), click(300)], click(600, 80, 10))).toBe(false);
    expect(isRageClick([click(0), click(300, 10, 10, 'b')], click(600))).toBe(
      false
    );
    expect(isRageClick([click(0)], click(300))).toBe(false);
  });
  it('mouse shake counts direction changes in 1 s', () => {
    const zig = [0, 40, 0, 40, 0, 40].map((x, i) => ({ t: i * 100, x }));
    expect(countReversals(zig, 500)).toBe(4);
    const line = [0, 40, 80, 120].map((x, i) => ({ t: i * 100, x }));
    expect(countReversals(line, 300)).toBe(0);
    const slow = [0, 40, 0, 40, 0, 40].map((x, i) => ({ t: i * 400, x }));
    expect(countReversals(slow, 2000)).toBeLessThan(4);
  });
  it('back and forth: A → B → A within 30 s', () => {
    const v = (page: string, t: number) => ({ page, t });
    expect(isBackAndForth([v('/a', 0), v('/b', 5000), v('/a', 9000)])).toBe(
      true
    );
    expect(isBackAndForth([v('/a', 0), v('/b', 5000), v('/a', 31_000)])).toBe(
      false
    );
    expect(isBackAndForth([v('/a', 0), v('/b', 5000), v('/c', 9000)])).toBe(
      false
    );
  });
});

describe('throttle', () => {
  it('lets one event per kind and target through in 10 s', () => {
    let t = 0;
    const throttle = createThrottle(() => t);
    expect(throttle.allow('rage_click', 'save')).toBe(true);
    expect(throttle.allow('rage_click', 'save')).toBe(false);
    expect(throttle.allow('rage_click', 'send')).toBe(true);
    expect(throttle.allow('dead_click', 'save')).toBe(true);
    t = 10_000;
    expect(throttle.allow('rage_click', 'save')).toBe(true);
  });
  it('caps a page view at 30 events and a new page view resets it', () => {
    const throttle = createThrottle(() => 0);
    let sent = 0;
    for (let i = 0; i < 50; i++) {
      if (
        throttle.allow(
          'dead_click',
          `t${String.fromCharCode(97 + (i % 26))}${i}`
        )
      )
        sent++;
    }
    expect(sent).toBe(30);
    throttle.reset();
    expect(throttle.allow('dead_click', 'again')).toBe(true);
  });
});

describe('target and field', () => {
  const el = (html: string) => {
    const host = document.createElement('div');
    host.innerHTML = html;
    return host.firstElementChild as Element;
  };
  it('prefers data-friction-id, then id, then field name, then tag', () => {
    expect(
      frictionTarget(
        el('<button data-friction-id="save" id="x1">Save</button>')
      )
    ).toBe('save');
    expect(frictionTarget(el('<button id="send">Send</button>'))).toBe('send');
    expect(frictionTarget(el('<input name="email" />'))).toBe('email');
    expect(frictionTarget(el('<button>Jane Doe</button>'))).toBe('button');
  });
  it('never reports text, ids or unsafe values', () => {
    expect(frictionTarget(el('<button id=":r1:">x</button>'))).toBe('button');
    expect(
      frictionTarget(
        el('<button id="0197a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a6b">x</button>')
      )
    ).toBe('button');
    expect(frictionTarget(el('<input name="jane@example.com" />'))).toBe(
      'input'
    );
    expect(
      frictionTarget(el('<button id="Quarterly numbers">x</button>'))
    ).toBe('button');
  });
  it('field is only a name from the fixed list', () => {
    expect(frictionField(el('<input name="email" />'))).toBe('email');
    expect(frictionField(el('<input name="secret_thing" />'))).toBeUndefined();
  });
});

describe('allowlist', () => {
  it('keeps friction data', () => {
    expect(
      allowedProperties({
        kind: 'rage_click',
        page: '/channel/:id',
        target: 'save',
        field: 'email',
        count: 3,
      })
    ).toEqual({
      kind: 'rage_click',
      page: '/channel/:id',
      target: 'save',
      field: 'email',
      count: 3,
    });
    expect(
      allowedProperties({
        kind: 'long_dwell',
        page: '/(other)',
        target: 'document',
      })
    ).toMatchObject({ page: '/(other)' });
  });
  it('drops an unknown kind, field or a page with an id', () => {
    expect(
      allowedProperties({ kind: 'mood', field: 'secret_thing' }, 'friction')
    ).toEqual({});
    expect(
      allowedProperties({
        page: '/channel/0197a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a6b',
      })
    ).toEqual({});
    expect(allowedProperties({ page: '/inbox?q=jane' })).toEqual({});
  });
});

describe('listeners', () => {
  let events: FrictionEvent[];
  let stop: (() => void) | undefined;
  let page: string;
  let private_: boolean;

  const begin = () => {
    stop = startFriction({
      emit: (d) => events.push(d),
      page: () => page,
      isPrivate: () => private_,
      now: () => performance.now(),
    });
  };
  const mount = (html: string) => {
    document.body.innerHTML = html;
  };
  const q = <T extends Element>(sel: string) =>
    document.querySelector(sel) as T;
  const clickAt = (el: Element, x = 10, y = 10) =>
    el.dispatchEvent(
      new MouseEvent('click', { bubbles: true, clientX: x, clientY: y })
    );

  beforeEach(() => {
    vi.useFakeTimers();
    events = [];
    page = '/inbox';
    private_ = false;
  });
  afterEach(() => {
    stop?.();
    stop = undefined;
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('rage click on one element', () => {
    mount('<button data-friction-id="save">Save</button>');
    begin();
    const b = q('button');
    for (let i = 0; i < 3; i++) {
      clickAt(b);
      vi.advanceTimersByTime(200);
    }
    expect(events).toContainEqual({
      kind: 'rage_click',
      page: '/inbox',
      target: 'save',
      count: 3,
    });
  });

  it('dead click: nothing happens for 1 s', () => {
    mount('<button data-friction-id="share">Share</button>');
    begin();
    clickAt(q('button'));
    vi.advanceTimersByTime(1100);
    expect(events.map((e) => e.kind)).toEqual(['dead_click']);
  });

  it('no dead click when the DOM changes', async () => {
    mount('<button data-friction-id="share">Share</button>');
    begin();
    clickAt(q('button'));
    document.body.appendChild(document.createElement('div'));
    await Promise.resolve();
    vi.advanceTimersByTime(1100);
    expect(events).toEqual([]);
  });

  it('disabled click', () => {
    mount(
      '<button disabled data-friction-id="send">Send</button><span aria-disabled="true"><i id="inner"></i></span>'
    );
    begin();
    q('button').dispatchEvent(new Event('pointerdown', { bubbles: true }));
    clickAt(q('#inner'));
    expect(events.map((e) => e.kind)).toEqual([
      'disabled_click',
      'disabled_click',
    ]);
    expect(events[0].target).toBe('send');
  });

  it('form error on invalid and aria-invalid', async () => {
    mount('<input name="email" /><input name="title" />');
    begin();
    q('input[name=email]').dispatchEvent(new Event('invalid'));
    q('input[name=title]').setAttribute('aria-invalid', 'true');
    await Promise.resolve();
    expect(events).toEqual([
      { kind: 'form_error', page: '/inbox', target: 'email', field: 'email' },
      { kind: 'form_error', page: '/inbox', target: 'title', field: 'title' },
    ]);
  });

  it('field retry after three clears and refills, never the value', () => {
    mount('<input name="subject" />');
    begin();
    const input = q<HTMLInputElement>('input');
    const type = (v: string) => {
      input.value = v;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };
    type('a');
    for (let i = 0; i < 3; i++) {
      type('');
      type('secret text');
    }
    expect(events).toEqual([
      {
        kind: 'field_retry',
        page: '/inbox',
        target: 'subject',
        field: 'subject',
        count: 3,
      },
    ]);
    expect(JSON.stringify(events)).not.toContain('secret');
  });

  it('field abandon when the page is left without submit, not after submit', () => {
    mount(
      '<form><input name="body" /></form><form id="f2"><input name="message" /></form>'
    );
    begin();
    const [a, b] = Array.from(document.querySelectorAll('input'));
    for (const i of [a, b]) {
      i.value = 'x';
      i.dispatchEvent(new Event('input', { bubbles: true }));
    }
    document
      .querySelector('#f2')
      ?.dispatchEvent(new Event('submit', { bubbles: true }));
    window.dispatchEvent(new Event('pagehide'));
    expect(events).toEqual([
      { kind: 'field_abandon', page: '/inbox', target: 'body', field: 'body' },
    ]);
  });

  it('hover hesitation after 3 s without a click', () => {
    mount('<button data-friction-id="invite">Invite</button>');
    begin();
    q('button').dispatchEvent(
      new MouseEvent('mousemove', { bubbles: true, clientX: 5 })
    );
    vi.advanceTimersByTime(4000);
    expect(events.map((e) => e.kind)).toEqual(['hover_hesitation']);
  });

  it('mouse shake', () => {
    mount('<main id="area"></main>');
    begin();
    for (const x of [0, 40, 0, 40, 0, 40]) {
      q('#area').dispatchEvent(
        new MouseEvent('mousemove', { bubbles: true, clientX: x })
      );
      vi.advanceTimersByTime(80);
    }
    expect(events.map((e) => e.kind)).toContain('mouse_shake');
  });

  it('back and forth between screens', () => {
    mount('<p></p>');
    begin();
    for (const next of ['/tasks', '/inbox']) {
      vi.advanceTimersByTime(3000);
      page = next;
      vi.advanceTimersByTime(1000);
    }
    expect(events.map((e) => e.kind)).toEqual(['back_and_forth']);
  });

  it('long dwell without an action, not after one', () => {
    mount('<p></p>');
    begin();
    vi.advanceTimersByTime(61_000);
    expect(events.map((e) => e.kind)).toEqual(['long_dwell']);
  });

  it('long dwell is skipped after a click on a main action', () => {
    mount('<button data-friction-id="send">x</button>');
    begin();
    clickAt(q('button'));
    vi.advanceTimersByTime(61_000);
    expect(events.map((e) => e.kind)).not.toContain('long_dwell');
  });

  it('observes nothing on a private call page', () => {
    mount('<button disabled>Send</button>');
    private_ = true;
    begin();
    q('button').dispatchEvent(new Event('pointerdown', { bubbles: true }));
    vi.advanceTimersByTime(70_000);
    expect(events).toEqual([]);
  });

  it('stop removes every listener', () => {
    mount('<button disabled>Send</button>');
    begin();
    stop?.();
    stop = undefined;
    q('button').dispatchEvent(new Event('pointerdown', { bubbles: true }));
    vi.advanceTimersByTime(70_000);
    expect(events).toEqual([]);
  });
});
