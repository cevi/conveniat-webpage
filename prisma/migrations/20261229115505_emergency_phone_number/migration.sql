-- CreateTable
CREATE TABLE "EmergencyPhoneNumber" (
    "userUuid" TEXT NOT NULL,
    "phoneNumber" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmergencyPhoneNumber_pkey" PRIMARY KEY ("userUuid")
);

-- AddForeignKey
ALTER TABLE "EmergencyPhoneNumber" ADD CONSTRAINT "EmergencyPhoneNumber_userUuid_fkey" FOREIGN KEY ("userUuid") REFERENCES "User"("uuid") ON DELETE CASCADE ON UPDATE CASCADE;
