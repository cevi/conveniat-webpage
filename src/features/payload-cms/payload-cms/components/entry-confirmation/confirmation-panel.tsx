'use client';

import { formatDay } from '@/features/payload-cms/payload-cms/components/entry-confirmation/entry-confirmation';
import {
  changeConfirmation,
  useConfirmationOverview,
} from '@/features/payload-cms/payload-cms/components/entry-confirmation/use-entry-confirmation';
import { ConfirmationModal } from '@/features/payload-cms/payload-cms/components/shared/confirmation-modal';
import { fetchJson } from '@/features/payload-cms/payload-cms/components/shared/fetch-json';
import { InfoHint } from '@/features/payload-cms/payload-cms/components/shared/info-hint';
import { resolveAdminLocale } from '@/features/payload-cms/payload-cms/components/shared/resolve-admin-locale';
import type { ConfirmationOverviewDay } from '@/features/payload-cms/payload-cms/endpoints/entry-confirmation';
import type { CampScheduleEntry } from '@/features/payload-cms/payload-types';
import { programmeLabels } from '@/features/schedule/constants/schedule-labels';
import { resolveLocation } from '@/features/schedule/utils/location-utils';
import { quartiereOf } from '@/features/schedule/utils/programme-utils';
import { dayKeyOf } from '@/features/schedule/utils/time-utils';
import type { Locale, StaticTranslationString } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import {
  Button,
  toast,
  useAuth,
  useConfig,
  useListDrawerContext,
  useListQuery,
  useSelection,
  useTranslation,
} from '@payloadcms/ui';
import { Check } from 'lucide-react';
import { useRouter } from 'next/navigation';
import type { Where } from 'payload';
import { mergeListSearchAndWhere } from 'payload/shared';
import * as qs from 'qs-esm';
import type React from 'react';
import { useState } from 'react';

const COLLECTION = 'camp-schedule-entry';

const texts = {
  title: { de: 'Noch provisorisch', en: 'Still provisional', fr: 'Encore provisoire' },
  of: {
    de: '{{count}} von {{total}}',
    en: '{{count}} of {{total}}',
    fr: '{{count}} sur {{total}}',
  },
  explanation: {
    de: 'Neue und importierte Blöcke sind provisorisch. Ändert jemand Datum, Zeit, Ort oder Quartiere eines bestätigten Blocks, ist er es wieder. Abgesagte Blöcke zählen nicht mit.',
    en: 'New and imported blocks are provisional. A confirmed block becomes provisional again when somebody changes its date, time, place or Quartiere. Cancelled blocks do not count.',
    fr: "Les blocs nouveaux et importés sont provisoires. Un bloc confirmé le redevient quand quelqu'un modifie sa date, son heure, son lieu ou ses Quartiere. Les blocs annulés ne comptent pas.",
  },
  done: { de: 'fertig', en: 'done', fr: 'terminé' },
  confirmNone: {
    de: 'Ausgewählte bestätigen',
    en: 'Confirm selected',
    fr: 'Confirmer la sélection',
  },
  grouped: {
    de: 'Zum Bestätigen die Gruppierung aufheben.',
    en: 'Remove the grouping to confirm blocks.',
    fr: 'Pour confirmer, enlève le regroupement.',
  },
  confirmSelected: {
    de: '{{count}} ausgewählte bestätigen',
    en: 'Confirm {{count}} selected',
    fr: 'Confirmer les {{count}} sélectionnés',
  },
  nothingToConfirm: {
    de: 'Die ausgewählten Blöcke sind schon bestätigt.',
    en: 'The selected blocks are already confirmed.',
    fr: 'Les blocs sélectionnés sont déjà confirmés.',
  },
  question: {
    de: 'Provisorische Blöcke bestätigen: {{count}}',
    en: 'Confirm provisional blocks: {{count}}',
    fr: 'Confirmer les blocs provisoires : {{count}}',
  },
  message: {
    de: 'Datum, Zeit, Ort und Quartiere dieser Blöcke stimmen.',
    en: 'The date, time, place and Quartiere of these blocks are right.',
    fr: "La date, l'heure, le lieu et les Quartiere de ces blocs sont justes.",
  },
  confirm: { de: 'Bestätigen', en: 'Confirm', fr: 'Confirmer' },
  confirming: { de: 'Wird bestätigt …', en: 'Confirming …', fr: 'Confirmation …' },
  confirmed: {
    de: 'Bestätigte Blöcke: {{count}}',
    en: 'Blocks confirmed: {{count}}',
    fr: 'Blocs confirmés : {{count}}',
  },
  someFailed: {
    de: 'Nicht bestätigt: {{count}}. Öffne diese Blöcke und speichere sie, dann siehst du, was fehlt.',
    en: 'Not confirmed: {{count}}. Open these blocks and save them to see what is missing.',
    fr: 'Non confirmés : {{count}}. Ouvre ces blocs et enregistre-les pour voir ce qui manque.',
  },
  failed: {
    de: 'Das hat nicht geklappt. Versuche es nochmals.',
    en: 'That did not work. Try again.',
    fr: "Cela n'a pas fonctionné. Réessaie.",
  },
} as const satisfies Record<string, StaticTranslationString>;

