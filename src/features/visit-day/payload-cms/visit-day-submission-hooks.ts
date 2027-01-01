import { environmentVariables } from '@/config/environment-variables';
import { getFormBlocks } from '@/features/payload-cms/payload-cms/plugins/form/form-block-names';
import type { FormSubmission } from '@/features/payload-cms/payload-types';
import {
  countExternalPlacesOn,
  countTakenPlacesOn,
  EXTERNAL_NUMBER_PREFIX,
  fitsExternalCapacity,
  reservePlaces,
} from '@/features/visit-day/api/visit-day-places';
import type { BillAnswerFields } from '@/features/visit-day/billing/create-visit-day-bill';
import {
  createVisitDayBill,
  deleteVisitDayBill,
} from '@/features/visit-day/billing/create-visit-day-bill';
import { formatVisitDay } from '@/features/visit-day/format-visit-day';
import {
  NO_HOF_ANSWER,
  PENDING_VISIT,
  type VisitDayMailSource,
} from '@/features/visit-day/payload-cms/visit-day-mail-answers';
import {
  EXTERNAL_VISIT,
  MAX_CHILDREN,
  MEALS,
  personAnswerName,
  TRAVEL_PASSES,
  UNDER_SIX,
  VISITING_CHILD,
  WITH_LUNCH,
  WITHOUT_LUNCH,
} from '@/features/visit-day/visit-day-choices';
import type { VisitDay } from '@/features/visit-day/visit-day-settings';
import { listVisitDayHoefe, loadVisitDaySettings } from '@/features/visit-day/visit-day-settings';
import prisma from '@/lib/db/prisma';
import type { Locale, StaticTranslationString } from '@/types/types';
import type {
  AfterErrorHook,
  CollectionAfterChangeHook,
  CollectionBeforeChangeHook,
  CollectionConfig,
  Config,
  Plugin,
} from 'payload';
import { APIError } from 'payload';

interface SubmissionField {
  field: string;
  value: unknown;
}

/** What the place check needs from the checked submission, kept on the request until it is saved. */
interface PendingVisit extends VisitDayMailSource {
  hofEventId: string;
  /** everybody who takes a place, the children included */
  persons: number;
  /** the children under 6 among them */
  children: number;
  withLunch: boolean;
  /** the places of this kind the day has */
  capacity: number;
  /** the day's Kontingent for visitors without a Hof, see `VisitDay.externalCapacity` */
  externalCapacity?: number;
  /** whether the form asks about lunch, so a refusal can name the kind of places */
  asksLunch: boolean;
  /** the answer the registration number is stored under */
  numberField: string;
  /** set once the places are taken, so a failure after it gives them back */
  submissionId?: string;
  /** the answers that name the payer, and the language the bill goes out in */
  bill: BillAnswerFields;
  locale: Locale;
}

/** The settings of a form's Besuchstag field. */
interface VisitDayBlock extends BillAnswerFields {
  name: string;
  personCountField: string;
  dayField: string;
  registrationNumberField: string;
  /** the answer with the lunch choice; a form without one registers everybody with lunch */
  lunchField?: string | null;
  /** the answer to whom they visit, a child at the camp or nobody in particular */
  visitorTypeField?: string | null;
  /** the most persons per registration, where the field asks for them itself */
  maxPersons?: number | null;
  /** the answer with the children under 6 who come besides the persons, see `MAX_CHILDREN` */
  childCountField?: string | null;
  /** the answer with what each person and child with lunch eats, `essen_1`, `essen_2` */
  mealField?: string | null;
  /** the answer with the name of the relative at the camp, required of who visits one */
  childNameField?: string | null;
}

const dayFullMessage: StaticTranslationString = {
  de: 'Für diesen Besuchstag sind nicht mehr genug Plätze frei.',
  en: 'There are not enough places left on this visiting day.',
  fr: 'Il ne reste plus assez de places pour cette journée des visites.',
};

const dayFullWithLunchMessage: StaticTranslationString = {
  de: 'Für diesen Besuchstag sind nicht mehr genug Plätze mit Mittagessen frei.',
  en: 'There are not enough places with lunch left on this visiting day.',
  fr: 'Il ne reste plus assez de places avec repas de midi pour cette journée des visites.',
};

const dayFullWithoutLunchMessage: StaticTranslationString = {
  de: 'Für diesen Besuchstag sind nicht mehr genug Plätze ohne Mittagessen frei.',
  en: 'There are not enough places without lunch left on this visiting day.',
  fr: 'Il ne reste plus assez de places sans repas de midi pour cette journée des visites.',
};

