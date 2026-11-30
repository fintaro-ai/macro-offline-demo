import { toast } from '@core/component/Toast/Toast';
import { downloadFile } from '@filesystem/download';
import type { PDFDocumentProxy } from 'pdfjs-dist/types/src/display/api';
import { fetchExportedDocx } from '../queries/export-docx';
import { doPrint } from './printUtil';
import { hasMarkup, type PdfMarkup } from './viewed-markup';

type PdfFileActionAuth = {
  isAuthenticated: boolean;
  openLogin: () => void;
};

function requireAuth(auth: PdfFileActionAuth) {
  if (auth.isAuthenticated) return true;
  auth.openLogin();
  return false;
}

async function originalBytes(proxy: PDFDocumentProxy) {
  return (await proxy.getData()) as Uint8Array<ArrayBuffer>;
}

const pdfBlob = (bytes: Uint8Array<ArrayBuffer>) =>
  new Blob([bytes], { type: 'application/pdf' });

/**
 * The PDF as the viewer shows it: the stored file with its markup drawn in and
 * its comments as notes. `annotated` is false when drawing failed and the
 * bytes are the stored file without markup; `skipped` counts items that could
 * not be drawn into an otherwise annotated file.
 */
async function viewedPdf(proxy: PDFDocumentProxy, markup: PdfMarkup) {
  const bytes = await originalBytes(proxy);
  if (!hasMarkup(markup)) {
    return { blob: pdfBlob(bytes), annotated: true, skipped: 0 };
  }
  try {
    const { buildAnnotatedPdf } = await import('./annotated-pdf');
    const annotated = await buildAnnotatedPdf({ bytes, ...markup });
    return {
      // pdf-lib writes the file into a fresh ArrayBuffer.
      blob: pdfBlob(annotated.bytes as Uint8Array<ArrayBuffer>),
      annotated: true,
      skipped: annotated.skipped,
    };
  } catch (error) {
    console.error('Unable to draw the PDF markup', error);
    return { blob: pdfBlob(bytes), annotated: false, skipped: 0 };
  }
}

const PARTLY_DRAWN = 'Some of your markup could not be drawn into the PDF';

export async function printPdfDocument(
  auth: PdfFileActionAuth & {
    documentProxy: PDFDocumentProxy | undefined;
    markup: PdfMarkup;
  }
) {
  if (!requireAuth(auth)) return;
  const proxy = auth.documentProxy;
  if (!proxy) return;
  const { blob, annotated, skipped } = await viewedPdf(proxy, auth.markup);
  if (!annotated) {
    toast.failure(
      'Printing the original PDF without your signatures, markup or comments'
    );
  } else if (skipped > 0) {
    toast.failure(PARTLY_DRAWN);
  }
  return doPrint(blob);
}

export async function downloadPdfDocument(
  auth: PdfFileActionAuth & {
    documentProxy: PDFDocumentProxy | undefined;
    markup: PdfMarkup;
    fileName: string;
  }
) {
  if (!requireAuth(auth)) return;

  const proxy = auth.documentProxy;
  if (!proxy) return toast.failure('Unable to download file');

  const { blob, annotated, skipped } = await viewedPdf(proxy, auth.markup);
  // An unsigned copy must not pass for the signed one, not even after the
  // toast is gone.
  const { saved } = await downloadFile(
    blob,
    annotated ? `${auth.fileName}.pdf` : `${auth.fileName} (original).pdf`
  );
  if (saved && !annotated) {
    toast.failure(
      'Downloaded the original PDF without your signatures, markup or comments'
    );
  } else if (saved && skipped > 0) {
    toast.failure(PARTLY_DRAWN);
  }
}

export async function downloadDocxDocument(
  auth: PdfFileActionAuth & { documentId: string; fileName: string }
) {
  if (!requireAuth(auth)) return;

  const fileNameWithExtension = `${auth.fileName}.docx`;

  try {
    const blob = await fetchExportedDocx(auth.documentId);
    const { saved } = await downloadFile(blob, fileNameWithExtension);
    if (saved) toast.success('File downloaded successfully');
  } catch (error) {
    console.error('Download failed:', error);
    toast.failure('Failed to download file');
  }
}
