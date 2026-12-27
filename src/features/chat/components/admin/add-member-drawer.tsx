import { outlineButtonClasses } from '@/features/chat/components/admin/admin-chat-styles';
import { chatErrorTexts } from '@/lib/chat-error-texts';
import { useTRPC } from '@/trpc/client';
import type { Locale, StaticTranslationString } from '@/types/types';
import { userErrorMessage } from '@/utils/user-error-message';
import type { ReactSelectOption } from '@payloadcms/ui';
import {
  Banner,
  Button,
  Drawer,
  ReactSelect,
  ShimmerEffect,
  Table,
  TextInput,
  toast,
  useModal,
} from '@payloadcms/ui';
import { UserPlus } from 'lucide-react';
import type { Column } from 'payload';
import type React from 'react';
import { useEffect, useState } from 'react';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

const texts = {
  title: { de: 'Mitglied hinzufügen', en: 'Add Member', fr: 'Ajouter un membre' },
  search: {
    de: 'Nach Name, Ceviname oder E-Mail suchen...',
    en: 'Search by name, nickname, or email...',
    fr: 'Rechercher par nom, nom Cevi ou e-mail...',
  },
  allHoefe: { de: 'Alle Höfe', en: 'All Höfe', fr: 'Tous les Höfe' },
  allQuartiere: { de: 'Alle Quartiere', en: 'All Quartiere', fr: 'Tous les Quartiere' },
  allRoles: { de: 'Alle Rollen', en: 'All Roles', fr: 'Tous les rôles' },
  noResults: {
    de: 'Keine Benutzer gefunden.',
    en: 'No users found.',
    fr: 'Aucun utilisateur trouvé.',
  },
  added: {
    de: 'Mitglied erfolgreich hinzugefügt!',
    en: 'Member successfully added!',
    fr: 'Membre ajouté avec succès !',
  },
  addFailed: {
    de: 'Das Mitglied konnte nicht hinzugefügt werden.',
    en: 'The member could not be added.',
    fr: "Le membre n'a pas pu être ajouté.",
  },
  add: { de: 'Hinzufügen', en: 'Add', fr: 'Ajouter' },
  adding: { de: 'Wird hinzugefügt...', en: 'Adding...', fr: 'Ajout en cours...' },
  name: { de: 'Name', en: 'Name', fr: 'Nom' },
  nickname: { de: 'Ceviname', en: 'Nickname', fr: 'Nom Cevi' },
  email: { de: 'E-Mail', en: 'Email', fr: 'E-mail' },
  hof: { de: 'Hof', en: 'Hof', fr: 'Hof' },
  quartier: { de: 'Quartier', en: 'Quartier', fr: 'Quartier' },
  action: { de: 'Aktion', en: 'Action', fr: 'Action' },
} satisfies Record<string, StaticTranslationString>;

const ROLE_OPTIONS = [
  { value: 'full-admin', label: 'Full Admin' },
  { value: 'web-core-team', label: 'Web Core Team' },
  { value: 'translation-team', label: 'Translation Team' },
  { value: 'program-team', label: 'Program Team' },
];

/** A value, or a muted dash for none. */
const orDash = (value: string | null | undefined): React.ReactNode =>
  value === undefined || value === null || value === '' ? (
    <span className="text-(--theme-elevation-400)">–</span>
  ) : (
    value
  );

const toColumn = (accessor: string, heading: string, renderedCells: React.ReactNode[]): Column => ({
  accessor,
  active: true,
  field: { name: accessor, type: 'text' },
  Heading: heading,
  renderedCells,
});

/** One of the filters; empty, it names what it does not narrow down. */
const Filter: React.FC<{
  label: string;
  options: { value: string; label: string }[];
  value: string | undefined;
  onChange: (value: string | undefined) => void;
}> = ({ label, options, value, onChange }) => (
  <div className="min-w-0" role="group" aria-label={label}>
    <ReactSelect
      isClearable
      isSearchable
      placeholder={label}
      options={options}
      value={options.filter((option) => option.value === value)}
      onChange={(picked: ReactSelectOption | ReactSelectOption[] | null) => {
        const option = [picked ?? []].flat()[0];
        onChange(option === undefined ? undefined : String(option.value));
      }}
    />
  </div>
);

