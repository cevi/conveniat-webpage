import type { RouterOutputs } from '@/trpc/client';

/**
 * What the app knows about a block beside its content. A phone keeps it between visits, so a
 * field a later release added is missing until the server has answered once.
 */
type FullCourseStatus = NonNullable<RouterOutputs['schedule']['getCourseStatus']>;
type LaterField = 'chatMode' | 'chatShowsMembers' | 'editing';
export type CourseStatus = Omit<FullCourseStatus, LaterField> & {
  [Field in LaterField]?: FullCourseStatus[Field] | undefined;
};
