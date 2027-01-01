/**
 * @jest-environment jsdom
 */
import { EntryMoveSaveButton } from '@/features/payload-cms/payload-cms/components/entry-move-save-button';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type React from 'react';

const mockSubmit = jest.fn();
const mockToastSuccess = jest.fn();
let mockOperation = 'update';
let mockStatus = 'provisional';
const mockDispatch = jest.fn();
const mockToastError = jest.fn();

const mockFields = (): Record<string, unknown> => ({
  'timeslot.date': '2027-07-24T12:00:00.000Z',
  'timeslot.time': '15:00 - 16:00',
  location: 'p1',
  quartiere: [],
  confirmationStatus: mockStatus,
});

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
  toast: {
    success: (text: string): void => mockToastSuccess(text) as void,
    error: (text: string): void => mockToastError(text) as void,
  },
  useDocumentInfo: (): unknown => ({ id: 'e1', collectionSlug: 'camp-schedule-entry' }),
  useEditDepth: (): number => 1,
  useForm: (): unknown => ({
    submit: mockSubmit,
    dispatchFields: mockDispatch,
    getField: (path: string): unknown => ({ value: mockFields()[path] }),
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
  mockStatus = 'provisional';
  mockSubmit.mockResolvedValue({ res: { ok: true } });
});

const reply = (ok: boolean, value: unknown): Promise<unknown> =>
  Promise.resolve({ ok, status: ok ? 200 : 500, json: () => Promise.resolve(value) });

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

describe('saving a confirmed block', () => {
  const QUESTION = 'Ist die Änderung schon sicher?';
  const confirmations: unknown[] = [];

  /** `changes`, `move` and the confirmation each have an endpoint of their own. */
  const answer = ({
    changes,
    move,
    canConfirm = true,
  }: {
    changes: unknown[] | undefined;
    move?: unknown;
    canConfirm?: boolean;
  }): void => {
    globalThis.fetch = jest.fn((url: string, { body }: RequestInit) => {
      if (url.includes('/confirmation-changes')) return reply(changes !== undefined, { changes });
      if (url.includes('/move')) return reply(true, { move });
      confirmations.push(JSON.parse(body as string));
      return reply(canConfirm, {
        entries: [{ id: 'e1', confirmationStatus: 'confirmed', confirmedAt: 'now' }],
        failed: 0,
      });
    }) as unknown as typeof fetch;
  };
  const TIME = { field: 'time', from: '14:00 - 15:00', to: '15:00 - 16:00' };

  beforeEach(() => {
    mockStatus = 'confirmed';
    confirmations.length = 0;
  });

  it('asks before the save whether the change is confirmed as well', async () => {
    answer({ changes: [TIME] });
    render(<EntryMoveSaveButton />);
    press('Speichern');

    await screen.findByText(QUESTION);
    expect(screen.getByText('14:00–15:00').parentElement).toHaveTextContent(
      'Zeit: 14:00–15:00 → 15:00–16:00',
    );
    expect(mockSubmit).not.toHaveBeenCalled();

    press('Provisorisch speichern');
    await waitFor(() => expect(mockSubmit).toHaveBeenCalledTimes(1));
    expect(confirmations).toEqual([]);
  });

  it('confirms the new state after a save that says so', async () => {
    answer({ changes: [TIME] });
    render(<EntryMoveSaveButton />);
    press('Speichern');
    await screen.findByText(QUESTION);
    press('Bestätigt speichern');

    await waitFor(() => expect(confirmations).toEqual([{ ids: ['e1'], confirmed: true }]));
    expect(mockSubmit).toHaveBeenCalledTimes(1);
    expect(mockDispatch).toHaveBeenCalledWith(
      expect.objectContaining({ path: 'confirmationStatus', value: 'confirmed' }),
    );
  });

  it('still asks whether to tell people, and keeps the first answer', async () => {
    answer({ changes: [TIME], move: MOVE });
    render(<EntryMoveSaveButton />);
    press('Speichern');
    await screen.findByText(QUESTION);
    press('Bestätigt speichern');
    await screen.findByText('Der Beginn wird verschoben');
    expect(mockSubmit).not.toHaveBeenCalled();

    press('Nur speichern');
    await waitFor(() => expect(confirmations).toHaveLength(1));
  });

  it('forgets the first answer when the save is given up', async () => {
    answer({ changes: [TIME] });
    render(<EntryMoveSaveButton />);
    press('Speichern');
    await screen.findByText(QUESTION);
    press('Abbrechen');
    expect(mockSubmit).not.toHaveBeenCalled();

    answer({ changes: [] });
    press('Speichern');
    await waitFor(() => expect(mockSubmit).toHaveBeenCalledTimes(1));
    expect(confirmations).toEqual([]);
  });

  it.each([
    ['nothing a confirmation covers has changed', []],
    ['the answer does not come', undefined],
  ])('saves without the question when %s', async (_case, changes) => {
    answer({ changes });
    render(<EntryMoveSaveButton />);
    press('Speichern');
    await waitFor(() => expect(mockSubmit).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(QUESTION)).not.toBeInTheDocument();
  });

  it('says so when the block is saved but could not be confirmed', async () => {
    answer({ changes: [TIME], canConfirm: false });
    render(<EntryMoveSaveButton />);
    press('Speichern');
    await screen.findByText(QUESTION);
    press('Bestätigt speichern');
    await waitFor(() =>
      expect(mockToastError).toHaveBeenCalledWith(
        'Gespeichert, aber der Block ist noch provisorisch. Bestätige ihn nochmals.',
      ),
    );
  });
});
