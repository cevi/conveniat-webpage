/**
 * @jest-environment jsdom
 */
import {
  EntryCancellationField,
  EntryCancellationMenuItem,
} from '@/features/payload-cms/payload-cms/components/entry-cancellation';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type React from 'react';

const mockToast = { success: jest.fn(), error: jest.fn() };
const mockDispatchFields = jest.fn();
const mockOpenModal = jest.fn();
const mockCloseModal = jest.fn();
let mockCancelledAt: string | null;
let mockIsModified = false;

jest.mock('@payloadcms/ui', () => ({
  Banner: ({ children }: { children: React.ReactNode }): React.ReactElement => (
    <div role="status">{children}</div>
  ),
  PopupList: {
    Button: ({
      children,
      onClick,
    }: {
      children: React.ReactNode;
      onClick: () => void;
    }): React.ReactElement => (
      <button type="button" onClick={onClick}>
        {children}
      </button>
    ),
  },
  get toast(): typeof mockToast {
    return mockToast;
  },
  useDocumentInfo: (): unknown => ({
    id: 'e1',
    collectionSlug: 'camp-schedule-entry',
    hasSavePermission: true,
  }),
  useForm: (): unknown => ({ dispatchFields: mockDispatchFields }),
  useFormFields: (select: (state: unknown[]) => unknown): unknown =>
    select([{ cancelledAt: { value: mockCancelledAt } }]),
  useFormModified: (): boolean => mockIsModified,
  useModal: (): unknown => ({
    openModal: mockOpenModal,
    closeModal: mockCloseModal,
    isModalOpen: (): boolean => true,
  }),
  useTranslation: (): unknown => ({ i18n: { language: 'de' } }),
}));

const PREVIEW = {
  title: 'Ballspiele',
  place: 'Spielwiese Mitte',
  start: '2027-07-26T12:00:00.000Z',
  affected: 8,
  reached: 4,
};
const NOW = '2027-07-25T08:00:00.000Z';

const requests: string[] = [];
const answerWith = ({
  preview = PREVIEW,
  refusal,
  isPushSent = true,
}: { preview?: object; refusal?: string; isPushSent?: boolean } = {}): void => {
  globalThis.fetch = jest.fn((_url: string, { method, body }: RequestInit) => {
    requests.push(typeof body === 'string' ? `${String(method)} ${body}` : String(method));
    const answer = (ok: boolean, json: unknown): unknown => ({
      ok,
      json: (): Promise<unknown> => Promise.resolve(json),
    });
    if (method === 'GET') return Promise.resolve(answer(true, preview));
    if (method === 'POST') return Promise.resolve(answer(isPushSent, { notified: 4 }));
    return Promise.resolve(
      refusal === undefined
        ? answer(true, { cancelledAt: mockCancelledAt === null ? NOW : null })
        : answer(false, { errors: [{ message: refusal }] }),
    );
  }) as unknown as typeof fetch;
};
const press = (name: string): void => {
  fireEvent.click(screen.getByRole('button', { name }));
};
const NOTIFY = 'Absagen und 4 Personen benachrichtigen';

beforeEach(() => {
  jest.clearAllMocks();
  requests.length = 0;
  mockCancelledAt = JSON.parse('null') as null;
  mockIsModified = false;
});

describe('the entry in the menu', () => {
  it('offers what the block is not yet', () => {
    const { rerender } = render(<EntryCancellationMenuItem />);
    press('Absagen');
    expect(mockOpenModal).toHaveBeenCalled();

    mockCancelledAt = NOW;
    rerender(<EntryCancellationMenuItem />);
    expect(screen.getByRole('button', { name: 'Absage aufheben' })).toBeInTheDocument();
  });

  it('asks to save first, since the question names what is stored', () => {
    mockIsModified = true;
    render(<EntryCancellationMenuItem />);
    press('Absagen');
    expect(mockOpenModal).not.toHaveBeenCalled();
    expect(mockToast.error).toHaveBeenCalledWith('Speichere zuerst deine Änderungen.');
  });
});

describe('the question', () => {
  it('says what happens and to how many, before anything changes', async () => {
    answerWith();
    render(<EntryCancellationField />);

    expect(await screen.findByText('Ballspiele absagen?')).toBeInTheDocument();
    expect(screen.getByText(/8 Personen haben/)).toHaveTextContent(
      'Mo., 26.07., 14:00 · Spielwiese Mitte Der Block bleibt im Programm',
    );
    expect(requests).toEqual(['GET']);
  });

  it('cancels without a push with "Nur absagen"', async () => {
    answerWith();
    render(<EntryCancellationField />);
    await screen.findByText('Ballspiele absagen?');
    press('Nur absagen');

    await waitFor(() => expect(mockCloseModal).toHaveBeenCalled());
    expect(requests).toEqual(['GET', 'PATCH {"cancelled":true}']);
    expect(mockDispatchFields).toHaveBeenCalledWith(
      expect.objectContaining({ path: 'cancelledAt', value: NOW }),
    );
  });

  it('cancels first and tells people then', async () => {
    answerWith();
    render(<EntryCancellationField />);
    await screen.findByText('Ballspiele absagen?');
    press(NOTIFY);

    await waitFor(() =>
      expect(mockToast.success).toHaveBeenCalledWith('Push an 4 Personen gesendet.'),
    );
    expect(requests).toEqual(['GET', 'PATCH {"cancelled":true}', 'POST']);
  });

  it('sends only the push again when that is what failed', async () => {
    answerWith({ isPushSent: false });
    render(<EntryCancellationField />);
    await screen.findByText('Ballspiele absagen?');
    press(NOTIFY);
    await screen.findByText('Niemand wurde benachrichtigt');

    answerWith();
    requests.length = 0;
    press('Nochmals senden');
    await waitFor(() => expect(mockCloseModal).toHaveBeenCalled());
    expect(requests).toEqual(['POST']);
  });

  it('shows why the block could not be cancelled, and tells nobody', async () => {
    answerWith({ refusal: 'Das folgende Feld ist nicht korrekt: Titel' });
    render(<EntryCancellationField />);
    await screen.findByText('Ballspiele absagen?');
    press(NOTIFY);

    await waitFor(() =>
      expect(mockToast.error).toHaveBeenCalledWith('Das folgende Feld ist nicht korrekt: Titel'),
    );
    expect(requests).not.toContain('POST');
    expect(mockDispatchFields).not.toHaveBeenCalled();
  });

  it('offers no push that would reach nobody', async () => {
    answerWith({ preview: { ...PREVIEW, affected: 0, reached: 0 } });
    render(<EntryCancellationField />);
    await screen.findByText('Ballspiele absagen?');
    expect(screen.queryByText('Nur absagen')).toBeNull();
    press('Absagen');
    await waitFor(() => expect(mockCloseModal).toHaveBeenCalled());
    expect(requests).not.toContain('POST');
  });

  it('asks the same when the cancellation is undone', async () => {
    mockCancelledAt = NOW;
    answerWith();
    render(<EntryCancellationField />);
    expect(screen.getByRole('status')).toHaveTextContent('Abgesagt am So., 25.07., 10:00');
    await screen.findByText('Absage von Ballspiele aufheben?');
    press('Aufheben und 4 Personen benachrichtigen');
    await waitFor(() => expect(mockCloseModal).toHaveBeenCalled());
    expect(requests).toEqual(['GET', 'PATCH {"cancelled":false}', 'POST']);
  });
});
