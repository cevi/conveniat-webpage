-- CreateTable
CREATE TABLE "UserBlock" (
    "ceviDbUuid" INTEGER NOT NULL,
    "userName" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "blockedByName" TEXT NOT NULL,

    CONSTRAINT "UserBlock_pkey" PRIMARY KEY ("ceviDbUuid")
);
