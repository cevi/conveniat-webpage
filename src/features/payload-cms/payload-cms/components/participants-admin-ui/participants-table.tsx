'use client';

import { toColumn } from '@/features/payload-cms/payload-cms/components/access-overview/access-area-rights';
import type { Participant } from '@/features/payload-cms/payload-cms/components/participants-admin-ui/participants-requests';
import { participantsTexts as texts } from '@/features/payload-cms/payload-cms/components/participants-admin-ui/participants-texts';
import type { Locale } from '@/types/types';
import { formatUserFullName } from '@/utils/format-user-name';
import { cn } from '@/utils/tailwindcss-override';
import { CheckboxInput, Table } from '@payloadcms/ui';
import { ArrowDown, ArrowUp } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';

type SortKey = 'fullName' | 'hof' | 'quartier';

const SORT_LABELS = { fullName: texts.person, hof: texts.hof, quartier: texts.quartier };

interface Sorting {
  key: SortKey;
  isDescending: boolean;
}

const sortParticipants = (
  participants: Participant[],
  { key, isDescending }: Sorting,
): Participant[] =>
  participants.toSorted((a, b) => {
    const byKey = a[key].localeCompare(b[key], 'de', { numeric: true });
    const order = byKey === 0 ? a.fullName.localeCompare(b.fullName, 'de') : byKey;
    return isDescending ? -order : order;
  });

const SortHeading: React.FC<{
  sortKey: SortKey;
  sorting: Sorting;
  onSort: (sorting: Sorting) => void;
  locale: Locale;
}> = ({ sortKey, sorting, onSort, locale }) => {
  const isActive = sorting.key === sortKey;
  const Arrow = sorting.isDescending ? ArrowDown : ArrowUp;
  return (
    <button
      type="button"
      className="inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-inherit hover:text-(--theme-elevation-800)"
      onClick={() =>
        onSort({ key: sortKey, isDescending: isActive ? !sorting.isDescending : false })
      }
    >
      {SORT_LABELS[sortKey][locale]}
      {isActive && (
        <>
          <Arrow className="size-3.5" aria-hidden />
          <span className="sr-only">
            {texts[sorting.isDescending ? 'descending' : 'ascending'][locale]}
          </span>
        </>
      )}
    </button>
  );
};

const Secondary: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className,
}) => (
  <span className={cn('block text-sm text-(--theme-elevation-600)', className)}>{children}</span>
);

const OrDash: React.FC<{ value: string }> = ({ value }) =>
  value === '' ? <span className="text-(--theme-elevation-500)">–</span> : value;

const column = (
  accessor: string,
  heading: React.ReactNode,
  cells: React.ReactNode[],
): ReturnType<typeof toColumn> => ({ ...toColumn(accessor, '', cells), Heading: heading });

/** The people who are enrolled, one row each, to sort and to select. */
export const ParticipantsTable: React.FC<{
  participants: Participant[];
  selectedIds: string[];
  onSelect: (ids: string[]) => void;
  hidesHof: boolean;
  isDisabled: boolean;
  locale: Locale;
}> = ({ participants, selectedIds, onSelect, hidesHof, isDisabled, locale }) => {
  const [sorting, setSorting] = useState<Sorting>({ key: 'fullName', isDescending: false });
  const rows = sortParticipants(participants, sorting);
  const shownIds = rows.map(({ uuid }) => uuid);
  const areAllSelected = shownIds.every((id) => selectedIds.includes(id));

  // a search can hide people who are selected, and they stay selected
  const toggleAll = (): void => {
    const hiddenIds = selectedIds.filter((id) => !shownIds.includes(id));
    onSelect(areAllSelected ? hiddenIds : [...hiddenIds, ...shownIds]);
  };
  const toggle = (id: string): void =>
    onSelect(
      selectedIds.includes(id)
        ? selectedIds.filter((selected) => selected !== id)
        : [...selectedIds, id],
    );

  const heading = (sortKey: SortKey): React.ReactNode => (
    <SortHeading sortKey={sortKey} sorting={sorting} onSort={setSorting} locale={locale} />
  );

  return (
    // Payload's cells are at least 150px wide, which pushes the last one off a phone
    <div className="overflow-x-auto max-sm:[&_#heading-quartier]:hidden max-sm:[&_.cell-quartier]:hidden [&_.cell-select]:w-10 [&_.table]:mb-0 [&_table]:w-full [&_table]:min-w-0 [&_td]:min-w-0! [&_td]:align-middle! max-sm:[&_td]:px-2! [&_th]:min-w-0! max-sm:[&_th]:px-2!">
      <Table
        data={rows.map(({ uuid }) => ({ id: uuid }))}
        columns={[
          column(
            'select',
            <>
              <label htmlFor="participants-select-all" className="sr-only">
                {texts.selectAll[locale]}
              </label>
              <CheckboxInput
                id="participants-select-all"
                Label={<></>}
                checked={areAllSelected}
                partialChecked={shownIds.some((id) => selectedIds.includes(id))}
                readOnly={isDisabled}
                onToggle={toggleAll}
              />
            </>,
            rows.map(({ uuid }) => (
              <CheckboxInput
                key={uuid}
                id={`participant-${uuid}`}
                Label={<></>}
                checked={selectedIds.includes(uuid)}
                readOnly={isDisabled}
                onToggle={() => toggle(uuid)}
              />
            )),
          ),
          column(
            'person',
            heading('fullName'),
            rows.map(({ uuid, fullName, nickname }) => (
              // names the checkbox, and makes the name part of what a finger can hit
              <label key={uuid} htmlFor={`participant-${uuid}`} className="block cursor-pointer">
                {fullName}
                {nickname !== '' && <Secondary>{formatUserFullName('', nickname)}</Secondary>}
              </label>
            )),
          ),
          ...(hidesHof
            ? []
            : [
                column(
                  'hof',
                  heading('hof'),
                  rows.map(({ uuid, hof, quartier }) => (
                    <span key={uuid}>
                      <OrDash value={hof} />
                      <Secondary className="sm:hidden">{quartier}</Secondary>
                    </span>
                  )),
                ),
                column(
                  'quartier',
                  heading('quartier'),
                  rows.map(({ uuid, quartier }) => <OrDash key={uuid} value={quartier} />),
                ),
              ]),
        ]}
      />
    </div>
  );
};
