/**
 * The desktop an agent teammate's computer shows in the demo: a browser on a
 * fictional supplier portal where the agent enters purchase orders. It is
 * drawn on a canvas (no bundled images: the single-file build needs nothing
 * extra), and its model (fields, focus, cursor, orders) changes as the agent
 * works or as the person who took over types and clicks. Every change marks
 * the regions it touched, which the RFB server sends as dirty rectangles.
 *
 * Loaded lazily by `screen.ts` when a screen opens, so boot stays as it was.
 */
import type { DemoLocale } from '../../../store/types';
import type { FramebufferSource, Rect } from './screen-rfb';

export const DESKTOP_WIDTH = 1280;
export const DESKTOP_HEIGHT = 800;

type Text = { de: string; en: string };

export type FieldId = 'item' | 'sku' | 'quantity' | 'date' | 'note';

export type DesktopField = {
  id: FieldId;
  label: Text;
  rect: Rect;
  value: string;
  /** Typed by a person who took over: the agent keeps it. */
  byPerson: boolean;
  multiline?: boolean;
};

export type DesktopOrder = {
  number: string;
  item: string;
  quantity: string;
  note: string;
  /** Entered (in part) by the person who took over. */
  byPerson: boolean;
};

export type OrderPlan = {
  item: Text;
  sku: string;
  quantity: string;
  note: Text;
};

const BROWSER: Rect = { x: 40, y: 44, width: 1200, height: 712 };
const PAGE_TOP = BROWSER.y + 84;
const FORM_LEFT = 80;
const FORM_WIDTH = 680;
const COLUMN = (FORM_WIDTH - 32) / 3;
const LIST: Rect = { x: 800, y: PAGE_TOP + 96, width: 400, height: 470 };
export const SEND_BUTTON: Rect = {
  x: FORM_LEFT,
  y: 556,
  width: 220,
  height: 44,
};
const TOAST: Rect = { x: 860, y: 676, width: 360, height: 52 };
const CLOCK: Rect = { x: 1120, y: 0, width: 160, height: 28 };
const CURSOR_BOX = 26;

function field(
  id: FieldId,
  label: Text,
  rect: Rect,
  multiline = false
): DesktopField {
  return { id, label, rect, value: '', byPerson: false, multiline };
}

/** Fields in tab order; the note covers the middle of the screen (640, 400). */
function blankFields(): DesktopField[] {
  return [
    field(
      'item',
      { de: 'Artikel', en: 'Item' },
      { x: FORM_LEFT, y: 240, width: FORM_WIDTH, height: 40 }
    ),
    field(
      'sku',
      { de: 'Artikelnummer', en: 'Item number' },
      { x: FORM_LEFT, y: 310, width: COLUMN, height: 40 }
    ),
    field(
      'quantity',
      { de: 'Menge', en: 'Quantity' },
      { x: FORM_LEFT + COLUMN + 16, y: 310, width: COLUMN, height: 40 }
    ),
    field(
      'date',
      { de: 'Liefertermin', en: 'Delivery date' },
      { x: FORM_LEFT + 2 * (COLUMN + 16), y: 310, width: COLUMN, height: 40 }
    ),
    field(
      'note',
      { de: 'Bemerkung für den Lieferanten', en: 'Note for the supplier' },
      { x: FORM_LEFT, y: 384, width: FORM_WIDTH, height: 150 },
      true
    ),
  ];
}

/** What the agent orders, one after the other. */
export const ORDER_PLANS: readonly OrderPlan[] = [
  {
    item: {
      de: 'Dockingstation USB-C für zwei Monitore',
      en: 'USB-C docking station for two monitors',
    },
    sku: 'LB-DS-2240',
    quantity: '2',
    note: {
      de: 'Bitte an den Empfang im 2. OG liefern.',
      en: 'Please deliver to reception, 2nd floor.',
    },
  },
  {
    item: {
      de: 'Toner schwarz, Laserdrucker Büro',
      en: 'Black toner, office laser printer',
    },
    sku: 'LB-TN-0815',
    quantity: '4',
    note: {
      de: 'Kostenstelle 4100, Lieferung mit der Dockingstation.',
      en: 'Cost centre 4100, ship with the docking station.',
    },
  },
  {
    item: {
      de: 'Kopierpapier A4, 80 g, 5 Pakete',
      en: 'Copy paper A4, 80 gsm, 5 reams',
    },
    sku: 'LB-PA-4080',
    quantity: '10',
    note: {
      de: 'Standardlieferung genügt.',
      en: 'Standard delivery is fine.',
    },
  },
];

