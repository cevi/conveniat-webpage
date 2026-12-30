'use client';

import { toast } from '@payloadcms/ui';
import { useCallback, useRef, useState } from 'react';

const SEARCH_DELAY_MS = 250;

/**
 * Looks people up as somebody types. The users collection holds everybody who ever logged in,
 * so a picker cannot load them all.
 *
 * @param toQuery the query on the users for a term; has to stay the same function between renders
 * @param searchFailed the message to show when the search does not answer
 */
export const useUserSearch = <FoundUser>(
  apiRoute: string,
  toQuery: (term: string) => string,
  searchFailed: string,
): { found: FoundUser[]; isLoading: boolean; search: (term: string) => void } => {
  const [found, setFound] = useState<FoundUser[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const pending = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latestTerm = useRef('');

  const search = useCallback(
    (term: string): void => {
      const trimmed = term.trim();
      latestTerm.current = trimmed;
      if (pending.current !== undefined) clearTimeout(pending.current);
      if (trimmed === '') {
        setFound([]);
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      pending.current = setTimeout(() => {
        fetch(`${apiRoute}/users?${toQuery(trimmed)}`, { credentials: 'include' })
          .then((response) => (response.ok ? response.json() : { docs: [] }))
          .then((result: { docs?: FoundUser[] }) => {
            // a slower answer to an earlier term must not replace the newer one
            if (latestTerm.current !== trimmed) return;
            setFound(result.docs ?? []);
            setIsLoading(false);
          })
          .catch(() => {
            if (latestTerm.current !== trimmed) return;
            setIsLoading(false);
            toast.error(searchFailed);
          });
      }, SEARCH_DELAY_MS);
    },
    [apiRoute, toQuery, searchFailed],
  );

  return { found, isLoading, search };
};
