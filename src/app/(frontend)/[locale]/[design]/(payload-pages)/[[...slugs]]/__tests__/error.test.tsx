/**
 * @jest-environment jsdom
 */
import CmsPageError from '@/app/(frontend)/[locale]/[design]/(payload-pages)/[[...slugs]]/error';
import type { Locale } from '@/types/types';
import { reloadPage } from '@/utils/reload-page';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

let mockSearch = '';
let mockLocale: Locale = 'de';
let mockIsWaitingForNetwork = false;
const mockCaptureException = jest.fn();

jest.mock('next/navigation', () => ({
  useSearchParams: (): URLSearchParams => new URLSearchParams(mockSearch),
}));
jest.mock('next/offline', () => ({ useOffline: (): boolean => mockIsWaitingForNetwork }));
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => mockLocale }));
jest.mock('@/utils/reload-page', () => ({ reloadPage: jest.fn() }));
jest.mock('@/lib/posthog-client', () => ({
  loadPostHog: (): Promise<unknown> => Promise.resolve({ captureException: mockCaptureException }),
}));
jest.mock('@/app/(frontend)/[locale]/[design]/(payload-pages)/[[...slugs]]/preview-error', () => ({
  PreviewError: (): string => 'preview not available',
}));

const CRASH = new Error('An error occurred in the Server Components render.');
const DROPPED_STREAM = new Error(
  'Minified React error #412; visit https://react.dev/errors/412 for the full message',
);

const setOnline = (online: boolean): void => {
  jest.spyOn(navigator, 'onLine', 'get').mockReturnValue(online);
};

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 20));

describe('the error page of a CMS page', () => {
  beforeEach(() => {
    mockSearch = '';
    mockLocale = 'de';
    mockIsWaitingForNetwork = false;
    sessionStorage.clear();
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    setOnline(true);
  });
  afterEach(() => jest.restoreAllMocks());

  it.each([
    ['de', 'Die Seite konnte nicht geladen werden'],
    ['fr', "La page n'a pas pu être chargée"],
    ['en', 'The page could not be loaded'],
  ] as const)('says in %s that the page failed, not that it does not exist', (locale, title) => {
    mockLocale = locale;
    render(<CmsPageError error={CRASH} retry={jest.fn()} />);

    expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/404|URL/);
  });

  it('loads the page again on a tap', () => {
    const retry = jest.fn();
    render(<CmsPageError error={CRASH} retry={retry} />);

    fireEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('reports a crash once, also when it renders again', async () => {
    const { rerender } = render(<CmsPageError error={CRASH} retry={jest.fn()} />);
    rerender(<CmsPageError error={CRASH} retry={jest.fn()} />);
    await settle();

    expect(mockCaptureException).toHaveBeenCalledTimes(1);
    expect(mockCaptureException).toHaveBeenCalledWith(CRASH, expect.anything());
  });

  it('offers to reload a page whose stream dropped, and does not report it', async () => {
    render(<CmsPageError error={DROPPED_STREAM} retry={jest.fn()} />);
    await settle();

    expect(screen.getByText('Verbindung unterbrochen')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(reloadPage).toHaveBeenCalledTimes(1);
    expect(mockCaptureException).not.toHaveBeenCalled();
  });

  it('names the connection when a saved copy of a failed page opens offline', async () => {
    setOnline(false);
    render(<CmsPageError error={CRASH} retry={jest.fn()} />);
    await settle();

    expect(screen.getByText('Verbindung unterbrochen')).toBeInTheDocument();
    expect(mockCaptureException).not.toHaveBeenCalled();
  });

  it('names the connection when a retry waits for a network that does not answer', () => {
    const { rerender } = render(<CmsPageError error={CRASH} retry={jest.fn()} />);
    mockIsWaitingForNetwork = true;
    rerender(<CmsPageError error={CRASH} retry={jest.fn()} />);

    expect(screen.getByText('Verbindung unterbrochen')).toBeInTheDocument();
  });

  it('explains an unavailable preview', async () => {
    mockSearch = 'preview=true';
    render(<CmsPageError error={CRASH} retry={jest.fn()} />);
    await settle();

    expect(screen.getByText('preview not available')).toBeInTheDocument();
    expect(mockCaptureException).not.toHaveBeenCalled();
  });

  it('reloads onto the current build for a missing chunk, but not in a loop', async () => {
    const missingChunk = new Error('Failed to load chunk /_next/static/chunks/a.js');
    const first = render(<CmsPageError error={missingChunk} retry={jest.fn()} />);
    await waitFor(() => expect(reloadPage).toHaveBeenCalledTimes(1));
    expect(mockCaptureException).toHaveBeenCalledTimes(1);

    first.unmount();
    render(<CmsPageError error={missingChunk} retry={jest.fn()} />);
    await settle();
    expect(reloadPage).toHaveBeenCalledTimes(1);
  });
});
