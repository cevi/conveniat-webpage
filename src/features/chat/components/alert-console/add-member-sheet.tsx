'use client';

import { AppSearchBar } from '@/components/ui/app-search-bar';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/buttons/button';
import { EmptyState } from '@/components/ui/empty-state';
import { formFieldClassName } from '@/components/ui/field';
import { toast } from '@/components/ui/toast';
import { chatErrorTexts } from '@/lib/chat-error-texts';
import { useTRPC } from '@/trpc/client';
import type { Locale, StaticTranslationString } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { userErrorMessage } from '@/utils/user-error-message';
import { UserRoundSearch } from 'lucide-react';
import type React from 'react';
import type { RefObject } from 'react';
import { useEffect, useState } from 'react';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

const texts = {
  title: { de: 'Person hinzufügen', en: 'Add a person', fr: 'Ajouter une personne' },
  search: {
    de: 'Name oder Ceviname suchen',
    en: 'Search name or nickname',
    fr: 'Chercher nom ou nom Cevi',
  },
  allHoefe: { de: 'Alle Höfe', en: 'All Höfe', fr: 'Tous les Höfe' },
  allQuartiere: { de: 'Alle Quartiere', en: 'All Quartiere', fr: 'Tous les Quartiere' },
  noResults: {
    de: 'Niemand gefunden',
    en: 'Nobody found',
    fr: 'Personne trouvée',
  },
  added: {
    de: '{name} ist jetzt im Chat des Alarms.',
    en: '{name} is now in the chat of the alert.',
    fr: '{name} est maintenant dans le chat de l’alerte.',
  },
  addFailed: {
    de: 'Die Person konnte nicht hinzugefügt werden.',
    en: 'The person could not be added.',
    fr: "La personne n'a pas pu être ajoutée.",
  },
  add: { de: 'Hinzufügen', en: 'Add', fr: 'Ajouter' },
  addPerson: { de: '{name} hinzufügen', en: 'Add {name}', fr: 'Ajouter {name}' },
} satisfies Record<string, StaticTranslationString>;

/** A filter on the search, the device's own picker, in the frame of a form field. */
const Filter: React.FC<{
  label: string;
  options: { value: string; label: string }[];
  value: string | undefined;
  onChange: (value: string | undefined) => void;
}> = ({ label, options, value, onChange }) => (
  <label className={cn(formFieldClassName, 'min-w-0 flex-1')}>
    <span className="sr-only">{label}</span>
    <select
      value={value ?? ''}
      onChange={(event) => onChange(event.target.value === '' ? undefined : event.target.value)}
      className="h-[42px] w-full min-w-0 cursor-pointer truncate bg-transparent px-[14px] text-[15px] text-green-900 outline-hidden"
    >
      <option value="">{label}</option>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  </label>
);

const SearchResults: React.FC<{ chatId: string; locale: Locale }> = ({ chatId, locale }) => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [hofId, setHofId] = useState<string>();
  const [quartierId, setQuartierId] = useState<string>();

  useEffect((): (() => void) => {
    const timer = setTimeout((): void => setDebouncedSearch(search), 300);
    return (): void => clearTimeout(timer);
  }, [search]);

  const { data: hoefe = [] } = useQuery(trpc.admin.getHofList.queryOptions());
  const quartiere = [
    ...new Map(
      hoefe.flatMap((hof) => (hof.quartier === undefined ? [] : [[hof.quartier.id, hof.quartier]])),
    ).values(),
  ].toSorted((a, b) => a.name.localeCompare(b.name, 'de'));

  const { data: users = [], isLoading } = useQuery(
    trpc.admin.searchUsers.queryOptions(
      {
        search: debouncedSearch === '' ? undefined : debouncedSearch,
        hofId,
        quartierId,
      },
      // people's names stay out of the cache the phone keeps on its disk
      { meta: { persist: false } },
    ),
  );

  const addMutation = useMutation(
    trpc.admin.addMemberToChat.mutationOptions({
      onSuccess: async (_result, { userId }): Promise<void> => {
        const name = users.find((user) => user.id === userId)?.fullName ?? '';
        toast.success(texts.added[locale].replace('{name}', () => name));
        await queryClient.invalidateQueries(trpc.admin.getChatMessages.queryFilter({ chatId }));
      },
      onError: (error) => {
        toast.error(userErrorMessage(error, locale, chatErrorTexts, texts.addFailed));
      },
    }),
  );

  return (
    <div className="flex flex-col gap-3">
      <AppSearchBar
        placeholder={texts.search[locale]}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        onClear={() => setSearch('')}
      />
      <div className="flex gap-2">
        <Filter
          label={texts.allQuartiere[locale]}
          options={quartiere.map((quartier) => ({ value: quartier.id, label: quartier.name }))}
          value={quartierId}
          onChange={setQuartierId}
        />
        <Filter
          label={texts.allHoefe[locale]}
          options={hoefe.map((hof) => ({ value: hof.id, label: hof.name }))}
          value={hofId}
          onChange={setHofId}
        />
      </div>
      {!isLoading && users.length === 0 && (
        <EmptyState icon={UserRoundSearch} title={texts.noResults[locale]} />
      )}
      {isLoading && (
        <div className="flex flex-col gap-2" aria-hidden="true">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="bg-quiet h-14 animate-pulse rounded-[10px]" />
          ))}
        </div>
      )}
      {!isLoading && users.length > 0 && (
        <ul className="divide-line border-line -mx-5 divide-y border-y">
          {users.map((user) => {
            // both lists are missing in results the browser stored before these fields existed
            const place = [
              ...((user.hoefe as string[] | undefined) ?? []),
              ...((user.quartiere as string[] | undefined) ?? []),
            ].join(' · ');
            const isAdding = addMutation.isPending && addMutation.variables.userId === user.id;
            return (
              <li key={user.id} className="flex items-center gap-3 px-5 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold text-green-900">
                    {user.fullName}
                  </span>
                  {place !== '' && (
                    <span className="block truncate text-[13px] text-green-700">{place}</span>
                  )}
                </span>
                <Button
                  variant="outlined"
                  size="touch"
                  disabled={addMutation.isPending}
                  aria-label={texts.addPerson[locale].replace('{name}', () => user.fullName)}
                  onClick={() => addMutation.mutate({ chatId, userId: user.id })}
                  className={cn({ 'animate-pulse': isAdding })}
                >
                  {texts.add[locale]}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

/**
 * Brings somebody into the chat of an alert, like the Sanität on its way: a search over everybody
 * by name, narrowed down to a Quartier or a Hof.
 */
export const AddMemberSheet: React.FC<{
  chatId: string;
  locale: Locale;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  anchor?: RefObject<HTMLElement | null>;
}> = ({ chatId, locale, open, onOpenChange, anchor }) => (
  <BottomSheet
    open={open}
    onOpenChange={onOpenChange}
    title={texts.title[locale]}
    fullHeight
    {...(anchor !== undefined && { anchor })}
  >
    {open && <SearchResults chatId={chatId} locale={locale} />}
  </BottomSheet>
);