const counted = (text: string, count: number): string => text.replace('{{count}}', String(count));

/** The list's filter for the provisional blocks of one day. */
const provisionalOn = (day: string): Where => ({
  or: [
    {
      and: [
        // a block saved without a status is provisional as well
        { confirmationStatus: { not_equals: 'confirmed' } },
        { 'timeslot.date': { greater_than_equal: `${day}T00:00:00.000Z` } },
        { 'timeslot.date': { less_than_equal: `${day}T23:59:59.999Z` } },
      ],
    },
  ],
});

/** The day the list is narrowed to, when a tile of the panel did that. */
const chosenDayOf = (
  where: Where | undefined,
  days: ConfirmationOverviewDay[],
): string | undefined => {
  const current = JSON.stringify(where);
  return days.find(({ date }) => JSON.stringify(provisionalOn(date)) === current)?.date;
};

const DayTile: React.FC<{
  day: ConfirmationOverviewDay;
  isChosen: boolean;
  onChoose: () => void;
  locale: Locale;
}> = ({ day: { date, total, provisional }, isChosen, onChoose, locale }) => (
  <button
    type="button"
    aria-pressed={isChosen}
    onClick={onChoose}
    className={cn(
      'cursor-pointer rounded-(--style-radius-s) border border-solid border-(--theme-elevation-150) bg-transparent px-2 py-2 text-left hover:border-(--theme-elevation-500)',
      isChosen &&
        'border-(--theme-elevation-800) bg-(--theme-elevation-50) hover:border-(--theme-elevation-800)',
    )}
  >
    <span className="block text-sm whitespace-nowrap text-(--theme-elevation-600)">
      {formatDay(date, locale)}
    </span>
    {provisional === 0 ? (
      <span className="flex items-center gap-1 text-sm text-green-700 dark:text-green-300">
        <Check className="size-4" aria-hidden="true" /> {texts.done[locale]}
      </span>
    ) : (
      <span className="block text-sm font-semibold whitespace-nowrap text-(--theme-elevation-800) tabular-nums">
        {counted(texts.of[locale], provisional).replace('{{total}}', String(total))}
      </span>
    )}
  </button>
);

/** One block of the question, with everything a confirmation covers. */
const BlockRow: React.FC<{ block: CampScheduleEntry; locale: Locale }> = ({ block, locale }) => {
  const quartiere = quartiereOf(block).flatMap(({ name }) => name ?? []);
  const where = [
    resolveLocation(block.location)?.title ?? '–',
    quartiere.length > 0 ? quartiere.join(', ') : programmeLabels.wholeCamp[locale],
  ];
  return (
    <li className="flex items-baseline justify-between gap-3 border-0 border-b border-solid border-(--theme-elevation-100) px-3 py-2 text-sm last:border-b-0">
      <span className="min-w-0">
        <span className="block font-semibold">{block.title}</span>
        <span className="block text-(--theme-elevation-600)">{where.join(' · ')}</span>
      </span>
      <span className="shrink-0 text-right whitespace-nowrap tabular-nums">
        <span className="block">{block.timeslot.time.replace(' - ', '–')}</span>
        <span className="block text-(--theme-elevation-600)">
          {formatDay(dayKeyOf(block.timeslot.date), locale)}
        </span>
      </span>
    </li>
  );
};

/**
 * Above the list of the blocks: how many are provisional, day by day, and the button that
 * confirms the selected ones after showing which they are.
 */