function hit(rect: Rect, x: number, y: number): boolean {
  return (
    x >= rect.x &&
    x < rect.x + rect.width &&
    y >= rect.y &&
    y < rect.y + rect.height
  );
}

function grow(rect: Rect, by: number): Rect {
  return {
    x: rect.x - by,
    y: rect.y - by,
    width: rect.width + 2 * by,
    height: rect.height + 2 * by,
  };
}

type Canvas2D = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

function createContext(): Canvas2D | undefined {
  try {
    if (typeof OffscreenCanvas !== 'undefined') {
      const context = new OffscreenCanvas(
        DESKTOP_WIDTH,
        DESKTOP_HEIGHT
      ).getContext('2d', { willReadFrequently: true });
      if (context) return context;
    }
    if (typeof document === 'undefined') return undefined;
    const canvas = document.createElement('canvas');
    canvas.width = DESKTOP_WIDTH;
    canvas.height = DESKTOP_HEIGHT;
    return canvas.getContext('2d', { willReadFrequently: true }) ?? undefined;
  } catch {
    return undefined;
  }
}

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/**
 * The desktop's state and picture. `onChange` hears every region that
 * changed; `read` returns its pixels (a plain grey picture where the browser
 * has no 2D canvas, as in unit tests).
 */
export class AgentDesktop implements FramebufferSource {
  readonly width = DESKTOP_WIDTH;
  readonly height = DESKTOP_HEIGHT;
  fields: DesktopField[] = blankFields();
  focused: FieldId | null = null;
  cursor = { x: 980, y: 520 };
  orders: DesktopOrder[];
  toast: string | null = null;
  orderCount = 0;
  #context = createContext();
  #stale = true;
  #listeners = new Set<(rect: Rect) => void>();
  #clock = '';

  constructor(
    readonly locale: DemoLocale,
    readonly agentName: string,
    private readonly now: () => Date = () => new Date()
  ) {
    this.orders = [
      {
        number: 'LB-24816',
        item: this.text({
          de: 'Monitor 27 Zoll, höhenverstellbar',
          en: '27-inch monitor, height-adjustable',
        }),
        quantity: '2',
        note: '',
        byPerson: false,
      },
    ];
    this.#clock = this.clockText();
  }

  text(value: Text): string {
    return value[this.locale];
  }

  field(id: FieldId): DesktopField {
    return this.fields.find((each) => each.id === id)!;
  }

  /** Where the agent's cursor goes to work in a field. */
  fieldTarget(id: FieldId): { x: number; y: number } {
    const rect = this.field(id).rect;
    return { x: rect.x + Math.min(rect.width - 24, 120), y: rect.y + 20 };
  }

  onChange(listener: (rect: Rect) => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  #changed(rect: Rect) {
    this.#stale = true;
    for (const listener of this.#listeners) listener(rect);
  }

  #changedField(id: FieldId) {
    this.#changed(grow(this.field(id).rect, 4));
  }

  // --- what the agent or the person does ----------------------------------

