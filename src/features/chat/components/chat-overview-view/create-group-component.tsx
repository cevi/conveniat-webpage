'use client';
import { Button } from '@/components/ui/buttons/button';
import { EmptyState } from '@/components/ui/empty-state';
import { fieldInputClassName, formFieldClassName } from '@/components/ui/field';
import { ListRow } from '@/components/ui/list-row';
import { SectionLabel } from '@/components/ui/section-label';
import type { Contact } from '@/features/chat/api/queries/list-contacts';
import {
  ChosenPeople,
  contactListName,
  ContactRowContent,
  contactRowItemClassName,
  ContactRowsSkeleton,
  NewChatFrame,
  SelectionMark,
} from '@/features/chat/components/chat-overview-view/contact-row';
import { newChatText } from '@/features/chat/components/chat-overview-view/create-chat-skeleton';
import { ChatSearchField } from '@/features/chat/components/ui/chat-search-field';
import { ContactsUnavailable } from '@/features/chat/components/ui/contacts-unavailable';
import { useCreateChat } from '@/features/chat/hooks/use-create-chat';
import {
  CHAT_NAME_MAX_LENGTH,
  CHAT_NAME_MIN_LENGTH,
  chatNameProblem,
} from '@/features/chat/limits';
import { groupContactsByLetter, matchesContactSearch } from '@/features/chat/utils/contact-search';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import { useTRPC } from '@/trpc/client';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { queryAvailability } from '@/utils/query-availability';
import { cn } from '@/utils/tailwindcss-override';
import { Users } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type React from 'react';
import { useCallback, useEffect, useId, useState } from 'react';

import { useQuery } from '@tanstack/react-query';

/** The search parameter of the second step, so the back button returns to the first. */
const STEP_PARAMETER = 'step';

/** A group has the creator and at least two others; with one it is a private chat. */
const MIN_SELECTED = 2;

const text = {
  nameLabel: { de: 'Gruppenname', en: 'Group name', fr: 'Nom du groupe' },
  namePlaceholder: { de: 'Name der Gruppe', en: 'Name of the group', fr: 'Nom du groupe' },
  nameTooShort: {
    de: `Der Name braucht mindestens ${CHAT_NAME_MIN_LENGTH} Zeichen.`,
    en: `The name needs at least ${CHAT_NAME_MIN_LENGTH} characters.`,
    fr: `Le nom doit compter au moins ${CHAT_NAME_MIN_LENGTH} caractères.`,
  },
  members: {
    de: 'Mit dir in der Gruppe',
    en: 'In the group with you',
    fr: 'Avec toi dans le groupe',
  },
  needPeople: {
    de: 'Wähle mindestens zwei Personen aus.',
    en: 'Choose at least two people.',
    fr: 'Choisis au moins deux personnes.',
  },
  pickBack: { de: 'Zurück zur Auswahl', en: 'Back to the selection', fr: 'Retour à la sélection' },
  limit: {
    de: 'Eine Gruppe hat höchstens {max} Mitglieder, dich eingeschlossen.',
    en: 'A group can have at most {max} members, including you.',
    fr: 'Un groupe compte au plus {max} membres, toi compris.',
  },
  next: { de: 'Weiter', en: 'Next', fr: 'Suivant' },
  create: { de: 'Gruppe erstellen', en: 'Create group', fr: 'Créer le groupe' },
  creating: { de: 'Erstelle …', en: 'Creating …', fr: 'Création …' },
  loading: { de: 'Lade Kontakte …', en: 'Loading contacts …', fr: 'Chargement des contacts …' },
  noContacts: {
    de: 'Keine Kontakte verfügbar',
    en: 'No contacts available',
    fr: 'Aucun contact disponible',
  },
  noMatch: {
    de: 'Keine Kontakte für deine Suche gefunden',
    en: 'No contacts found matching your search',
    fr: 'Aucun contact trouvé pour votre recherche',
  },
} satisfies Record<string, StaticTranslationString>;

/** A disabled footer button stays legible: green text on the quiet grey, not a faded green. */
const footerButtonClassName =
  'w-full disabled:bg-quiet disabled:text-green-700 disabled:opacity-100';

