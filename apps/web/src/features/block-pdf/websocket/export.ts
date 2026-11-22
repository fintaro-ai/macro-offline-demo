import type {
  Export,
  ExportResponseData,
} from '@coparse/document-processing-types';
import { blockAcceptedFileExtensionToMimeType } from '@core/constant/allBlocks';
import { type EphemeralFile, makeFile } from '@filesystem/file';
import { fetchBinary } from '@service-storage/util/fetchBinary';
import { createWebSocketJob, storageWS } from '@service-storage/websocket';

const EXPORT_TIMEOUT_MS = 60_000;

export function exportPdf({
  documentId,
  fileName,
}: {
  documentId: string;
  fileName: string;
}) {
  // The socket drops what is sent while it is not open, and a job settles only
  // on a reply, so the export would wait forever.
  if (storageWS.readyState !== WebSocket.OPEN) {
    return Promise.reject(new Error('The PDF export service is not connected'));
  }
  const job = createWebSocketJob<
    Blob,
    EphemeralFile,
    Export,
    ExportResponseData
  >({
    data: {
      documentId,
    },
    action: 'pdf_export',
    processResult: async (data) => {
      const blob = await fetchBinary(data.resultUrl, 'blob');
      if (blob.isErr()) {
        console.error('unable to retrieve blob', blob.error);
        return undefined;
      }
      return blob.value;
    },
    handleSuccess: async (blob) => {
      return makeFile({
        fileBits: [blob],
        handle: undefined,
        fileName,
        options: {
          type: blockAcceptedFileExtensionToMimeType['pdf'],
          lastModified: Date.now(),
        },
      });
    },
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error('The PDF export service did not answer')),
      EXPORT_TIMEOUT_MS
    );
  });
  return Promise.race([job, timeout]).finally(() => clearTimeout(timer));
}
