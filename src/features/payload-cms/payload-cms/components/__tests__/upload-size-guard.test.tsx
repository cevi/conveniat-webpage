/**
 * @jest-environment jsdom
 */
import { UploadSizeGuard } from '@/features/payload-cms/payload-cms/components/upload-size-guard';
import {
  MAX_DOCUMENT_FILE_BYTES,
  MAX_UPLOAD_FILE_BYTES,
} from '@/features/payload-cms/payload-cms/utils/upload-size-limit';
import { fireEvent, render, screen } from '@testing-library/react';

const mockToastError = jest.fn();
let mockLanguage = 'de';

jest.mock('@payloadcms/ui', () => ({
  toast: {
    error: (message: string): void => {
      mockToastError(message);
    },
  },
  useConfig: (): unknown => ({
    config: {
      collections: [
        { slug: 'documents', upload: {} },
        { slug: 'form_collection', upload: {} },
        { slug: 'generic-page' },
      ],
    },
  }),
  useTranslation: (): unknown => ({ i18n: { language: mockLanguage } }),
}));

const fileOfSize = (name: string, size: number, type = 'application/pdf'): File => {
  const file = new File([''], name, { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
};

const renderUploadField = (onFile: (file: File | undefined) => void): HTMLInputElement => {
  render(
    <UploadSizeGuard>
      <input
        type="file"
        aria-label="upload"
        onChange={(event) => onFile(event.target.files?.[0])}
      />
    </UploadSizeGuard>,
  );
  return screen.getByLabelText<HTMLInputElement>('upload');
};

describe('UploadSizeGuard', () => {
  beforeEach(() => {
    mockToastError.mockReset();
    mockLanguage = 'de';
    globalThis.history.replaceState({}, '', '/admin');
  });

  it('lets a file within the limit through to the upload field', () => {
    const onFile = jest.fn();
    const input = renderUploadField(onFile);

    fireEvent.change(input, {
      target: { files: [fileOfSize('lagerplan.pdf', MAX_DOCUMENT_FILE_BYTES)] },
    });

    expect(onFile).toHaveBeenCalledWith(expect.objectContaining({ name: 'lagerplan.pdf' }));
    expect(mockToastError).not.toHaveBeenCalled();
  });

  it('keeps a file above the limit from the upload field and says why, in German', () => {
    const onFile = jest.fn();
    const input = renderUploadField(onFile);

    fireEvent.change(input, {
      target: { files: [fileOfSize('lagerfilm.mp4', 1.25 * 1024 * 1024 * 1024)] },
    });

    expect(onFile).not.toHaveBeenCalled();
    expect(mockToastError).toHaveBeenCalledWith(
      '«lagerfilm.mp4» ist 1.25\u00A0GB gross. Erlaubt sind höchstens 1\u00A0GB pro Datei.',
    );
  });

  it('keeps the lower limit for an image, which the server has to load', () => {
    const onFile = jest.fn();
    const input = renderUploadField(onFile);

    fireEvent.change(input, {
      target: { files: [fileOfSize('lagerfoto.png', MAX_UPLOAD_FILE_BYTES * 2, 'image/png')] },
    });

    expect(onFile).not.toHaveBeenCalled();
    expect(mockToastError).toHaveBeenCalledWith(
      '«lagerfoto.png» ist 200\u00A0MB gross. Erlaubt sind höchstens 100\u00A0MB pro Datei.',
    );
  });

  it.each([
    ['/admin/collections/documents', undefined, true],
    ['/admin/collections/form_collection', undefined, false],
    ['/admin/collections/form_collection/create', 'form_collection', false],
    // a page has fields for documents, and opens them in a drawer
    ['/admin/collections/generic-page/1', 'generic-page', true],
    ['/admin/collections/form_collection/1', 'documents', true],
    ['/admin/collections/documents/1', 'form_collection', false],
  ])('on %s, in the edit view of %s, takes a PDF of 200 MB: %s', (path, editView, taken) => {
    globalThis.history.replaceState({}, '', path);
    const onFile = jest.fn();
    render(
      <UploadSizeGuard>
        <main className={editView === undefined ? '' : `collection-edit--${editView}`}>
          <input type="file" aria-label="upload" onChange={onFile} />
        </main>
      </UploadSizeGuard>,
    );

    fireEvent.change(screen.getByLabelText('upload'), {
      target: { files: [fileOfSize('lagerplan.pdf', MAX_UPLOAD_FILE_BYTES * 2)] },
    });

    expect(onFile).toHaveBeenCalledTimes(taken ? 1 : 0);
    expect(mockToastError.mock.calls).toEqual(
      taken
        ? []
        : [
            [
              '«lagerplan.pdf» ist 200\u00A0MB gross. Erlaubt sind höchstens 100\u00A0MB pro Datei.',
            ],
          ],
    );
  });

  it.each([
    [
      'fr',
      '«\u00A0lagerfilm.mp4\u00A0» fait 1,25\u00A0Go. La taille maximale est de 1\u00A0Go par fichier.',
    ],
    ['en', '“lagerfilm.mp4” is 1.25\u00A0GB. Files can be at most 1\u00A0GB.'],
  ])('speaks the admin panel language %s', (language, message) => {
    mockLanguage = language;
    const input = renderUploadField(jest.fn());

    fireEvent.change(input, {
      target: { files: [fileOfSize('lagerfilm.mp4', 1.25 * 1024 * 1024 * 1024)] },
    });

    expect(mockToastError).toHaveBeenCalledWith(message);
  });

  it('refuses an oversized file dropped anywhere in the panel', () => {
    renderUploadField(jest.fn());
    const drop = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(drop, 'dataTransfer', {
      value: { files: [fileOfSize('lagerfilm.mp4', MAX_DOCUMENT_FILE_BYTES + 1)] },
    });

    document.body.dispatchEvent(drop);

    expect(drop.defaultPrevented).toBe(true);
    expect(mockToastError).toHaveBeenCalledTimes(1);
  });
});
