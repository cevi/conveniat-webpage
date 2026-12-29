'use client';

import type { ConceptText } from '@/features/concepts/components/concept-context';
import { readGuestName } from '@/features/concepts/hooks/use-guest-name';
import type { ConceptSource } from '@/features/concepts/types';
import { changeDrafts, textDraft, withText } from '@/features/concepts/utils/draft-store';
import type {
  OpenTextField,
  TextFieldKind,
  TextSession,
} from '@/features/concepts/utils/text-session';
import { createTextSession, hasUnsentText } from '@/features/concepts/utils/text-session';
import { useTRPC, useTRPCClient } from '@/trpc/client';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, useSyncExternalStore } from 'react';

export interface TextEditor {
  /** whether the page shows what can be changed */
  isOn: boolean;
  setIsOn: (isOn: boolean) => void;
  field: OpenTextField | undefined;
  session: TextSession;
  open: (topicKey: string, kind: TextFieldKind, source: ConceptSource) => void;
}

const noField = (): undefined => undefined;

/** Asks before the page is left with a text the server does not have yet. */
const useUnsentTextWarning = (isUnsent: boolean): void => {
  useEffect(() => {
    if (!isUnsent) return;
    const warn = (event: BeforeUnloadEvent): void => event.preventDefault();
    globalThis.addEventListener('beforeunload', warn);
    return (): void => globalThis.removeEventListener('beforeunload', warn);
  }, [isUnsent]);
};

/** Changes the text of the page in place, together with everybody else who does. */
export const useTextEditor = (
  slug: string,
  text: ConceptText,
  { isOn, setIsOn }: Pick<TextEditor, 'isOn' | 'setIsOn'>,
): TextEditor => {
  const trpc = useTRPC();
  const client = useTRPCClient();
  const queryClient = useQueryClient();

  const [session] = useState(() =>
    createTextSession(
      async (change) => {
        const guest = readGuestName();
        const page = await client.concept.updateText.mutate({
          slug,
          ...change,
          ...(guest === undefined ? {} : { guest }),
        });
        const queryKey = trpc.concept.getText.queryKey({ slug });
        await queryClient.cancelQueries({ queryKey });
        queryClient.setQueryData(queryKey, page);
        return page;
      },
      (topicKey, lost) =>
        changeDrafts(slug, (drafts) => withText(drafts, textDraft(topicKey), lost)),
    ),
  );

  useEffect(() => session.receive(text), [session, text]);
  const field = useSyncExternalStore(session.subscribe, session.read, noField);
  useUnsentTextWarning(field !== undefined && hasUnsentText(field));

  return {
    // until the last words are saved, or they and the reason they are not would be out of sight
    isOn: isOn || field !== undefined,
    setIsOn: (next): void => {
      if (!next) session.close();
      setIsOn(next);
    },
    field,
    session,
    open: (topicKey, kind, source) => session.open(text, topicKey, kind, source),
  };
};
