'use client';

import { requestAccessGrants } from '@/features/payload-cms/payload-cms/components/access-overview/access-grant-request';
import { accessOverviewGroupHref } from '@/features/payload-cms/payload-cms/components/access-overview/access-overview-group-link';
import type { AccessLevel } from '@/features/payload-cms/payload-cms/utils/access-levels';
import {
  ACCESS_LEVELS,
  reachesLevel,
} from '@/features/payload-cms/payload-cms/utils/access-levels';
import type { CeviDatabaseGroupSummary } from '@/features/payload-cms/payload-cms/utils/cevidb-group';
import type { OverviewArea } from '@/features/payload-cms/payload-cms/views/access-overview-areas-data';
import {
  accessGrantTexts,
  levelLabels,
  accessOverviewTexts as texts,
} from '@/features/payload-cms/payload-cms/views/access-overview-texts';
import type { Locale } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import type { ReactSelectOption } from '@payloadcms/ui';
import {
  Banner,
  Button,
  Drawer,
  FieldLabel,
  ReactSelect,
  TextInput,
  toast,
  useModal,
} from '@payloadcms/ui';
import { useRouter } from 'next/navigation';
import type React from 'react';
import { useState } from 'react';

const GROUP_NUMBER = /^[1-9]\d{0,8}$/;
const WHOLE_AREA = 'area/';

const toList = (options: ReactSelectOption | ReactSelectOption[] | null): string[] =>
  [options ?? []].flat().map((option) => String(option.value));

/** What each level opens, in the words of the person who picks it. */
const LevelPicker: React.FC<{
  level: AccessLevel;
  onChange: (level: AccessLevel) => void;
  locale: Locale;
}> = ({ level, onChange, locale }) => (
  <div className="flex flex-col gap-2">
    {ACCESS_LEVELS.map((candidate) => (
      <button
        key={candidate}
        type="button"
        aria-pressed={level === candidate}
        onClick={() => onChange(candidate)}
        className={cn(
          'cursor-pointer rounded-sm border border-solid border-(--theme-elevation-150) bg-(--theme-elevation-0) px-3 py-2 text-left text-(--theme-elevation-800)',
          { 'border-(--theme-elevation-900) bg-(--theme-elevation-100)': level === candidate },
        )}
      >
        <span className="block font-semibold">{levelLabels[candidate][locale]}</span>
        <span className="block text-xs text-(--theme-elevation-600)">
          {accessGrantTexts.levelHints[candidate][locale]}
        </span>
      </button>
    ))}
  </div>
);

export interface AccessGrantFormProperties {
  /** The group the form starts with; undefined to ask for one. */
  groupId: number | undefined;
  areas: OverviewArea[];
  roles: { value: string; label: string }[];
  adminRoute: string;
  apiRoute: string;
  locale: Locale;
}

