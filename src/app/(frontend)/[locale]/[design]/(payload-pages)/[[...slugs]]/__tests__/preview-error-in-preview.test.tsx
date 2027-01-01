/**
 * @jest-environment jsdom
 */
import { PreviewErrorInPreview } from '@/app/(frontend)/[locale]/[design]/(payload-pages)/[[...slugs]]/preview-error-in-preview';
import { render, screen } from '@testing-library/react';

let mockSearch = '';

jest.mock('next/navigation', () => ({
  useSearchParams: (): URLSearchParams => new URLSearchParams(mockSearch),
}));
jest.mock('@/app/(frontend)/[locale]/[design]/(payload-pages)/[[...slugs]]/preview-error', () => ({
  PreviewError: (): string => 'preview not available',
}));

describe('a CMS page that does not exist', () => {
  it.each([
    ['', 'the 404 page'],
    ['preview=false', 'the 404 page'],
    ['preview=true&preview-token=expired', 'preview not available'],
  ])('with the query "%s" shows %s', (search, shown) => {
    mockSearch = search;
    render(<PreviewErrorInPreview>the 404 page</PreviewErrorInPreview>);

    expect(screen.getByText(shown)).toBeInTheDocument();
  });
});
