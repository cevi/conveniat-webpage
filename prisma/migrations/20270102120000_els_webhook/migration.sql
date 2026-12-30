-- CreateTable
CREATE TABLE "EmergencyWebhook" (
    "chatId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "sentRevision" INTEGER NOT NULL DEFAULT 0,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leaseUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmergencyWebhook_pkey" PRIMARY KEY ("chatId")
);

-- CreateIndex
CREATE INDEX "EmergencyWebhook_nextAttemptAt_idx" ON "EmergencyWebhook"("nextAttemptAt");

-- AddForeignKey
ALTER TABLE "EmergencyWebhook" ADD CONSTRAINT "EmergencyWebhook_chatId_fkey" FOREIGN KEY ("chatId") REFERENCES "Chat"("uuid") ON DELETE CASCADE ON UPDATE CASCADE;