/**
 * Creating a group in two steps. First the people: the contacts as checkboxes, the chosen ones
 * as chips, and "Weiter" once two are chosen. Then the name, within `chatNameSchema`, and "Gruppe
 * erstellen" — the rules `createChat` holds a group to. The second step has its own history
 * entry, so going back, by the arrow or the phone's back, returns to the choice as it was.
 */
export const CreateNewGroupPage: React.FC = () => {
  const trpc = useTRPC();
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const contactsQuery = useQuery(trpc.chat.contacts.queryOptions({}));
  const { data: allContacts } = contactsQuery;
  const { data: maxGroupMembers } = useQuery(trpc.chat.getGroupMemberLimit.queryOptions());
  const [searchQuery, setSearchQuery] = useState('');
  const [selected, setSelected] = useState<Contact[]>([]);
  const [groupName, setGroupName] = useState('');
  const [hasLeftName, setHasLeftName] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const searchParameters = useSearchParams();
  const { createChat } = useCreateChat();
  const nameId = useId();
  const nameErrorId = useId();

  const reset = useCallback((): void => {
    setSelected([]);
    setGroupName('');
    setHasLeftName(false);
    setSearchQuery('');
    setIsCreating(false);
  }, []);

  // The route stays mounted, hidden, after leaving it; the draft belongs to this visit only.
  const isOnRoute = /\/app\/chat\/new\/group\/?$/.test(pathname);
  useEffect(() => {
    if (isOnRoute) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reset();
  }, [isOnRoute, reset]);

  // the creator is a member too
  const isAtLimit = maxGroupMembers !== undefined && selected.length + 1 >= maxGroupMembers;
  const trimmedName = groupName.trim();
  const hasValidName = chatNameProblem(groupName) === undefined;
  const hasEnoughPeople = selected.length >= MIN_SELECTED;
  // a reload on the second step has lost the choice, so it starts over with the first
  const isNaming = searchParameters.get(STEP_PARAMETER) === 'name' && hasEnoughPeople;
  const canCreate = hasEnoughPeople && hasValidName && !isCreating;
  // the rule only shows once it is broken, not while the name is still being typed
  const showNameError = hasLeftName && trimmedName.length > 0 && !hasValidName;
  const isSelected = (contact: Contact): boolean =>
    selected.some((chosen) => chosen.userId === contact.userId);

  const toggle = (contact: Contact): void => {
    if (isSelected(contact)) {
      setSelected((previous) => previous.filter((chosen) => chosen.userId !== contact.userId));
      return;
    }
    if (isAtLimit) return;
    setSelected((previous) => [...previous, contact]);
    // the search found this contact; the next one is most likely someone else
    setSearchQuery('');
  };

  const goToNaming = (): void => {
    if (!hasEnoughPeople) return;
    const url = new URL(globalThis.location.href);
    url.searchParams.set(STEP_PARAMETER, 'name');
    // the native history call keeps Next's router in sync without a round trip
    globalThis.history.pushState(undefined, '', url.toString());
  };

  const create = (): void => {
    if (!canCreate) return;
    setIsCreating(true);
    // The id is chosen client-side, so the chat opens straight away, also while offline.
    const chatId = createChat({ chatName: trimmedName, members: selected });
    reset();
    // `replace`: going back from the new chat belongs to the list, not to this form
    router.replace(`/app/chat/${chatId}`);
  };

  const subtitle = newChatText.groupSelected[locale].replace('{n}', String(selected.length));

  if (isNaming) {
    return (
      <NewChatFrame
        title={newChatText.groupTitle[locale]}
        subtitle={subtitle}
        onBack={() => globalThis.history.back()}
        backLabel={text.pickBack[locale]}
        onWhite
        footer={
          <Button
            variant="primary"
            size="touch"
            className={footerButtonClassName}
            onClick={create}
            disabled={!canCreate}
          >
            {isCreating ? text.creating[locale] : text.create[locale]}
          </Button>
        }
      >
        <div className="px-4 pt-4 pb-3">
          <label htmlFor={nameId} className="block text-[13px] font-semibold text-green-900">
            {text.nameLabel[locale]}
          </label>
          <div className={cn(formFieldClassName, 'mt-1.5')}>
            <input
              id={nameId}
              // the step exists for the name, so the keyboard comes up with it
              autoFocus
              value={groupName}
              maxLength={CHAT_NAME_MAX_LENGTH}
              placeholder={text.namePlaceholder[locale]}
              onChange={(event) => setGroupName(event.target.value)}
              onBlur={() => setHasLeftName(true)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') create();
              }}
              enterKeyHint="done"
              aria-invalid={showNameError}
              aria-describedby={showNameError ? nameErrorId : undefined}
              className={fieldInputClassName}
            />
          </div>
          <div className="mt-1 flex justify-between gap-3 text-xs text-green-700 tabular-nums">
            <span
              id={nameErrorId}
              role={showNameError ? 'alert' : undefined}
              className="text-danger-text font-semibold"
            >
              {showNameError ? text.nameTooShort[locale] : ''}
            </span>
            <span aria-hidden="true" className="shrink-0">
              {groupName.length}/{CHAT_NAME_MAX_LENGTH}
            </span>
          </div>
        </div>

        <section className="border-line border-t pt-4 pb-6">
          <SectionLabel className="px-4">
            {text.members[locale]} ({selected.length})
          </SectionLabel>
          <ul className="pt-2">
            {selected.map((contact) => (
              <li key={contact.userId} className={contactRowItemClassName}>
                <div className="flex min-h-16 items-center gap-3 px-4 py-2.5">
                  <ContactRowContent contact={contact} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      </NewChatFrame>
    );
  }

  const filteredContacts =
    allContacts?.filter((contact) => matchesContactSearch(contact, searchQuery)) ?? [];
  const groups = groupContactsByLetter(filteredContacts, contactListName, locale);

  return (
    <NewChatFrame
      title={newChatText.groupTitle[locale]}
      subtitle={subtitle}
      backHref="/app/chat/new"
      backLabel={newChatText.groupBack[locale]}
      onWhite
      head={
        <ChatSearchField
          placeholder={newChatText.search[locale]}
          value={searchQuery}
          onChange={setSearchQuery}
        />
      }
      footer={
        <div className="flex flex-col gap-2">
          <ChosenPeople
            people={selected}
            onRemove={toggle}
            hint={
              isAtLimit || !hasEnoughPeople
                ? {
                    id: 'new-group-helper',
                    text: isAtLimit
                      ? text.limit[locale].replace('{max}', String(maxGroupMembers))
                      : text.needPeople[locale],
                  }
                : undefined
            }
            locale={locale}
          />
          <Button
            variant="primary"
            size="touch"
            className={footerButtonClassName}
            onClick={goToNaming}
            disabled={!hasEnoughPeople}
            aria-describedby={hasEnoughPeople ? undefined : 'new-group-helper'}
          >
            {text.next[locale]}
            {selected.length > 0 && ` (${selected.length})`}
          </Button>
        </div>
      }
    >
      {queryAvailability(contactsQuery) === 'loading' && (
        <div role="status" className="pt-2">
          <span className="sr-only">{text.loading[locale]}</span>
          <ContactRowsSkeleton withMark />
        </div>
      )}

      <ContactsUnavailable query={contactsQuery} locale={locale} />

      {allContacts !== undefined && filteredContacts.length === 0 && (
        <EmptyState
          icon={Users}
          title={searchQuery.trim() === '' ? text.noContacts[locale] : text.noMatch[locale]}
        />
      )}

      {groups.map(({ letter, contacts }) => (
        <div key={letter ?? 'all'} className="pt-2 last:pb-6">
          {letter !== undefined && (
            <h3 className="px-4 pt-1 pb-1 text-xs font-bold text-green-700">{letter}</h3>
          )}
          <ul>
            {contacts.map((contact) => {
              const isChosen = isSelected(contact);
              return (
                <li key={contact.userId} className={contactRowItemClassName}>
                  <ListRow
                    role="checkbox"
                    aria-checked={isChosen}
                    disabled={!isChosen && isAtLimit}
                    onClick={() => toggle(contact)}
                    className={cn('min-h-16', isChosen && 'bg-tint hover:bg-tint')}
                  >
                    <ContactRowContent contact={contact} />
                    <SelectionMark isSelected={isChosen} />
                  </ListRow>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </NewChatFrame>
  );
};
