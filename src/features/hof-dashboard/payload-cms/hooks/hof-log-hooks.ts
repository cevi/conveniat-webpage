import { environmentVariables } from '@/config/environment-variables';
import {
  actorOf,
  changeOf,
  textOfValue,
  writeHofLog,
  type HofLogChange,
} from '@/features/hof-dashboard/payload-cms/hooks/hof-log';
import { isDraftOnlySave } from '@/features/payload-cms/payload-cms/utils/flush-page-cache-on-change';
import type { Form, FormSubmission } from '@/features/payload-cms/payload-types';
import { formatUserFullName } from '@/utils/format-user-name';
import type {
  CollectionAfterChangeHook,
  CollectionAfterDeleteHook,
  CollectionBeforeChangeHook,
  GlobalAfterChangeHook,
  GlobalBeforeChangeHook,
  PayloadRequest,
} from 'payload';

const idOf = (value: unknown): string | undefined => {
  if (typeof value === 'string') return value === '' ? undefined : value;
  const id = (value as { id?: unknown } | null | undefined)?.id;
  return typeof id === 'string' ? id : undefined;
};

/**
 * A hook of the log, which fails no save: whatever it reads or writes, an error is only logged.
 * Without a return value Payload goes on with the document as it is.
 */
const neverFailing =
  <T extends { req: PayloadRequest }>(hook: (hookArguments: T) => Promise<unknown>) =>
  async (hookArguments: T): Promise<unknown> => {
    try {
      return await hook(hookArguments);
    } catch (error) {
      hookArguments.req.payload.logger.error({
        err: error,
        msg: 'Could not write the Hof dashboard log',
      });
      return undefined;
    }
  };

/** The answers of a submission by the field they answer. */
const answersOf = (submission: Partial<FormSubmission> | undefined): Map<string, string> =>
  new Map((submission?.submissionData ?? []).map(({ field, value }) => [field, value]));

/**
 * Records what somebody edits in a Hof's submission in the admin panel: its answers, the Hof it
 * belongs to, or whether a report counts it. Its review keeps its own history, recordHofReview.
 */
export const logSubmissionEdit: CollectionAfterChangeHook<FormSubmission> = neverFailing<
  Parameters<CollectionAfterChangeHook<FormSubmission>>[0]
>(async ({ doc, previousDoc, req, context, operation }) => {
  if (operation !== 'update' || !environmentVariables.FEATURE_ENABLE_HOF_DASHBOARD) return doc;
  const previous = previousDoc as Partial<FormSubmission> | undefined;
  const hofId = idOf(doc.hof);
  const previousHofId = idOf(previous?.hof);
  if (hofId === undefined && previousHofId === undefined) return doc;

  const before = answersOf(previous);
  const after = answersOf(doc);
  const changes: HofLogChange[] = [
    ...[...new Set([...before.keys(), ...after.keys()])].flatMap((field) =>
      changeOf(`answer:${field}`, before.get(field), after.get(field)),
    ),
    ...changeOf('excludedFromReport', previous?.excludedFromReport, doc.excludedFromReport),
  ];
  if (hofId !== previousHofId) {
    const nameOf = async (id: string | undefined): Promise<string | undefined> => {
      if (id === undefined) return undefined;
      const hof = await req.payload.findByID({
        collection: 'hoefe',
        id,
        depth: 0,
        overrideAccess: true,
        disableErrors: true,
        select: { name: true },
        req,
      });
      return hof?.name ?? id;
    };
    changes.push(...changeOf('hof', await nameOf(previousHofId), await nameOf(hofId)));
  }
  if (changes.length === 0) return doc;
  if (hofId !== undefined && previousHofId !== undefined && hofId !== previousHofId) {
    // the Hof it left reads where it went, and nothing of what was answered for the other
    await writeHofLog(
      req.payload,
      {
        action: 'answersChanged',
        actor: actorOf(req, context),
        hofId: previousHofId,
        formId: idOf(doc.form),
        submissionId: doc.id,
        changes: changes.filter(({ field }) => field === 'hof'),
      },
      req,
    );
  }
  await writeHofLog(
    req.payload,
    {
      action: 'answersChanged',
      actor: actorOf(req, context),
      hofId: hofId ?? previousHofId,
      formId: idOf(doc.form),
      submissionId: doc.id,
      changes,
    },
    req,
  );
  return doc;
});

