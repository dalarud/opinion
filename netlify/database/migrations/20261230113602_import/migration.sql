-- AlterTable
ALTER TABLE "Contract" ADD COLUMN     "importRef" TEXT,
ADD COLUMN     "locked" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "note" TEXT NOT NULL DEFAULT '',
ALTER COLUMN "dataGb" SET DATA TYPE DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "Household" ADD COLUMN     "importHash" TEXT,
ADD COLUMN     "kwhGuessed" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Offer" ALTER COLUMN "dataGb" SET DATA TYPE DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "PlanSnapshot" ADD COLUMN     "notified" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "ImportedMail" (
    "id" TEXT NOT NULL,
    "householdId" TEXT NOT NULL,
    "receivedAt" DATE NOT NULL,
    "title" TEXT NOT NULL,
    "result" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ImportedMail_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoginAttempt" (
    "id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LoginAttempt_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "ImportedMail" ADD CONSTRAINT "ImportedMail_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;
