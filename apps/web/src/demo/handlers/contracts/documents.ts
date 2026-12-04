/**
 * The bytes of Contracts documents. Seeded packets hold the demo's own PDFs
 * (`assets/contracts/<key>.<locale>.pdf`, written by `source/build.py`);
 * a PDF the visitor adds is kept in the page's file store, bucket
 * `contracts`, and in memory while the page is open.
 */
import manifest from '../../assets/contracts/manifest.json';
import { indexedDbFileSource } from '../../runtime/files';
import type { ContractDocumentRow } from './model';

const SHIPPED = import.meta.glob<string>('../../assets/contracts/*.pdf', {
  query: '?url',
  import: 'default',
});

/** A field's box as fractions of its page. */
type Box = { xPct: number; yPct: number; widthPct: number; heightPct: number };

/** Where the signature block of one party sits on a shipped PDF. */
export type PartyBoxes = {
  signature: Box;
  full_name: Box;
  text: Box;
  date_signed: Box;
};

export type ShippedPdf = {
  pageCount: number;
  sha256: string;
  /** Zero-based page that holds the signature block. */
  signaturePage: number;
  title: string;
  boxes: { customer: PartyBoxes; provider: PartyBoxes };
};

/** The shipped PDFs, by `<key>.<locale>`. */
export const SHIPPED_PDFS: Record<string, ShippedPdf> = manifest;

const UPLOADS = indexedDbFileSource('contracts');
/** Uploads of this page, so a store that is not there still serves them. */
const HELD = new Map<string, Blob>();

const PDF = 'application/pdf';

async function shippedBlob(asset: string): Promise<Blob | undefined> {
  const entry = Object.entries(SHIPPED).find(([path]) =>
    path.endsWith(`/${asset}.pdf`)
  );
  if (!entry) return undefined;
  const url = await entry[1]();
  const response = await fetch(url);
  if (!response.ok) return undefined;
  return new Blob([await response.arrayBuffer()], { type: PDF });
}

/** Keep the bytes of a PDF the visitor added. */
export async function keepUpload(
  key: string,
  bytes: ArrayBuffer
): Promise<void> {
  const blob = new Blob([bytes], { type: PDF });
  HELD.set(key, blob);
  try {
    await UPLOADS.put(key, blob);
  } catch {
    // Without a file store the upload lives as long as the page.
  }
}

/** Forget the bytes of a PDF the visitor added. */
export async function dropUpload(key: string): Promise<void> {
  HELD.delete(key);
  try {
    await UPLOADS.remove(key);
  } catch {
    // Nothing was stored.
  }
}

/** A document's bytes, wherever they are kept. */
export async function documentBytes(
  document: ContractDocumentRow
): Promise<Blob | undefined> {
  if (document.asset) return shippedBlob(document.asset);
  if (!document.blobKey) return undefined;
  const held = HELD.get(document.blobKey);
  if (held) return held;
  try {
    return await UPLOADS.get(document.blobKey);
  } catch {
    return undefined;
  }
}