const AccessGrantForm: React.FC<AccessGrantFormProperties & { onDone: () => void }> = ({
  groupId,
  areas,
  roles,
  adminRoute,
  apiRoute,
  locale,
  onDone,
}) => {
  const router = useRouter();
  const [groupNumber, setGroupNumber] = useState(groupId === undefined ? '' : String(groupId));
  const [group, setGroup] = useState<CeviDatabaseGroupSummary>();
  const [entryKeys, setEntryKeys] = useState<string[]>([]);
  const [level, setLevel] = useState<AccessLevel>('view');
  const [pickedRoles, setPickedRoles] = useState<string[]>([]);
  const [error, setError] = useState<string>();
  const [isBusy, setIsBusy] = useState(false);

  const grantable = areas
    .map((area) => ({ ...area, entries: area.entries.filter((entry) => entry.isGrantable) }))
    .filter((area) => area.entries.length > 0);
  const entries = grantable.flatMap((area) => area.entries);
  const entryOptions = grantable.map((area) => ({
    label: `${area.section} · ${area.name}`,
    options: [
      { value: `${WHOLE_AREA}${area.key}`, label: `${accessGrantTexts.all[locale]}: ${area.name}` },
      ...area.entries.map((entry) => ({ value: entry.key, label: entry.label })),
    ],
  }));
  const pickedEntries = entries.filter((entry) => entryKeys.includes(entry.key));
  /** An entry nobody can delete, like a setting, gets the highest level it knows. */
  const levelOf = (ceiling: AccessLevel | undefined): AccessLevel =>
    ceiling === undefined || reachesLevel(ceiling, level) ? level : ceiling;

  const pickEntries = (options: ReactSelectOption | ReactSelectOption[] | null): void => {
    const picked = toList(options).flatMap((value) =>
      value.startsWith(WHOLE_AREA)
        ? (grantable
            .find((area) => `${WHOLE_AREA}${area.key}` === value)
            ?.entries.map((entry) => entry.key) ?? [])
        : [value],
    );
    setEntryKeys([...new Set(picked)]);
  };

  const run = async (action: () => Promise<void>): Promise<void> => {
    setIsBusy(true);
    setError(undefined);
    await action();
    setIsBusy(false);
  };

  const check = (): Promise<void> =>
    run(async () => {
      const answer = await requestAccessGrants<CeviDatabaseGroupSummary>(
        `${apiRoute}/access-grants/group/${groupNumber.trim()}`,
        locale,
      );
      if ('error' in answer) setError(answer.error);
      else setGroup(answer.data);
    });

  const save = (checked: CeviDatabaseGroupSummary): Promise<void> =>
    run(async () => {
      const answer = await requestAccessGrants(`${apiRoute}/access-grants/give`, locale, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          groupId: checked.groupId,
          rights: [
            ...pickedEntries.map((entry) => ({ entry: entry.key, level: levelOf(entry.ceiling) })),
            ...pickedRoles.map((role) => ({ role })),
          ],
        }),
      });
      if ('error' in answer) {
        setError(answer.error);
        return;
      }
      toast.success(accessGrantTexts.saved[locale]);
      onDone();
      router.push(accessOverviewGroupHref(adminRoute, checked.groupId));
      router.refresh();
    });

  const hasRights = pickedEntries.length > 0 || pickedRoles.length > 0;

  if (group !== undefined) {
    return (
      <div className="flex max-w-2xl flex-col gap-5 pb-16">
        <div>
          <h3 className="m-0 text-lg font-semibold">
            {group.name}{' '}
            <span className="text-sm font-normal text-(--theme-elevation-600)">
              Cevi.DB {group.groupId}
            </span>
          </h3>
          <p className="m-0 mt-1">
            {group.memberCount}{' '}
            {group.memberCount === 1
              ? accessGrantTexts.personGets[locale]
              : accessGrantTexts.peopleGet[locale]}
          </p>
        </div>
        <ul className="m-0 pl-5">
          {pickedEntries.map((entry) => (
            <li key={entry.key}>
              {entry.label}: {levelLabels[levelOf(entry.ceiling)][locale]}
            </li>
          ))}
          {roles
            .filter((role) => pickedRoles.includes(role.value))
            .map((role) => (
              <li key={role.value}>
                {texts.fixedRole[locale]}: {role.label}
              </li>
            ))}
        </ul>
        <p className="m-0 text-sm text-(--theme-elevation-600)">
          {accessGrantTexts.consequences[locale]}
        </p>
        {error !== undefined && <Banner type="error">{error}</Banner>}
        <div className="flex gap-3">
          <Button margin={false} disabled={isBusy} onClick={() => void save(group)}>
            {accessGrantTexts.confirm[locale]}
          </Button>
          <Button
            margin={false}
            buttonStyle="secondary"
            disabled={isBusy}
            onClick={() => {
              setGroup(undefined);
              setError(undefined);
            }}
          >
            {accessGrantTexts.back[locale]}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex max-w-2xl flex-col gap-6 pb-16">
      <TextInput
        path="access-grant-group"
        label={accessGrantTexts.groupNumber[locale]}
        description={accessGrantTexts.groupNumberHint[locale]}
        value={groupNumber}
        onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
          setGroupNumber(event.target.value)
        }
      />
      <div>
        <FieldLabel htmlFor="access-grant-entries" label={accessGrantTexts.entries[locale]} />
        <ReactSelect
          inputId="access-grant-entries"
          isMulti
          isClearable
          isSearchable
          noOptionsMessage={() => texts.finderNoEntry[locale]}
          onChange={pickEntries}
          options={entryOptions}
          placeholder={accessGrantTexts.entriesPlaceholder[locale]}
          value={pickedEntries.map((entry) => ({ value: entry.key, label: entry.label }))}
        />
      </div>
      {pickedEntries.length > 0 && (
        <LevelPicker level={level} onChange={setLevel} locale={locale} />
      )}
      <div>
        <FieldLabel htmlFor="access-grant-roles" label={accessGrantTexts.roles[locale]} />
        <ReactSelect
          inputId="access-grant-roles"
          isMulti
          isClearable
          isSearchable
          onChange={(options) => setPickedRoles(toList(options))}
          options={roles}
          placeholder={accessGrantTexts.rolesPlaceholder[locale]}
          value={roles.filter((role) => pickedRoles.includes(role.value))}
        />
        <p className="mt-2 mb-0 text-xs text-(--theme-elevation-600)">
          {accessGrantTexts.rolesHint[locale]}
        </p>
      </div>
      {error !== undefined && <Banner type="error">{error}</Banner>}
      <div>
        <Button
          margin={false}
          disabled={isBusy || !hasRights || !GROUP_NUMBER.test(groupNumber.trim())}
          onClick={() => void check()}
        >
          {accessGrantTexts.next[locale]}
        </Button>
      </div>
    </div>
  );
};

/** The button that opens the form to give a Cevi.DB group rights. */
export const AccessGrantDrawer: React.FC<AccessGrantFormProperties & { label: string }> = ({
  label,
  ...form
}) => {
  const { closeModal, openModal } = useModal();
  // a fresh form for every opening
  const [opening, setOpening] = useState(0);
  const slug = `access-grant-${form.groupId ?? 'new'}`;
  return (
    <>
      <Button
        margin={false}
        size="small"
        buttonStyle="secondary"
        onClick={() => {
          setOpening((count) => count + 1);
          openModal(slug);
        }}
      >
        {label}
      </Button>
      <Drawer slug={slug} title={accessGrantTexts.title[form.locale]}>
        <AccessGrantForm key={opening} {...form} onDone={() => closeModal(slug)} />
      </Drawer>
    </>
  );
};