export const ConfirmationPanel: React.FC = () => {
  const { i18n } = useTranslation();
  const locale = resolveAdminLocale(i18n.language);
  const { permissions } = useAuth();
  const { getEntityConfig } = useConfig();
  const { isInDrawer } = useListDrawerContext();
  const { query, data, isGroupingBy, refineListData } = useListQuery();
  const { count, selectedIDs, toggleAll } = useSelection();
  const router = useRouter();
  const isShown = !isInDrawer && permissions?.collections?.[COLLECTION]?.update === true;
  const { days = [], refresh } = useConfirmationOverview(isShown);
  const [asked, setAsked] = useState<CampScheduleEntry[]>();
  const [isBusy, setIsBusy] = useState(false);
  if (!isShown || days.length === 0) return <></>;

  const total = days.reduce((sum, day) => sum + day.total, 0);
  const provisional = days.reduce((sum, day) => sum + day.provisional, 0);
  const chosenDay = chosenDayOf(query.where, days);

  const narrowTo = (where: Where): void => void refineListData({ where, groupBy: '' });

  const ask = async (): Promise<void> => {
    // "select all" counts the blocks of every page, and holds the ids of this one only
    const selected: Where =
      count > selectedIDs.length
        ? mergeListSearchAndWhere({
            collectionConfig: getEntityConfig({ collectionSlug: COLLECTION }),
            search: query.search ?? '',
            where: query.where ?? {},
          })
        : { id: { in: selectedIDs } };
    const parameters = qs.stringify({
      depth: 1,
      locale,
      pagination: false,
      sort: ['timeslot.date', 'timeslot.time'],
      where: { and: [selected, { confirmationStatus: { not_equals: 'confirmed' } }] },
    });
    setIsBusy(true);
    try {
      const { docs } = await fetchJson<{ docs: CampScheduleEntry[] }>(
        `/api/${COLLECTION}?${parameters}`,
        'GET',
      );
      if (docs.length === 0) toast.info(texts.nothingToConfirm[locale]);
      else setAsked(docs);
    } catch {
      toast.error(texts.failed[locale]);
    } finally {
      setIsBusy(false);
    }
  };

  const confirm = async (blocks: CampScheduleEntry[]): Promise<void> => {
    setIsBusy(true);
    try {
      const { entries, failed } = await changeConfirmation({
        ids: blocks.map(({ id }) => id),
        confirmed: true,
      });
      if (entries.length > 0) toast.success(counted(texts.confirmed[locale], entries.length));
      if (failed > 0) toast.error(counted(texts.someFailed[locale], failed));
      setAsked(undefined);
      refresh();
      toggleAll();
      // a day without provisional blocks left would show an empty list
      if (chosenDay !== undefined && entries.length === data?.totalDocs) narrowTo({});
      else router.refresh();
    } catch {
      toast.error(texts.failed[locale]);
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <section className="my-6 overflow-hidden rounded-(--style-radius-m) border border-solid border-(--theme-elevation-150) bg-(--theme-elevation-0) shadow-sm">
      <div className="flex min-h-13 flex-wrap items-center justify-between gap-3 border-0 border-b border-solid border-(--theme-elevation-150) bg-(--theme-elevation-50) px-5 py-2">
        <h2 className="m-0 flex items-center gap-2 text-base font-semibold">
          {texts.title[locale]}:{' '}
          {counted(texts.of[locale], provisional).replace('{{total}}', String(total))}
          <InfoHint locale={locale}>{texts.explanation[locale]}</InfoHint>
        </h2>
        {/* a grouped list keeps the selection of each group to itself */}
        {isGroupingBy ? (
          <span className="text-sm text-(--theme-elevation-600)">{texts.grouped[locale]}</span>
        ) : (
          <Button
            size="small"
            margin={false}
            buttonStyle="primary"
            disabled={isBusy || count === 0}
            onClick={() => void ask()}
          >
            {count === 0
              ? texts.confirmNone[locale]
              : counted(texts.confirmSelected[locale], count)}
          </Button>
        )}
      </div>
      <div className="grid grid-cols-3 gap-2 px-5 py-4 sm:grid-cols-6 xl:grid-cols-11">
        {days.map((day) => (
          <DayTile
            key={day.date}
            day={day}
            isChosen={day.date === chosenDay}
            onChoose={() => narrowTo(day.date === chosenDay ? {} : provisionalOn(day.date))}
            locale={locale}
          />
        ))}
      </div>
      {asked !== undefined && (
        <ConfirmationModal
          isOpen
          locale={locale}
          onClose={() => setAsked(undefined)}
          onConfirm={() => confirm(asked)}
          isSubmitting={isBusy}
          submittingText={texts.confirming[locale]}
          title={counted(texts.question[locale], asked.length)}
          message={texts.message[locale]}
          confirmLabel={texts.confirm[locale]}
        >
          <ul className="m-0 max-h-80 list-none overflow-y-auto rounded-(--style-radius-s) border border-solid border-(--theme-elevation-150) p-0">
            {asked.map((block) => (
              <BlockRow key={block.id} block={block} locale={locale} />
            ))}
          </ul>
        </ConfirmationModal>
      )}
    </section>
  );
};
