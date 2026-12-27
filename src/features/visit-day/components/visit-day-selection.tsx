'use client';
import { Button } from '@/components/ui/buttons/button';
import { Select } from '@/features/payload-cms/components/form/select';
import { Text } from '@/features/payload-cms/components/form/text';
import type { VisitDaySelectionBlock } from '@/features/payload-cms/components/form/types';
import type { VisitDayChoice } from '@/features/visit-day/components/visit-day-choice-list';
import { VisitDayChoiceList } from '@/features/visit-day/components/visit-day-choice-list';
import { formatVisitDay } from '@/features/visit-day/format-visit-day';
import {
  childrenOf,
  EXTERNAL_VISIT,
  MAX_CHILDREN,
  MEALS,
  personAnswerName,
  TRAVEL_PASSES_WITHOUT_RAIL_TICKET,
  UNDER_SIX,
  VISITING_CHILD,
  WITH_LUNCH,
  WITH_RAIL_TICKET,
  WITHOUT_LUNCH,
} from '@/features/visit-day/visit-day-choices';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import { useTRPC } from '@/trpc/client';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { Plus, X } from 'lucide-react';
import type React from 'react';
import type {
  Control,
  FieldError,
  FieldErrorsImpl,
  FieldValues,
  Merge,
  UseFormRegister,
} from 'react-hook-form';
import { useController, useFormContext, useWatch } from 'react-hook-form';

import { useQuery } from '@tanstack/react-query';

/** The answer of a person without the SBB day pass who has not yet said why; never sent. */
const WITHOUT_RAIL_TICKET = 'ohne';

/** The free places are read again this often while the form is open. */
const PLACES_REFRESH_MS = 60_000;

// relatives know the Abteilung of the child they visit, not its Hof: a Hof is named after its
// Abteilungen, so the list of Höfe reads as a list of Abteilungen
const placeholderText: StaticTranslationString = {
  de: 'Abteilung auswählen',
  en: 'Select a local group',
  fr: 'Choisir un groupe local',
};

const loadingText: StaticTranslationString = {
  de: 'Abteilungen werden geladen …',
  en: 'Loading local groups …',
  fr: 'Chargement des groupes locaux …',
};

const loadErrorText: StaticTranslationString = {
  de: 'Die Abteilungen konnten nicht geladen werden. Prüfe deine Verbindung.',
  en: 'The local groups could not be loaded. Check your connection.',
  fr: 'Les groupes locaux n’ont pas pu être chargés. Vérifie ta connexion.',
};

const noHofOptionText: StaticTranslationString = {
  de: 'Kein Bezug zu einer Abteilung',
  en: 'No connection to a local group',
  fr: 'Aucun lien avec un groupe local',
};

const visitorTypeLegend: StaticTranslationString = {
  de: 'Wen besucht ihr?',
  en: 'Who are you visiting?',
  fr: 'Qui venez-vous voir ?',
};

const visitingChildText: StaticTranslationString = {
  de: 'Ein Kind oder eine Leitungsperson im Lager, z.B. unser Kind, Göttikind oder Enkelkind',
  en: 'A child or a leader at the camp, e.g. our child, godchild or grandchild',
  fr: 'Un enfant ou un·e responsable au camp, p. ex. notre enfant, filleul·e ou petit-enfant',
};

const externalVisitText: StaticTranslationString = {
  de: 'Niemand Bestimmtes, wir kommen ohne Bezug zu einer Abteilung',
  en: 'No one in particular, we come without a connection to a local group',
  fr: 'Personne en particulier, nous venons sans lien avec un groupe local',
};

const childNameLabel: StaticTranslationString = {
  de: 'Vor- und Nachname des Angehörigen',
  en: 'First and last name of your relative',
  fr: 'Prénom et nom de la personne de ta famille',
};

const childNamePlaceholder: StaticTranslationString = {
  de: 'z.B. Lea Muster',
  en: 'e.g. Lea Muster',
  fr: 'p. ex. Lea Muster',
};

