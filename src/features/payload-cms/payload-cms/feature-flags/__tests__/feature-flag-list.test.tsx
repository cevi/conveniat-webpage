/**
 * @jest-environment jsdom
 */

const mockToast = { success: jest.fn() };
const mockRefresh = jest.fn();
jest.mock('@payloadcms/ui', () => ({
  Banner: ({ children }: { children: React.ReactNode }): React.ReactNode => children,
  Popup: (): undefined => undefined,
  get toast(): unknown {
    return mockToast;
  },
}));
jest.mock('next/navigation', () => ({
  useRouter: (): object => ({ refresh: mockRefresh }),
}));

import { FeatureFlagList } from '@/features/payload-cms/payload-cms/feature-flags/feature-flag-list';
import { toFeatureFlagValues } from '@/lib/feature-flags';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type React from 'react';

const post = jest.fn();

const show = (stored: Record<string, unknown> = {}, canSwitch = true): void => {
  render(
    <FeatureFlagList
      values={toFeatureFlagValues(stored)}
      changes={{}}
      canSwitch={canSwitch}
      url="/api/globals/app-feature-flags"
      guideUrl={undefined}
      locale="de"
    />,
  );
};

const flag = (name: string): HTMLElement => screen.getByRole('switch', { name });

const sentBody = (): unknown =>
  JSON.parse((post.mock.calls as [string, { body: string }][])[0]?.[1].body ?? '');

beforeEach(() => {
  jest.clearAllMocks();
  post.mockResolvedValue({ ok: true, json: () => Promise.resolve({}) });
  globalThis.fetch = post;
});

describe('the switches of the app', () => {
  it('asks first, then saves the one flag', async () => {
    show();
    fireEvent.click(flag('Foto-Wettbewerb'));
    expect(screen.getByText('«Foto-Wettbewerb» ausschalten?')).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Ausschalten' }));
    await waitFor(() => expect(mockToast.success).toHaveBeenCalled());
    expect(sentBody()).toEqual({ photoContestEnabled: false });
    expect(mockRefresh).toHaveBeenCalled();
  });

  it('saves nothing when one cancels', () => {
    show();
    fireEvent.click(flag('Forum'));
    fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
    expect(post).not.toHaveBeenCalled();
    expect(flag('Forum')).toBeChecked();
  });

  it('shows a flag that hides something the other way round, and saves it so', async () => {
    show({ hideHofAndQuartier: true });
    expect(flag('Hof und Quartier zeigen')).not.toBeChecked();
    fireEvent.click(flag('Hof und Quartier zeigen'));
    fireEvent.click(screen.getByRole('button', { name: 'Einschalten' }));
    await waitFor(() => expect(mockToast.success).toHaveBeenCalled());
    expect(sentBody()).toEqual({ hideHofAndQuartier: false });
  });

  it('stays open and says so when the save fails', async () => {
    post.mockRejectedValue(new Error('offline'));
    jest.spyOn(console, 'error').mockImplementation(() => {});
    show();
    fireEvent.click(flag('Forum'));
    fireEvent.click(screen.getByRole('button', { name: 'Ausschalten' }));
    expect(within(await screen.findByRole('alert')).getByText(/nicht geklappt/)).toBeVisible();
    expect(flag('Forum')).toBeChecked();
    expect(mockToast.success).not.toHaveBeenCalled();
  });

  it('lists the groups of the contact list only while it is restricted', () => {
    show({ restrictContactList: false });
    expect(screen.queryByRole('switch', { name: 'AVP aller Höfe' })).not.toBeInTheDocument();
  });

  it('lets nobody switch who may only look', () => {
    show({}, false);
    for (const entry of screen.getAllByRole('switch')) expect(entry).toBeDisabled();
  });
});
