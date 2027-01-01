/**
 * @jest-environment jsdom
 */
import { PhotoContestView } from '@/features/photo-contest/components/photo-contest-view';
import type { ProcedureHandler } from '@/trpc/test-trpc';
import { createTestTrpc, testTrpcError } from '@/trpc/test-trpc';
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);
jest.mock('@/hooks/use-auth-status', () => ({ useAuthStatus: (): string => 'authenticated' }));
jest.mock('next/navigation', () => ({ useParams: (): object => ({ locale: 'de' }) }));
jest.mock('next-auth/react', () => ({ signIn: jest.fn() }));

const contest = { id: 'contest', slug: 'lagerfoto', title: 'Lagerfoto-Wettbewerb' };

const renderContest = (handlers: Record<string, ProcedureHandler>): void => {
  const { wrapper } = createTestTrpc(handlers);
  render(<PhotoContestView />, { wrapper });
};

describe('PhotoContestView', () => {
  afterEach(() => {
    act(() => onlineManager.setOnline(true));
  });

  it('does not say that there is no contest when the list failed', async () => {
    renderContest({
      'photoContest.getContests': () => {
        throw testTrpcError('INTERNAL_SERVER_ERROR');
      },
    });

    expect(await screen.findByText('Der Wettbewerb konnte nicht geladen werden')).toBeVisible();
    expect(screen.queryByText('Kein Wettbewerb aktiv')).toBeNull();
  });

  it('does not say so either when the contest of the list failed', async () => {
    renderContest({
      'photoContest.getContests': () => [contest],
      'photoContest.getContestBySlug': () => {
        throw testTrpcError('INTERNAL_SERVER_ERROR');
      },
    });

    expect(await screen.findByText('Der Wettbewerb konnte nicht geladen werden')).toBeVisible();
    expect(screen.queryByText('Kein Wettbewerb aktiv')).toBeNull();
  });

  it('says that the phone is offline', () => {
    act(() => onlineManager.setOnline(false));
    renderContest({ 'photoContest.getContests': () => [] });

    expect(screen.getByText('Du bist offline')).toBeInTheDocument();
    expect(screen.queryByText('Kein Wettbewerb aktiv')).toBeNull();
  });

  it('says that the contest is loading', async () => {
    renderContest({ 'photoContest.getContests': () => new Promise(() => {}) });

    expect(await screen.findByRole('status')).toHaveTextContent('Wettbewerb wird geladen');
  });

  it('offers to load a failed photo again, and still takes votes for it', async () => {
    renderContest({
      'photoContest.getContests': () => [contest],
      'photoContest.getContestBySlug': () => ({
        ...contest,
        description: null,
        status: 'ACTIVE',
        maxPointsPerUser: 2,
        maxPointsPerImage: 2,
        myVotes: [],
        voteCounts: {},
        images: [{ id: 'aufbau', title: 'Beim Aufbau', imageUrl: '/aufbau.jpg' }],
      }),
    });
    fireEvent.error(await screen.findByRole('img', { name: 'Beim Aufbau' }));

    expect(screen.queryByRole('img', { name: 'Beim Aufbau' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Punkt hinzufügen' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: /Bild nicht geladen/ }));

    expect(screen.getByRole('img', { name: 'Beim Aufbau' })).toBeInTheDocument();
  });

  it('opens a photo in a dialog that Escape closes, and hands the focus back', async () => {
    renderContest({
      'photoContest.getContests': () => [contest],
      'photoContest.getContestBySlug': () => ({
        ...contest,
        description: null,
        status: 'ACTIVE',
        maxPointsPerUser: 2,
        maxPointsPerImage: 2,
        myVotes: [],
        voteCounts: {},
        images: [{ id: 'aufbau', title: 'Beim Aufbau', imageUrl: '/aufbau.jpg' }],
      }),
    });
    const photo = await screen.findByRole('button', { name: 'Beim Aufbau' });
    photo.focus();
    fireEvent.click(photo);

    const dialog = screen.getByRole('dialog', { name: 'Beim Aufbau' });
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
    fireEvent.keyDown(document.activeElement ?? dialog, { key: 'Escape' });

    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(photo).toHaveFocus());
  });

  it('says that there is no contest when there is none', async () => {
    renderContest({ 'photoContest.getContests': () => [] });

    expect(await screen.findByText('Kein Wettbewerb aktiv')).toBeInTheDocument();
  });
});
