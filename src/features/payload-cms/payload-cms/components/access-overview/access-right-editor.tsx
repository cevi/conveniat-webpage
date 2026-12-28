'use client';

import type { AreaRow } from '@/features/payload-cms/payload-cms/components/access-overview/access-area-rights';
import { AccessAreaRights } from '@/features/payload-cms/payload-cms/components/access-overview/access-area-rights';
import { requestAccessGrants } from '@/features/payload-cms/payload-cms/components/access-overview/access-grant-request';
import { AccessLevelPicker } from '@/features/payload-cms/payload-cms/components/access-overview/access-level-picker';
import type { AccessLevel } from '@/features/payload-cms/payload-cms/utils/access-levels';
import {
  ACCESS_LEVELS,
  reachesLevel,
} from '@/features/payload-cms/payload-cms/utils/access-levels';
import type {
  OverviewArea,
  OverviewEntry,
} from '@/features/payload-cms/payload-cms/views/access-overview-areas-data';
import {
  accessGrantTexts,
  accessOverviewTexts as texts,
} from '@/features/payload-cms/payload-cms/views/access-overview-texts';
import type { Locale } from '@/types/types';
import { Banner, Button, Drawer, toast, useModal } from '@payloadcms/ui';
import { useRouter } from 'next/navigation';
import type React from 'react';
import { useState } from 'react';

const DRAWER_SLUG = 'access-right-editor';

/** The group whose rights are shown, as far as changing them needs it. */
export interface EditableGroup {
  id: number;
  name: string;
  /** Its roles in words; empty for none. */
  roles: string;
  /** The rights given in the admin panel: the id of each by the entry it opens. */
  grantIds: Record<string, string>;
}

/** What the roles of the group give on an entry. Unknown once a right was given on top. */
const isFixed = (entry: OverviewEntry, group: EditableGroup, level: AccessLevel): boolean => {
  const rights = entry.groups[group.id];
  if (rights === undefined || group.grantIds[entry.key] !== undefined) return false;
  // a right on only some documents can still be given on all of them
  if (rights.level === level) return !rights.onlySomeEntries;
  return reachesLevel(rights.level, level);
};

/** The levels a full admin can still give the group on an entry, or take from it. */
const canChange = (entry: OverviewEntry, group: EditableGroup): boolean =>
  entry.isGrantable && !isFixed(entry, group, entry.ceiling ?? 'manage');

const RightForm: React.FC<{
  entry: OverviewEntry;
  group: EditableGroup;
  apiRoute: string;
  locale: Locale;
  onDone: () => void;
}> = ({ entry, group, apiRoute, locale, onDone }) => {
  const router = useRouter();
  const current = entry.groups[group.id]?.level;
  const grantId = group.grantIds[entry.key];
  const [level, setLevel] = useState(current);
  const [error, setError] = useState<string>();
  const [isBusy, setIsBusy] = useState(false);

  const save = async (): Promise<void> => {
    setIsBusy(true);
    setError(undefined);
    const answer =
      level === undefined
        ? await requestAccessGrants(`${apiRoute}/access-grants/remove/${grantId ?? ''}`, locale, {
            method: 'POST',
          })
        : await requestAccessGrants(`${apiRoute}/access-grants/give`, locale, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ groupId: group.id, rights: [{ entry: entry.key, level }] }),
          });
    setIsBusy(false);
    if ('error' in answer) {
      setError(answer.error);
      return;
    }
    toast.success(accessGrantTexts.changed[locale]);
    onDone();
    router.refresh();
  };

  const levels = ACCESS_LEVELS.filter((candidate) =>
    reachesLevel(entry.ceiling ?? 'manage', candidate),
  );
  const disabled = [
    ...levels.filter((candidate) => isFixed(entry, group, candidate)),
    ...(current !== undefined && grantId === undefined ? [undefined] : []),
  ];

  return (
    <div className="flex max-w-2xl flex-col gap-5 pb-16">
      <p className="m-0">
        {group.name} <span className="text-(--theme-elevation-600)">· Cevi.DB {group.id}</span>
      </p>
      {group.roles !== '' && (
        <Banner type="info">
          {texts.fixedRole[locale]} «{group.roles}»: {accessGrantTexts.roleStays[locale]}
        </Banner>
      )}
      <AccessLevelPicker
        levels={[undefined, ...levels]}
        disabled={disabled}
        level={level}
        onChange={setLevel}
        locale={locale}
      />
      <p className="m-0 text-sm text-(--theme-elevation-600)">
        {accessGrantTexts.consequences[locale]}
      </p>
      {error !== undefined && <Banner type="error">{error}</Banner>}
      <div>
        <Button margin={false} disabled={isBusy || level === current} onClick={() => void save()}>
          {accessGrantTexts.save[locale]}
        </Button>
      </div>
    </div>
  );
};

/** Every area with what the group may do in it, and the way to change it on each entry. */
export const AccessGroupRights: React.FC<{
  areas: OverviewArea[];
  group: EditableGroup;
  apiRoute: string;
  locale: Locale;
}> = ({ areas, group, apiRoute, locale }) => {
  const { closeModal, openModal } = useModal();
  const [edited, setEdited] = useState<{ entry: OverviewEntry; opening: number }>();

  const edit = (entry: OverviewEntry): void => {
    setEdited((previous) => ({ entry, opening: (previous?.opening ?? 0) + 1 }));
    openModal(DRAWER_SLUG);
  };

  const toRow = (entry: OverviewEntry): AreaRow[] => {
    const rights = entry.groups[group.id];
    if (rights === undefined) return [];
    const hint = entry.isGrantable ? accessGrantTexts.fromRole : accessGrantTexts.notGrantable;
    return [
      {
        rights,
        ceiling: entry.ceiling,
        aside: canChange(entry, group) ? (
          <Button
            key={entry.key}
            margin={false}
            buttonStyle="icon-label"
            icon="edit"
            iconPosition="left"
            aria-label={`${accessGrantTexts.change[locale]}: ${entry.label}`}
            onClick={() => edit(entry)}
          >
            {accessGrantTexts.change[locale]}
          </Button>
        ) : (
          <span key={entry.key} className="text-xs text-(--theme-elevation-600)">
            {hint[locale]}
          </span>
        ),
      },
    ];
  };

  return (
    <>
      <div className="flex flex-col gap-2">
        {areas.map((area) => (
          <AccessAreaRights
            key={area.key}
            area={area}
            rows={area.entries.flatMap((entry) => toRow(entry))}
            asideLabel=""
            showsUnreached
            locale={locale}
          />
        ))}
      </div>
      <Drawer slug={DRAWER_SLUG} title={edited?.entry.label ?? ''}>
        {edited !== undefined && (
          <RightForm
            key={edited.opening}
            entry={edited.entry}
            group={group}
            apiRoute={apiRoute}
            locale={locale}
            onDone={() => closeModal(DRAWER_SLUG)}
          />
        )}
      </Drawer>
    </>
  );
};
