import type { DemoText } from '../world';

/** A seeded comment thread on a document. */
export type DemoCommentSpec = {
  key: string;
  /** The text the thread is anchored to; absent for a Discussion root. */
  phrase?: DemoText;
  author: string;
  text: DemoText;
  /** Hours before now the root was posted. */
  hoursAgo: number;
  resolved?: boolean;
  reactions?: { emoji: string; people: string[] }[];
  replies?: { author: string; text: DemoText; hoursAgo: number }[];
};

/** A seeded document (person keys from `world.ts`). */
export type DemoDocSpec = {
  key: string;
  fileType:
    | 'md'
    | 'canvas'
    | 'spreadsheet'
    | 'pdf'
    | 'docx'
    | 'pptx'
    | 'xlsx'
    | 'png'
    | 'jpg'
    | 'mp4'
    | 'py'
    | 'csv';
  subType?: 'snippet' | 'skill';
  name: DemoText;
  owner: string;
  /** Drive folders this document belongs in, matched by name (DE/EN). */
  folder?: readonly string[];
  createdDaysAgo: number;
  updatedHoursAgo: number;
  /** Hours since Lena last opened it; absent: never. */
  viewedHoursAgo?: number;
  /** Authors in order: who wrote how many top-level blocks, when. */
  history?: { person: string; hoursAgo: number; blocks?: number }[];
  comments?: readonly DemoCommentSpec[];
  /** "Use when …" for skills. */
  skillDescription?: DemoText;
  /** The team's access when Lena is not the owner. */
  teamAccess?: 'view' | 'comment' | 'edit';
  /** Content key in `content/` (defaults to `key`). */
  content?: string;
};
