/** @jest-environment jsdom */

import { useLinkedComment } from '@/features/concepts/hooks/use-section-link';
import type { ConceptPassage, ConceptPin } from '@/features/concepts/types';
import { act, renderHook } from '@testing-library/react';

const pin: ConceptPin = {
  id: 'on-picture',
  number: 7,
  entries: [],
  picture: 'karte',
  x: 1,
  y: 1,
  topic: 'karte',
};
const passage: ConceptPassage = {
  id: 'on-text',
  number: 12,
  entries: [],
  place: 'karte',
  quote: 'AVP',
  before: '',
  isChanged: false,
};

const open = async (hash: string): Promise<jest.Mock> => {
  globalThis.location.hash = hash;
  const showNote = jest.fn();
  renderHook(() => useLinkedComment({ pins: [pin], passages: [passage] }, showNote));
  await act(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => resolve());
      }),
  );
  return showNote;
};

describe('a link to a comment', () => {
  it('opens the comment with that number, on a picture or on the text', async () => {
    expect(await open('#kommentar-7')).toHaveBeenCalledWith('on-picture');
    expect(await open('#kommentar-12')).toHaveBeenCalledWith('on-text');
  });

  it('opens nothing for a comment that is gone or a link to something else', async () => {
    expect(await open('#kommentar-1')).not.toHaveBeenCalled();
    expect(await open('#thema-karte')).not.toHaveBeenCalled();
  });

  it('opens the comment when the address changes on the open page', async () => {
    const showNote = await open('');
    act(() => {
      globalThis.location.hash = '#kommentar-7';
      globalThis.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(showNote).toHaveBeenCalledWith('on-picture');
  });
});