  moveCursor(x: number, y: number) {
    const nextX = Math.max(0, Math.min(this.width - 1, Math.round(x)));
    const nextY = Math.max(0, Math.min(this.height - 1, Math.round(y)));
    if (nextX === this.cursor.x && nextY === this.cursor.y) return;
    const before = {
      x: this.cursor.x,
      y: this.cursor.y,
      width: CURSOR_BOX,
      height: CURSOR_BOX,
    };
    this.cursor = { x: nextX, y: nextY };
    this.#changed(before);
    this.#changed({
      x: nextX,
      y: nextY,
      width: CURSOR_BOX,
      height: CURSOR_BOX,
    });
  }

  focus(id: FieldId | null) {
    if (this.focused === id) return;
    const previous = this.focused;
    this.focused = id;
    if (previous) this.#changedField(previous);
    if (id) this.#changedField(id);
  }

  /** A click at a point: focuses a field, or sends the order. */
  click(x: number, y: number) {
    const target = this.fields.find((each) => hit(each.rect, x, y));
    if (target) {
      this.focus(target.id);
      return;
    }
    if (hit(SEND_BUTTON, x, y)) {
      this.submit();
      return;
    }
    this.focus(null);
  }

  setValue(id: FieldId, value: string, byPerson = false) {
    const target = this.field(id);
    if (
      target.value === value &&
      target.byPerson === (target.byPerson || byPerson)
    )
      return;
    target.value = value;
    if (byPerson) target.byPerson = true;
    this.#changedField(id);
  }

  /** Typing into the focused field. */
  type(text: string, byPerson = false) {
    if (!this.focused) return;
    const target = this.field(this.focused);
    const limit = target.multiline ? 240 : 60;
    this.setValue(target.id, (target.value + text).slice(0, limit), byPerson);
  }

  backspace(byPerson = false) {
    if (!this.focused) return;
    const target = this.field(this.focused);
    this.setValue(
      target.id,
      Array.from(target.value).slice(0, -1).join(''),
      byPerson
    );
  }

  focusNext() {
    const index = this.fields.findIndex((each) => each.id === this.focused);
    this.focus(this.fields[(index + 1) % this.fields.length]!.id);
  }

  submit() {
    const item = this.field('item').value.trim();
    this.orderCount += 1;
    const number = `LB-${24816 + this.orderCount}`;
    this.orders = [
      {
        number,
        item: item || this.text({ de: '(ohne Artikel)', en: '(no item)' }),
        quantity: this.field('quantity').value.trim() || '1',
        note: this.field('note').value.trim(),
        byPerson: this.fields.some((each) => each.byPerson),
      },
      ...this.orders,
    ].slice(0, 6);
    this.toast = this.text({
      de: `Bestellung ${number} übermittelt`,
      en: `Order ${number} submitted`,
    });
    this.#changed(LIST);
    this.#changed(TOAST);
  }

  hideToast() {
    if (!this.toast) return;
    this.toast = null;
    this.#changed(TOAST);
  }

  /** An empty form for the next order. */
  clearForm() {
    for (const each of this.fields) {
      if (!each.value && !each.byPerson) continue;
      each.value = '';
      each.byPerson = false;
      this.#changedField(each.id);
    }
    this.focus(null);
  }

  /** Redraws the clock when the minute changes. */
  tick() {
    const clock = this.clockText();
    if (clock === this.#clock) return;
    this.#clock = clock;
    this.#changed(CLOCK);
  }

  deliveryDate(): string {
    const date = new Date(this.now());
    const friday = (5 - date.getDay() + 7) % 7 || 7;
    date.setDate(date.getDate() + friday);
    return new Intl.DateTimeFormat(this.locale === 'de' ? 'de-DE' : 'en-GB', {
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
    }).format(date);
  }

  clockText(): string {
    return new Intl.DateTimeFormat(this.locale === 'de' ? 'de-DE' : 'en-GB', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(this.now());
  }

  // --- the picture ---------------------------------------------------------

  read(rect: Rect): Uint8ClampedArray {
    const context = this.#context;
    if (!context) {
      const out = new Uint8ClampedArray(rect.width * rect.height * 4);
      out.fill(200);
      return out;
    }
    if (this.#stale) {
      this.#stale = false;
      this.draw(context);
    }
    return context.getImageData(rect.x, rect.y, rect.width, rect.height).data;
  }

  draw(c: Canvas2D) {
    const t = (value: Text) => this.text(value);
    // Wallpaper.
    const wall = c.createLinearGradient(0, 0, this.width, this.height);
    wall.addColorStop(0, '#2b3a55');
    wall.addColorStop(1, '#5a6f8f');
    c.fillStyle = wall;
    c.fillRect(0, 0, this.width, this.height);

    // Menu bar.
    c.fillStyle = 'rgba(15, 20, 30, 0.72)';
    c.fillRect(0, 0, this.width, 28);
    c.fillStyle = '#f3f5f8';
    c.font = `600 13px ${FONT}`;
    c.textBaseline = 'middle';
    c.fillText(
      `${this.agentName} · ${t({ de: 'Browser', en: 'Browser' })}`,
      16,
      14
    );
    c.font = `13px ${FONT}`;
    c.textAlign = 'right';
    c.fillText(this.#clock, this.width - 16, 14);
    c.textAlign = 'left';

    // Browser window.
    c.fillStyle = 'rgba(0, 0, 0, 0.25)';
    c.fillRect(BROWSER.x + 4, BROWSER.y + 6, BROWSER.width, BROWSER.height);
    c.fillStyle = '#e9ecf1';
    c.fillRect(BROWSER.x, BROWSER.y, BROWSER.width, 84);
    for (const [index, color] of ['#ef6a5e', '#f4bf4f', '#61c454'].entries()) {
      c.fillStyle = color;
      c.beginPath();
      c.arc(BROWSER.x + 20 + index * 20, BROWSER.y + 20, 6, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = '#ffffff';
    c.fillRect(BROWSER.x + 90, BROWSER.y + 6, 320, 30);
    c.fillStyle = '#2a2f38';
    c.font = `13px ${FONT}`;
    c.fillText(
      t({
        de: 'Lindental Bürobedarf – Neue Bestellung',
        en: 'Lindental Office Supply – New order',
      }),
      BROWSER.x + 104,
      BROWSER.y + 21
    );
    c.fillStyle = '#ffffff';
    c.fillRect(BROWSER.x + 12, BROWSER.y + 46, BROWSER.width - 24, 28);
    c.fillStyle = '#4b5563';
    c.fillText(
      `portal.lindental.example/${t({ de: 'bestellungen/neu', en: 'orders/new' })}`,
      BROWSER.x + 28,
      BROWSER.y + 60
    );

    // Page.
    c.fillStyle = '#f7f8fa';
    c.fillRect(BROWSER.x, PAGE_TOP, BROWSER.width, BROWSER.height - 84);
    c.fillStyle = '#1f4e79';
    c.fillRect(BROWSER.x, PAGE_TOP, BROWSER.width, 52);
    c.fillStyle = '#ffffff';
    c.font = `700 18px ${FONT}`;
    c.fillText('Lindental', FORM_LEFT, PAGE_TOP + 26);
    c.font = `15px ${FONT}`;
    c.fillText(
      t({ de: 'Lieferantenportal', en: 'Supplier portal' }),
      FORM_LEFT + 92,
      PAGE_TOP + 26
    );
    c.textAlign = 'right';
    c.font = `13px ${FONT}`;
    c.fillText(
      t({
        de: 'Alpenblick Software GmbH · Kundennr. 40817',
        en: 'Alpenblick Software GmbH · Customer 40817',
      }),
      BROWSER.x + BROWSER.width - 40,
      PAGE_TOP + 26
    );
    c.textAlign = 'left';

    c.fillStyle = '#111827';
    c.font = `700 22px ${FONT}`;
    c.fillText(
      t({ de: 'Neue Bestellung', en: 'New order' }),
      FORM_LEFT,
      PAGE_TOP + 76
    );

    for (const each of this.fields) this.drawField(c, each);

    // Send button.
    c.fillStyle = '#1f6feb';
    this.roundRect(c, SEND_BUTTON, 8);
    c.fill();
    c.fillStyle = '#ffffff';
    c.font = `600 15px ${FONT}`;
    c.textAlign = 'center';
    c.fillText(
      t({ de: 'Bestellung senden', en: 'Submit order' }),
      SEND_BUTTON.x + SEND_BUTTON.width / 2,
      SEND_BUTTON.y + SEND_BUTTON.height / 2
    );
    c.textAlign = 'left';

    this.drawOrders(c);

    if (this.toast) {
      c.fillStyle = '#14532d';
      this.roundRect(c, TOAST, 10);
      c.fill();
      c.fillStyle = '#ffffff';
      c.font = `600 14px ${FONT}`;
      c.fillText(`✓  ${this.toast}`, TOAST.x + 18, TOAST.y + TOAST.height / 2);
    }

    this.drawCursor(c);
  }

  private roundRect(c: Canvas2D, rect: Rect, radius: number) {
    c.beginPath();
    c.roundRect(rect.x, rect.y, rect.width, rect.height, radius);
  }

  private drawField(c: Canvas2D, each: DesktopField) {
    const focused = this.focused === each.id;
    c.fillStyle = '#374151';
    c.font = `600 13px ${FONT}`;
    c.fillText(this.text(each.label), each.rect.x, each.rect.y - 12);
    c.fillStyle = '#ffffff';
    this.roundRect(c, each.rect, 6);
    c.fill();
    c.lineWidth = focused ? 2 : 1;
    c.strokeStyle = focused ? '#1f6feb' : '#c9ced6';
    c.stroke();

    c.save();
    c.beginPath();
    c.rect(
      each.rect.x + 2,
      each.rect.y + 2,
      each.rect.width - 4,
      each.rect.height - 4
    );
    c.clip();
    c.fillStyle = '#111827';
    c.font = `15px ${FONT}`;
    const lines = each.multiline
      ? this.wrap(c, each.value, each.rect.width - 24)
      : [each.value];
    const lineHeight = 22;
    lines.forEach((line, index) =>
      c.fillText(line, each.rect.x + 12, each.rect.y + 20 + index * lineHeight)
    );
    if (focused) {
      const last = lines.at(-1) ?? '';
      const caretX = each.rect.x + 12 + c.measureText(last).width + 1;
      const caretY = each.rect.y + 10 + (lines.length - 1) * lineHeight;
      c.fillStyle = '#1f6feb';
      c.fillRect(caretX, caretY, 2, 20);
    }
    c.restore();
  }

  private wrap(c: Canvas2D, text: string, width: number): string[] {
    const lines: string[] = [];
    let line = '';
    for (const word of text.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (c.measureText(next).width > width && line) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    lines.push(line);
    return lines;
  }

  private drawOrders(c: Canvas2D) {
    c.fillStyle = '#ffffff';
    this.roundRect(c, LIST, 10);
    c.fill();
    c.strokeStyle = '#e2e5ea';
    c.lineWidth = 1;
    c.stroke();
    c.fillStyle = '#111827';
    c.font = `700 16px ${FONT}`;
    c.fillText(
      this.text({ de: 'Letzte Bestellungen', en: 'Recent orders' }),
      LIST.x + 20,
      LIST.y + 28
    );
    this.orders.forEach((order, index) => {
      const top = LIST.y + 56 + index * 68;
      c.fillStyle = '#f1f3f6';
      c.fillRect(LIST.x + 16, top - 4, LIST.width - 32, 1);
      c.fillStyle = '#111827';
      c.font = `600 14px ${FONT}`;
      c.fillText(
        this.fit(c, `${order.quantity} × ${order.item}`, LIST.width - 40),
        LIST.x + 20,
        top + 16
      );
      c.fillStyle = '#4b5563';
      c.font = `13px ${FONT}`;
      const status = this.text({ de: 'Übermittelt', en: 'Submitted' });
      const who = order.byPerson
        ? this.text({ de: ' · mit Ihrer Eingabe', en: ' · with your input' })
        : '';
      c.fillText(`${order.number} · ${status}${who}`, LIST.x + 20, top + 36);
      if (order.note) {
        c.fillStyle = '#6b7280';
        c.fillText(
          this.fit(c, order.note, LIST.width - 40),
          LIST.x + 20,
          top + 54
        );
      }
    });
  }

  private fit(c: Canvas2D, text: string, width: number): string {
    if (c.measureText(text).width <= width) return text;
    let cut = text;
    while (cut.length > 1 && c.measureText(`${cut}…`).width > width) {
      cut = cut.slice(0, -1);
    }
    return `${cut}…`;
  }

  private drawCursor(c: Canvas2D) {
    const { x, y } = this.cursor;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x, y + 18);
    c.lineTo(x + 5, y + 14);
    c.lineTo(x + 9, y + 22);
    c.lineTo(x + 12, y + 21);
    c.lineTo(x + 8, y + 13);
    c.lineTo(x + 14, y + 13);
    c.closePath();
    c.fillStyle = '#111111';
    c.fill();
    c.strokeStyle = '#ffffff';
    c.lineWidth = 1.5;
    c.stroke();
  }
}