/** Records a submission taken back: who had handed it in and reviewed it goes with it otherwise. */
export const logSubmissionWithdrawn: CollectionAfterDeleteHook<FormSubmission> = neverFailing<
  Parameters<CollectionAfterDeleteHook<FormSubmission>>[0]
>(async ({ doc, req, context }) => {
  const hofId = idOf(doc.hof);
  if (hofId === undefined || !environmentVariables.FEATURE_ENABLE_HOF_DASHBOARD) return doc;
  const submitterId = idOf(doc.submittedBy);
  const submitter =
    submitterId === undefined
      ? undefined
      : await req.payload.findByID({
          collection: 'users',
          id: submitterId,
          depth: 0,
          overrideAccess: true,
          disableErrors: true,
          select: { fullName: true, nickname: true },
          req,
        });
  await writeHofLog(
    req.payload,
    {
      action: 'withdrawn',
      actor: actorOf(req, context),
      hofId,
      formId: idOf(doc.form),
      submissionId: doc.id,
      changes: [
        ...changeOf('submittedAt', '', doc.createdAt),
        ...changeOf(
          'submittedBy',
          '',
          submitter === undefined || submitter === null
            ? undefined
            : formatUserFullName(submitter.fullName, submitter.nickname),
        ),
      ],
      reviews: doc.hofReviewLog,
    },
    req,
  );
  return doc;
});

/** A document as it is stored, with every language of its texts. */
type Stored = Record<string, unknown>;

const asStored = (value: unknown): Stored =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Stored) : {};

/** The published form as it is stored; a draft is kept apart from it. */
const storedForm = async (request: PayloadRequest, id: string): Promise<Stored | undefined> =>
  (await request.payload.db.findOne<Stored & { id: string }>({
    collection: 'forms',
    where: { id: { equals: id } },
    req: request,
  })) ?? undefined;

const FORM_BEFORE = 'hofLogFormBefore';
const SETTINGS_BEFORE = 'hofLogSettingsBefore';

/** What of a form's dashboard settings the log follows. */
const FORM_SETTINGS = [
  'area',
  'entries',
  'title',
  'description',
  'deadline',
  'closesAtDeadline',
  'titleField',
  'onlyHofAdministrators',
  'publishApprovedFiles',
  'position',
] as const;

/** Remembers the published form, before a save that publishes changes it. */
export const rememberFormForLog: CollectionBeforeChangeHook<Form> = neverFailing<
  Parameters<CollectionBeforeChangeHook<Form>>[0]
>(async ({ data, originalDoc, operation, req }) => {
  if (
    operation === 'update' &&
    environmentVariables.FEATURE_ENABLE_HOF_DASHBOARD &&
    !isDraftOnlySave(req) &&
    originalDoc?.id !== undefined
  ) {
    req.context[FORM_BEFORE] = await storedForm(req, originalDoc.id);
  }
  return data;
});

const isPublishedInGerman = (form: Stored): boolean =>
  asStored(asStored(form['_localized_status'])['de'])['published'] === true;

/**
 * Records what a publish changed in a form on the dashboard: its place there, its deadline, its
 * questions, whether it is published, or that it was deleted. A draft changes nothing for a Hof.
 */
export const logFormChange: CollectionAfterChangeHook<Form> = neverFailing<
  Parameters<CollectionAfterChangeHook<Form>>[0]
>(async ({ doc, req, context }) => {
  const before = req.context[FORM_BEFORE] as Stored | undefined;
  delete req.context[FORM_BEFORE];
  if (before === undefined || String(before['id']) !== doc.id) return doc;
  const after = await storedForm(req, doc.id);
  if (after === undefined) return doc;
  const settingsBefore = asStored(before['hofDashboard']);
  const settingsAfter = asStored(after['hofDashboard']);
  const onDashboard = [settingsBefore, settingsAfter].some(
    (settings) => textOfValue(settings['area']) !== undefined,
  );
  if (!onDashboard) return doc;
  const changes = [
    ...FORM_SETTINGS.flatMap((key) =>
      changeOf(`form.${key}`, settingsBefore[key], settingsAfter[key]),
    ),
    ...changeOf('form.published', isPublishedInGerman(before), isPublishedInGerman(after)),
    ...changeOf('form.questions', before['sections'], after['sections']),
    ...changeOf('form.deleted', before['deletedAt'], after['deletedAt']),
  ];
  if (changes.length > 0) {
    await writeHofLog(
      req.payload,
      { action: 'formChanged', actor: actorOf(req, context), formId: doc.id, changes },
      req,
    );
  }
  return doc;
});