const personsLegend: StaticTranslationString = {
  de: 'Anzahl Personen',
  en: 'Number of persons',
  fr: 'Nombre de personnes',
};

const personsText = (count: number, locale: Locale): string => {
  const texts: Record<Locale, string> = {
    de: count === 1 ? '1 Person' : `${count} Personen`,
    en: count === 1 ? '1 person' : `${count} persons`,
    fr: count === 1 ? '1 personne' : `${count} personnes`,
  };
  return texts[locale];
};

const childrenLegend: StaticTranslationString = {
  de: 'Kinder unter 6 Jahren',
  en: 'Children under 6',
  fr: 'Enfants de moins de 6 ans',
};

const addChildText: StaticTranslationString = {
  de: 'Kind unter 6 Jahren hinzufügen',
  en: 'Add a child under 6',
  fr: 'Ajouter un enfant de moins de 6 ans',
};

const personHeading = (personNumber: number, locale: Locale): string => {
  const texts: Record<Locale, string> = {
    de: `Person ${String(personNumber)}`,
    en: `Person ${String(personNumber)}`,
    fr: `Personne ${String(personNumber)}`,
  };
  return texts[locale];
};

const childHeading = (childNumber: number, locale: Locale): string => {
  const texts: Record<Locale, string> = {
    de: `Kind ${String(childNumber)} (unter 6 Jahren)`,
    en: `Child ${String(childNumber)} (under 6)`,
    fr: `Enfant ${String(childNumber)} (moins de 6 ans)`,
  };
  return texts[locale];
};

const removeChildText = (childNumber: number, locale: Locale): string => {
  const texts: Record<Locale, string> = {
    de: `Kind ${String(childNumber)} entfernen`,
    en: `Remove child ${String(childNumber)}`,
    fr: `Retirer l’enfant ${String(childNumber)}`,
  };
  return texts[locale];
};

const travelPassLegend: StaticTranslationString = {
  de: 'SBB-Tageskarte',
  en: 'SBB day pass',
  fr: 'Carte journalière CFF',
};

const withRailTicketText: StaticTranslationString = {
  de: 'Mit SBB-Tageskarte',
  en: 'With SBB day pass',
  fr: 'Avec carte journalière CFF',
};

const withoutRailTicketText: StaticTranslationString = {
  de: 'Ohne SBB-Tageskarte',
  en: 'Without SBB day pass',
  fr: 'Sans carte journalière CFF',
};

const travelPassReasonText: Record<
  (typeof TRAVEL_PASSES_WITHOUT_RAIL_TICKET)[number],
  StaticTranslationString
> = {
  goms_ohne_zug: {
    de: 'Übernachtung in der Region Goms (komme zu Fuss, mit dem Velo oder dem Postauto)',
    en: 'Staying overnight in the Goms region (coming on foot, by bike or by PostBus)',
    fr: 'Nuit dans la vallée de Conches (je viens à pied, à vélo ou en car postal)',
  },
  goms_mit_zug: {
    de: 'Übernachtung in der Region Goms (nehme den Zug mit eigenem Billett)',
    en: 'Staying overnight in the Goms region (taking the train with my own ticket)',
    fr: 'Nuit dans la vallée de Conches (je prends le train avec mon propre billet)',
  },
  ga: {
    de: 'GA (Generalabonnement) oder Junior-Karte',
    en: 'GA travelcard or Junior travelcard',
    fr: 'AG (abonnement général) ou carte Junior',
  },
  unter_6: {
    de: 'Unter 6 Jahre alt',
    en: 'Under 6 years old',
    fr: 'Moins de 6 ans',
  },
  andere: {
    de: 'Anderer Fall, nach Rücksprache mit uns',
    en: 'Another case, agreed with us beforehand',
    fr: 'Autre cas, après accord avec nous',
  },
};

const mealLegend: StaticTranslationString = {
  de: 'Essgewohnheiten',
  en: 'Eating habits',
  fr: 'Habitudes alimentaires',
};

