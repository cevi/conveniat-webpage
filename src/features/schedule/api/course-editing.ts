import type { CampScheduleEntry } from '@/features/payload-cms/payload-types';
import { scheduleError } from '@/features/schedule/api/schedule-errors';
import type { Locale } from '@/types/types';
import {
  convertLexicalToMarkdown,
  convertMarkdownToLexical,
  isEditableAsMarkdown,
} from '@/utils/markdown-to-lexical';
import { createLogger } from '@/utils/server-logger';
import type { Payload } from 'payload';
import { ValidationError } from 'payload';

const logger = createLogger('schedule:course-editing');

/** One text of a block as its organisers edit it. */
export interface EditableText {
  markdown: string;
  /** the language an edit changes: the reader's where the text is translated, else German */
  locale: Locale;
  /** false where the text holds something the app would lose, see `isEditableAsMarkdown` */
  isEditable: boolean;
}

/** What the organisers of a block can change, and the state of the block they start from. */
export interface EditableCourse {
  updatedAt: string;
  locationId: string | undefined;
  description: EditableText;
  targetGroup: EditableText;
}

type RichText = CampScheduleEntry['description'] | null | undefined;
type Localized<T> = Partial<Record<Locale, T>> | null | undefined;

const editableTextOf = (
  text: Localized<RichText>,
  title: Localized<string>,
  reader: Locale,
): EditableText => {
  // a language without its own title cannot be saved, the title is required in each
  const isTranslated =
    (title?.[reader] ?? '') !== '' && convertLexicalToMarkdown(text?.[reader]).trim() !== '';
  const locale = isTranslated ? reader : 'de';
  return {
    markdown: convertLexicalToMarkdown(text?.[locale]),
    locale,
    isEditable: isEditableAsMarkdown(text?.[locale]),
  };
};

/** Reads the texts of a block in the language its organiser would change them in. */
export const getEditableCourse = async (
  payload: Payload,
  courseId: string,
  reader: Locale,
): Promise<EditableCourse> => {
  const course = await payload.findByID({
    collection: 'camp-schedule-entry',
    id: courseId,
    depth: 0,
    locale: 'all',
    select: { title: true, description: true, target_group: true, location: true, updatedAt: true },
  });
  // the types describe a document in one language
  const { title, description, target_group } = course as unknown as {
    title: Localized<string>;
    description: Localized<RichText>;
    target_group: Localized<RichText>;
  };
  return {
    updatedAt: course.updatedAt,
    locationId: typeof course.location === 'string' ? course.location : undefined,
    description: editableTextOf(description, title, reader),
    targetGroup: editableTextOf(target_group, title, reader),
  };
};

/** What an organiser changed. What they left alone is missing, and stays as it is stored. */
export interface CourseChanges {
  description?: { markdown: string; locale: Locale } | undefined;
  targetGroup?: { markdown: string; locale: Locale } | undefined;
  /** `null` takes the limit away */
  maxParticipants?: number | null | undefined;
  locationId?: string | undefined;
}

const isAboutLocation = (error: unknown): boolean =>
  error instanceof ValidationError && error.data.errors.some(({ path }) => path === 'location');

/** Saves what an organiser changed about their block, each text in the language they edited. */
export const saveCourseChanges = async (
  payload: Payload,
  courseId: string,
  editorId: string,
  { description, targetGroup, maxParticipants, locationId }: CourseChanges,
): Promise<void> => {
  const dataOf = new Map<Locale, Partial<CampScheduleEntry>>();
  const add = (locale: Locale, data: Partial<CampScheduleEntry>): void => {
    dataOf.set(locale, { ...dataOf.get(locale), ...data });
  };
  if (locationId !== undefined) add('de', { location: locationId });
  if (maxParticipants !== undefined) add('de', { participants_max: maxParticipants });
  if (description !== undefined) {
    add(description.locale, {
      description: convertMarkdownToLexical(
        description.markdown,
      ) as CampScheduleEntry['description'],
    });
  }
  if (targetGroup !== undefined) {
    add(targetGroup.locale, {
      target_group: convertMarkdownToLexical(targetGroup.markdown) as NonNullable<
        CampScheduleEntry['target_group']
      >,
    });
  }

  for (const [locale, data] of dataOf) {
    try {
      await payload.update({
        collection: 'camp-schedule-entry',
        id: courseId,
        locale,
        depth: 0,
        data: { ...data, lastEditedByUser: editorId },
      });
    } catch (error) {
      // the place was deleted, or is none a block can be at any more, since the app loaded it
      if (locationId !== undefined && isAboutLocation(error)) {
        throw scheduleError('BAD_REQUEST', 'placeNotAvailable');
      }
      throw error;
    }
  }
  logger.info('An organiser edited their block', {
    'course.id': courseId,
    'course.fields': [...dataOf.values()].flatMap((data) => Object.keys(data)).join(','),
  });
};
