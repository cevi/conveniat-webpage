import { enabledLocales, LOCALE } from '@/features/payload-cms/payload-cms/locales';
import type { Locale } from '@/types/types';
import { i18nConfig } from '@/types/types';
import type { BasePayload } from 'payload';

const localeCodes = new Set<string>(Object.values(LOCALE));

/**
 * The address a form redirected to, for one language.
 *
 * Before the field was localized one address served every language, and an internal one without a
 * prefix was resolved by the reader's locale cookie. The address decides the language now, so a
 * French and an English submitter get the address under their own prefix, where the page route
 * moves on to the page's slug in that language, as the language switchers rely on. Addresses of
 * other sites and ones that already name a language stay as they were entered.
 *
 * @param url the address as it was stored
 * @param locale the language to give it for
 */
export const redirectUrlForLocale = (url: string, locale: Locale): string => {
  if (locale === i18nConfig.defaultLocale) return url;
  if (!url.startsWith('/') || url.startsWith('//')) return url;

  const rest = url.slice(1);
  const firstSegment = rest.split(/[/?#]/)[0] ?? '';
  if (localeCodes.has(firstSegment)) return url;

  if (rest === '') return `/${locale}`;
  return rest.startsWith('?') || rest.startsWith('#') ? `/${locale}${rest}` : `/${locale}/${rest}`;
};

type MongoCollection = BasePayload['db']['collections'][string]['collection'];

/** Localizes the redirect address of one Mongo collection and counts the documents it changed and the ones that failed. */
const migrateCollection = async (
  payload: BasePayload,
  name: string,
  collection: MongoCollection,
  prefix: '' | 'version.',
): Promise<{ migrated: number; failed: number }> => {
  const path = `${prefix}redirect.url`;
  // a plain string is an address stored before the field was localized
  const cursor = collection.find({ [path]: { $type: 'string' } }, { projection: { [path]: 1 } });
  let migrated = 0;
  let failed = 0;

  for await (const document of cursor) {
    const stored: unknown = prefix === '' ? document : document['version'];
    const url = (stored as { redirect?: { url?: unknown } } | undefined)?.redirect?.url;
    if (typeof url !== 'string') continue;

    const localized = Object.fromEntries(
      enabledLocales.map((locale) => [locale, redirectUrlForLocale(url, locale)]),
    );
    try {
      // the raw driver, so an older version is not cast against the current schema
      await collection.updateOne({ _id: document._id }, { $set: { [path]: localized } });
      migrated += 1;
    } catch (error: unknown) {
      failed += 1;
      payload.logger.error(
        { err: error, source: name, id: String(document._id) },
        'Failed to localize the redirect address of a form document',
      );
    }
  }
  return { migrated, failed };
};

/**
 * Turns the plain redirect address of forms and their versions into one per enabled language.
 *
 * Without it, a localized field reads the plain string as no value in any language, so a form that
 * redirects would lose its target, and the field is required. Idempotent: an address that is
 * already localized is not a string and is left alone. A document that fails is logged, the others
 * are still migrated, and then the migration fails, so Payload does not record it as done and the
 * next start retries the documents that still hold a plain address.
 *
 * @param payload The Payload instance.
 */
export const migrateFormRedirectUrls = async (payload: BasePayload): Promise<void> => {
  const forms = payload.db.collections['forms'];
  const versions = payload.db.versions['forms'];

  const none = { migrated: 0, failed: 0 };
  const formResult =
    forms === undefined ? none : await migrateCollection(payload, 'forms', forms.collection, '');
  const versionResult =
    versions === undefined
      ? none
      : await migrateCollection(payload, 'forms (versions)', versions.collection, 'version.');

  payload.logger.info(
    { forms: formResult.migrated, versions: versionResult.migrated },
    `Localized the redirect address of ${String(formResult.migrated)} forms and ${String(versionResult.migrated)} versions`,
  );

  const failed = formResult.failed + versionResult.failed;
  if (failed > 0) {
    throw new Error(
      `Failed to localize the redirect address of ${String(failed)} form documents; the next start retries them.`,
    );
  }
};
