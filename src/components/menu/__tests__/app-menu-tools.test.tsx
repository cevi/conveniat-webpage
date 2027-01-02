/**
 * @jest-environment jsdom
 */

import { AppMenuTools } from '@/components/menu/app-menu-tools';
import { switchLanguage } from '@/utils/switch-language';
import { fireEvent, render, screen } from '@testing-library/react';

const mockPush = jest.fn();

jest.mock('@/config/environment-variables', () => ({
  environmentVariables: { NEXT_PUBLIC_APP_HOST_URL: 'https://conveniat27.ch' },
}));
jest.mock('next/navigation', () => ({
  useRouter: (): unknown => ({ push: mockPush, refresh: jest.fn() }),
}));
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));
jest.mock('@/utils/switch-language', () => ({ switchLanguage: jest.fn() }));

describe('the language and the search of the app menu', () => {
  it('names every language in itself, marks the current one and switches with one tap', () => {
    render(<AppMenuTools locale="de" actionURL="/suche" />);

    expect(screen.getByRole('button', { name: 'Deutsch' })).toHaveAttribute('aria-pressed', 'true');
    const french = screen.getByRole('button', { name: 'Français' });
    expect(french).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(french);
    expect(switchLanguage).toHaveBeenCalledWith('fr');
  });

  it('opens the search page with what was typed', () => {
    render(<AppMenuTools locale="de" actionURL="/suche" />);

    const field = screen.getByRole('searchbox', { name: 'Suchen' });
    fireEvent.change(field, { target: { value: 'Zelt' } });
    fireEvent.submit(field);

    expect(mockPush).toHaveBeenCalledWith('/suche?q=Zelt');
  });
});
