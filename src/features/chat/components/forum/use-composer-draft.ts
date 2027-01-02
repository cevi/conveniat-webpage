import { useIsHydrated } from '@/hooks/use-is-hydrated';
import {
  FORUM_DRAFT_STORAGE_KEY_PREFIX,
  FORUM_PICKING_DRAFT_STORAGE_KEY,
} from '@/lib/chat-local-storage';
import { PICKED_PARAMETER } from '@/lib/problem-report-texts';
import { useEffect, useState } from 'react';

interface ComposerDraftValues {
  title: string;
  text: string;
  topicId?: string | undefined;
  /** what was written to the Kernteam alone must not come back as a public post */
  isPrivate?: boolean | undefined;
  kind?: string | undefined;
  /** there were photos; they are not kept themselves */
  hasPhotos: boolean;
}

interface ComposerDraft {
  /** where the draft is stored; missing while hydrating, when nothing may be read or written */
  key: string | undefined;
  /** what was written here before and not sent */
  restored: ComposerDraftValues | undefined;
  /** forgets the draft once it was sent or discarded */
  clear: () => void;
  /** the map opens to pick a spot for this post, and hands it back at another address */
  carryToMap: () => void;
}

/** The draft of the form at an address. A spot picked on the map goes on with its own post. */
const draftKeyFor = (parameters: URLSearchParams): string => {
  const ownKey = `${FORUM_DRAFT_STORAGE_KEY_PREFIX}${parameters.toString()}`;
  if (parameters.get(PICKED_PARAMETER) !== '1') return ownKey;
  try {
    return localStorage.getItem(FORUM_PICKING_DRAFT_STORAGE_KEY) ?? ownKey;
  } catch {
    return ownKey;
  }
};

const readDraft = (key: string): ComposerDraftValues | undefined => {
  try {
    const draft = JSON.parse(
      localStorage.getItem(key) ?? 'null',
    ) as Partial<ComposerDraftValues> | null;
    if (draft === null) return undefined;
    return {
      title: typeof draft.title === 'string' ? draft.title : '',
      text: typeof draft.text === 'string' ? draft.text : '',
      topicId: typeof draft.topicId === 'string' ? draft.topicId : undefined,
      isPrivate: typeof draft.isPrivate === 'boolean' ? draft.isPrivate : undefined,
      kind: typeof draft.kind === 'string' ? draft.kind : undefined,
      hasPhotos: draft.hasPhotos === true,
    };
  } catch {
    return undefined;
  }
};

const store = (key: string | undefined, value?: string): void => {
  if (key === undefined) return;
  try {
    if (value === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // storage full or blocked: losing a draft is better than breaking the form
  }
};

/**
 * The unsent post of a form, kept on the device so that a reload or an app closed in the
 * background does not cost it. It comes back only at the address it was written at.
 *
 * @param parameters - the address of the form when it opens
 */
export const useComposerDraft = (parameters: URLSearchParams): ComposerDraft => {
  const isHydrated = useIsHydrated();
  const [key] = useState(() => (isHydrated ? draftKeyFor(parameters) : undefined));
  const [restored] = useState(() => (key === undefined ? undefined : readDraft(key)));
  return {
    key,
    restored,
    clear: (): void => store(key),
    carryToMap: (): void => store(FORUM_PICKING_DRAFT_STORAGE_KEY, key),
  };
};

/**
 * Saves the post while it is written.
 *
 * @param handedTitle - the title the form opened with; alone it is nothing somebody wrote
 */
export const useSaveComposerDraft = (
  { key, restored }: ComposerDraft,
  values: ComposerDraftValues,
  handedTitle = '',
): void => {
  const isWritten =
    values.text.trim() !== '' || (values.title.trim() !== '' && values.title !== handedTitle);
  const draft = isWritten
    ? JSON.stringify({
        ...values,
        // still missing until they are picked again
        hasPhotos: values.hasPhotos || restored?.hasPhotos === true,
      })
    : undefined;
  useEffect(() => {
    store(key, draft);
  }, [key, draft]);
};
