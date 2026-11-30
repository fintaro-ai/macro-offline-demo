import { definition as imageBlock } from '@block-image/definition';
import { throwOnErr } from '@core/util/result';
import { fetchBinaryDocumentData } from '@queries/storage/binary-document';
import type { AccessLevel } from '@service-storage/generated/schemas/accessLevel';
import type { DocumentMetadata } from '@service-storage/generated/schemas/documentMetadata';
import { fetchBinary } from '@service-storage/util/fetchBinary';

export type ImageDocumentData = {
  documentMetadata: DocumentMetadata;
  userAccessLevel: AccessLevel;
  file: Blob;
};

/** Native fetches (desktop/mobile) return untyped blobs; browsers sniff raster
 * formats but render an untyped SVG object URL as broken, so type it from the
 * document's file type. */
function withImageMimeType(blob: Blob, fileType: string | null | undefined) {
  if (blob.type) return blob;
  const mimeType =
    imageBlock.accepted[
      (fileType ?? '').toLowerCase() as keyof typeof imageBlock.accepted
    ];
  return mimeType ? new Blob([blob], { type: mimeType }) : blob;
}

export async function loadImageDocument(
  documentId: string
): Promise<ImageDocumentData> {
  const data = await throwOnErr(() => fetchBinaryDocumentData(documentId));
  const blob = await throwOnErr(() => fetchBinary(data.blobUrl, 'blob'));

  return {
    documentMetadata: data.documentMetadata,
    userAccessLevel: data.userAccessLevel,
    file: withImageMimeType(blob, data.documentMetadata.fileType),
  };
}
