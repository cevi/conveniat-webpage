/**
 * @jest-environment jsdom
 */
import { render, screen } from '@testing-library/react';
import type React from 'react';

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children }: { href: string; children: React.ReactNode }): React.ReactNode => (
    <a href={href}>{children}</a>
  ),
}));

jest.mock('@/trpc/client', () => ({
  TRPCProvider: ({ children }: { children: React.ReactNode }): React.ReactNode => <>{children}</>,
}));

const mockChats = jest.fn((): unknown[] => []);
jest.mock('@/features/chat/hooks/use-admin-chat-management', () => ({
  useAdminChatManagement: (): { chats: unknown[] } => ({ chats: mockChats() }),
}));

jest.mock('@payloadcms/ui', () => ({
  useLocale: (): { code: string } => ({ code: 'de' }),
}));

import { EmergencyCounter } from '@/features/payload-cms/payload-cms/widgets/emergency-counter';

beforeEach(() => {
  mockChats.mockReturnValue([]);
});

describe('EmergencyCounter', () => {
  it('makes the whole card the link to the alerts, not only the small label', () => {
    mockChats.mockReturnValue([{ id: 1 }, { id: 2 }]);
    render(<EmergencyCounter />);

    const card = screen.getByRole('link', { name: /Notfall Alarme/ });
    expect(card).toHaveAttribute('href', '/admin/globals/alert-management');
    // the figure and the label live inside that one link, and no anchor nests within it
    expect(card).toHaveTextContent('2');
    expect(card).toHaveTextContent('Ansehen');
    expect(card.querySelectorAll('a')).toHaveLength(0);
  });

  it('remains a link while no alert is open, so the way to the alerts stays', () => {
    render(<EmergencyCounter />);

    const card = screen.getByRole('link', { name: /Notfall Alarme/ });
    expect(card).toHaveAttribute('href', '/admin/globals/alert-management');
    expect(card).toHaveTextContent('0');
  });
});
