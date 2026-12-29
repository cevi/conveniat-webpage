import { LOCALE } from '@/features/payload-cms/payload-cms/locales';
import {
  getLocalizedFieldPaths,
  type LocalizedFieldReference,
} from '@/features/payload-cms/payload-cms/services/field-introspection';
import { bookkeepingAdmin } from '@/features/payload-cms/payload-cms/shared-fields/bookkeeping-admin';
import { createHash } from 'node:crypto';
import type { CollectionConfig, FieldHook, TextField } from 'payload';

/**
 * The name of the localized field that keeps, for a translation, which German text it was
 * published with. A fingerprint and not a time: German is also published for a changed date.
 */
export const TRANSLATED_FROM = '_translated_from';

/** Every value a path of `getLocalizedFieldPaths` leads to, `[]` standing for the rows of an array. */
const valuesAt = (value: unknown, [step, ...rest]: string[]): unknown[] => {
  if (step === undefined) return [value];
  if (step === '[]') return Array.isArray(value) ? value.flatMap((row) => valuesAt(row, rest)) : [];
  if (typeof value !== 'object' || value === null) return [];
  return valuesAt((value as Record<string, unknown>)[step], rest);
};

/**
 * The fingerprint of the German text of a document.
 *
 * @param references the localized text fields of the collection
 * @param document_ the document as it is stored, with localized fields keyed by locale
 */
export const fingerprintGermanText = (
  references: LocalizedFieldReference[],
  document_: unknown,
): string => {
  const texts = references.map(({ path }) =>
    valuesAt(document_, path).map(
      (text) => (text as Record<string, unknown> | null | undefined)?.[LOCALE.DE] ?? '',
    ),
  );
  return createHash('sha256').update(JSON.stringify(texts)).digest('hex').slice(0, 16);
};

/** Whether a document has any text of its own in a language. */
export const hasTextIn = (
  references: LocalizedFieldReference[],
  document_: unknown,
  locale: string,
): boolean =>
  references.some(({ path }) =>
    valuesAt(document_, path).some((text) => {
      const own = (text as Record<string, unknown> | null | undefined)?.[locale];
      return typeof own === 'string' && own.trim() !== '';
    }),
  );

/** The field behind the hint, see {@link TRANSLATED_FROM}. It is written when a language is published. */
export const translatedFromField = (fields: CollectionConfig['fields']): TextField => {
  const references = getLocalizedFieldPaths(fields);
  const rememberGermanText: FieldHook = ({ context, data, req, siblingDocWithLocales, value }) => {
    const published = (data?.['_localized_status'] as { published?: boolean } | undefined)
      ?.published;
    const isPublishing =
      data?.['_status'] === 'published' &&
      published === true &&
      context['isRestoringVersion'] !== true;
    if (!isPublishing || req.locale === LOCALE.DE) return value as unknown;
    return fingerprintGermanText(references, siblingDocWithLocales);
  };
  return {
    name: TRANSLATED_FROM,
    type: 'text',
    localized: true,
    admin: bookkeepingAdmin,
    access: { create: () => false, update: () => false },
    hooks: { beforeChange: [rememberGermanText] },
  };
};
