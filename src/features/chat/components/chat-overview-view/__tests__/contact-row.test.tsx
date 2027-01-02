/**
 * @jest-environment jsdom
 */
import type { Contact } from '@/features/chat/api/queries/list-contacts';
import { ContactRowContent } from '@/features/chat/components/chat-overview-view/contact-row';
import { render, screen } from '@testing-library/react';

const mockLocale = jest.fn();
jest.mock('@/hooks/use-current-locale', () => ({
  useCurrentLocale: (): unknown => mockLocale(),
}));

const contact = (language?: Contact['language']): Contact => ({
  userId: 'lea',
  name: 'Léa Rochat v/o Colibri',
  language,
});

describe('a contact row', () => {
  it('shows a reader of French the other languages, never French', () => {
    mockLocale.mockReturnValue('fr');
    const { rerender } = render(<ContactRowContent contact={contact('de')} />);
    expect(screen.getByText('DE')).toBeTruthy();
    expect(screen.getByText('Allemand')).toBeTruthy();

    rerender(<ContactRowContent contact={contact('fr')} />);
    expect(screen.queryByText('FR')).toBeNull();
  });

  it('shows a reader of German a French contact, and nothing when the language is not known', () => {
    mockLocale.mockReturnValue('de');
    const { rerender } = render(<ContactRowContent contact={contact('fr')} />);
    expect(screen.getByText('FR')).toBeTruthy();

    rerender(<ContactRowContent contact={contact()} />);
    expect(screen.queryByText(/^(DE|EN|FR)$/)).toBeNull();
  });
});