const dayNotOfferedMessage: StaticTranslationString = {
  de: 'Bitte wähle einen der Besuchstage.',
  en: 'Please choose one of the visiting days.',
  fr: 'Choisis l’une des journées des visites.',
};

const externalClosedMessage: StaticTranslationString = {
  de: 'An diesem Besuchstag ist keine Anmeldung ohne Bezug zu einer Abteilung möglich.',
  en: 'This visiting day takes no registrations without a connection to a local group.',
  fr: 'Cette journée des visites n’accepte pas d’inscription sans lien avec un groupe local.',
};

const externalFullMessage: StaticTranslationString = {
  de: 'Für Besuchende ohne Bezug zu einer Abteilung sind an diesem Tag nicht mehr genug Plätze frei.',
  en: 'Not enough places are left on this day for visitors without a connection to a local group.',
  fr: 'Il ne reste plus assez de places ce jour-là pour les visiteurs sans lien avec un groupe local.',
};

const invalidVisitorTypeMessage: StaticTranslationString = {
  de: 'Bitte wähle, wen ihr besucht.',
  en: 'Please choose whom you are visiting.',
  fr: 'Indique qui vous venez voir.',
};

const invalidLunchMessage: StaticTranslationString = {
  de: 'Bitte wähle, ob ihr im Lager zu Mittag esst.',
  en: 'Please choose whether you have lunch at the camp.',
  fr: 'Indique si vous mangez à midi au camp.',
};

const notSavedMessage: StaticTranslationString = {
  de: 'Die Anmeldung konnte nicht gespeichert werden. Bitte versuche es später nochmals.',
  en: 'The registration could not be saved. Please try again later.',
  fr: 'L’inscription n’a pas pu être enregistrée. Réessaie plus tard.',
};

const hofNotOfferedMessage: StaticTranslationString = {
  de: 'Für diese Abteilung ist keine Anmeldung zum Besuchstag möglich.',
  en: 'This local group cannot be registered for the visiting day.',
  fr: 'Ce groupe local ne peut pas être inscrit à la journée des visites.',
};

const missingRelativeNameMessage: StaticTranslationString = {
  de: 'Bitte gib den Vor- und Nachnamen des Angehörigen an.',
  en: 'Please enter the first and last name of your relative.',
  fr: 'Indique le prénom et le nom de la personne de ta famille.',
};

const invalidPersonCountMessage: StaticTranslationString = {
  de: 'Die Anzahl Personen ist ungültig.',
  en: 'The number of persons is not valid.',
  fr: 'Le nombre de personnes n’est pas valable.',
};

// an old tab on the new form, whose code does not ask for them yet
const missingPersonAnswersMessage: StaticTranslationString = {
  de: 'Es fehlen Angaben zu einzelnen Personen. Bitte lade die Seite neu und fülle das Formular nochmals aus.',
  en: 'Some answers about single persons are missing. Please reload the page and fill in the form again.',
  fr: 'Il manque des indications sur certaines personnes. Recharge la page et remplis à nouveau le formulaire.',
};

const localeOf = (request: { locale?: unknown }): Locale =>
  request.locale === 'fr' || request.locale === 'en' ? request.locale : 'de';

const refuse = (message: StaticTranslationString, locale: Locale): never => {
  throw new APIError(message[locale], 400, undefined, true);
};

/** Names the kind of places only where the form asks about lunch. */
const fullMessageFor = (
  pending: Pick<PendingVisit, 'withLunch'>,
  formAsksLunch: boolean,
): StaticTranslationString => {
  if (!formAsksLunch) return dayFullMessage;
  return pending.withLunch ? dayFullWithLunchMessage : dayFullWithoutLunchMessage;
};

const asksLunch = (block: VisitDayBlock): block is VisitDayBlock & { lunchField: string } =>
  typeof block.lunchField === 'string' && block.lunchField !== '';

/**
 * The answers with one of the allowed values for each person a question is asked of, and without
 * those of anybody else, so the exports hold one answer per person. `undefined` when one is missing.
 */
const keepPersonAnswers = (
  answers: SubmissionField[],
  field: string | null | undefined,
  persons: number,
  allowed: readonly string[],
): SubmissionField[] | undefined => {
  if (typeof field !== 'string' || field === '') return answers;
  const asked = new Set(
    Array.from({ length: persons }, (_, index) => personAnswerName(field, index + 1)),
  );
  const isComplete = [...asked].every((name) => {
    const value = answers.find((answer) => answer.field === name)?.value;
    return typeof value === 'string' && allowed.includes(value);
  });
  if (!isComplete) return undefined;
  const isPersonAnswer = (name: string): boolean =>
    name.startsWith(`${field}_`) && /^\d+$/.test(name.slice(field.length + 1));
  return answers.filter((answer) => !isPersonAnswer(answer.field) || asked.has(answer.field));
};

