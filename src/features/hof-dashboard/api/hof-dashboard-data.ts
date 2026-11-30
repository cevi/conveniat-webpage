import { getHofDashboardAreas } from '@/features/hof-dashboard/api/hof-dashboard-areas';
import {
  type HofDashboardArea,
  type HofDashboardAreaInfo,
  type HofEntryMode,
  type HofEntryStatus,
  type HofReviewChoice,
  type HofReviewStatus,
} from '@/features/hof-dashboard/constants';
import { daysUntil } from '@/features/hof-dashboard/utils/submission-progress';
import type {
  EarlierSubmission,
  ExtendedFormType,
} from '@/features/payload-cms/components/form/types';
import {
  parseMaterialAnswer,
  serializeMaterialAnswer,
} from '@/features/payload-cms/components/form/utils/material-list';
import { getAdministeredGroupIds } from '@/features/payload-cms/payload-cms/access-rules/can-access-hof-dashboard';
import { HOF_ADMINISTRATOR_ROLE_CLASS } from '@/features/payload-cms/payload-cms/access-rules/hof-administrator-role';
import { LOCALE } from '@/features/payload-cms/payload-cms/locales';
import type { Form, Hof } from '@/features/payload-cms/payload-types';
import type { Locale, StaticTranslationString } from '@/types/types';
import { formatUserFullName } from '@/utils/format-user-name';
import { createLogger } from '@/utils/server-logger';
import config from '@payload-config';
import { getPayload, type Payload } from 'payload';

const logger = createLogger('hof-dashboard:data');

/** Most submissions one Hof's dashboard lists over all its forms. */
const MAX_SUBMISSIONS = 500;

/** Most forms linked to the dashboard; far more than it will ever have. */
const MAX_FORMS = 100;

/** The Hof's responsible person (AVP), as Cevi.DB knows them. */
export interface HofContact {
  /** Missing for a Hof not synced since the names were kept, unless they signed in once. */
  name: string | undefined;
  email: string;
}

export interface HofDashboardDeadline {
  id: string;
  date: string;
  title: string;
  area: HofDashboardArea;
}

/** A file handed in with a submission. */
export interface HofDashboardFile {
  id: string;
  name: string;
  url: string;
  size: number | undefined;
  mimeType: string | undefined;
}

/** One answer of a submission, as the dashboard shows it back to the Hof. */
export type HofDashboardAnswer =
  | { field: string; label: string; kind: 'text'; text: string }
  | { field: string; label: string; kind: 'files'; files: HofDashboardFile[] }
  | {
      field: string;
      label: string;
      kind: 'materials';
      materials: { id: string; name: string; section: string | undefined; quantity: number }[];
    };

/** One submission of a form by the Hof. */
export interface HofDashboardEntry {
  id: string;
  submittedAt: string;
  /** The answer that names it, for forms whose submissions are separate entries. */
  title: string | undefined;
  status: HofEntryStatus;
  /** Who handed it in, as the dashboard knows them; undefined where nobody was recorded. */
  submittedBy: string | undefined;
  answers: HofDashboardAnswer[];
  /** Whether the Hof may still take it back: handed in, and not yet taken up by the Ressort. */
  withdrawable: boolean;
  /** What a reviewer answered: a working status, accepted (approved), or nothing yet. */
  reviewStatus: HofReviewChoice | undefined;
  /** Marked final by a reviewer: the Hof hands in no further version. */
  final: boolean;
  /** Every change of the Ressort's answer and every comment, oldest first; the Hof's too. */
  reviewLog: HofReviewLogEntry[];
}

/**
 * One change of a submission's review: when, by whom, and what that change did. Only what it
 * changed is set: a comment alone leaves the status undefined.
 */
export interface HofReviewLogEntry {
  at: string;
  /** The name as it was when the change was made; empty where nobody was recorded. */
  by: string;
  /** The status it set. */
  status: HofEntryStatus | undefined;
  /** Whether it marked the version final, or took that back. */
  final: boolean | undefined;
  /** The comment it added; empty where it removed the feedback, in the admin panel. */
  comment: string | undefined;
}

