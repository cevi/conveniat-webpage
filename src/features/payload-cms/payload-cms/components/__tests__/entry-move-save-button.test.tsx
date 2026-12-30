/**
 * @jest-environment jsdom
 */
import { EntryMoveSaveButton } from '@/features/payload-cms/payload-cms/components/entry-move-save-button';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type React from 'react';

const mockSubmit = jest.fn();
const mockToastSuccess = jest.fn();
let mockOperation = 'update';

jest.mock('@payloadcms/ui', () => ({
  FormSubmit: ({
    children,
    onClick,
    disabled,
  }: {
    children: React.ReactNode;
    onClick: () => void;
    disabled: boolean;
  }): React.ReactElement => (
    <button type="button" onClick={onClick} disabled={disabled}>
      {children}
    </button>
  ),
  toast: { success: (text: string): void => mockToastSuccess(text) as void },
  useDocumentInfo: (): unknown => ({ id: 'e1', collectionSlug: 'camp-schedule-entry' }),
  useEditDepth: (): number => 1,
  useForm: (): unknown => ({
    submit: mockSubmit,
    getField: (path: string): unknown => ({
      value: path === 'timeslot.date' ? '2027-07-24T12:00:00.000Z' : '15:00 - 16:00',
    }),
  }),
  useFormModified: (): boolean => true,
  useHotkey: jest.fn(),
  useOperation: (): string => mockOperation,
  useTranslation: (): unknown => ({ i18n: { language: 'de' }, t: (): string => 'Speichern' }),
}));

const MOVE = {
  from: '2027-07-24T12:00:00.000Z',
  to: '2027-07-24T13:00:00.000Z',
  affected: 42,
  reached: 37,
};

const requests: string[] = [];
const answerWith = (move: unknown, isPushSent = true): void => {
  globalThis.fetch = jest.fn((_url: string, { method }: RequestInit) => {
    requests.push(String(method));
    return Promise.resolve(
      method === 'POST'
        ? {
            ok: isPushSent,
            status: 500,
            json: (): Promise<unknown> => Promise.resolve({ notified: 37 }),
          }
        : { ok: true, json: (): Promise<unknown> => Promise.resolve({ move }) },
    );
  }) as unknown as typeof fetch;
};

const press = (name: string): void => {
  fireEvent.click(screen.getByRole('button', { name }));
};
const NOTIFY = 'Speichern und 37 Personen benachrichtigen';

beforeEach(() => {
  jest.clearAllMocks();
  requests.length = 0;
  mockOperation = 'update';
  mockSubmit.mockResolvedValue({ res: { ok: true } });
});

describe('saving a block', () => {
  it('asks before anything is saved, with how many people get a push', async () => {
    answerWith(MOVE);
    render(<EntryMoveSaveButton />);
    press('Speichern');

    expect(await screen.findByText(/42 Personen haben/)).toHaveTextContent(
      'Sa., 24.07., 14:00 → Sa., 24.07., 15:00',
    );
    expect(screen.getByRole('button', { name: NOTIFY })).toBeEnabled();
    expect(mockSubmit).not.toHaveBeenCalled();
  });

  it('saves and then sends once when the editor chooses to notify', async () => {
    answerWith(MOVE);
    render(<EntryMoveSaveButton />);
    press('Speichern');
    await screen.findByRole('button', { name: NOTIFY });
    press(NOTIFY);

    await waitFor(() =>
      expect(mockToastSuccess).toHaveBeenCalledWith('Push an 37 Personen gesendet.'),
    );
    expect(mockSubmit).toHaveBeenCalledTimes(1);
    expect(requests).toEqual(['GET', 'POST']);
  });

  it('sends nothing with "Nur speichern", and nothing is saved with "Abbrechen"', async () => {
    answerWith(MOVE);
    render(<EntryMoveSaveButton />);
    press('Speichern');
    await screen.findByRole('button', { name: NOTIFY });
    press('Abbrechen');
    expect(mockSubmit).not.toHaveBeenCalled();

    press('Speichern');
    await screen.findByRole('button', { name: NOTIFY });
    press('Nur speichern');
    await waitFor(() => expect(mockSubmit).toHaveBeenCalledTimes(1));
    expect(requests).not.toContain('POST');
  });

  it('sends nothing when the save is refused', async () => {
    answerWith(MOVE);
    mockSubmit.mockResolvedValue({ res: { ok: false } });
    render(<EntryMoveSaveButton />);
    press('Speichern');
    await screen.findByRole('button', { name: NOTIFY });
    press(NOTIFY);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Speichern' })).toBeEnabled());
    expect(requests).toEqual(['GET']);
  });

  it('offers to send again when the block is saved but the push failed', async () => {
    answerWith(MOVE, false);
    render(<EntryMoveSaveButton />);
    press('Speichern');
    await screen.findByRole('button', { name: NOTIFY });
    press(NOTIFY);
    await screen.findByText('Gespeichert, aber niemand wurde benachrichtigt');

    answerWith(MOVE);
    press('Nochmals senden');
    await waitFor(() => expect(mockToastSuccess).toHaveBeenCalled());
    expect(mockSubmit).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['the start stays', undefined],
    ['a push would reach nobody', { ...MOVE, reached: 0 }],
  ])('saves without a question when %s', async (_case, move) => {
    answerWith(move);
    render(<EntryMoveSaveButton />);
    press('Speichern');
    await waitFor(() => expect(mockSubmit).toHaveBeenCalledTimes(1));
    expect(screen.queryByText('Nur speichern')).not.toBeInTheDocument();
  });

  it('creates a new block without asking', async () => {
    mockOperation = 'create';
    answerWith(MOVE);
    render(<EntryMoveSaveButton />);
    press('Speichern');
    await waitFor(() => expect(mockSubmit).toHaveBeenCalledTimes(1));
    expect(requests).toEqual([]);
  });
});
