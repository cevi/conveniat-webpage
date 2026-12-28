/** @jest-environment jsdom */
import { waitFor } from '@testing-library/react';
import { Suspense } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';

import SchedulePage from '@/app/(frontend)/[locale]/[design]/(app-pages)/app/schedule/[[...id]]/page';

// inside a boundary, like in the app: React leaves what is left over directly in the root alone
const page = (
  <Suspense>
    <SchedulePage />
  </Suspense>
);

let query = '';
jest.mock('next/navigation', () => ({
  useParams: (): Record<string, string> => ({}),
  useSearchParams: (): URLSearchParams => new URLSearchParams(query),
}));
jest.mock('@/features/schedule/components/schedule-component', () => ({
  ScheduleComponent: (): string => 'the list',
}));
jest.mock('@/features/schedule/components/schedule-detail-view', () => ({
  NoBlockSelected: (): string => 'no block',
  ScheduleDetailView: ({ id }: { id: string }): string => `block ${id}`,
}));

/** Opens the page at `opened` with the HTML the server rendered for `saved`, as the worker may. */
const openWithSavedPage = (saved: string, opened: string): HTMLElement => {
  query = saved;
  const container = document.createElement('div');
  container.innerHTML = renderToString(page);
  document.body.append(container);
  query = opened;
  hydrateRoot(container, page, { onRecoverableError: () => {} });
  return container;
};

/** What of the page can be seen: React hides the inside of a hidden Activity with `display`. */
const visibleText = (container: HTMLElement): string =>
  [...container.childNodes]
    .filter((node) => !(node instanceof HTMLElement && node.style.display === 'none'))
    .map((node) => (node.nodeType === Node.COMMENT_NODE ? '' : node.textContent))
    .join('');

describe('the Programm opened from a saved page', () => {
  it.each([
    ['the list from the page of a block', 'id=a', '', 'the list'],
    ['the list from its own page', '', '', 'the list'],
    ['a block from the page of the list', '', 'id=a', 'block a'],
    ['a block from its own page', 'id=a', 'id=a', 'block a'],
    ['a block from the page of another one', 'id=a', 'id=b', 'block b'],
  ])('shows %s', async (_name, saved, opened, expected) => {
    const container = openWithSavedPage(saved, opened);

    await waitFor(() => expect(visibleText(container)).toBe(expected));
  });
});
