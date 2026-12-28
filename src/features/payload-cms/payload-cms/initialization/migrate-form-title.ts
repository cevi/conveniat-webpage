import { LOCALE } from '@/features/payload-cms/payload-cms/locales';
import {
  isFilledText,
  isTitlePerLanguage,
  oneFormTitle,
} from '@/features/payload-cms/payload-cms/plugins/form/one-form-title';
import type { BasePayload } from 'payload';

type MongoCollection = BasePayload['db']['collections'][string]['collection'];

/** The parts of a stored form the migration reads. */
interface StoredForm {
  title?: unknown;
  hofDashboard?: { area?: unknown; title?: unknown } | null;
}

interface Result {
  migrated: number;
  /** Changed by somebody else between reading and writing. */
  skipped: number;
  failed: number;
}

/**
 * The dashboard titles a form needs so the Hof dashboard keeps showing what it shows now, or
 * undefined when it needs none.
 *
 * Without a title of its own, the dashboard shows the internal one in the reader's language. A
 * French or English one that differs from the name kept would turn German there, so it becomes the
 * dashboard title of that language. A German dashboard title already stands in for a missing one.
 *
 * @param form the stored form, its title per language
 * @param kept the one name the form keeps
 */
export const dashboardTitlesToKeep = (
  form: StoredForm,
  kept: string | undefined,
): Record<string, unknown> | undefined => {
  const { title, hofDashboard } = form;
  if (!isTitlePerLanguage(title) || !isFilledText(hofDashboard?.area)) return undefined;
  const own = isTitlePerLanguage(hofDashboard.title) ? hofDashboard.title : {};
  if (isFilledText(own[LOCALE.DE])) return undefined;

  const added = [LOCALE.FR, LOCALE.EN].filter(
    (locale) => !isFilledText(own[locale]) && isFilledText(title[locale]) && title[locale] !== kept,
  );
  if (added.length === 0) return undefined;
  return { ...own, ...Object.fromEntries(added.map((locale) => [locale, title[locale]])) };
};

/** Gives the forms of one Mongo collection a single title. */
const migrateCollection = async (
  payload: BasePayload,
  name: string,
  collection: MongoCollection,
  prefix: '' | 'version.',
): Promise<Result> => {
  const titlePath = `${prefix}title`;
  const cursor = collection.find(
    { [titlePath]: { $type: 'object' } },
    {
      projection: {
        [titlePath]: 1,
        [`${prefix}hofDashboard.area`]: 1,
        [`${prefix}hofDashboard.title`]: 1,
      },
    },
  );
  const result: Result = { migrated: 0, skipped: 0, failed: 0 };

  for await (const document of cursor) {
    const form = (prefix === '' ? document : document['version']) as StoredForm;
    if (!isTitlePerLanguage(form.title)) continue;

    const kept = oneFormTitle(form.title);
    const dashboardTitles = dashboardTitlesToKeep(form, kept);
    const set = {
      ...(kept === undefined ? {} : { [titlePath]: kept }),
      ...(dashboardTitles === undefined
        ? {}
        : { [`${prefix}hofDashboard.title`]: dashboardTitles }),
    };
    const unset = {
      ...(kept === undefined ? { [titlePath]: '' } : {}),
      // worked out by comparing the title of each language
      ...(prefix === 'version.' ? { 'version._publishing_status_cache': '' } : {}),
    };
    try {
      // the raw driver, so an older version is not cast against the current schema; only while
      // the title is the one read above, so a save in between is not overwritten
      const { matchedCount } = await collection.updateOne(
        { _id: document._id, [titlePath]: form.title },
        {
          ...(Object.keys(set).length === 0 ? {} : { $set: set }),
          ...(Object.keys(unset).length === 0 ? {} : { $unset: unset }),
        },
      );
      if (matchedCount === 0) result.skipped += 1;
      else result.migrated += 1;
    } catch (error: unknown) {
      result.failed += 1;
      payload.logger.error(
        { err: error, source: name, id: String(document._id) },
        'Failed to give a form document a single title',
      );
    }
  }
  return result;
};

/**
 * Turns the title per language of every form into one name: live and trashed forms, drafts and
 * every stored version. Where the Hof dashboard shows the French or English one, it becomes the
 * form's dashboard title in that language.
 *
 * Idempotent: a title that is one name already is not an object and is left alone. A document that
 * fails is logged, the others are still migrated, and then the migration fails, so Payload does not
 * record it as done and the next start retries the documents left.
 *
 * @param payload The Payload instance.
 */
export const migrateFormTitles = async (payload: BasePayload): Promise<void> => {
  const forms = payload.db.collections['forms'];
  const versions = payload.db.versions['forms'];

  const none: Result = { migrated: 0, skipped: 0, failed: 0 };
  const formResult =
    forms === undefined ? none : await migrateCollection(payload, 'forms', forms.collection, '');
  const versionResult =
    versions === undefined
      ? none
      : await migrateCollection(payload, 'forms (versions)', versions.collection, 'version.');

  payload.logger.info(
    {
      forms: formResult.migrated,
      versions: versionResult.migrated,
      skipped: formResult.skipped + versionResult.skipped,
    },
    'Gave the forms and their versions a single title',
  );

  const failed = formResult.failed + versionResult.failed;
  if (failed > 0) {
    throw new Error(
      `Failed to give ${String(failed)} form documents a single title; the next start retries them.`,
    );
  }
};
