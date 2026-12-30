import { PICKED_PARAMETER } from '@/lib/problem-report-texts';

const DRAFT_KEY = 'conveniat:forum-composer-draft';

export interface ComposerDraft {
  title: string;
  text: string;
  topicId?: string | undefined;
  /** the address of the form it was typed in */
  address?: string | undefined;
}

/**
 * The title and text while the map is open to pick a spot: picking leaves this page, and coming
 * back must not cost what was typed. Kept for the tab only; publishing clears it. Photos are not
 * kept, their previews live in this page.
 *
 * @param parameters - the address of the form that opens. It gets the text only if it was typed
 * there, or if the map hands back the spot that was picked for it.
 */
export const readDraft = (parameters: URLSearchParams): ComposerDraft | undefined => {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    if (raw === null) return undefined;
    const draft = JSON.parse(raw) as Partial<ComposerDraft>;
    if (parameters.get(PICKED_PARAMETER) !== '1' && draft.address !== parameters.toString()) {
      return undefined;
    }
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