const mealText: Record<(typeof MEALS)[number], StaticTranslationString> = {
  fleisch: { de: 'Fleisch', en: 'Meat', fr: 'Viande' },
  vegi: { de: 'Vegi', en: 'Vegetarian', fr: 'Végétarien' },
  laktosefrei_vegi: {
    de: 'Laktosefrei (Vegi)',
    en: 'Lactose-free (vegetarian)',
    fr: 'Sans lactose (végétarien)',
  },
};

const lunchLegend: StaticTranslationString = {
  de: 'Mittagessen im Lager',
  en: 'Lunch at the camp',
  fr: 'Repas de midi au camp',
};

const withLunchOptionText: StaticTranslationString = {
  de: 'Ja, wir essen im Lager zu Mittag',
  en: 'Yes, we have lunch at the camp',
  fr: 'Oui, nous mangeons à midi au camp',
};

const withoutLunchOptionText: StaticTranslationString = {
  de: 'Nein, wir verpflegen uns selbst',
  en: 'No, we bring our own lunch',
  fr: 'Non, nous apportons notre repas',
};

const chooseDayLegend: StaticTranslationString = {
  de: 'Besuchstag wählen',
  en: 'Choose the visiting day',
  fr: 'Choisir la journée des visites',
};

const yourDayText: StaticTranslationString = {
  de: 'Euer Besuchstag',
  en: 'Your visiting day',
  fr: 'Votre journée des visites',
};

const fullText: StaticTranslationString = {
  de: 'ausgebucht',
  en: 'fully booked',
  fr: 'complet',
};

const tooFewPlacesText: StaticTranslationString = {
  de: 'Für diese Wahl sind nicht mehr genug Plätze frei.',
  en: 'Not enough places are left for this choice.',
  fr: 'Il ne reste plus assez de places pour ce choix.',
};

const placesText = (free: number, locale: Locale): string => {
  if (free === 0) return fullText[locale];
  const texts: Record<Locale, string> = {
    de: free === 1 ? '1 Platz frei' : `${free} Plätze frei`,
    en: free === 1 ? '1 place left' : `${free} places left`,
    fr: free === 1 ? '1 place libre' : `${free} places libres`,
  };
  return texts[locale];
};

/** The free places of a day, or that it has too few, in the colour that says which. */
const PlacesText: React.FC<{ free: number; persons: number; locale: Locale }> = ({
  free,
  persons,
  locale,
}) => (
  <span className={free < persons ? 'text-danger-text font-semibold' : 'text-green-700'}>
    {placesText(free, locale)}
  </span>
);

/** One day's places as the form shows them. */
interface DayPlaces {
  date: string;
  free: number;
  freeWithoutLunch: number;
  /** left for visitors without a Hof: `null` without a Kontingent, -1 when the day takes none */
  freeExternal: number | null;
}

/** The places of a day left to visitors without a Hof, out of `free` of the kind they need. */
const externalLimit = (day: DayPlaces, free: number): number =>
  day.freeExternal === null ? free : Math.max(0, Math.min(free, day.freeExternal));

const isFieldName = (name: string | null | undefined): name is string =>
  typeof name === 'string' && name !== '';

/**
 * The children under 6 who come besides the persons, one row each, and the button that adds
 * one. It disappears at the most a registration takes, without naming the number.
 */
