import { getURLForLinkField } from '@/features/payload-cms/payload-cms/utils/link-field-logic';
import type { Locale } from '@/types/types';
import type { CollectionSlug, Payload } from 'payload';

/** The most targets one announcement points to; more would bury its text. */
export const MAX_ANNOUNCEMENT_TARGETS = 3;

/** The collections an announcement can point to, and what the chat calls their documents. */
const targetKinds = {
  'camp-schedule-entry': 'block',
  'helper-shifts': 'shift',
  'camp-map-annotations': 'place',
  'generic-page': 'page',
} as const satisfies Partial<Record<CollectionSlug, string>>;

type TargetCollection = keyof typeof targetKinds;

export const ANNOUNCEMENT_TARGET_COLLECTIONS = Object.keys(targetKinds) as TargetCollection[];

/**
 * A target of an announcement as it was when the announcement was sent, stored inside the chat
 * message payload. The chat shows the live data where the phone has it, and compares it with
 * this copy to tell that a time or a place changed since, or that the target was deleted.
 */
export interface AnnouncementTargetPayload {
  kind: (typeof targetKinds)[TargetCollection];
  id: string;
  title: string;
  date?: string;
  time?: string;
  /** Where to be: the meeting point of a shift, otherwise the name of the place. */
  place?: string;
  /** The place on the camp map, to compare it independent of the language of its name. */
  placeId?: string;
  /** The address of a page, relative to the app host. */
  path?: string;
}

interface TargetReference {
  relationTo: TargetCollection;
  id: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/** The chosen targets, whether Payload populated them or not; a draft may hold anything. */
const toReferences = (value: unknown): TargetReference[] => {
  if (!Array.isArray(value)) return [];
  return value
    .flatMap((entry: unknown): TargetReference[] => {
      if (!isRecord(entry)) return [];
      const { relationTo, value: target } = entry;
      const id = isRecord(target) ? target['id'] : target;
      return typeof relationTo === 'string' && relationTo in targetKinds && typeof id === 'string'
        ? [{ relationTo: relationTo as TargetCollection, id }]
        : [];
    })
    .slice(0, MAX_ANNOUNCEMENT_TARGETS);
};

const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value !== '' ? value : undefined;

const toTargetPayload = (
  { relationTo, id }: TargetReference,
  document_: Record<string, unknown>,
  locale: Locale,
): AnnouncementTargetPayload | undefined => {
  const content = isRecord(document_['content']) ? document_['content'] : {};
  const title = text(relationTo === 'generic-page' ? content['pageTitle'] : document_['title']);
  if (title === undefined) return undefined;

  const kind = targetKinds[relationTo];
  if (relationTo === 'generic-page') {
    const path = getURLForLinkField(
      { type: 'reference', reference: { relationTo, value: document_ as never } },
      locale,
    );
    return path === undefined ? undefined : { kind, id, title, path };
  }

  const timeslot = isRecord(document_['timeslot']) ? document_['timeslot'] : {};
  const location = isRecord(document_['location']) ? document_['location'] : {};
  const facts = {
    date: text(timeslot['date']),
    time: text(timeslot['time']),
    place: text(document_['meetingPoint']) ?? text(location['title']),
    placeId: text(location['id']),
  };
  return {
    kind,
    id,
    title,
    ...(Object.fromEntries(
      Object.entries(facts).filter(([, value]) => value !== undefined),
    ) as Partial<AnnouncementTargetPayload>),
  };
};

/**
 * Loads the targets of an announcement in one language, in the order the editor chose. A target
 * that was deleted in the meantime is left out.
 *
 * @param payload the Payload instance used to resolve the documents
 * @param targets the raw value of the announcement's `targets` field
 * @param locale the language of the titles and addresses, German where there is none
 */
export const loadAnnouncementTargets = async (
  payload: Payload,
  targets: unknown,
  locale: Locale,
): Promise<AnnouncementTargetPayload[]> => {
  const references = toReferences(targets);
  const documents = new Map<string, Record<string, unknown>>();
  await Promise.all(
    [...new Set(references.map(({ relationTo }) => relationTo))].map(async (collection) => {
      const { docs } = await payload.find({
        collection,
        where: {
          id: {
            in: references
              .filter(({ relationTo }) => relationTo === collection)
              .map(({ id }) => id),
          },
        },
        locale,
        fallbackLocale: 'de',
        // the name of the place
        depth: 1,
        pagination: false,
      });
      for (const document_ of docs) {
        documents.set(
          `${collection}/${document_.id}`,
          document_ as unknown as Record<string, unknown>,
        );
      }
    }),
  );

  return references.flatMap((reference) => {
    const document_ = documents.get(`${reference.relationTo}/${reference.id}`);
    const target =
      document_ === undefined ? undefined : toTargetPayload(reference, document_, locale);
    return target === undefined ? [] : [target];
  });
};
