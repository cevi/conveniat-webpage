/**
 * The language of a concept page, of everything around its text and of its PDF. Concepts are
 * written in German only, so the language the reader picked in the app does not matter here.
 */
export const CONCEPT_LOCALE = 'de';

/** Where the pages are: `/konzepte/<slug>`. */
export const CONCEPT_PATH = '/konzepte';

/** Whether the guests of a new link see the answers of others, until its switch is changed. */
export const GUESTS_SEE_ANSWERS_BY_DEFAULT = true;

/** A guest link lasts at most this long, whatever date is picked. */
export const MAX_GUEST_LINK_DAYS = 365;

/** Longest answer or comment, in characters. */
export const MAX_ENTRY_LENGTH = 4000;

/** Longest passage of the text a comment can be about, in characters. A longer one is cut. */
export const MAX_QUOTE_LENGTH = 500;

/** Longest first name, last name or Cevi name a guest can enter. */
export const MAX_GUEST_NAME_LENGTH = 60;

/** The part behind `#` that carries the secret of a guest link; a browser never sends it along. */
export const GUEST_TOKEN_PREFIX = '#gast=';

/** How often it asks while somebody is changing the text. */
export const LIVE_REFRESH_MS = 1000;

/** How long after a pause in typing the text is sent. */
export const TEXT_SAVE_DELAY_MS = 500;

/** How often a page in front of somebody asks for what others wrote. */
export const FEEDBACK_REFRESH_MS = 4000;