/**
 * Checks a new Besuchstag registration and fills in what the person does not pick: the Hof's
 * name in place of its id, and the day, found through the Hof's Quartier, as an answer of its
 * own so the confirmation email can name it. A visitor without a Hof picks the day, which is
 * checked against the days offered and written the same way, and takes a place in the day's
 * Kontingent for visitors without a Hof where it has one. Whoever eats lunch takes a place
 * with lunch, the others one without. The places and the registration number are taken
 * once the submission is saved, by {@link reserveVisitDayPlaces}; refusing a full day here
 * already spares that work.
 */
export const resolveVisitDay: CollectionBeforeChangeHook<FormSubmission> = async ({
  data,
  req,
  operation,
}) => {
  if (operation !== 'create' || data.form === undefined) return data;
  const formId = typeof data.form === 'object' ? data.form.id : data.form;
  const form = await req.payload.findByID({ collection: 'forms', id: formId, depth: 0, req });
  const block = form.sections
    .flatMap((section) => getFormBlocks(section.formSection.fields, 'visitDaySelection'))
    .at(0) as VisitDayBlock | undefined;
  if (block === undefined) return data;

  const locale = localeOf(req);
  const sent = Array.isArray(data.submissionData) ? (data.submissionData as SubmissionField[]) : [];
  // only a visitor without a Hof picks the day, and only as a `YYYY-MM-DD` checked below
  const pickedDay = sent.find((answer) => answer.field === block.dayField)?.value;
  // the day and the number are the server's to fill in, never the sender's
  const answers = sent.filter(
    (answer) => answer.field !== block.dayField && answer.field !== block.registrationNumberField,
  );
  const settings = await loadVisitDaySettings(req.payload);
  let hofAnswer = answers.find((answer) => answer.field === block.name);
  if (typeof block.visitorTypeField === 'string' && block.visitorTypeField !== '') {
    let visitorType = answers.find((answer) => answer.field === block.visitorTypeField)?.value;
    // with no day taking visitors without a Hof the form does not ask, as all visit a child
    const takesExternals = settings.days.some((day) => day.externalCapacity !== -1);
    if ((visitorType === undefined || visitorType === '') && !takesExternals) {
      visitorType = VISITING_CHILD;
    }
    if (visitorType !== VISITING_CHILD && visitorType !== EXTERNAL_VISIT) {
      return refuse(invalidVisitorTypeMessage, locale);
    }
    // whom they visit decides, so a Hof left over from changing the answer does not count
    if (visitorType === EXTERNAL_VISIT) {
      hofAnswer ??= { field: block.name, value: EXTERNAL_VISIT };
      hofAnswer.value = EXTERNAL_VISIT;
      if (!answers.includes(hofAnswer)) answers.push(hofAnswer);
    } else if (hofAnswer?.value === EXTERNAL_VISIT) {
      return refuse(hofNotOfferedMessage, locale);
    }
  }
  const hofId = hofAnswer?.value;
  // an unanswered Hof was refused as missing already, or the field is optional
  if (hofAnswer === undefined || typeof hofId !== 'string' || hofId === '') return data;
  if (!environmentVariables.FEATURE_ENABLE_VISIT_DAY) refuse(hofNotOfferedMessage, locale);

  let visit: { hofId: string | undefined; hofName: string; hofEventId: string; day: VisitDay };
  if (hofId === EXTERNAL_VISIT) {
    const day = settings.days.find((candidate) => candidate.date === pickedDay);
    if (day === undefined) return refuse(dayNotOfferedMessage, locale);
    if (day.externalCapacity === -1) return refuse(externalClosedMessage, locale);
    visit = {
      hofId: undefined,
      hofName: NO_HOF_ANSWER.de,
      hofEventId: EXTERNAL_NUMBER_PREFIX,
      day,
    };
  } else {
    const offeredHoefe = await listVisitDayHoefe(req.payload, settings);
    const hof = offeredHoefe.find((offered) => offered.id === hofId);
    const day = settings.days.find((candidate) => candidate.date === hof?.date);
    if (hof === undefined || day === undefined) return refuse(hofNotOfferedMessage, locale);
    const relativeName = answers.find((answer) => answer.field === block.childNameField)?.value;
    if (
      typeof block.childNameField === 'string' &&
      block.childNameField !== '' &&
      (typeof relativeName !== 'string' || relativeName.trim() === '')
    ) {
      return refuse(missingRelativeNameMessage, locale);
    }
    const hofDocument = await req.payload.findByID({
      collection: 'hoefe',
      id: hof.id,
      depth: 0,
      overrideAccess: true,
      select: { groupId: true, events: true },
      req,
    });
    // every Hof has its Hof-Lager in Cevi.DB; its group is the fallback should one not
    const hofEventId = hofDocument.events?.[0]?.eventId ?? hofDocument.groupId;
    visit = { hofId: hof.id, hofName: hof.name, hofEventId, day };
  }

  const adults = Number(answers.find((answer) => answer.field === block.personCountField)?.value);
  const maxPersons = typeof block.maxPersons === 'number' ? block.maxPersons : Infinity;
  if (!Number.isInteger(adults) || adults < 1 || adults > maxPersons) {
    return refuse(invalidPersonCountMessage, locale);
  }
  // a form from before the children, or a client that sent none, brings no children
  const childAnswer =
    typeof block.childCountField === 'string' && block.childCountField !== ''
      ? answers.find((answer) => answer.field === block.childCountField)?.value
      : undefined;
  const children = childAnswer === undefined || childAnswer === '' ? 0 : Number(childAnswer);
  if (!Number.isInteger(children) || children < 0 || children > MAX_CHILDREN) {
    return refuse(invalidPersonCountMessage, locale);
  }
  // every child takes a place and is billed like a person, the SBB day pass aside
  const persons = adults + children;

  let withLunch = true;
  if (asksLunch(block)) {
    const lunch = answers.find((answer) => answer.field === block.lunchField)?.value;
    if (lunch !== WITH_LUNCH && lunch !== WITHOUT_LUNCH) return refuse(invalidLunchMessage, locale);
    withLunch = lunch === WITH_LUNCH;
  }
  const capacity = withLunch ? visit.day.capacity : visit.day.capacityWithoutLunch;

  const taken = await countTakenPlacesOn(prisma, visit.day.date, withLunch);
  if (taken + persons > capacity) refuse(fullMessageFor({ withLunch }, asksLunch(block)), locale);
  const { externalCapacity } = visit.day;
  if (visit.hofId === undefined && externalCapacity !== undefined) {
    const takenExternal = await countExternalPlacesOn(prisma, visit.day.date);
    if (!fitsExternalCapacity(externalCapacity, takenExternal, persons)) {
      refuse(externalFullMessage, locale);
    }
  }

  // a child travels for free whatever was sent, so its answer and its bill agree
  if (typeof block.travelPassField === 'string' && block.travelPassField !== '') {
    for (let person = adults + 1; person <= persons; person++) {
      const field = personAnswerName(block.travelPassField, person);
      const passAnswer = answers.find((answer) => answer.field === field);
      if (passAnswer === undefined) answers.push({ field, value: UNDER_SIX });
      else passAnswer.value = UNDER_SIX;
    }
  }
  const withPasses = keepPersonAnswers(answers, block.travelPassField, persons, TRAVEL_PASSES);
  const checked =
    withPasses && keepPersonAnswers(withPasses, block.mealField, withLunch ? persons : 0, MEALS);
  if (checked === undefined) return refuse(missingPersonAnswersMessage, locale);

  hofAnswer.value = visit.hofName;
  // stored in German for the exports; the mail shows it in its own language, see
  // `getVisitDayMailAnswers`
  checked.push({ field: block.dayField, value: formatVisitDay(visit.day.date, 'de') });
  data.submissionData = checked as NonNullable<FormSubmission['submissionData']>;

  const pending: PendingVisit = {
    hofId: visit.hofId,
    hofEventId: visit.hofEventId,
    hofField: block.name,
    dayField: block.dayField,
    date: visit.day.date,
    persons,
    children,
    withLunch,
    capacity,
    ...(externalCapacity === undefined ? {} : { externalCapacity }),
    asksLunch: asksLunch(block),
    numberField: block.registrationNumberField,
    // the field names the answers of the payer itself
    bill: block,
    locale,
  };
  req.context[PENDING_VISIT] = pending;
  return data;
};

