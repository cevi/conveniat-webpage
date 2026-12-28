-- AlterTable
ALTER TABLE "User" ADD COLUMN     "pushAnnouncements" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "pushChats" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "pushForum" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "pushReminders" BOOLEAN NOT NULL DEFAULT true;
