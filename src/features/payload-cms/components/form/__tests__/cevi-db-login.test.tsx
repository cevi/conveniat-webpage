/**
 * @jest-environment jsdom
 */

import { CeviDatabaseLogin } from '@/features/payload-cms/components/form/cevi-db-login';
import { SaveFormDraftContext } from '@/features/payload-cms/components/form/hooks/use-form-draft';
import { flushPersonalData } from '@/lib/flush-personal-data';
import { fetchSessionVerdict } from '@/utils/session-verdict';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { signIn, signOut } from 'next-auth/react';
import type React from 'react';
import { FormProvider, useForm } from 'react-hook-form';

jest.mock('@/config/environment-variables', () => ({ environmentVariables: {} }));
jest.mock('@/hooks/use-current-locale', () => ({
  useCurrentLocale: (): string => 'de',
}));
jest.mock('next-auth/react', () => ({
  useSession: (): object => ({
    data: { user: { name: 'Lena Muster', email: 'lena@example.ch', uuid: 'user-a' } },
  }),
  getProviders: jest.fn(() => Promise.resolve({ 'cevi-db': {} })),
  getCsrfToken: jest.fn(() => Promise.resolve('token')),
  signIn: jest.fn(() => Promise.resolve()),
  signOut: jest.fn(() => Promise.resolve()),
}));
jest.mock('@/utils/session-verdict', () => ({
  fetchSessionVerdict: jest.fn(),
}));
jest.mock('@/components/ui/typography/subheading-h3', () => ({
  SubheadingH3: 'h3',
}));
jest.mock('@/lib/flush-personal-data', () => ({
  flushPersonalData: jest.fn(),
}));

/** What the server says about the session while it cannot be reached. */
const noAnswer = undefined;

const FormWithCache: React.FC<{ children: React.ReactNode; queryClient: QueryClient }> = ({
  children,
  queryClient,
}) => {
  const methods = useForm();
  return (
    <QueryClientProvider client={queryClient}>
      <FormProvider {...methods}>{children}</FormProvider>
    </QueryClientProvider>
  );
};

/** Renders the login field for a signed-in user whose chats are in the query cache. */
const renderSignedIn = (): QueryClient => {
  const queryClient = new QueryClient();
  queryClient.setQueryData(['chat', 'chats'], ['a chat of the previous user']);
  render(
    <FormWithCache queryClient={queryClient}>
      <CeviDatabaseLogin name="participant" />
    </FormWithCache>,
  );
  return queryClient;
};

const savedDraft = jest.fn();
const FormWithDraft: React.FC = () => {
  const methods = useForm({
    defaultValues: { participant: '', vorname: '', notiz: 'vegetarisch' },
  });
  return (
    <QueryClientProvider client={new QueryClient()}>
      <SaveFormDraftContext.Provider value={() => void savedDraft(methods.getValues())}>
        <FormProvider {...methods}>
          <CeviDatabaseLogin
            name="participant"
            fieldMapping={[{ jwtField: 'name', formField: 'vorname' }]}
          />
        </FormProvider>
      </SaveFormDraftContext.Provider>
    </QueryClientProvider>
  );
};

describe('switching the Cevi.DB login in a form', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(fetchSessionVerdict).mockResolvedValue('expired');
  });

  it("drops the previous user's cached data once they are signed out", async () => {
    const queryClient = renderSignedIn();

    fireEvent.click(screen.getByRole('button', { name: 'Benutzer wechseln' }));

    await waitFor(
      () => {
        expect(signIn).toHaveBeenCalled();
      },
      { timeout: 3000 },
    );
    expect(flushPersonalData).toHaveBeenCalledWith({ clearCachedPages: true });
    // the persister would otherwise write the in-memory cache straight back to IndexedDB
    expect(queryClient.getQueryData(['chat', 'chats'])).toBeUndefined();
  });

  it('keeps the data of a user who could not be signed out, for example offline', async () => {
    jest.mocked(signOut).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    jest.mocked(fetchSessionVerdict).mockResolvedValue(noAnswer);
    const queryClient = renderSignedIn();

    fireEvent.click(screen.getByRole('button', { name: 'Benutzer wechseln' }));

    await waitFor(() => {
      expect(signOut).toHaveBeenCalled();
    });
    expect(flushPersonalData).not.toHaveBeenCalled();
    expect(queryClient.getQueryData(['chat', 'chats'])).toEqual(['a chat of the previous user']);
  });

  it('keeps the answers, but not what the login of the previous person filled in', async () => {
    render(<FormWithDraft />);

    fireEvent.click(screen.getByRole('button', { name: 'Benutzer wechseln' }));

    await waitFor(() => expect(signIn).toHaveBeenCalled(), { timeout: 3000 });
    expect(savedDraft).toHaveBeenCalledWith({
      participant: '',
      vorname: '',
      notiz: 'vegetarisch',
    });
    // signing out drops every draft, so it has to be saved after that
    expect(savedDraft.mock.invocationCallOrder[0]).toBeGreaterThan(
      jest.mocked(flushPersonalData).mock.invocationCallOrder[0] ?? Infinity,
    );
  });
});