/** A form linked to the dashboard, with the Hof's submissions of it, newest first. */
export interface HofDashboardForm {
  id: string;
  area: HofDashboardArea;
  title: string;
  description: string | undefined;
  deadline: string | undefined;
  /** Closed at its due date. */
  closed: boolean;
  /** The Hof's newest version is marked final, so it hands in no further one. */
  finalized: boolean;
  mode: HofEntryMode;
  /** The field that asks for the Hof, answered by the dashboard. */
  hofField: string;
  /** Answers a new submission starts from: the material lists of the newest one. */
  initialValues: Record<string, string>;
  /**
   * What the Hof answered in other forms, by the block of this form that shows it. Missing in a
   * dashboard the browser stored before there were any.
   */
  earlierAnswers?: Record<string, EarlierSubmission[]>;
  /** The form as its block renders it. */
  form: ExtendedFormType;
  entries: HofDashboardEntry[];
}

export interface HofDashboardDocument {
  id: string;
  title: string;
  url: string;
  filesize: number | undefined;
  area: HofDashboardArea | undefined;
  /** For the type it is shown as. */
  filename: string | undefined;
  mimeType: string | undefined;
  updatedAt: string;
  pdfThumbnailUrl: string | undefined;
}

export interface HofDashboardData {
  hof: { id: string; name: string };
  /**
   * The Hof's responsible people (AVP): the address managers of its Cevi.DB group, read-only
   * from Cevi.DB.
   */
  responsible: HofContact[];
  /** The tabs between the overview and the documents, in the editors' order. */
  areas: HofDashboardAreaInfo[];
  deadlines: HofDashboardDeadline[];
  forms: HofDashboardForm[];
  documents: HofDashboardDocument[];
  /** Whether the reader reviews: answers submissions instead of handing them in. */
  isReviewer: boolean;
}

/**
 * Most users read to find a Hof's address managers. The query can only narrow to users with
 * this group and this role somewhere, not in the same entry, so the exact match is made after;
 * far more than a group ever has.
 */
const MAX_RESPONSIBLE = 200;

/** The Hof's address managers as the billing sync copies them from Cevi.DB. */
export const syncedContactsOf = (
  hof: Pick<Hof, 'addressManagerEmails' | 'addressManagers'>,
): HofContact[] =>
  // a Hof not synced since the names were kept has only the addresses
  hof.addressManagers === undefined || hof.addressManagers === null
    ? (hof.addressManagerEmails ?? '')
        .split(',')
        .map((email) => ({ name: undefined, email: email.trim() }))
        .filter(({ email }) => email !== '')
    : hof.addressManagers.map(({ name, email }) => ({
        name: name === undefined || name === null || name === '' ? undefined : name,
        email,
      }));

/**
 * The Hof's responsible people, from what Cevi.DB already told us: the group's address
 * managers as the billing sync copies them, with their names, and those of them who signed in,
 * since the login keeps their roles even before the next sync. Nothing here is edited by hand.
 */
const findResponsible = async (
  payload: Payload,
  hof: Pick<Hof, 'groupId' | 'addressManagerEmails' | 'addressManagers'>,
): Promise<HofContact[]> => {
  const { docs: users } = await payload.find({
    collection: 'users',
    where: {
      and: [
        { 'groups.id': { equals: Number(hof.groupId) } },
        { 'groups.role_class': { equals: HOF_ADMINISTRATOR_ROLE_CLASS } },
      ],
    },
    depth: 0,
    limit: MAX_RESPONSIBLE,
    pagination: false,
    overrideAccess: true,
    select: { fullName: true, nickname: true, email: true, groups: true },
  });
  const synced = syncedContactsOf(hof);
  const syncedNames = new Map(
    synced.flatMap(({ name, email }) =>
      name === undefined ? [] : [[email.toLowerCase(), name] as const],
    ),
  );
  const signedIn = users
    // the role in this very group, not one role here and another elsewhere
    .filter((user) =>
      getAdministeredGroupIds(
        user.groups as Parameters<typeof getAdministeredGroupIds>[0],
      ).includes(hof.groupId),
    )
    .map((user) => ({
      // named as Cevi.DB names them, so a person reads the same before and after signing in
      name:
        syncedNames.get(user.email.toLowerCase()) ??
        formatUserFullName(user.fullName, user.nickname),
      email: user.email,
    }));
  const known = new Set(signedIn.map((contact) => contact.email.toLowerCase()));
  return [...signedIn, ...synced.filter(({ email }) => !known.has(email.toLowerCase()))];
};

