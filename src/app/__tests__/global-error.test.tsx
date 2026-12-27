/**
 * @jest-environment jsdom
 */
import GlobalError from '@/app/global-error';
import { render, screen } from '@testing-library/react';
import type React from 'react';

jest.mock('@/app/globals.scss', () => ({}), { virtual: true });
jest.mock('@/features/onboarding/components/onboarding-layout', () => ({
  OnboardingLayout: ({ children }: { children: React.ReactNode }): React.ReactNode => children,
}));
jest.mock('posthog-js', () => ({ __esModule: true, default: { captureException: jest.fn() } }));

const renderGlobalError = (error: Error): void => {
  render(<GlobalError error={error} />, { container: document });
};

describe('the global error page', () => {
  beforeEach(() => jest.spyOn(console, 'error').mockImplementation(() => {}));
  afterEach(() => jest.restoreAllMocks());

  it.each([
    ['a page stream that ended early', new Error('Minified React error #412; visit …')],
    ['an answer cut off in Firefox', new TypeError('Error in input stream')],
    ['an answer cut off in Chrome', new TypeError('network error')],
  ])('names the connection and offers a reload for %s', (_case, error) => {
    renderGlobalError(error);
    expect(screen.getByText('Verbindung unterbrochen')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nochmals versuchen' })).toBeInTheDocument();
  });

  it('keeps the general message for a fault in the page', () => {
    renderGlobalError(new TypeError("Cannot read properties of undefined (reading 'id')"));
    expect(screen.getByText('Es ist ein Fehler aufgetreten!')).toBeInTheDocument();
  });
});
