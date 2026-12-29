/**
 * @jest-environment jsdom
 */
import { StoryLinksField } from '@/features/story/payload-cms/components/story-links-field';
import { render, screen } from '@testing-library/react';
import type React from 'react';

let mockCollections: Record<string, { read: true }> = {};

jest.mock('@payloadcms/ui', () => ({
  FieldLabel: ({ label }: { label: string }): React.ReactElement => <span>{label}</span>,
  ShimmerEffect: (): React.ReactElement => <div />,
  // Payload leaves out what the user may not do
  useAuth: (): unknown => ({ permissions: { collections: mockCollections } }),
  useConfig: (): unknown => ({ config: { routes: { admin: '/admin', api: '/api' } } }),
  useDocumentInfo: (): unknown => ({ id: 'block', collectionSlug: 'camp-schedule-entry' }),
  useLocale: (): unknown => ({ code: 'de' }),
  useTranslation: (): unknown => ({ i18n: { language: 'de' } }),
}));

describe('the story of a Programmblock in the admin panel', () => {
  const fetchMock = jest.fn(() =>
    Promise.resolve({ ok: true, json: () => Promise.resolve({ docs: [] }) }),
  );

  beforeEach(() => {
    fetchMock.mockClear();
    globalThis.fetch = fetchMock as unknown as typeof fetch;
  });

  it('tells whoever may read the story that nothing is linked', async () => {
    mockCollections = { 'story-events': { read: true }, 'story-challenges': { read: true } };
    render(<StoryLinksField />);
    expect(
      await screen.findByText('Kein Ereignis und keine Challenge verknüpft.'),
    ).toBeInTheDocument();
  });

  it('shows nothing and asks for nothing when the editor may not read the story', () => {
    mockCollections = {};
    const { container } = render(<StoryLinksField />);
    expect(container).toBeEmptyDOMElement();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
