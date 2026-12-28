-- AlterEnum
BEGIN;
CREATE TYPE "ChatType_new" AS ENUM ('ONE_TO_ONE', 'GROUP', 'EMERGENCY', 'COURSE_GROUP', 'ANNOUNCEMENT', 'FORUM', 'FORUM_CONVERSATION');
ALTER TABLE "public"."Chat" ALTER COLUMN "type" DROP DEFAULT;
ALTER TABLE "Chat" ALTER COLUMN "type" TYPE "ChatType_new" USING ("type"::text::"ChatType_new");
ALTER TYPE "ChatType" RENAME TO "ChatType_old";
ALTER TYPE "ChatType_new" RENAME TO "ChatType";
DROP TYPE "public"."ChatType_old";
ALTER TABLE "Chat" ALTER COLUMN "type" SET DEFAULT 'GROUP';
COMMIT;

