/** @jest-environment jsdom */
import { CeviDatabaseSessionActions } from '@/features/payload-cms/payload-cms/cevidb-session/cevidb-session-actions';
import { ceviDatabaseSessionTexts as texts } from '@/features/payload-cms/payload-cms/cevidb-session/cevidb-session-texts';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type React from 'react';

const closeModal = jest.fn();

jest.mock('next/navigation', () => ({ useRouter: (): unknown => ({ refresh: jest.fn() }) }));
jest.mock('@payloadcms/ui', () => ({
  Banner: ({ children }: React.PropsWithChildren): React.ReactNode => <p>{children}</p>,
  Button: ({
    children,
    disabled,
    onClick,
  }: React.PropsWithChildren<{ disabled?: boolean; onClick: () => void }>): React.ReactNode => (
    <button type="button" disabled={disabled} onClick={onClick}>
      {children}
    </button>
  ),
  Drawer: ({ children }: React.PropsWithChildren): React.ReactNode => <section>{children}</section>,
  TextareaInput: ({
    label,
    onChange,
    value,
  }: {
    label: string;
    onChange: React.ChangeEventHandler<HTMLTextAreaElement>;
    value: string;
  }): React.ReactNode => <textarea aria-label={label} onChange={onChange} value={value} />,
  toast: { success: jest.fn(), warning: jest.fn(), error: jest.fn() },
  useModal: (): unknown => ({ closeModal, openModal: jest.fn() }),
}));

const URL = '/api/globals/registration-management';
const COOKIE = '_session_id=abc; remember_person_token=xyz';

const mockFetch = (state: string): jest.Mock => {
  const request = jest.fn((url: string) =>
    Promise.resolve({ ok: true, json: () => Promise.resolve(url === URL ? {} : { state }) }),
  );
  globalThis.fetch = request as unknown as typeof fetch;
  return request;
};

const saveCookie = (cookie: string): void => {
  render(<CeviDatabaseSessionActions hasCookie url={URL} host="db.cevi.ch" locale="de" />);
  fireEvent.change(screen.getByLabelText(texts.stepPaste.de), { target: { value: cookie } });
  fireEvent.click(screen.getByText(texts.save.de));
};

describe('storing a Cevi.DB cookie', () => {
  beforeEach(() => closeModal.mockClear());

  it('saves the cookie, checks it and closes the drawer', async () => {
    const request = mockFetch('alive');
    saveCookie(` ${COOKIE}\n`);

    await waitFor(() => expect(closeModal).toHaveBeenCalled());
    expect(request.mock.calls.map(([url]) => url as string)).toEqual([URL, `${URL}/check`]);
    expect(request.mock.calls[0]).toEqual([
      URL,
      expect.objectContaining({ body: JSON.stringify({ browserCookie: COOKIE }) }),
    ]);
  });

  it('keeps the drawer open and says so when Cevi.DB refuses the cookie', async () => {
    mockFetch('expired');
    saveCookie(COOKIE);

    expect(await screen.findByText(texts.savedExpired.de)).toBeTruthy();
    expect(closeModal).not.toHaveBeenCalled();
  });

  it('sends nothing when the pasted text is not the whole header', async () => {
    const request = mockFetch('alive');
    saveCookie('remember_person_token=xyz');

    expect(await screen.findByText(/«_session_id» fehlt/)).toBeTruthy();
    expect(request).not.toHaveBeenCalled();
  });
});
