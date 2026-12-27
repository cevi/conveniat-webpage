/**
 * @jest-environment jsdom
 */
import { CustomErrorBoundaryFallback } from '@/app/(frontend)/[locale]/[design]/(payload-pages)/[[...slugs]]/custom-error-boundary-fallback';
import { SafeErrorBoundary } from '@/components/error-boundary/safe-error-boundary';
import { reloadPage } from '@/utils/reload-page';
import { fireEvent, render, screen } from '@testing-library/react';
import type React from 'react';

jest.mock('next/navigation', () => ({
  useSearchParams: (): URLSearchParams => new URLSearchParams(),
}));
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));
jest.mock('@/utils/reload-page', () => ({ reloadPage: jest.fn() }));
jest.mock(
  '@/app/(frontend)/[locale]/[design]/(payload-pages)/[[...slugs]]/permission-error',
  () => ({ PermissionError: (): React.ReactNode => <></> }),
);
jest.mock('@/app/(frontend)/[locale]/[design]/(payload-pages)/[[...slugs]]/preview-error', () => ({
  PreviewError: (): React.ReactNode => <></>,
}));

const Throwing: React.FC<{ message: string }> = ({ message }) => {
  throw new Error(message);
};

const DROPPED_STREAM = 'Minified React error #412; visit https://react.dev/errors/412';

const renderPage = (page: React.ReactNode, notFoundPage: React.ReactNode): void => {
  render(
    <SafeErrorBoundary
      fallback={<CustomErrorBoundaryFallback>{notFoundPage}</CustomErrorBoundaryFallback>}
    >
      {page}
    </SafeErrorBoundary>,
  );
};

describe('the boundary around a page', () => {
  beforeEach(() => jest.spyOn(console, 'error').mockImplementation(() => {}));
  afterEach(() => jest.restoreAllMocks());

  it('offers to load the page again when its stream dropped, the 404 page included', () => {
    renderPage(<Throwing message={DROPPED_STREAM} />, <Throwing message={DROPPED_STREAM} />);

    expect(screen.getByText('Verbindung unterbrochen')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(reloadPage).toHaveBeenCalledTimes(1);
  });

  it('still shows the 404 page for anything else', () => {
    renderPage(<Throwing message="NEXT_HTTP_ERROR_FALLBACK;404" />, <p>not found</p>);

    expect(screen.getByText('not found')).toBeInTheDocument();
  });
});
