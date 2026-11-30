/**
 * Highlights and their discussions on seeded PDFs (AGB 2027, the Donautal
 * proposal): `docs_pdf_anchors` rows plus threads anchored with
 * `pdf_highlight`.
 */
import type { DemoWorld } from '../../store/types';
import type { DemoSeedContext } from '../registry';
import { DEMO_PEOPLE } from '../world';
import { expandCommentMentions } from './rows';

type Highlight = {
  key: string;
  doc: string;
  page: number;
  /** Rectangles in PDF points on an A4 page (595 × 842). */
  rects: [number, number, number, number][];
  text: { de: string; en: string };
  color: [number, number, number];
  author: string;
  comment: { de: string; en: string };
  hoursAgo: number;
  replies?: { author: string; text: { de: string; en: string }; hoursAgo: number }[];
};

const HIGHLIGHTS: Highlight[] = [
  {
    key: 'agb-preis',
    doc: 'agb-2027',
    page: 2,
    rects: [[51, 128, 493, 14]],
    text: {
      de: 'einmal jährlich entsprechend dem Verbraucherpreisindex (VPI 2020) anzupassen',
      en: 'once a year in line with the consumer price index (CPI 2020)',
    },
    color: [255, 214, 0],
    author: 'anna',
    comment: {
      de: 'Für Deutschland sollten wir zusätzlich den VPI des Statistischen Bundesamts nennen. @lena bitte mit der Kanzlei Pichler abstimmen.',
      en: 'For Germany we should also name the Federal Statistical Office’s CPI. @lena please check with Kanzlei Pichler.',
    },
    hoursAgo: 52,
    replies: [
      {
        author: 'lena',
        text: {
          de: 'Ist an Dr. Hartl weitergeleitet, Rückmeldung kommt diese Woche.',
          en: 'Forwarded to Dr Hartl, answer expected this week.',
        },
        hoursAgo: 49,
      },
    ],
  },
  {
    key: 'agb-haftung',
    doc: 'agb-2027',
    page: 2,
    rects: [[51, 300, 493, 14]],
    text: {
      de: 'höchstens jedoch auf die Entgelte der letzten zwölf Monate',
      en: 'at most to the fees of the last twelve months',
    },
    color: [120, 200, 255],
    author: 'max',
    comment: {
      de: 'Enterprise-Kunden verhandeln hier oft das Doppelte. Sollen wir das als Option im Angebot zulassen?',
      en: 'Enterprise customers often negotiate double this. Should we allow it as an option in proposals?',
    },
    hoursAgo: 30,
  },
  {
    key: 'donautal-summe',
    doc: 'angebot-donautal-pdf',
    page: 1,
    rects: [[51, 590, 493, 16]],
    text: { de: 'Summe erstes Vertragsjahr netto', en: 'Total first contract year, net' },
    color: [140, 230, 140],
    author: 'sophie',
    comment: {
      de: 'Herr Ebner hat bestätigt, dass dieser Betrag im Budget 2027 eingeplant ist.',
      en: 'Mr Ebner confirmed this amount is planned in the 2027 budget.',
    },
    hoursAgo: 20,
  },
];

function userId(key: string): string {
  return DEMO_PEOPLE.find((person) => person.key === key)?.userId ?? DEMO_PEOPLE[0]!.userId;
}

export function seedPdfAnnotations(world: DemoWorld, ctx: DemoSeedContext): void {
  const anchors = (world.tables.docs_pdf_anchors ??= {});
  const messages = (world.tables.docs_messages ??= {});
  const threads = (world.tables.docs_threads ??= {});
  for (const item of HIGHLIGHTS) {
    const documentId = ctx.ids.uuid(`doc:${item.doc}`);
    const anchorId = ctx.ids.uuid(`pdf-anchor:${item.key}`);
    const rootId = ctx.ids.uuid(`pdf-comment:${item.key}`);
    const at = ctx.at({ hours: -item.hoursAgo });
    const owner = userId(item.author);
    anchors[anchorId] = {
      id: anchorId,
      documentId,
      anchorType: 'highlight',
      anchor: {
        owner,
        page: item.page,
        pageViewportWidth: 595,
        pageViewportHeight: 842,
        highlightRects: item.rects.map(([left, top, width, height], index) => ({
          id: index,
          left,
          top,
          width,
          height,
        })),
        highlightType: 1,
        red: item.color[0],
        green: item.color[1],
        blue: item.color[2],
        alpha: 0.35,
        text: ctx.text(item.text),
        rootId,
        createdAt: at,
        updatedAt: at,
      },
    };
    const root = expandCommentMentions(ctx.text(item.comment));
    messages[rootId] = {
      id: rootId,
      documentId,
      parent: { type: 'document', id: documentId },
      sender_id: owner,
      content: root.content,
      mentions: root.mentions,
      attachments: [],
      reactions: [],
      created_at: at,
      updated_at: at,
      kind: 'message',
      visibility: { type: 'public' },
    };
    for (const [index, reply] of (item.replies ?? []).entries()) {
      const id = ctx.ids.uuid(`pdf-comment:${item.key}:${index}`);
      const replyAt = ctx.at({ hours: -reply.hoursAgo });
      const body = expandCommentMentions(ctx.text(reply.text));
      messages[id] = {
        id,
        documentId,
        parent: { type: 'document', id: documentId },
        sender_id: userId(reply.author),
        content: body.content,
        mentions: body.mentions,
        attachments: [],
        reactions: [],
        created_at: replyAt,
        updated_at: replyAt,
        thread_id: rootId,
        kind: 'message',
        visibility: { type: 'public' },
      };
    }
    threads[rootId] = {
      id: rootId,
      documentId,
      root_id: rootId,
      user_id: owner,
      created_at: at,
      updated_at: at,
      resolved: false,
      anchor: { type: 'pdf_highlight', anchor_id: anchorId, marked_text: ctx.text(item.text) },
      visibility: { type: 'public' },
    };
  }
}
