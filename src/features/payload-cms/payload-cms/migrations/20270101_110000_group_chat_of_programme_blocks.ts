import prisma from '@/lib/db/prisma';
import { ChatType, CourseType } from '@/lib/prisma/enums';
import type { MigrateUpArgs } from '@payloadcms/db-mongodb';

/**
 * Gives every programme block its group chat setting: a block whose organisers opened a chat keeps
 * it as it is, where they alone write and everybody sees who is in it, and every other block has
 * none. Without it the default would close those chats the next time their block is saved.
 * Written on the raw collection, so that no block counts as edited.
 */
export async function up({ payload }: MigrateUpArgs): Promise<void> {
  const collection = payload.db.collections['camp-schedule-entry'];
  if (collection === undefined) return;

  const chats = await prisma.chat.findMany({
    where: {
      type: ChatType.COURSE_GROUP,
      courseType: CourseType.PROGRAM,
      courseId: { not: null },
      archivedAt: null,
    },
    select: { courseId: true },
  });
  // through the model, which turns the ids into the ObjectIds the collection is keyed by
  const withChat = await collection.updateMany(
    {
      _id: { $in: chats.map(({ courseId }) => courseId) },
      group_chat: { $exists: false },
      hide_participant_list: { $ne: true },
    },
    { $set: { group_chat: 'organisers', group_chat_members_visible: true } },
    { timestamps: false },
  );
  const { modifiedCount } = await collection.collection.updateMany(
    { group_chat: { $exists: false } },
    { $set: { group_chat: 'none', group_chat_members_visible: false } },
  );
  payload.logger.info(
    `Kept the group chat of ${String(withChat.modifiedCount)} programme blocks, none for ${String(modifiedCount)}`,
  );
}

/** Nothing to undo: code without the settings never reads them. */
export async function down(): Promise<void> {}
