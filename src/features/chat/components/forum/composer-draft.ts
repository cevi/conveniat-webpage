const DRAFT_KEY = 'conveniat:forum-composer-draft';

export interface ComposerDraft {
  title: string;
  text: string;
  topicId?: string | undefined;
}

/**
 * The title and text while the map is open to pick a spot: picking leaves this page, and coming
 * back must not cost what was typed. Kept for the tab only; publishing clears it. Photos are not
 * kept, their previews live in this page.
 */
export const readDraft = (): ComposerDraft | undefined => {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    if (raw === null) return undefined;
    const draft = JSON.parse(raw) as Partial<ComposerDraft>;
    return {
      title: typeof draft.title === 'string' ? draft.title : '',
      text: typeof draft.text === 'string' ? draft.text : '',
      topicId: typeof draft.topicId === 'string' ? draft.topicId : undefined,
    };
  } catch {
    return undefined;
  }
};

export const saveDraft = (draft: ComposerDraft): void => {
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // storage blocked: the draft is lost on the way to the map
  }
};

export const clearDraft = (): void => {
  try {
    sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // nothing to clear
  }
};
