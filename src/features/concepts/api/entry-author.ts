import type { ConceptViewer } from '@/features/concepts/types';
import type { ConceptFeedbackEntry } from '@/features/payload-cms/payload-types';

/** Who an entry is stored under. */
export interface EntryAuthor {
  viewer: ConceptViewer;
  /** the full name shown with the entry */
  name: string;
  isViaMcp?: boolean;
}

/** The fields that say who wrote something, see `authorship-fields.ts`. */
export const authorshipOf = ({
  viewer,
  name,
  isViaMcp = false,
}: EntryAuthor): Pick<
  ConceptFeedbackEntry,
  'author' | 'authorName' | 'viaMcp' | 'guestLink' | 'guestId'
> => ({
  authorName: name,
  ...(isViaMcp ? { viaMcp: true } : {}),
  ...(viewer.kind === 'user'
    ? { author: viewer.userId }
    : { guestLink: viewer.linkId, guestId: viewer.guestId }),
});