const ChildList: React.FC<{
  control: Control;
  name: string;
  count: number;
  /** false once the day has no place left for one more */
  canAdd: boolean;
  onAdd: () => void;
  /** called with the child's place among the children, from 0 */
  onRemove: (index: number) => void;
}> = ({ control, name, count, canAdd, onAdd, onRemove }) => {
  const locale = useCurrentLocale(i18nConfig) as Locale;
  // registered, so the number is sent as an answer even while nobody adds a child
  useController({ control, name, defaultValue: '0' });
  return (
    <div className="mb-4">
      {count > 0 && (
        <>
          <p className="font-body mb-1 text-sm font-medium text-gray-500">
            {childrenLegend[locale]}
          </p>
          <ul className="border-line divide-line mb-2 divide-y overflow-hidden rounded-[14px] border bg-white">
            {Array.from({ length: count }, (_, index) => (
              <li
                key={index}
                className="text-heading flex min-h-11 items-center justify-between gap-2 py-1 pr-1 pl-4 text-[15px] font-medium"
              >
                {childHeading(index + 1, locale)}
                <Button
                  type="button"
                  variant="plain"
                  size="touchIcon"
                  aria-label={removeChildText(index + 1, locale)}
                  onClick={() => onRemove(index)}
                >
                  <X aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
      {count < MAX_CHILDREN && (
        <Button
          type="button"
          variant="outlined"
          size="touch"
          className="w-full"
          disabled={!canAdd}
          onClick={onAdd}
        >
          <Plus aria-hidden />
          {addChildText[locale]}
        </Button>
      )}
    </div>
  );
};

/**
 * The whole Besuchstag choice, in the order in which each answer limits the next. Relatives
 * first say whom they visit: those visiting a child pick its Hof, whose Quartier sets the day,
 * and may name the child; visitors without a Hof pick the day. Then come the number of persons
 * and lunch, where each kind has places of its own. A choice without enough free places for the
 * persons is disabled; the server checks the places again on sending. Each question shows only
 * where the form names an answer for it, so an older form keeps its own fields.
 *
 * Visitors without a Hof also need a place in the day's Kontingent for them. A day without one
 * left is disabled for them, a day that takes none is not offered, and when no day takes any the
 * form no longer asks whom they visit: everybody visits a child.
 */
export const VisitDaySelection: React.FC<
  VisitDaySelectionBlock & {
    control: Control;
    registerAction: UseFormRegister<string & FieldValues>;
    error?: FieldError | Merge<FieldError, FieldErrorsImpl<FieldValues>>;
  }
> = ({
  name,
  label,
  required,
  dayField,
  lunchField,
  personCountField,
  visitorTypeField,
  childNameField,
  maxPersons,
  childCountField,
  mealField,
  travelPassField,
  control,
  registerAction,
  error,
}) => {
  const trpc = useTRPC();
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const { setValue, getValues, formState } = useFormContext();
  const hoefe = useQuery(
    trpc.visitDay.getVisitDayHofList.queryOptions(undefined, { refetchOnMount: true }),
  );
  const days = useQuery(
    trpc.visitDay.getVisitDayList.queryOptions(undefined, {
      refetchOnMount: true,
      refetchInterval: PLACES_REFRESH_MS,
    }),
  );
  const formAsksVisitorType = isFieldName(visitorTypeField);
  const asksLunch = isFieldName(lunchField);
  // everybody has lunch where the form does not ask
  const asksMeals = isFieldName(mealField);
  const asksPersons = typeof maxPersons === 'number' && maxPersons >= 1;
  // children are added besides the persons the field counts itself
  const offersChildren = asksPersons && isFieldName(childCountField);
  const [selectedHofId, lunch, pickedDay, persons, visitorType, childAnswer] = useWatch({
    control,
    name: [
      name,
      asksLunch ? lunchField : name,
      dayField,
      personCountField,
      formAsksVisitorType ? visitorTypeField : name,
      offersChildren ? childCountField : name,
    ],
  }) as [unknown, unknown, unknown, unknown, unknown, unknown];

  // a client restoring a cache from before the places without lunch or the Kontingent for
  // visitors without a Hof has none of the former and no limit of the latter
  const dayPlaces: DayPlaces[] = (days.data ?? []).map((day) => ({
    date: day.date,
    free: day.free,
    freeWithoutLunch: (day.freeWithoutLunch as number | undefined) ?? 0,
    freeExternal: (day.freeExternal as number | null | undefined) ?? null,
  }));
  const externalDays = dayPlaces.filter((day) => day.freeExternal !== -1);
  // until the days are known, the form asks as it always did
  const takesExternals = days.data === undefined || externalDays.length > 0;
  const asksVisitorType = formAsksVisitorType && takesExternals;

  const isExternal =
    takesExternals &&
    (asksVisitorType ? visitorType === EXTERNAL_VISIT : selectedHofId === EXTERNAL_VISIT);
  const showsHof = asksVisitorType ? visitorType === VISITING_CHILD : true;
  const ownDay = isExternal
    ? pickedDay
    : (hoefe.data ?? []).find((hof) => hof.id === selectedHofId)?.date;
  // without signal the query waits paused instead of failing
  const unavailable = hoefe.data === undefined && (hoefe.isError || hoefe.fetchStatus === 'paused');
  const visitDay = dayPlaces.find((day) => day.date === ownDay);
  const chosenPersons = Number(persons);
  const children = offersChildren ? childrenOf(childAnswer) : 0;
  const adults = Number.isInteger(chosenPersons) && chosenPersons >= 1 ? chosenPersons : 0;
  // until the persons are chosen, a choice needs a place for one; every child takes one too
  const personCount = Math.max(adults, 1) + children;

  // all persons of a registration take places of one kind, and those without a Hof one of
  // their Kontingent besides
  const forVisitor = (day: DayPlaces, free: number): number =>
    isExternal ? externalLimit(day, free) : free;
  const freeOfBestKindOf = (day: DayPlaces): number =>
    asksLunch ? Math.max(day.free, day.freeWithoutLunch) : day.free;
  const freeOfKind = (day: DayPlaces, withLunch: boolean): number =>
    forVisitor(day, withLunch ? day.free : day.freeWithoutLunch);
  const freeOfBestKind = (day: DayPlaces): number => forVisitor(day, freeOfBestKindOf(day));
  const freeOfChosenKind = (day: DayPlaces): number => {
    if (!asksLunch || lunch === WITH_LUNCH) return freeOfKind(day, true);
    if (lunch === WITHOUT_LUNCH) return freeOfKind(day, false);
    return freeOfBestKind(day);
  };
  // greyed out once no day has a place left for them, like a full day
  const externalFull =
    days.data !== undefined &&
    externalDays.every((day) => externalLimit(day, freeOfBestKindOf(day)) < personCount);

  const hofOptions = (hoefe.data ?? []).map((hof) => ({ value: hof.id, label: hof.name }));
  const options =
    hoefe.data === undefined || formAsksVisitorType || !takesExternals
      ? hofOptions
      : [...hofOptions, { value: EXTERNAL_VISIT, label: noHofOptionText[locale] }];

  // the Hof answer follows whom they visit, so the server and the email read one answer
  const onVisitorTypeChosen = (value: string): void => {
    if (value === EXTERNAL_VISIT) {
      setValue(name, EXTERNAL_VISIT);
      if (isFieldName(childNameField)) setValue(childNameField, '');
    } else if (getValues(name) === EXTERNAL_VISIT) {
      setValue(name, '');
    }
  };

  const visitorTypeChoices: VisitDayChoice[] = [
    { value: VISITING_CHILD, label: visitingChildText[locale] },
    {
      value: EXTERNAL_VISIT,
      label: externalVisitText[locale],
      disabled: externalFull,
      ...(externalFull
        ? { sub: <PlacesText free={0} persons={personCount} locale={locale} /> }
        : {}),
    },
  ];

  const dayChoices: VisitDayChoice[] = externalDays.map((day) => {
    const free = freeOfChosenKind(day);
    return {
      value: day.date,
      label: formatVisitDay(day.date, locale),
      disabled: free < personCount,
      // with lunch asked, the places of each kind show at the lunch question
      ...(!asksLunch || free < personCount
        ? { sub: <PlacesText free={free} persons={personCount} locale={locale} /> }
        : {}),
    };
  });

  const personChoices: VisitDayChoice[] = Array.from(
    { length: asksPersons ? maxPersons : 0 },
    (_, index) => {
      const count = index + 1;
      return {
        value: String(count),
        label: personsText(count, locale),
        disabled: visitDay !== undefined && freeOfBestKind(visitDay) < count + children,
      };
    },
  );

  const lunchChoices: VisitDayChoice[] = [
    { withLunch: true, value: WITH_LUNCH, label: withLunchOptionText[locale] },
    { withLunch: false, value: WITHOUT_LUNCH, label: withoutLunchOptionText[locale] },
  ].map(({ withLunch, value, label: choiceLabel }) => {
    if (visitDay === undefined) return { value, label: choiceLabel };
    const free = freeOfKind(visitDay, withLunch);
    return {
      value,
      label: choiceLabel,
      sub: <PlacesText free={free} persons={personCount} locale={locale} />,
      disabled: free < personCount,
    };
  });

  /*
   * Each person's answers end in their number, the persons first and the children after them, so
   * a change of either renumbers the children. `keptChildren` lists the children who still come
   * by their number so far, undefined for a new one. A meal moves with its person; a child travels
   * for free; a number nobody has any longer loses its answers, which are then not sent.
   */
  const renumber = (toAdults: number, keptChildren: (number | undefined)[]): void => {
    const previousNumbers = [
      ...Array.from({ length: toAdults }, (_, index) => (index < adults ? index + 1 : undefined)),
      ...keptChildren,
    ];
    const highest = Math.max(adults + children, previousNumbers.length);
    const numbers = Array.from({ length: highest }, (_, index) => index + 1);
    if (asksMeals) {
      const meals = numbers.map((person): unknown =>
        getValues(personAnswerName(mealField, person)),
      );
      for (const person of numbers) {
        const previousNumber = previousNumbers[person - 1];
        setValue(
          personAnswerName(mealField, person),
          previousNumber === undefined ? undefined : meals[previousNumber - 1],
        );
      }
    }
    if (isFieldName(travelPassField)) {
      for (const person of numbers) {
        const answerName = personAnswerName(travelPassField, person);
        if (person > previousNumbers.length) setValue(answerName, undefined);
        else if (person > toAdults) setValue(answerName, UNDER_SIX);
        // a person who was a child before chooses anew
        else if (person > adults) setValue(answerName, undefined);
      }
    }
  };
  const childNumbers = Array.from({ length: children }, (_, index) => adults + index + 1);
  const setChildren = (keptChildren: (number | undefined)[]): void => {
    renumber(adults, keptChildren);
    if (isFieldName(childCountField)) {
      setValue(childCountField, String(keptChildren.length), { shouldDirty: true });
    }
  };
  const onPersonsChosen = (value: string): void => {
    if (Number(value) !== adults) renumber(Number(value), childNumbers);
  };
  // a meal chosen before they bring their own lunch is not sent
  const onLunchChosen = (value: string): void => {
    if (!asksMeals || value === WITH_LUNCH) return;
    for (let person = 1; person <= adults + children; person++) {
      setValue(personAnswerName(mealField, person), undefined);
    }
  };
  // a child cannot be added once the day has no place left for it
  const childFits = visitDay === undefined || freeOfBestKind(visitDay) >= personCount + 1;

  const travelPassChoices = (isChild: boolean): VisitDayChoice[] => [
    { value: WITH_RAIL_TICKET, label: withRailTicketText[locale], disabled: isChild },
    {
      value: WITHOUT_RAIL_TICKET,
      label: withoutRailTicketText[locale],
      reasons: TRAVEL_PASSES_WITHOUT_RAIL_TICKET.map((reason) => ({
        value: reason,
        label: travelPassReasonText[reason][locale],
        disabled: isChild && reason !== UNDER_SIX,
      })),
    },
  ];
  const showsMeals = asksMeals && (!asksLunch || lunch === WITH_LUNCH);
  const personNumbers = Array.from({ length: adults + children }, (_, index) => index + 1);

  return (
    <div className="mb-4">
      {asksVisitorType && (
        <VisitDayChoiceList
          control={control}
          name={visitorTypeField}
          legend={visitorTypeLegend[locale]}
          choices={visitorTypeChoices}
          onChosen={onVisitorTypeChosen}
        />
      )}

      {showsHof && (
        <Select
          blockType="select"
          name={name}
          label={label ?? ''}
          required={required ?? false}
          control={control}
          registerAction={registerAction}
          {...(error === undefined ? {} : { error })}
          optionType="dropdown"
          allowMultiple={false}
          placeholder={
            unavailable
              ? loadErrorText[locale]
              : (hoefe.isLoading ? loadingText : placeholderText)[locale]
          }
          options={options}
        />
      )}

      {showsHof && !isExternal && isFieldName(childNameField) && (
        <Text
          blockType="text"
          name={childNameField}
          label={childNameLabel[locale]}
          required
          {...(formState.errors[childNameField] === undefined
            ? {}
            : { error: formState.errors[childNameField] })}
          placeholder={childNamePlaceholder[locale]}
          registerAction={registerAction}
        />
      )}

      {/* a Hof has one day, so only that day shows, once the Hof is chosen */}
      {visitDay !== undefined && !isExternal && (
        <div className="border-line bg-tint mb-4 rounded-[14px] border px-4 py-3">
          <p className="m-0 text-xs font-semibold tracking-wide text-green-700 uppercase">
            {yourDayText[locale]}
          </p>
          <span className="text-heading mt-1 block text-[15px] font-medium">
            {formatVisitDay(visitDay.date, locale)}
          </span>
          {(!asksLunch || freeOfBestKind(visitDay) < personCount) && (
            <span className="mt-1 block text-sm">
              <PlacesText free={freeOfBestKind(visitDay)} persons={personCount} locale={locale} />
            </span>
          )}
        </div>
      )}

      {isExternal && externalDays.length > 0 && (
        <VisitDayChoiceList
          control={control}
          name={dayField}
          legend={chooseDayLegend[locale]}
          choices={dayChoices}
        />
      )}

      {asksPersons && (
        <VisitDayChoiceList
          control={control}
          name={personCountField}
          legend={personsLegend[locale]}
          choices={personChoices}
          onChosen={onPersonsChosen}
        />
      )}

      {offersChildren && (
        <ChildList
          control={control}
          name={childCountField}
          count={children}
          canAdd={childFits}
          onAdd={() => setChildren([...childNumbers, undefined])}
          onRemove={(index) => setChildren(childNumbers.toSpliced(index, 1))}
        />
      )}

      {asksLunch && (
        <VisitDayChoiceList
          control={control}
          name={lunchField}
          legend={lunchLegend[locale]}
          choices={lunchChoices}
          onChosen={onLunchChosen}
          // places may run out after choosing, or the persons change afterwards
          validate={(value) => {
            if (visitDay === undefined) return true;
            const free = freeOfKind(visitDay, value === WITH_LUNCH);
            return free >= personCount || tooFewPlacesText[locale];
          }}
        />
      )}

      {(showsMeals || isFieldName(travelPassField)) &&
        personNumbers.map((person) => {
          const isChild = person > adults;
          const mealName = asksMeals ? personAnswerName(mealField, person) : '';
          return (
            <section key={person} className="mt-6">
              <h3 className="text-heading font-heading mb-2 text-base font-bold">
                {isChild ? childHeading(person - adults, locale) : personHeading(person, locale)}
              </h3>
              {showsMeals && (
                <Select
                  blockType="select"
                  name={mealName}
                  label={mealLegend[locale]}
                  required
                  control={control}
                  registerAction={registerAction}
                  {...(formState.errors[mealName] === undefined
                    ? {}
                    : { error: formState.errors[mealName] })}
                  optionType="dropdown"
                  allowMultiple={false}
                  options={MEALS.map((meal) => ({ value: meal, label: mealText[meal][locale] }))}
                />
              )}
              {isFieldName(travelPassField) && (
                <VisitDayChoiceList
                  control={control}
                  name={personAnswerName(travelPassField, person)}
                  legend={travelPassLegend[locale]}
                  choices={travelPassChoices(isChild)}
                  {...(isChild ? { defaultValue: UNDER_SIX } : {})}
                />
              )}
            </section>
          );
        })}
    </div>
  );
};
