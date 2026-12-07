/**
 * Studio drafts and the frames that show them.
 *
 * Edits in the Branding Studio are a draft until someone applies them: the
 * studio's context keeps one draft per kit here, in localStorage, so a draft
 * survives closing the studio and a reload, and the studio's device frames
 * (other documents) can show it. Only the page that edits writes drafts.
 *
 * A device frame names which version it shows with `?demo-frame-kit=`:
 * `draft` (the draft of the applied kit, else the kit as saved) or `saved`
 * (the kit as saved: the "before" of a before/after). Such a frame only
 * follows: it never writes the boot snapshot, the saved kits or a brand
 * request, so a preview cannot change what the page or other tabs show.
 *
 * The drafts sit under the world prefix, like the boot snapshot, so a demo
 * reset clears them with the brand state; a language switch keeps them.
 */
import { LOCAL_STORAGE_WORLD_PREFIX } from '../../store/persistence';
import { readKit } from './schema';
import type { BrandKit } from './types';

export const STUDIO_DRAFTS_KEY = `${LOCAL_STORAGE_WORLD_PREFIX}studio-drafts`;
export const FRAME_KIT_PARAM = 'demo-frame-kit';

export type FrameKit = 'draft' | 'saved';

/** Which version this document shows, when it is a studio frame that names one. */
export function frameKit(): FrameKit | undefined {
  if (typeof window === 'undefined' || window.parent === window) return;
  const value = new URLSearchParams(location.search).get(FRAME_KIT_PARAM);
  return value === 'draft' || value === 'saved' ? value : undefined;
}

/** Every saved draft, by kit id; unreadable entries are dropped. */
export function readDrafts(): Record<string, BrandKit> {
  try {
    const raw = localStorage.getItem(STUDIO_DRAFTS_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : undefined;
    if (typeof parsed !== 'object' || parsed === null) return {};
    const drafts: Record<string, BrandKit> = {};
    for (const [id, value] of Object.entries(parsed)) {
      const kit = readKit(value);
      if (kit && kit.id === id) drafts[id] = kit;
    }
    return drafts;
  } catch {
    return {};
  }
}

/** Saves the drafts (an empty map removes the key). */
export function writeDrafts(drafts: Record<string, BrandKit>): void {
  try {
    if (Object.keys(drafts).length === 0) {
      localStorage.removeItem(STUDIO_DRAFTS_KEY);
    } else {
      localStorage.setItem(STUDIO_DRAFTS_KEY, JSON.stringify(drafts));
    }
  } catch {
    // Full storage: the draft still shows on this page, not in the frames.
  }
}