/** The names of users by their id, as "First Last v/o Cevi name", for who handed something in. */
const namesOfUsers = async (payload: Payload, ids: string[]): Promise<Map<string, string>> => {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const users = await payload.find({
    collection: 'users',
    where: { id: { in: unique } },
    depth: 0,
    limit: unique.length,
    pagination: false,
    overrideAccess: true,
    select: { fullName: true, nickname: true },
  });
  return new Map(
    users.docs.map((user) => [user.id, formatUserFullName(user.fullName, user.nickname)]),
  );
};

/** The id of a relationship, whether Payload returned it populated or not. */
export const idOf = (reference: string | { id: string } | null | undefined): string | undefined =>
  typeof reference === 'object' && reference !== null ? reference.id : (reference ?? undefined);

/** Whether a form is published in the language it was read in. */
const isPublished = (form: { _localized_status?: unknown }): boolean =>
  (form._localized_status as { published?: boolean } | undefined)?.published === true;

/** A field of a form, as far as showing its answer needs it. */
export interface FormField {
  blockType: string;
  name: string;
  label: string;
  options?: { value: string; label: string }[];
  /** The lines of a material list. */
  items?: { id?: string | null; name?: string | null; section?: string | null }[];
}

/** The text of a rich-text node and everything under it, links included. */
const textOf = (node: unknown): string => {
  if (typeof node !== 'object' || node === null) return '';
  const { text, children } = node as { text?: unknown; children?: unknown };
  if (typeof text === 'string') return text;
  return Array.isArray(children) ? children.map((child) => textOf(child)).join('') : '';
};

/**
 * A field's label as text. Most are plain, but the form builder writes a checkbox's as rich text,
 * which would otherwise leave the answer headed by the field's name.
 */
const labelOf = (label: unknown, name: string): string => {
  if (typeof label === 'string') return label;
  const paragraphs = (label as { root?: { children?: unknown } } | null | undefined)?.root
    ?.children;
  const text = Array.isArray(paragraphs)
    ? paragraphs
        .map((paragraph) => textOf(paragraph))
        .join(' ')
        .trim()
    : '';
  return text === '' ? name : text;
};

/** Every named field of a form in the order it asks them, conditioned ones included. */
export const fieldsOf = (form: Pick<Form, 'sections'>): FormField[] => {
  const collect = (fields: unknown[] | null | undefined): FormField[] =>
    (fields ?? []).flatMap((field): FormField[] => {
      if (field === null || typeof field !== 'object') return [];
      const block = field as Partial<Omit<FormField, 'label'>> & {
        label?: unknown;
        fields?: unknown[] | null;
      };
      if (block.blockType === 'conditionedBlock') return collect(block.fields);
      if (typeof block.blockType !== 'string' || typeof block.name !== 'string') return [];
      return [
        {
          blockType: block.blockType,
          name: block.name,
          label: labelOf(block.label, block.name),
          ...(Array.isArray(block.options) ? { options: block.options } : {}),
          ...(Array.isArray(block.items) ? { items: block.items } : {}),
        },
      ];
    });
  return form.sections.flatMap((section) =>
    collect(section.formSection.fields as unknown[] | null | undefined),
  );
};

const YES: StaticTranslationString = { de: 'Ja', en: 'Yes', fr: 'Oui' };
const NO: StaticTranslationString = { de: 'Nein', en: 'No', fr: 'Non' };

/** Fields the dashboard answers itself or that answer nothing worth showing back. */
const UNSHOWN_FIELDS = new Set(['hofSelection', 'message', 'ceviDbLogin']);

