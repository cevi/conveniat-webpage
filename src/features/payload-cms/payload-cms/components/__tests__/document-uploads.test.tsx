/**
 * @jest-environment jsdom
 */
import { DocumentUploads } from '@/features/payload-cms/payload-cms/components/document-uploads';
import { render } from '@testing-library/react';

type Handler = (args: { file: File; updateFilename: (name: string) => void }) => Promise<unknown>;

let mockHandler: Handler;
const mockUploadDocument = jest.fn();
const mockSetUploadHandler = ({ handler }: { handler: Handler }): void => {
  mockHandler = handler;
};

jest.mock('@payloadcms/ui', () => ({
  toast: { error: jest.fn(), loading: jest.fn(), dismiss: jest.fn() },
  useTranslation: (): unknown => ({ i18n: { language: 'de' } }),
  useUploadHandlers: (): unknown => ({ setUploadHandler: mockSetUploadHandler }),
}));
jest.mock('@/features/payload-cms/payload-cms/utils/upload-document', () => ({
  uploadDocument: (): unknown => mockUploadDocument() as unknown,
  UploadRefusedError: class extends Error {},
}));

const asksBeforeLeaving = (): boolean => {
  const event = new Event('beforeunload', { cancelable: true });
  globalThis.dispatchEvent(event);
  return event.defaultPrevented;
};

describe('DocumentUploads', () => {
  it('asks before leaving until the last of several uploads is over', async () => {
    Object.defineProperty(globalThis.crypto, 'randomUUID', {
      value: () => 'id',
      configurable: true,
    });
    const finish: (() => void)[] = [];
    mockUploadDocument.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish.push(() => resolve({ signedReceipt: 'receipt', filename: 'plan.pdf' }));
        }),
    );
    render(
      <DocumentUploads>
        <p>Admin</p>
      </DocumentUploads>,
    );
    const file = new File(['x'], 'plan.pdf');
    const first = mockHandler({ file, updateFilename: jest.fn() });
    const second = mockHandler({ file, updateFilename: jest.fn() });

    finish[0]?.();
    await first;
    expect(asksBeforeLeaving()).toBe(true);

    finish[1]?.();
    await second;
    expect(asksBeforeLeaving()).toBe(false);
  });
});
