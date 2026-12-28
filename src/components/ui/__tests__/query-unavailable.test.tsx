/**
 * @jest-environment jsdom
 */
import { QueryUnavailable } from '@/components/ui/query-unavailable';
import { onlineManager, QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type React from 'react';

const Screen: React.FC<{ load: () => Promise<string>; onRetry?: () => void }> = ({
  load,
  onRetry,
}) => {
  const query = useQuery({ queryKey: ['screen'], queryFn: load, retry: false, staleTime: 0 });
  return (
    <>
      {query.data}
      <QueryUnavailable
        query={query}
        errorTitle="Das Programm konnte nicht geladen werden"
        {...(onRetry && { onRetry })}
        locale="de"
      />
    </>
  );
};

const renderScreen = (load: () => Promise<string>, onRetry?: () => void): void => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Screen load={load} {...(onRetry && { onRetry })} />
    </QueryClientProvider>,
  );
};

const retryButton = (): HTMLElement => screen.getByRole('button', { name: 'Erneut versuchen' });

describe('QueryUnavailable', () => {
  afterEach(() => {
    act(() => onlineManager.setOnline(true));
  });

  it('says what failed, and the retry brings the content', async () => {
    const load = jest.fn().mockRejectedValueOnce(new Error('500')).mockResolvedValue('Morgenessen');
    const onRetry = jest.fn();
    renderScreen(load, onRetry);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Das Programm konnte nicht geladen werden',
    );
    fireEvent.click(retryButton());

    expect(await screen.findByText('Morgenessen')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('keeps the message while the retry is under way, with the button waiting', async () => {
    const load = jest
      .fn()
      .mockRejectedValueOnce(new Error('500'))
      .mockReturnValue(new Promise(() => {}));
    renderScreen(load);
    await screen.findByRole('alert');
    fireEvent.click(retryButton());

    await waitFor(() => expect(retryButton()).toBeDisabled());
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it('says the phone is offline, and loads once the connection is back', async () => {
    act(() => onlineManager.setOnline(false));
    renderScreen(() => Promise.resolve('Morgenessen'));

    expect(screen.getByRole('status')).toHaveTextContent('Du bist offline');
    fireEvent.click(retryButton());
    expect(screen.getByRole('status')).toHaveTextContent('Du bist offline');

    act(() => onlineManager.setOnline(true));
    expect(await screen.findByText('Morgenessen')).toBeInTheDocument();
    expect(screen.queryByRole('status')).toBeNull();
  });
});