/**
 * Takes the places of a saved registration, one row per person, and gives it its number, which
 * is stored as an answer so the confirmation email and the admin panel show it. When the day
 * filled up in the meantime, the submission is removed again and nothing is sent. It runs before
 * the form builder sends its emails, see {@link withVisitDayPlaces}.
 */
export const reserveVisitDayPlaces: CollectionAfterChangeHook<FormSubmission> = async ({
  doc,
  req,
  operation,
}) => {
  const pending = req.context[PENDING_VISIT] as PendingVisit | undefined;
  if (operation !== 'create' || pending === undefined) return doc;

  const result = await reservePlaces(prisma, { ...pending, submissionId: doc.id });
  if (result.status !== 'reserved') {
    req.context[PENDING_VISIT] = undefined;
    await req.payload.delete({
      collection: 'form-submissions',
      id: doc.id,
      overrideAccess: true,
      req,
    });
    req.payload.logger.info(
      `Besuchstag ${pending.date} is full (with lunch: ${pending.withLunch}, ${result.status === 'externalFull' ? 'Kontingent without a Hof' : 'places of that kind'}): registration ${doc.id} for ${pending.persons} persons refused.`,
    );
    return refuse(
      result.status === 'externalFull'
        ? externalFullMessage
        : fullMessageFor(pending, pending.asksLunch),
      localeOf(req),
    );
  }
  pending.submissionId = doc.id;

  const submissionData = [
    ...(doc.submissionData ?? []),
    { field: pending.numberField, value: result.number },
  ];
  // straight to the database: the number is the server's, and the update hooks of a submission
  // are for editors reviewing it
  await req.payload.db.updateOne({
    collection: 'form-submissions',
    id: doc.id,
    data: { submissionData },
    req,
  });

  try {
    await createVisitDayBill(
      req.payload,
      {
        submissionId: doc.id,
        registrationId: result.registrationId,
        registrationNumber: result.number,
        billNumber: result.billNumber,
        date: pending.date,
        hofId: pending.hofId,
        persons: pending.persons,
        children: pending.children,
        withLunch: pending.withLunch,
        locale: pending.locale,
        answers: submissionData,
      },
      pending.bill,
      req,
    );
  } catch (error) {
    // Without a bill nobody would ask this visitor to pay, so the registration is undone and
    // the person told to try again, like a day that filled up in the meantime.
    req.context[PENDING_VISIT] = undefined;
    // The bill first: without the registration its number goes to the next visitor of the Hof, and
    // a bill that still has it would refuse theirs. If this fails, the registration keeps it.
    await deleteVisitDayBill(req.payload, result.registrationId, req);
    await prisma.visitDayRegistration.deleteMany({ where: { submissionId: doc.id } });
    await req.payload.delete({
      collection: 'form-submissions',
      id: doc.id,
      overrideAccess: true,
      req,
    });
    req.payload.logger.error({
      err: error,
      msg: `Besuchstag registration ${doc.id} undone: its bill could not be created.`,
    });
    return refuse(notSavedMessage, localeOf(req));
  }
  return { ...doc, submissionData };
};

