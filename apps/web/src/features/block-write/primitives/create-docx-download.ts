import { downloadFile } from '@filesystem/download';
import { downloadExportedDocument } from '@service-storage/util/downloadExportedDocument';
import { createSignal } from 'solid-js';
import type { DocxEditor } from './create-docx-editor';

const DOCX_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/**
 * Saving a Word document as a `.docx` from the file menu. The mounted editor
 * saves its live state, unsynced edits included; before it mounts, the server's
 * export is the latest copy. The original is the file as uploaded: the export
 * rebuilds it from the stored parts, which edits never change.
 */
export function createDocxDownload(options: {
  documentId: string;
  fileName: () => string;
  onError: (error: unknown) => void;
}) {
  const [editor, setEditor] = createSignal<DocxEditor>();

  const save = (bytes: Uint8Array, name = options.fileName()) =>
    downloadFile(new Blob([bytes.slice().buffer], { type: DOCX_MIME }), name);

  const download = async () => {
    const current = editor();
    try {
      if (current) {
        await current.idle();
        await save(await current.save());
      } else {
        await save(
          await downloadExportedDocument({ documentId: options.documentId })
        );
      }
    } catch (error) {
      options.onError(error);
    }
  };

  const downloadOriginal = async () => {
    try {
      await save(
        await downloadExportedDocument({ documentId: options.documentId }),
        originalName(options.fileName())
      );
    } catch (error) {
      options.onError(error);
    }
  };

  return { setEditor, save, download, downloadOriginal };
}

/** `Plan.docx` as `Plan (original).docx`, apart from the edited copy. */
function originalName(fileName: string) {
  const dot = fileName.lastIndexOf('.');
  if (dot <= 0) return `${fileName} (original)`;
  return `${fileName.slice(0, dot)} (original)${fileName.slice(dot)}`;
}