/** The answers of a submission in the order its form asks them, the empty ones left out. */
export const toAnswers = (
  fields: FormField[],
  values: Map<string, string>,
  files: ReadonlyMap<string, HofDashboardFile>,
  locale: Locale,
): HofDashboardAnswer[] =>
  fields.flatMap((field): HofDashboardAnswer[] => {
    const value = values.get(field.name);
    if (UNSHOWN_FIELDS.has(field.blockType) || value === undefined || value === '') return [];
    const base = { field: field.name, label: field.label };
    switch (field.blockType) {
      case 'fileUpload': {
        const handedIn = value
          .split(',')
          .map((id) => files.get(id.trim()))
          .filter((file) => file !== undefined);
        return handedIn.length === 0 ? [] : [{ ...base, kind: 'files', files: handedIn }];
      }
      case 'materialList': {
        const lines = parseMaterialAnswer(value) ?? [];
        return lines.length === 0
          ? []
          : [
              {
                ...base,
                kind: 'materials',
                materials: lines.map((line) => ({
                  id: line.id,
                  name: line.name ?? line.id,
                  section: line.section,
                  quantity: line.quantity,
                })),
              },
            ];
      }
      case 'checkbox': {
        return [{ ...base, kind: 'text', text: (value === 'true' ? YES : NO)[locale] }];
      }
      case 'select': {
        const labels = value
          .split(', ')
          .map(
            (chosen) => field.options?.find((option) => option.value === chosen)?.label ?? chosen,
          );
        return [{ ...base, kind: 'text', text: labels.join(', ') }];
      }
      default: {
        return [{ ...base, kind: 'text', text: value }];
      }
    }
  });

export interface StoredSubmission {
  id: string;
  form: string | { id: string };
  submissionData?: { field: string; value: string }[] | null;
  hofReviewStatus?: HofReviewStatus | null;
  hofFeedback?: string | null;
  hofFinal?: boolean | null;
  hofReviewLog?:
    | {
        changedAt: string;
        reviewerName?: string | null;
        status?: HofReviewChoice | null;
        feedback?: string | null;
        final?: boolean | null;
      }[]
    | null;
  approved?: boolean | null;
  submittedBy?: string | { id: string } | null;
  createdAt: string;
}

/**
 * Every change of a submission's review, oldest first, as what each change did. The stored log
 * (recordHofReview) keeps the whole answer after every change: the status, the final mark and
 * the feedback, which is the latest comment. A change did what differs from the one before it,
 * so the log written before comments were a thread of their own reads the same way.
 */
export const reviewLogOf = (
  submission: Pick<StoredSubmission, 'hofReviewLog'>,
): HofReviewLogEntry[] => {
  interface Answer {
    status: HofEntryStatus;
    final: boolean;
    feedback: string;
  }
  let before: Answer = { status: 'submitted', final: false, feedback: '' };
  return (submission.hofReviewLog ?? []).map((change): HofReviewLogEntry => {
    const after: Answer = {
      status: change.status ?? 'submitted',
      final: change.final === true,
      feedback: change.feedback ?? '',
    };
    const step: HofReviewLogEntry = {
      at: change.changedAt,
      by: change.reviewerName ?? '',
      status: after.status === before.status ? undefined : after.status,
      final: after.final === before.final ? undefined : after.final,
      comment: after.feedback === before.feedback ? undefined : after.feedback,
    };
    before = after;
    return step;
  });
};

/** Where a submission stands: accepted is the form builder's approval. */
export const statusOf = (
  submission: Pick<StoredSubmission, 'approved' | 'hofReviewStatus'>,
): HofEntryStatus =>
  submission.approved === true ? 'accepted' : (submission.hofReviewStatus ?? 'submitted');

/** The field that asks for the Hof; a form without one is not on the dashboard. */
export const hofFieldOf = (form: Pick<Form, 'sections'>): string | undefined =>
  fieldsOf(form).find((field) => field.blockType === 'hofSelection')?.name;

/** Whether a form closed at its due date and takes nothing anymore. */
export const isClosedAtDeadline = (
  settings: Form['hofDashboard'] | undefined,
  now: Date,
): boolean =>
  settings?.closesAtDeadline === true &&
  typeof settings.deadline === 'string' &&
  daysUntil(settings.deadline, now) < 0;

