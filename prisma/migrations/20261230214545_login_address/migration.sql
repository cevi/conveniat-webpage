-- CreateTable
CREATE TABLE "LoginAddress" (
    "auditEventId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ip" TEXT NOT NULL,

    CONSTRAINT "LoginAddress_pkey" PRIMARY KEY ("auditEventId")
);

-- CreateIndex
CREATE INDEX "LoginAddress_createdAt_idx" ON "LoginAddress"("createdAt");
