import type {
  PreprocessInvoke,
  PreprocessResponseData,
} from '@coparse/document-processing-types';

import {
  type ProcessingResultResponseType,
  storageServiceClient,
} from '@service-storage/client';
import { createWebSocketJob, storageWS } from '@service-storage/websocket';

const PREPROCESS_TIMEOUT_MS = 60_000;

/**
 * Term definitions, cross references and overlays for a PDF. Optional: when
 * no job server answers (a self-host without the storage job socket), the PDF
 * opens without them instead of waiting forever.
 */
export async function preprocess({
  documentId,
  documentVersionId,
}: {
  documentId: string;
  documentVersionId: number;
}) {
  try {
    const parseResult = await storageServiceClient.getDocumentProcessingResult({
      documentId,
      type: 'PREPROCESS',
    });
    if (parseResult.isOk()) return parseResult.value.preprocess;
  } catch (e) {
    console.error('preprocess fetch error', e);
  }

  // The socket drops what is sent while it is not open, and a job settles only
  // on a reply.
  if (storageWS.readyState !== WebSocket.OPEN) return undefined;

  const job = createWebSocketJob<
    string,
    ProcessingResultResponseType<'PREPROCESS'>,
    PreprocessInvoke,
    PreprocessResponseData
  >({
    data: {
      documentId,
      documentVersionId,
    },
    action: 'pdf_preprocess',
    processResult: async (_data, jobId) => {
      // any data resonse is a success response
      return jobId;
    },
    handleSuccess: async (jobId) => {
      const result = await storageServiceClient.getJobProcessingResult({
        documentId,
        jobId,
        type: 'PREPROCESS',
      });
      if (result.isErr()) {
        throw result;
      }
      return result.value.preprocess;
    },
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => resolve(undefined), PREPROCESS_TIMEOUT_MS);
  });
  try {
    return await Promise.race([job, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