/**
 * The forms on the dashboard, read in `locale`: linked to one of its tabs, asking for the Hof,
 * and published in that language or in German, the fallback. A form not yet translated reads in
 * German, as the settings do, rather than vanishing with the Hof's submissions of it. A draft
 * skips validation, so a tab that no longer exists is checked here.
 */
export const findDashboardForms = async (payload: Payload, locale: Locale): Promise<Form[]> => {
  const [areas, linkedForms, publishedInGerman] = await Promise.all([
    getHofDashboardAreas(payload),
    payload.find({
      collection: 'forms',
      where: { 'hofDashboard.area': { exists: true } },
      locale,
      fallbackLocale: LOCALE.DE,
      depth: 0,
      limit: MAX_FORMS,
      pagination: false,
      overrideAccess: true,
    }),
    payload.find({
      collection: 'forms',
      where: { 'hofDashboard.area': { exists: true } },
      locale: LOCALE.DE,
      depth: 0,
      limit: MAX_FORMS,
      pagination: false,
      overrideAccess: true,
      select: { _localized_status: true },
    }),
  ]);
  const germanIds = new Set(
    publishedInGerman.docs.filter((form) => isPublished(form)).map((form) => form.id),
  );
  const areaIds = new Set(areas.map((area) => area.id));
  return linkedForms.docs.filter(
    (form) =>
      typeof form.hofDashboard?.area === 'string' &&
      areaIds.has(form.hofDashboard.area) &&
      (isPublished(form) || germanIds.has(form.id)) &&
      hofFieldOf(form) !== undefined,
  );
};

/** A form's title on the dashboard: the one set for it there, else the form's own. */
export const dashboardTitleOf = (form: Pick<Form, 'title' | 'hofDashboard'>): string => {
  const title = form.hofDashboard?.title;
  return typeof title === 'string' && title !== '' ? title : form.title;
};

/** The forms in the dashboard's order: an editor's first, those without a position after them. */
export const sortDashboardForms = <T extends Pick<Form, 'title' | 'hofDashboard'>>(
  forms: readonly T[],
  locale: Locale,
): T[] => {
  const positionOf = (form: T): number => form.hofDashboard?.position ?? Number.MAX_SAFE_INTEGER;
  return forms.toSorted((a, b) => {
    const byPosition = positionOf(a) - positionOf(b);
    return byPosition === 0
      ? dashboardTitleOf(a).localeCompare(dashboardTitleOf(b), locale)
      : byPosition;
  });
};

/**
 * The submissions that count for a Hof, newest first: of a form of versions only the newest,
 * of a form of entries every one.
 */
export const countedSubmissions = <T extends { form: string | { id: string } }>(
  form: Pick<Form, 'id' | 'hofDashboard'>,
  submissionsOfHof: readonly T[],
): T[] => {
  const own = submissionsOfHof.filter((submission) => idOf(submission.form) === form.id);
  return form.hofDashboard?.entries === 'entries' ? own : own.slice(0, 1);
};

/**
 * Whether accepting an area would change a submission that counts: not yet accepted, or for a
 * form of versions not yet final.
 */
export const needsAcceptance = (
  submission: { approved?: boolean | null; hofFinal?: boolean | null },
  versions: boolean,
): boolean => submission.approved !== true || (versions && submission.hofFinal !== true);

/** A block showing the Hof's answers of another form, as stored; a draft may miss anything. */
interface EarlierAnswersBlock {
  id: string;
  sourceFormId: string;
  titleField: string | undefined;
  answers: { field: string; label: string | undefined }[];
}

/** Every block of a form that shows the Hof's answers of another one. */
const earlierAnswersBlocksOf = (form: Pick<Form, 'sections'>): EarlierAnswersBlock[] => {
  type Block = NonNullable<Form['sections'][number]['formSection']['fields']>[number];
  const collect = (fields: Block[] | null | undefined): EarlierAnswersBlock[] =>
    (fields ?? []).flatMap((block): EarlierAnswersBlock[] => {
      if (block.blockType === 'conditionedBlock') return collect(block.fields);
      if (block.blockType !== 'earlierAnswers') return [];
      const sourceFormId = idOf(block.sourceForm);
      if (typeof block.id !== 'string' || sourceFormId === undefined) return [];
      return [
        {
          id: block.id,
          sourceFormId,
          titleField: block.titleField ?? undefined,
          answers: ((block.answers as typeof block.answers | undefined) ?? []).map(
            ({ field, label }) => ({
              field,
              label: label === null || label === '' ? undefined : label,
            }),
          ),
        },
      ];
    });
  return form.sections.flatMap((section) => collect(section.formSection.fields));
};

