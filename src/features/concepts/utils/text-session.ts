import type { ConceptText } from '@/features/concepts/components/concept-context';
import { TEXT_SAVE_DELAY_MS } from '@/features/concepts/constants';
import type { ConceptSource } from '@/features/concepts/types';
import { mergeTexts, movePosition } from '@/features/concepts/utils/merge-text';

/*
The one piece of the text somebody has open on the page. It is sent as they type, and what others
write in the meantime is brought into it, so several people can write at once, even in the same
sentence. It lives outside of React, because the answers of the server arrive at any time.
*/

/** What a piece of text may hold: one line, or paragraphs and lists. */
export type TextFieldKind = 'line' | 'cell' | 'label' | 'text';

export type TextFieldStatus = 'saved' | 'saving' | 'failed';

export interface OpenTextField {
  topicKey: string;
  kind: TextFieldKind;
  /** where the piece is in `local` */
  start: number;
  end: number;
  /** the topic as it is here, with what is not sent yet */
  local: string;
  /** the page as the server knew it last; it holds still while its answers are brought in */
  page: ConceptText;
  status: TextFieldStatus;
  /** why the server refused the text */
  error?: unknown;
}

export interface TextSession {
  subscribe: (listener: () => void) => () => void;
  read: () => OpenTextField | undefined;
  open: (page: ConceptText, topicKey: string, kind: TextFieldKind, source: ConceptSource) => void;
  type: (value: string) => void;
  /** a newer state of the page, from the server */
  receive: (page: ConceptText) => void;
  /** sends what is left and closes the field once it is saved */
  close: () => void;
  /** closes the field without what the server did not take */
  discard: () => void;
  /** while a keyboard puts a word together, nothing may change under it */
  setComposing: (isComposing: boolean) => void;
}

type SendText = (change: { topic: string; base: string; text: string }) => Promise<ConceptText>;

const RETRY_MS = 3000;

const syncedText = ({ page, topicKey }: OpenTextField): string => page.markdowns[topicKey] ?? '';

/** What is in the field. */
export const fieldValue = ({ local, start, end }: OpenTextField): string => local.slice(start, end);

export const hasUnsentText = (field: OpenTextField): boolean => field.local !== syncedText(field);

/** The place of the field in the text the page shows, which lacks what is not sent yet. */
export const shownPlace = (field: OpenTextField): ConceptSource => ({
  start: field.start,
  end: field.end - (field.local.length - syncedText(field).length),
});

export const createTextSession = (
  send: SendText,
  /** what becomes of a text the server refuses after its field was closed */
  onLost: (topicKey: string, text: string) => void,
): TextSession => {
  const listeners = new Set<() => void>();
  let field: OpenTextField | undefined;
  /** counts the fields, so an answer never lands in another one */
  let session = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let isSending = false;
  let isComposing = false;
  let isClosing = false;
  let waiting: ConceptText | undefined;
  /** the last text that was sent, with the page the server answered, or nothing if it failed */
  let lastSend: Promise<{ text: string; page: ConceptText } | null> | undefined;

  const change = (next?: OpenTextField): void => {
    field = next;
    for (const listener of listeners) listener();
  };

  const end = (): void => {
    session += 1;
    clearTimeout(timer);
    [isSending, isComposing, isClosing] = [false, false, false];
    waiting = undefined;
    change();
  };

  /** Brings a newer page into the field, whose text was made from `base`. */
  const rebase = (current: OpenTextField, base: string, page: ConceptText): OpenTextField => {
    const remote = page.markdowns[current.topicKey];
    // the topic is gone or may not be changed any more, which the next answer says
    if (remote === undefined) return current;
    const { local, start } = current;
    const next = mergeTexts(base, local, remote);
    return {
      ...current,
      page,
      local: next,
      start: movePosition(local, next, start, 'before'),
      end: movePosition(local, next, current.end, 'after'),
    };
  };

  const isNewer = (page: ConceptText, than: ConceptText): boolean =>
    (page.publishedAt ?? '') > (than.publishedAt ?? '');

  /** An emptied piece stays on the page until its field is closed, somebody may only rewrite it. */
  const isHeldBack = (current: OpenTextField): boolean =>
    !isClosing && fieldValue(current).trim() === '';

  const plan = (delay = TEXT_SAVE_DELAY_MS): void => {
    clearTimeout(timer);
    timer = setTimeout(() => void flush(), delay);
  };

  const flush = async (): Promise<void> => {
    if (field === undefined || isSending || isComposing) return;
    if (!hasUnsentText(field)) {
      if (isClosing) end();
      return;
    }
    if (isHeldBack(field)) return;

    const mine = session;
    const text = field.local;
    clearTimeout(timer);
    isSending = true;
    change({ ...field, status: 'saving' });
    try {
      const request = send({ topic: field.topicKey, base: syncedText(field), text });
      lastSend = request.then(
        (page) => ({ text, page }),
        // `flush` says what went wrong
        () => null,
      );
      const page = await request;
      if (mine !== session) return;
      isSending = false;
      const next = rebase(field, text, page);
      waiting = undefined;
      change({ ...next, error: undefined, status: hasUnsentText(next) ? 'saving' : 'saved' });
      if (hasUnsentText(next)) plan(isClosing ? 0 : undefined);
      else if (isClosing) end();
    } catch (error: unknown) {
      if (mine !== session) return;
      isSending = false;
      isClosing = false;
      change({ ...field, status: 'failed', error });
      plan(RETRY_MS);
    }
  };

  const receive = (page: ConceptText): void => {
    if (field === undefined || !isNewer(page, field.page)) return;
    if (isSending || isComposing) {
      waiting = page;
      return;
    }
    waiting = undefined;
    change(rebase(field, syncedText(field), page));
  };

  /**
   * Sends what a field still holds while the next one opens already. What is on its way is waited
   * for: sent from the same base, the same words would arrive twice.
   */
  const sendInBackground = async (
    left: OpenTextField,
    underway: typeof lastSend,
  ): Promise<void> => {
    const sent = await underway;
    const rest = sent === undefined || sent === null ? left : rebase(left, sent.text, sent.page);
    if (!hasUnsentText(rest)) return;
    try {
      await send({ topic: rest.topicKey, base: syncedText(rest), text: rest.local });
    } catch {
      onLost(rest.topicKey, fieldValue(rest));
    }
  };

  return {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    read: () => field,
    open: (page, topicKey, kind, source): void => {
      const local = page.markdowns[topicKey];
      if (local === undefined) return;
      if (field !== undefined) {
        if (hasUnsentText(field)) {
          void sendInBackground(field, isSending ? lastSend : undefined);
        }
        end();
      }
      change({ topicKey, kind, ...source, local, page, status: 'saved' });
    },
    type: (value): void => {
      if (field === undefined) return;
      const { local, start, end: last } = field;
      change({
        ...field,
        local: local.slice(0, start) + value + local.slice(last),
        end: start + value.length,
        status: 'saving',
      });
      plan();
    },
    receive,
    close: (): void => {
      if (field === undefined) return;
      isClosing = true;
      if (isSending) return;
      isComposing = false;
      void flush();
    },
    discard: end,
    setComposing: (next): void => {
      isComposing = next;
      if (next) return;
      if (waiting !== undefined) receive(waiting);
      plan();
    },
  };
};
