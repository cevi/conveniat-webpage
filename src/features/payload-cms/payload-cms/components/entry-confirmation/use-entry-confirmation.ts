import { fetchJson } from '@/features/payload-cms/payload-cms/components/shared/fetch-json';
import type {
  EntryConfirmationChange,
  EntryConfirmationChanges,
  EntryConfirmationOverview,
  EntryConfirmationResult,
  EntryFormValues,
  EntryValueChange,
} from '@/features/payload-cms/payload-cms/endpoints/entry-confirmation';
import type { Locale } from '@/types/types';
import { useDocumentInfo, useForm } from '@payloadcms/ui';
import { useCallback, useEffect, useState } from 'react';

const API = '/api/camp-schedule-entry';

/**
 * Confirms blocks as they are stored, or takes that back.
 *
 * @throws when the request fails; blocks that could not be saved are counted in the answer
 */
export const changeConfirmation = async (
  change: EntryConfirmationChange,
): Promise<EntryConfirmationResult> =>
  fetchJson<EntryConfirmationResult>(`${API}/confirmation`, 'PATCH', change);

/** What differs from the confirmed state of a block, as stored or with the values of a form. */
export const fetchConfirmationChanges = async (
  id: string,
  locale: Locale,
  values: EntryFormValues = {},
): Promise<EntryValueChange[]> => {
  const url = `${API}/${id}/confirmation-changes?locale=${locale}`;
  const { changes } = await fetchJson<EntryConfirmationChanges>(url, 'POST', values);
  return changes;
};

/** Confirms the block of the edit view, or takes that back, and shows it in the open form. */
export const useConfirmOpenEntry = (): ((confirmed: boolean) => Promise<void>) => {
  const { id } = useDocumentInfo();
  const { dispatchFields } = useForm();
  return useCallback(
    async (confirmed) => {
      const { entries } = await changeConfirmation({ ids: [String(id)], confirmed });
      const [entry] = entries;
      if (entry === undefined) throw new Error('The block could not be saved');
      // the form keeps its own copy, which a refresh of the page does not replace
      for (const path of ['confirmationStatus', 'confirmedAt', 'confirmedBy'] as const) {
        dispatchFields({ type: 'UPDATE', path, value: entry[path], initialValue: entry[path] });
      }
    },
    [dispatchFields, id],
  );
};

/**
 * What changed in a stored block since its confirmation. Asks again after each save, and only
 * while `isChanged` says that there is something to ask about.
 */
export const useChangesSinceConfirmation = (
  id: string,
  locale: Locale,
  isChanged: boolean,
): EntryValueChange[] => {
  const [changes, setChanges] = useState<EntryValueChange[]>([]);
  useEffect(() => {
    if (!isChanged) return;
    let isStale = false;
    fetchConfirmationChanges(id, locale)
      .then((found) => {
        if (!isStale) setChanges(found);
      })
      // the notice says that something changed, with or without what it was
      .catch(() => {
        if (!isStale) setChanges([]);
      });
    return (): void => {
      isStale = true;
    };
  }, [id, locale, isChanged]);
  return changes;
};

/** How many blocks of each day are provisional; `undefined` until known, and when that fails. */
export const useConfirmationOverview = (
  isEnabled: boolean,
): { days: EntryConfirmationOverview['days'] | undefined; refresh: () => void } => {
  const [days, setDays] = useState<EntryConfirmationOverview['days']>();
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!isEnabled) return;
    let isStale = false;
    fetchJson<EntryConfirmationOverview>(`${API}/confirmation-overview`, 'GET')
      .then((overview) => {
        if (!isStale) setDays(overview.days);
      })
      .catch(() => {
        if (!isStale) setDays(undefined);
      });
    return (): void => {
      isStale = true;
    };
  }, [isEnabled, version]);
  const refresh = useCallback(() => setVersion((count) => count + 1), []);
  return { days, refresh };
};