/**
 * What the Hof answered in other forms, by the id of the block showing it. A submission leaves
 * here with the answers the block names and no others: the rest may be personal data.
 */
const findEarlierAnswers = async (
  payload: Payload,
  hofId: string,
  forms: readonly Form[],
  locale: Locale,
): Promise<Map<string, EarlierSubmission[]>> => {
  const blocks = forms.flatMap((form) => earlierAnswersBlocksOf(form));
  if (blocks.length === 0) return new Map();
  const sourceIds = [...new Set(blocks.map((block) => block.sourceFormId))];
  const [sourceForms, submissions] = await Promise.all([
    payload.find({
      collection: 'forms',
      where: { id: { in: sourceIds } },
      locale,
      fallbackLocale: LOCALE.DE,
      depth: 0,
      limit: sourceIds.length,
      pagination: false,
      overrideAccess: true,
      select: { sections: true },
    }),
    payload.find({
      collection: 'form-submissions',
      where: { and: [{ hof: { equals: hofId } }, { form: { in: sourceIds } }] },
      depth: 0,
      sort: '-createdAt',
      limit: MAX_SUBMISSIONS,
      pagination: false,
      overrideAccess: true,
      select: { form: true, submissionData: true },
    }),
  ]);
  const fieldsBySource = new Map(sourceForms.docs.map((form) => [form.id, fieldsOf(form)]));

  return new Map(
    blocks.map((block): [string, EarlierSubmission[]] => {
      const sourceFields = fieldsBySource.get(block.sourceFormId) ?? [];
      const shownFields = block.answers.flatMap(({ field, label }) => {
        const source = sourceFields.find(({ name }) => name === field);
        return source === undefined ? [] : [{ ...source, label: label ?? source.label }];
      });
      return [
        block.id,
        submissions.docs
          .filter((submission) => idOf(submission.form) === block.sourceFormId)
          .map((submission) => {
            const values = new Map(
              (submission.submissionData ?? []).map(({ field, value }) => [field, value]),
            );
            const title = block.titleField === undefined ? '' : values.get(block.titleField);
            return {
              id: submission.id,
              title: title === '' ? undefined : title,
              answers: toAnswers(shownFields, values, new Map(), locale).flatMap((answer) =>
                answer.kind === 'text'
                  ? [{ field: answer.field, label: answer.label, text: answer.text }]
                  : [],
              ),
            };
          }),
      ];
    }),
  );
};

/** The form, trimmed to what its block renders, as the page would hand it over. */
const toRenderedForm = (form: Form): ExtendedFormType =>
  ({
    id: form.id,
    title: form.title,
    autocomplete: form.autocomplete,
    fileUploadLimitMB: form.fileUploadLimitMB,
    sections: form.sections,
    submitButtonLabel: form.submitButtonLabel,
    confirmationType: form.confirmationType,
    confirmationMessage: form.confirmationMessage,
    redirect: form.redirect,
    _localized_status: { published: true },
  }) as unknown as ExtendedFormType;

/**
 * Everything one Hof's dashboard shows: the forms linked to it with the Hof's submissions of
 * them, the camp's deadlines, the Hof's responsible people and the documents. The caller has checked
 * that the user may open the Hof; everything here reads with `overrideAccess`, narrowed to it.
 */
