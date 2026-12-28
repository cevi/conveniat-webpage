/** A spot on a picture somebody is about to comment on, in percent. */
export interface DraftSpot {
  picture: string;
  x: number;
  y: number;
}

/** A passage of the text somebody is about to comment on, see `passage.ts`. */
export interface DraftPassage {
  place: string;
  quote: string;
  before: string;
}

/**
 * What somebody has typed on a page and not sent yet, by what it is written on. A key is there as
 * long as its field is open, also while the field is empty.
 */
export interface ConceptDrafts {
  texts: Readonly<Record<string, string>>;
  spot?: DraftSpot | undefined;
  passage?: DraftPassage | undefined;
}

export const SPOT_DRAFT = 'stelle';
export const PASSAGE_DRAFT = 'textstelle';
export const questionDraft = (key: string): string => `frage:${key}`;
export const pinDraft = (id: string): string => `bild:${id}`;
/** A piece of the page's own text the server did not take. */
export const textDraft = (topicKey: string): string => `text:${topicKey}`;
export const entryDraft = (id: string): string => `eintrag:${id}`;

export const NO_DRAFTS: ConceptDrafts = { texts: {} };

const storageKey = (slug: string): string => `concept-drafts:${slug}`;

const isDrafts = (value: unknown): value is ConceptDrafts =>
  typeof value === 'object' &&
  value !== null &&
  'texts' in value &&
  typeof value.texts === 'object' &&
  value.texts !== null &&
  Object.values(value.texts).every((text) => typeof text === 'string');

const stored = new Map<string, ConceptDrafts>();
const listeners = new Set<() => void>();

const load = (slug: string): ConceptDrafts => {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(storageKey(slug)) ?? 'null');
    return isDrafts(value) ? value : NO_DRAFTS;
  } catch {
    return NO_DRAFTS;
  }
};

export const subscribeToDrafts = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const readDrafts = (slug: string): ConceptDrafts => {
  const drafts = stored.get(slug) ?? load(slug);
  stored.set(slug, drafts);
  return drafts;
};

/** Changes the drafts and keeps them for this tab, so that loading the page anew loses nothing. */
export const changeDrafts = (
  slug: string,
  change: (drafts: ConceptDrafts) => ConceptDrafts,
): void => {
  const drafts = change(readDrafts(slug));
  stored.set(slug, drafts);
  try {
    sessionStorage.setItem(storageKey(slug), JSON.stringify(drafts));
  } catch {
    // without storage the text lives as long as the page
  }
  for (const listener of listeners) listener();
};

export const withText = (drafts: ConceptDrafts, key: string, text: string): ConceptDrafts => ({
  ...drafts,
  texts: { ...drafts.texts, [key]: text },
});

export const withoutText = (drafts: ConceptDrafts, key: string): ConceptDrafts => ({
  texts: Object.fromEntries(Object.entries(drafts.texts).filter(([name]) => name !== key)),
  ...(key === SPOT_DRAFT ? {} : { spot: drafts.spot }),
  ...(key === PASSAGE_DRAFT ? {} : { passage: drafts.passage }),
});
