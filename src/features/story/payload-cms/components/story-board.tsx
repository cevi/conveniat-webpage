'use client';

import type {
  BoardBlock,
  BoardCard,
  BoardColumn,
} from '@/features/story/payload-cms/story-board-data';
import { PROLOGUE_COLUMN } from '@/features/story/payload-cms/story-board-data';
import { formatStoryDay, formatStoryMoment } from '@/features/story/utils/story-time';
import type { Locale, StaticTranslationString } from '@/types/types';
import { campClockOf, campInstantOf } from '@/utils/camp-clock';
import { cn } from '@/utils/tailwindcss-override';
import {
  Banner,
  Button,
  DatePicker,
  FieldLabel,
  Pill,
  Popup,
  PopupList,
  useDocumentDrawer,
} from '@payloadcms/ui';
import { CalendarDays, ChevronLeft, ChevronRight, Link2, Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import type React from 'react';
import { useEffect, useRef, useState } from 'react';

const labels = {
  prologue: { de: 'Vorgeschichte', en: 'Backstory', fr: 'Préhistoire' },
  blocks: { de: 'Rollenspiel-Blöcke', en: 'Rollenspiel blocks', fr: 'Blocs du jeu de rôle' },
  blocksSub: { de: 'aus dem Programm', en: 'from the programme', fr: 'du programme' },
  events: { de: 'Ereignisse', en: 'Events', fr: 'Événements' },
  eventsSub: { de: 'was passiert ist', en: 'what happened', fr: 'ce qui s’est passé' },
  figures: { de: 'Figuren', en: 'Figures', fr: 'Personnages' },
  figuresSub: { de: 'Neues über …', en: 'News about …', fr: 'Du nouveau sur …' },
  challenges: { de: 'Challenges', en: 'Challenges', fr: 'Défis' },
  challengesSub: { de: 'Stadtleben, Freizeit', en: 'Stadtleben, free time', fr: 'Temps libre' },
  draft: { de: 'Entwurf', en: 'draft', fr: 'brouillon' },
  changed: { de: 'geändert', en: 'changed', fr: 'modifié' },
  untitled: { de: 'Ohne Titel', en: 'Untitled', fr: 'Sans titre' },
  visible: { de: 'sichtbar', en: 'visible', fr: 'visible' },
  noStory: { de: 'keine Story', en: 'no story', fr: 'pas d’histoire' },
  link: { de: 'verknüpfen', en: 'link', fr: 'lier' },
  add: { de: 'Hinzufügen', en: 'Add', fr: 'Ajouter' },
  nothing: { de: 'nichts', en: 'nothing', fr: 'rien' },
  earlierDays: { de: 'Frühere Tage', en: 'Earlier days', fr: 'Jours précédents' },
  laterDays: { de: 'Spätere Tage', en: 'Later days', fr: 'Jours suivants' },
  addEvent: { de: 'Ereignis', en: 'Event', fr: 'Événement' },
  addFigure: { de: 'Neue Figur', en: 'New figure', fr: 'Nouveau personnage' },
  newsAbout: { de: 'Neues über …', en: 'News about …', fr: 'Du nouveau sur …' },
  addChallenge: { de: 'Challenge', en: 'Challenge', fr: 'Défi' },
  asOf: {
    de: 'So sehen es Leitende am',
    en: 'What Leitende see on',
    fr: 'Ce que voient les responsables le',
  },
  now: { de: 'Jetzt', en: 'Now', fr: 'Maintenant' },
  noCategory: {
    de: 'Keine Programmkategorie ist als «Gehört zur Story» markiert, darum fehlen die Rollenspiel-Blöcke.',
    en: 'No programme category is marked as part of the story, so the Rollenspiel blocks are missing.',
    fr: 'Aucune catégorie n’est marquée comme faisant partie de l’histoire.',
  },
  openCategories: { de: 'Kategorien öffnen', en: 'Open categories', fr: 'Ouvrir les catégories' },
  unlinked: {
    de: 'Rollenspiel-Blöcke ohne Story',
    en: 'Rollenspiel blocks without a story',
    fr: 'Blocs sans histoire',
  },
} satisfies Record<string, StaticTranslationString>;

const pad = (value: number): string => String(value).padStart(2, '0');

/**
 * The date picker shows a date in the browser's timezone, while the story team plans on the camp's
 * clock. So the picker gets the camp's wall clock as if it were the browser's: the same on the
 * server and in every timezone.
 */
const toPickerValue = (iso: string): string => {
  const { dayKey, minutes } = campClockOf(new Date(iso));
  return `${dayKey}T${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
};

/** The moment the picker's wall clock means on the camp's clock. */
const fromPickerValue = (value: Date): Date | undefined =>
  campInstantOf(
    `${String(value.getFullYear())}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`,
    value.getHours() * 60 + value.getMinutes(),
  );

/** A moment on a camp day, as a new entry's default. */
const atCampTime = (dayKey: string, minutes: number): string | undefined =>
  campInstantOf(dayKey, minutes)?.toISOString();

/** Whether a card is in the app yet, or from when, and whether the app lags behind it. */
const StatePills: React.FC<{ card: BoardCard; locale: Locale }> = ({ card, locale }) => {
  if (!card.isPublished) {
    return (
      <Pill size="small" pillStyle="warning" className="text-xs">
        {labels.draft[locale]}
      </Pill>
    );
  }
  return (
    <>
      <Pill size="small" pillStyle={card.isVisible ? 'light' : 'light-gray'} className="text-xs">
        {card.isVisible || card.visibleFrom === undefined
          ? labels.visible[locale]
          : formatStoryMoment(card.visibleFrom, locale)}
      </Pill>
      {card.hasUnpublishedChanges && (
        <Pill size="small" pillStyle="warning" className="text-xs">
          {labels.changed[locale]}
        </Pill>
      )}
    </>
  );
};

/** Refreshes the board after a document was saved or deleted in a drawer. */
const useRefreshBoard = (): (() => void) => {
  const router = useRouter();
  return () => router.refresh();
};

const Card: React.FC<{ card: BoardCard; locale: Locale }> = ({ card, locale }) => {
  const refresh = useRefreshBoard();
  const [DocumentDrawer, , { openDrawer }] = useDocumentDrawer({
    collectionSlug: card.collection,
    id: card.id,
  });
  return (
    <>
      <div
        className={cn(
          'relative rounded-(--style-radius-m) border border-solid border-(--theme-elevation-150) bg-(--theme-elevation-0) p-2.5 shadow-sm',
          'focus-within:border-(--theme-elevation-400) hover:border-(--theme-elevation-400)',
          { 'border-dashed shadow-none': !card.isVisible },
        )}
      >
        {/* the button covers the whole card, so the pill beside it needs no place inside it */}
        <button
          type="button"
          onClick={openDrawer}
          className="block w-full cursor-pointer border-0 bg-transparent p-0 text-left text-sm text-(--theme-text) after:absolute after:inset-0"
        >
          {card.figureName !== undefined && (
            <span className="block font-semibold">{card.figureName}</span>
          )}
          <span className={cn({ 'font-semibold': card.figureName === undefined })}>
            {card.title === '' && (card.figureName ?? '') === ''
              ? labels.untitled[locale]
              : card.title}
          </span>
        </button>
        {card.figureNames.length > 0 && (
          <p className="m-0 mt-1 text-xs text-(--theme-elevation-600)">
            {card.figureNames.join(', ')}
          </p>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-(--theme-elevation-600)">
          <StatePills card={card} locale={locale} />
          {card.linkedBlocks > 0 && (
            <span className="inline-flex items-center gap-1">
              <CalendarDays className="size-3" aria-hidden />
              {card.linkedBlocks}
            </span>
          )}
        </div>
      </div>
      <DocumentDrawer onSave={refresh} onDelete={refresh} />
    </>
  );
};

/** The drawer that creates a document for the board, and the way to open it. */
const useCreateDrawer = (
  collectionSlug: BoardCard['collection'],
  initialData: Record<string, unknown>,
): [drawer: React.ReactNode, open: () => void] => {
  const refresh = useRefreshBoard();
  const [DocumentDrawer, , { openDrawer }] = useDocumentDrawer({ collectionSlug });
  return [
    <DocumentDrawer
      key={collectionSlug}
      initialData={initialData}
      // stay on the board, not on to the document's own page
      redirectAfterCreate={false}
      // every keystroke is saved as a draft, so a save does not mean that somebody is done
      onSave={refresh}
    />,
    openDrawer,
  ];
};

/** Opens a drawer as soon as the component that holds it is shown. */
const useOpenWhenShown = (open: () => void): void => {
  useEffect(() => {
    open();
    // once per mount: the picker mounts a new opener for every pick
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
};

const FigureDrawerOpener: React.FC<{ id: string }> = ({ id }) => {
  const refresh = useRefreshBoard();
  const [DocumentDrawer, , { openDrawer }] = useDocumentDrawer({
    collectionSlug: 'story-figures',
    id,
  });
  useOpenWhenShown(openDrawer);
  return <DocumentDrawer onSave={refresh} onDelete={refresh} />;
};

/**
 * The «+» of a day: everything that can be added to it. «Neues über …» opens a figure that already
 * exists, to add what became known on this day under «Was wir wissen»: most news is about one,
 * which «Neue Figur» would not reach.
 */
const AddMenu: React.FC<{
  column: BoardColumn;
  dayLabel: string;
  figures: { id: string; name: string }[];
  locale: Locale;
}> = ({ column, dayLabel, figures, locale }) => {
  const isPrologue = column.key === PROLOGUE_COLUMN;
  const day = atCampTime(column.key, 12 * 60);
  const evening = atCampTime(column.key, 21 * 60 + 15);
  const [eventDrawer, openEvent] = useCreateDrawer(
    'story-events',
    isPrologue ? { isPrologue: true } : { day, visibleFrom: evening },
  );
  const [figureDrawer, openFigure] = useCreateDrawer('story-figures', { visibleFrom: evening });
  const [challengeDrawer, openChallenge] = useCreateDrawer('story-challenges', {
    day,
    visibleFrom: atCampTime(column.key, 7 * 60),
  });
  const [pick, setPick] = useState<{ id: string; count: number }>();

  return (
    <>
      <Popup
        horizontalAlign="right"
        // tall enough for every figure of the story, where Payload's menus stop at ten lines
        portalClassName="[&>div:first-child]:max-h-96"
        showScrollbar
        size="large"
        button={
          <>
            <Plus className="size-4" aria-hidden />
            <span className="sr-only">{`${dayLabel}: ${labels.add[locale]}`}</span>
          </>
        }
        buttonClassName="flex size-7 cursor-pointer items-center justify-center rounded-full border border-solid border-(--theme-elevation-400) bg-(--theme-elevation-0) p-0 text-(--theme-text) hover:border-(--theme-elevation-800)"
        noBackground
      >
        <PopupList.ButtonGroup>
          <PopupList.Button onClick={openEvent}>{labels.addEvent[locale]}</PopupList.Button>
          {!isPrologue && (
            <>
              <PopupList.Button onClick={openChallenge}>
                {labels.addChallenge[locale]}
              </PopupList.Button>
              <PopupList.Button onClick={openFigure}>{labels.addFigure[locale]}</PopupList.Button>
              {figures.length > 0 && (
                <>
                  <PopupList.Divider />
                  <PopupList.GroupLabel label={labels.newsAbout[locale]} />
                  {figures.map((figure) => (
                    <PopupList.Button
                      key={figure.id}
                      onClick={() => setPick({ id: figure.id, count: (pick?.count ?? 0) + 1 })}
                    >
                      {figure.name}
                    </PopupList.Button>
                  ))}
                </>
              )}
            </>
          )}
        </PopupList.ButtonGroup>
      </Popup>
      {eventDrawer}
      {!isPrologue && figureDrawer}
      {!isPrologue && challengeDrawer}
      {pick !== undefined && (
        <FigureDrawerOpener key={`${pick.id}-${String(pick.count)}`} id={pick.id} />
      )}
    </>
  );
};

const Block: React.FC<{ block: BoardBlock; locale: Locale }> = ({ block, locale }) => {
  const refresh = useRefreshBoard();
  const [DocumentDrawer, , { openDrawer }] = useDocumentDrawer({
    collectionSlug: 'story-events',
  });
  const isLinked = block.storyTitles.length > 0;
  return (
    <div className="rounded-(--style-radius-m) bg-(--theme-elevation-100) p-2.5 text-sm">
      <div className="text-xs text-(--theme-elevation-600) tabular-nums">{block.time}</div>
      <div className="font-semibold">{block.title}</div>
      {isLinked ? (
        <div className="mt-1 flex items-start gap-1 text-xs text-(--theme-elevation-600)">
          <Link2 className="mt-0.5 size-3 shrink-0" aria-hidden />
          <span>{block.storyTitles.join(', ')}</span>
        </div>
      ) : (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
          <Pill pillStyle="error" size="small" className="text-xs">
            {labels.noStory[locale]}
          </Pill>
          <Button
            buttonStyle="icon-label"
            icon={<Link2 className="size-4" aria-hidden />}
            iconPosition="left"
            margin={false}
            size="small"
            aria-label={`${block.title}: ${labels.link[locale]}`}
            onClick={openDrawer}
          >
            {labels.link[locale]}
          </Button>
        </div>
      )}
      <DocumentDrawer
        initialData={{
          day: block.newEvent.day,
          scheduleEntries: [block.id],
          ...(block.newEvent.visibleFrom === undefined
            ? {}
            : { visibleFrom: block.newEvent.visibleFrom }),
        }}
        redirectAfterCreate={false}
        onSave={refresh}
      />
    </div>
  );
};

const LaneTitle: React.FC<{ title: string; sub: string }> = ({ title, sub }) => (
  <div className="sticky left-0 z-10 border-0 border-t border-r border-solid border-(--theme-elevation-150) bg-(--theme-elevation-0) py-4 pr-2 pl-3 text-sm font-semibold @min-[500px]:pl-5">
    {title}
    <div className="text-xs font-normal text-(--theme-elevation-600)">{sub}</div>
  </div>
);

/** Moves the board to another moment, or back to now. */
const AsOfPicker: React.FC<{ asOf: string; locale: Locale }> = ({ asOf, locale }) => {
  const router = useRouter();
  const [value, setValue] = useState<Date | string>(toPickerValue(asOf));
  // the picker closes in the same tick as it reports the last choice
  const picked = useRef<Date>(undefined);
  const go = (next?: Date): void => {
    router.push(next === undefined ? '?' : `?asOf=${encodeURIComponent(next.toISOString())}`);
  };
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <div className="max-sm:w-full">
        <FieldLabel htmlFor="story-board-as-of" label={labels.asOf[locale]} unstyled />
      </div>
      <div className="w-60">
        <DatePicker
          displayFormat="dd.MM.yyyy HH:mm"
          pickerAppearance="dayAndTime"
          timeFormat="HH:mm"
          timeIntervals={15}
          value={value}
          onChange={(next: Date | null) => {
            // the picker's cross clears the date, which is what «Jetzt» does
            if (next === null) {
              go();
              return;
            }
            picked.current = next;
            setValue(next);
          }}
          overrides={{
            id: 'story-board-as-of',
            onCalendarClose: () => {
              if (picked.current !== undefined) go(fromPickerValue(picked.current));
            },
          }}
        />
      </div>
      <Button buttonStyle="pill" size="small" margin={false} onClick={() => go()}>
        {labels.now[locale]}
      </Button>
    </div>
  );
};

/** As many whole days as fit beside the lane titles, so that no day is cut off at the edge. */
const DAYS_IN_VIEW =
  '[--days:1] [--lane:7rem] @min-[500px]:[--days:2] @min-[500px]:[--lane:9rem] @min-[700px]:[--days:3] @min-[900px]:[--days:4] @min-[1080px]:[--days:5] @min-[1280px]:[--days:6] @min-[1480px]:[--days:7]';

/** The Story-Board's grid: lanes down, camp days across. */
export const StoryBoard: React.FC<{
  columns: BoardColumn[];
  /** every figure, for «Neues über …» */
  figures: { id: string; name: string }[];
  locale: Locale;
  asOf: string;
  hasStoryCategory: boolean;
  categoriesHref: string;
}> = ({ columns, figures, locale, asOf, hasStoryCategory, categoriesHref }) => {
  const todayKey = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich' }).format(
    new Date(asOf),
  );
  const unlinked = columns.reduce(
    (sum, column) => sum + column.blocks.filter((block) => block.storyTitles.length === 0).length,
    0,
  );
  const scroller = useRef<HTMLDivElement>(null);
  const scrollByDay = (direction: 1 | -1): void => {
    const day = scroller.current?.querySelector('[data-day]');
    scroller.current?.scrollBy({
      left: direction * (day?.clientWidth ?? 0),
      behavior: 'smooth',
    });
  };

  const lane = (render: (column: BoardColumn) => React.ReactNode[]): React.ReactNode =>
    columns.map((column, index) => {
      const cards = render(column);
      return (
        <div
          key={column.key}
          className={cn(
            'flex flex-col gap-2 border-0 border-t border-r border-solid border-(--theme-elevation-150) p-2',
            {
              'bg-(--theme-elevation-50)': column.key === todayKey,
              // the panel's own border closes the last day
              'border-r-0': index === columns.length - 1,
            },
          )}
        >
          {cards.length === 0 ? (
            <span
              className="px-2.5 py-2 text-(--theme-elevation-400)"
              aria-label={labels.nothing[locale]}
            >
              –
            </span>
          ) : (
            cards
          )}
        </div>
      );
    });

  return (
    <>
      {!hasStoryCategory && (
        <Banner type="info">
          {labels.noCategory[locale]} <a href={categoriesHref}>{labels.openCategories[locale]}</a>
        </Banner>
      )}
      <section className="mt-2 rounded-(--style-radius-m) border border-solid border-(--theme-elevation-150) bg-(--theme-elevation-0) shadow-sm">
        <div className="relative z-20 flex flex-wrap items-center justify-between gap-3 rounded-t-(--style-radius-m) bg-(--theme-elevation-50) px-3 py-3 sm:px-5">
          {/* keyed by the moment, so «Jetzt» and the back button also reset the date it shows */}
          <AsOfPicker key={asOf} asOf={asOf} locale={locale} />
          <div className="ml-auto flex items-center gap-3">
            {unlinked > 0 && (
              <Pill pillStyle="error" size="small">
                {unlinked} {labels.unlinked[locale]}
              </Pill>
            )}
            <div className="flex">
              {([-1, 1] as const).map((direction) => (
                <button
                  key={direction}
                  type="button"
                  aria-label={
                    direction === 1 ? labels.laterDays[locale] : labels.earlierDays[locale]
                  }
                  onClick={() => scrollByDay(direction)}
                  className="flex size-8 cursor-pointer items-center justify-center rounded-(--style-radius-s) border-0 bg-transparent p-0 text-(--theme-text) hover:bg-(--theme-elevation-150)"
                >
                  {direction === 1 ? (
                    <ChevronRight className="size-5" aria-hidden />
                  ) : (
                    <ChevronLeft className="size-5" aria-hidden />
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div ref={scroller} className="@container overflow-x-auto rounded-b-(--style-radius-m)">
          <div
            className={cn('grid w-max', DAYS_IN_VIEW)}
            style={{
              gridTemplateColumns: `var(--lane) repeat(${String(columns.length)}, calc((100cqw - var(--lane)) / min(var(--days), ${String(columns.length)})))`,
            }}
          >
            <div className="sticky left-0 z-10 border-0 border-t border-r border-solid border-(--theme-elevation-150) bg-(--theme-elevation-50)" />
            {columns.map((column, index) => {
              const dayLabel =
                column.key === PROLOGUE_COLUMN
                  ? labels.prologue[locale]
                  : formatStoryDay(column.key, locale);
              return (
                <div
                  key={column.key}
                  data-day
                  aria-current={column.key === todayKey ? 'date' : undefined}
                  className={cn(
                    'flex items-center justify-between gap-2 border-0 border-t border-r border-solid border-(--theme-elevation-150) bg-(--theme-elevation-50) py-2 pr-2 pl-3 text-sm font-semibold',
                    {
                      'bg-(--theme-elevation-150)': column.key === todayKey,
                      'border-r-0': index === columns.length - 1,
                    },
                  )}
                >
                  {dayLabel}
                  <AddMenu column={column} dayLabel={dayLabel} figures={figures} locale={locale} />
                </div>
              );
            })}

            <LaneTitle title={labels.blocks[locale]} sub={labels.blocksSub[locale]} />
            {lane((column) =>
              column.blocks.map((block) => <Block key={block.id} block={block} locale={locale} />),
            )}

            <LaneTitle title={labels.events[locale]} sub={labels.eventsSub[locale]} />
            {lane((column) =>
              column.events.map((card) => <Card key={card.id} card={card} locale={locale} />),
            )}

            <LaneTitle title={labels.figures[locale]} sub={labels.figuresSub[locale]} />
            {lane((column) =>
              column.figureNews.map((card, index) => (
                <Card key={`${card.id}-${String(index)}`} card={card} locale={locale} />
              )),
            )}

            <LaneTitle title={labels.challenges[locale]} sub={labels.challengesSub[locale]} />
            {lane((column) =>
              column.challenges.map((card) => <Card key={card.id} card={card} locale={locale} />),
            )}
          </div>
        </div>
      </section>
    </>
  );
};