export const getHofDashboardData = async (
  hofId: string,
  locale: Locale,
  isReviewer: boolean,
): Promise<HofDashboardData> => {
  const payload = await getPayload({ config });

  const [hof, settings, forms, areas] = await Promise.all([
    payload.findByID({
      collection: 'hoefe',
      id: hofId,
      depth: 0,
      overrideAccess: true,
      select: { name: true, groupId: true, addressManagerEmails: true, addressManagers: true },
    }) as Promise<
      Pick<Hof, 'id' | 'name' | 'groupId' | 'addressManagerEmails' | 'addressManagers'>
    >,
    payload.findGlobal({
      slug: 'hof-dashboard-settings',
      locale,
      fallbackLocale: LOCALE.DE,
      depth: 1,
      populate: {
        documents: {
          title: true,
          filename: true,
          url: true,
          filesize: true,
          mimeType: true,
          updatedAt: true,
          pdfThumbnailUrl: true,
        },
      },
      overrideAccess: true,
    }),
    findDashboardForms(payload, locale),
    getHofDashboardAreas(payload),
  ]);

  const submissions = (
    forms.length === 0
      ? { docs: [], totalDocs: 0 }
      : await payload.find({
          collection: 'form-submissions',
          where: {
            and: [{ hof: { equals: hofId } }, { form: { in: forms.map((form) => form.id) } }],
          },
          depth: 0,
          sort: '-createdAt',
          limit: MAX_SUBMISSIONS,
          overrideAccess: true,
          select: {
            form: true,
            submissionData: true,
            hofReviewStatus: true,
            hofFeedback: true,
            hofReviewLog: true,
            hofFinal: true,
            approved: true,
            submittedBy: true,
            createdAt: true,
          },
        })
  ) as { docs: StoredSubmission[]; totalDocs: number };
  // a reviewer hands nothing in, so there is nothing to confirm
  const earlierAnswers = isReviewer
    ? new Map<string, EarlierSubmission[]>()
    : await findEarlierAnswers(payload, hofId, forms, locale);
  const submitterNames = await namesOfUsers(
    payload,
    submissions.docs.flatMap((submission) => idOf(submission.submittedBy) ?? []),
  );
  if (submissions.totalDocs > submissions.docs.length) {
    logger.warn('A Hof has more submissions than its dashboard shows', {
      'hof_dashboard.hof_id': hofId,
      'hof_dashboard.submissions': submissions.totalDocs,
    });
  }

  const fieldsByForm = new Map(forms.map((form) => [form.id, fieldsOf(form)]));
  const fileIds = submissions.docs.flatMap((submission) => {
    const fields = fieldsByForm.get(idOf(submission.form) ?? '') ?? [];
    const fileFields = new Set(
      fields.filter((field) => field.blockType === 'fileUpload').map((field) => field.name),
    );
    return (submission.submissionData ?? [])
      .filter((answer) => fileFields.has(answer.field))
      .flatMap((answer) => answer.value.split(',').map((id) => id.trim()))
      .filter((id) => id !== '');
  });
  const { docs: storedFiles } =
    fileIds.length === 0
      ? { docs: [] }
      : await payload.find({
          collection: 'form_collection',
          // An answer names its files by id, and anyone can write any id into it: only a file
          // that belongs to one of these submissions shows, so no other Hof's file is listed.
          where: {
            and: [
              { id: { in: fileIds } },
              { formSubmission: { in: submissions.docs.map((submission) => submission.id) } },
            ],
          },
          depth: 0,
          limit: fileIds.length,
          pagination: false,
          overrideAccess: true,
          select: {
            originalFilename: true,
            filename: true,
            filesize: true,
            mimeType: true,
            formSubmission: true,
          },
        });
  // by submission, so an answer only finds the files of its own submission
  const filesBySubmission = new Map<string, Map<string, HofDashboardFile>>();
  for (const file of storedFiles) {
    const submissionId = idOf(file.formSubmission);
    if (submissionId === undefined) continue;
    const ofSubmission = filesBySubmission.get(submissionId) ?? new Map<string, HofDashboardFile>();
    ofSubmission.set(file.id, {
      id: file.id,
      name: file.originalFilename ?? file.filename ?? file.id,
      // served by the route that checks the Hof, not by Payload's own file URL
      url: `/api/form-file/${file.id}`,
      size: file.filesize ?? undefined,
      mimeType: file.mimeType ?? undefined,
    });
    filesBySubmission.set(submissionId, ofSubmission);
  }

  const now = new Date();
  const dashboardForms: HofDashboardForm[] = sortDashboardForms(forms, locale).flatMap(
    (form): HofDashboardForm[] => {
      const settingsOfForm = form.hofDashboard;
      const area = settingsOfForm?.area;
      const fields = fieldsByForm.get(form.id) ?? [];
      const hofField = fields.find((field) => field.blockType === 'hofSelection')?.name;
      if (area === undefined || area === null || hofField === undefined) return [];

      const mode = settingsOfForm?.entries ?? 'versions';
      const own = submissions.docs.filter((submission) => idOf(submission.form) === form.id);
      const entries = own.map((submission, index): HofDashboardEntry => {
        const values = new Map(
          (submission.submissionData ?? []).map((answer) => [answer.field, answer.value]),
        );
        const status = statusOf(submission);
        const titleField = settingsOfForm?.titleField;
        const title =
          typeof titleField === 'string' && titleField !== '' ? values.get(titleField) : undefined;
        return {
          id: submission.id,
          submittedAt: submission.createdAt,
          title: title === '' ? undefined : title,
          status,
          submittedBy: submitterNames.get(idOf(submission.submittedBy) ?? ''),
          answers: toAnswers(
            fields,
            values,
            filesBySubmission.get(submission.id) ?? new Map<string, HofDashboardFile>(),
            locale,
          ),
          reviewStatus: status === 'submitted' ? undefined : status,
          final: submission.hofFinal === true,
          // the Hof follows who answered what and when as the Ressort does
          reviewLog: reviewLogOf(submission),
          // only the version that counts; an earlier one is what the Ressort answered on.
          // A reviewer answers a submission; taking it back is the Hof's.
          withdrawable:
            !isReviewer &&
            status === 'submitted' &&
            submission.hofFinal !== true &&
            (mode === 'entries' || index === 0),
        };
      });

      const newest = own[0];
      const initialValues = Object.fromEntries(
        fields
          .filter((field) => field.blockType === 'materialList')
          .flatMap((field) => {
            const stored = newest?.submissionData?.find((answer) => answer.field === field.name);
            // only lines the list still offers: a removed one would be refused on sending
            const listed = new Set(field.items?.map((item) => item.id));
            const lines = (parseMaterialAnswer(stored?.value) ?? []).filter((line) =>
              listed.has(line.id),
            );
            return lines.length === 0 ? [] : [[field.name, serializeMaterialAnswer(lines)]];
          }),
      );
      const deadline = settingsOfForm?.deadline ?? undefined;
      return [
        {
          id: form.id,
          area,
          title: dashboardTitleOf(form),
          description: settingsOfForm?.description ?? undefined,
          deadline,
          closed: isClosedAtDeadline(settingsOfForm, now),
          finalized: mode === 'versions' && own[0]?.hofFinal === true,
          mode,
          hofField,
          initialValues,
          earlierAnswers: Object.fromEntries(
            earlierAnswersBlocksOf(form).map(({ id }) => [id, earlierAnswers.get(id) ?? []]),
          ),
          form: toRenderedForm(form),
          entries,
        },
      ];
    },
  );

  const deadlines: HofDashboardDeadline[] = (settings.deadlines ?? [])
    .toSorted((a, b) => a.date.localeCompare(b.date))
    .map((deadline, index) => ({
      id: deadline.id ?? String(index),
      date: deadline.date,
      title: deadline.title,
      area: deadline.area,
    }));

  const documents: HofDashboardDocument[] = (settings.documents ?? []).flatMap((entry) => {
    const document = entry.document;
    // a document without a file behind it has nothing to download
    if (typeof document !== 'object' || typeof document.url !== 'string') return [];
    return [
      {
        id: document.id,
        title: document.title ?? document.filename ?? document.id,
        url: document.url,
        filesize: document.filesize ?? undefined,
        area: entry.area ?? undefined,
        filename: document.filename ?? undefined,
        mimeType: document.mimeType ?? undefined,
        updatedAt: document.updatedAt,
        pdfThumbnailUrl: document.pdfThumbnailUrl ?? undefined,
      },
    ];
  });

  return {
    hof: { id: hof.id, name: hof.name },
    responsible: await findResponsible(payload, hof),
    areas,
    deadlines,
    forms: dashboardForms,
    documents,
    isReviewer,
  };
};