/** The lists of the dashboard settings, with the fields that name a row of each. */
const SETTINGS_LISTS = {
  areas: 'label',
  deadlines: 'title',
  infos: 'title',
  documents: 'document',
};

type SettingsList = keyof typeof SETTINGS_LISTS;

const storedSettings = async (request: PayloadRequest): Promise<Stored> =>
  asStored(await request.payload.db.findGlobal({ slug: 'hof-dashboard-settings', req: request }));

/** Remembers the dashboard settings before a save changes them. */
export const rememberSettingsForLog: GlobalBeforeChangeHook = neverFailing<
  Parameters<GlobalBeforeChangeHook>[0]
>(async ({ data, req }) => {
  if (environmentVariables.FEATURE_ENABLE_HOF_DASHBOARD) {
    req.context[SETTINGS_BEFORE] = await storedSettings(req);
  }
  return data as unknown;
});

const rowsOf = (settings: Stored, list: SettingsList): Stored[] => {
  const rows = settings[list];
  return Array.isArray(rows) ? (rows as Stored[]) : [];
};

/** What a save of the settings changed in one of its lists, row by row. */
const listChanges = (
  list: SettingsList,
  before: readonly Stored[],
  after: readonly Stored[],
  nameOf: (row: Stored) => string,
): HofLogChange[] => {
  const beforeById = new Map(before.map((row) => [String(row['id']), row]));
  const afterById = new Map(after.map((row) => [String(row['id']), row]));
  const kept = (rows: readonly Stored[], others: Map<string, Stored>): string =>
    rows
      .map((row) => String(row['id']))
      .filter((id) => others.has(id))
      .join(',');
  return [
    ...after
      .filter((row) => !beforeById.has(String(row['id'])))
      .map((row) => ({ field: list, to: nameOf(row) })),
    ...before
      .filter((row) => !afterById.has(String(row['id'])))
      .map((row) => ({ field: list, from: nameOf(row) })),
    ...after.flatMap((row) => {
      const old = beforeById.get(String(row['id']));
      if (old === undefined) return [];
      return [...new Set([...Object.keys(old), ...Object.keys(row)])]
        .filter((key) => key !== 'id' && key !== '_id')
        .flatMap((key) => changeOf(`${list}.${key}`, old[key], row[key], nameOf(row)));
    }),
    ...(kept(before, afterById) === kept(after, beforeById) ? [] : [{ field: `${list}.order` }]),
  ];
};

/** Records what a save of the dashboard settings changed: tabs, deadlines, infos, documents. */
export const logSettingsChange: GlobalAfterChangeHook = neverFailing<
  Parameters<GlobalAfterChangeHook>[0]
>(async ({ doc, req, context }) => {
  const before = req.context[SETTINGS_BEFORE] as Stored | undefined;
  delete req.context[SETTINGS_BEFORE];
  if (before === undefined) return doc as unknown;
  const after = await storedSettings(req);

  const documentIds = [...rowsOf(before, 'documents'), ...rowsOf(after, 'documents')].flatMap(
    (row) => idOf(row['document']) ?? [],
  );
  const { docs: documents } =
    documentIds.length === 0
      ? { docs: [] }
      : await req.payload.find({
          collection: 'documents',
          where: { id: { in: documentIds } },
          locale: 'de',
          depth: 0,
          pagination: false,
          overrideAccess: true,
          select: { title: true, filename: true },
          req,
        });
  const documentNames = new Map(
    documents.map(({ id, title, filename }) => [id, title ?? filename ?? id]),
  );
  const changes = (Object.keys(SETTINGS_LISTS) as SettingsList[]).flatMap((list) => {
    const nameOf = (row: Stored): string => {
      const name = row[SETTINGS_LISTS[list]];
      if (list === 'documents') return documentNames.get(idOf(name) ?? '') ?? '';
      const german = asStored(name)['de'];
      return typeof german === 'string' ? german : (textOfValue(name) ?? '');
    };
    return listChanges(list, rowsOf(before, list), rowsOf(after, list), nameOf);
  });
  if (changes.length > 0) {
    await writeHofLog(
      req.payload,
      { action: 'settingsChanged', actor: actorOf(req, context), changes },
      req,
    );
  }
  return doc as unknown;
});