const AddMemberForm: React.FC<{ chatId: string; locale: Locale }> = ({ chatId, locale }) => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [hofId, setHofId] = useState<string>();
  const [quartierId, setQuartierId] = useState<string>();
  const [role, setRole] = useState<string>();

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
    trpc.admin.searchUsers.queryOptions({
      search: debouncedSearch === '' ? undefined : debouncedSearch,
      hofId,
      quartierId,
      role,
    }),
  );

  const addMutation = useMutation(
    trpc.admin.addMemberToChat.mutationOptions({
      onSuccess: async (): Promise<void> => {
        toast.success(texts.added[locale]);
        await queryClient.invalidateQueries(trpc.admin.getChatList.pathFilter());
        await queryClient.invalidateQueries(trpc.admin.getChatMessages.queryFilter({ chatId }));
      },
    }),
  );

  let results: React.ReactNode;
  if (isLoading) {
    results = <ShimmerEffect height="12rem" />;
  } else if (users.length === 0) {
    results = <p className="m-0 text-(--theme-elevation-600)">{texts.noResults[locale]}</p>;
  } else {
    results = (
      // the name and the button that adds it stand next to each other, so that a phone, where
      // the table scrolls sideways, shows both
      <div className="[&_td]:min-w-0! [&_th]:min-w-0!">
        <Table
          data={users.map((user) => ({ id: user.id }))}
          columns={[
            toColumn(
              'name',
              texts.name[locale],
              users.map((user) => (
                <div key={user.id}>
                  <span className="font-semibold">{user.fullName}</span>
                  {user.description !== undefined && user.description !== '' && (
                    <span className="block text-xs text-(--theme-elevation-600)">
                      {user.description}
                    </span>
                  )}
                </div>
              )),
            ),
            toColumn(
              'action',
              texts.action[locale],
              users.map((user) => (
                <Button
                  key={user.id}
                  buttonStyle="icon-label"
                  icon="plus"
                  iconPosition="left"
                  iconStyle="with-border"
                  margin={false}
                  disabled={addMutation.isPending}
                  onClick={() => addMutation.mutate({ chatId, userId: user.id })}
                >
                  {addMutation.isPending && addMutation.variables.userId === user.id
                    ? texts.adding[locale]
                    : texts.add[locale]}
                </Button>
              )),
            ),
            toColumn(
              'nickname',
              texts.nickname[locale],
              users.map((user) => orDash(user.nickname)),
            ),
            toColumn(
              'email',
              texts.email[locale],
              users.map((user) => user.email),
            ),
            // both lists are missing in results the browser stored before these fields existed
            toColumn(
              'hof',
              texts.hof[locale],
              users.map((user) => orDash((user.hoefe as string[] | undefined)?.join(', '))),
            ),
            toColumn(
              'quartier',
              texts.quartier[locale],
              users.map((user) => orDash((user.quartiere as string[] | undefined)?.join(', '))),
            ),
          ]}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 pb-16">
      <div className="flex flex-col gap-3">
        <TextInput
          path="add-member-search"
          placeholder={texts.search[locale]}
          value={search}
          onChange={(event: React.ChangeEvent<HTMLInputElement>) => setSearch(event.target.value)}
        />
        <div className="grid gap-3 md:grid-cols-3">
          <Filter
            label={texts.allHoefe[locale]}
            options={hoefe.map((hof) => ({ value: hof.id, label: hof.name }))}
            value={hofId}
            onChange={setHofId}
          />
          <Filter
            label={texts.allQuartiere[locale]}
            options={quartiere.map((quartier) => ({ value: quartier.id, label: quartier.name }))}
            value={quartierId}
            onChange={setQuartierId}
          />
          <Filter
            label={texts.allRoles[locale]}
            options={ROLE_OPTIONS}
            value={role}
            onChange={setRole}
          />
        </div>
      </div>
      {addMutation.error !== null && (
        <Banner type="error">
          {userErrorMessage(addMutation.error, locale, chatErrorTexts, texts.addFailed)}
        </Banner>
      )}
      {results}
    </div>
  );
};

/** The button that opens the search for people to add to a chat. */
export const AddMemberDrawer: React.FC<{ chatId: string; locale: Locale }> = ({
  chatId,
  locale,
}) => {
  const { openModal } = useModal();
  const slug = `add-member-${chatId}`;
  return (
    <>
      <button type="button" onClick={() => openModal(slug)} className={outlineButtonClasses}>
        <UserPlus className="size-[16px]" aria-hidden />
        {texts.title[locale]}
      </button>
      <Drawer slug={slug} title={texts.title[locale]}>
        <AddMemberForm chatId={chatId} locale={locale} />
      </Drawer>
    </>
  );
};