/**
 * Gives the places back when the save failed after they were taken, e.g. in a later hook, and
 * the submission was rolled back with it. Where Mongo runs without transactions the submission
 * stays saved, and so do its places.
 */
export const releaseVisitDayPlacesOnError: AfterErrorHook = async ({ req }) => {
  const pending = req.context[PENDING_VISIT] as PendingVisit | undefined;
  if (pending?.submissionId === undefined) return;
  const submission = await req.payload.findByID({
    collection: 'form-submissions',
    id: pending.submissionId,
    depth: 0,
    disableErrors: true,
    overrideAccess: true,
    select: {},
  });
  if (submission !== null) return;
  // its visitors go with it
  await prisma.visitDayRegistration.deleteMany({ where: { submissionId: pending.submissionId } });
  req.payload.logger.warn(
    `Besuchstag places of registration ${pending.submissionId} released after a failed save.`,
  );
};

/**
 * Wraps the form builder so the places are taken before it sends the confirmation email: it puts
 * its own email hook first, and a refused registration must not get one.
 *
 * @param plugin - the configured form builder plugin
 * @returns the plugin, with the Besuchstag hooks on the submissions
 */
export const withVisitDayPlaces =
  (plugin: Plugin): Plugin =>
  async (incomingConfig: Config): Promise<Config> => {
    const config = await plugin(incomingConfig);
    return {
      ...config,
      collections: (config.collections ?? []).map(
        (collection: CollectionConfig): CollectionConfig =>
          collection.slug === 'form-submissions'
            ? {
                ...collection,
                hooks: {
                  ...collection.hooks,
                  afterChange: [reserveVisitDayPlaces, ...(collection.hooks?.afterChange ?? [])],
                  afterError: [
                    ...(collection.hooks?.afterError ?? []),
                    releaseVisitDayPlacesOnError,
                  ],
                },
              }
            : collection,
      ),
    };
  };
