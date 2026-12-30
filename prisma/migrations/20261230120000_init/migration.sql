-- CreateTable
CREATE TABLE "Household" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "mode" TEXT NOT NULL DEFAULT 'MAXA',
    "minGainOre" INTEGER NOT NULL DEFAULT 50000,
    "horizonMonths" INTEGER NOT NULL DEFAULT 24,
    "hourlyRateOre" INTEGER NOT NULL DEFAULT 0,
    "minutesPerSwitch" INTEGER NOT NULL DEFAULT 30,
    "maxBindingMonths" INTEGER NOT NULL DEFAULT 12,
    "campaignsRecur" BOOLEAN NOT NULL DEFAULT false,
    "avoidComplaints" BOOLEAN NOT NULL DEFAULT true,
    "zone" TEXT NOT NULL,
    "annualKwh" INTEGER NOT NULL,
    "kwhGuessed" BOOLEAN NOT NULL DEFAULT false,
    "importHash" TEXT,
    "electricHeating" BOOLEAN NOT NULL DEFAULT false,
    "allowSpot" BOOLEAN NOT NULL DEFAULT true,
    "allowFixed" BOOLEAN NOT NULL DEFAULT true,
    "cashbackSites" JSONB NOT NULL DEFAULT []
);

-- CreateTable
CREATE TABLE "Contract" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "householdId" TEXT NOT NULL,
    "slot" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT '',
    "feeOre" INTEGER NOT NULL,
    "campaignFeeOre" INTEGER,
    "campaignUntil" DATETIME,
    "newFeeOre" INTEGER,
    "newFeeFrom" DATETIME,
    "energyType" TEXT,
    "energyMilli" INTEGER,
    "campaignMilli" INTEGER,
    "fixedUntil" DATETIME,
    "assigned" BOOLEAN NOT NULL DEFAULT false,
    "bindingUntil" DATETIME,
    "noticeDays" INTEGER NOT NULL DEFAULT 30,
    "exitFeeType" TEXT,
    "exitFeeOre" INTEGER,
    "dataGb" REAL,
    "locked" BOOLEAN NOT NULL DEFAULT false,
    "note" TEXT NOT NULL DEFAULT '',
    "importRef" TEXT,
    "startDate" DATETIME,
    "endDate" DATETIME,
    "sourceText" TEXT NOT NULL DEFAULT 'Din uppgift',
    "sourceUrl" TEXT,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Contract_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ProviderHistory" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "householdId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "endedAt" DATETIME NOT NULL,
    CONSTRAINT "ProviderHistory_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Card" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "householdId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "bonusBp" INTEGER NOT NULL,
    "onEl" BOOLEAN NOT NULL DEFAULT true,
    "onMobil" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "Card_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Offer" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sourceId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "zones" JSONB NOT NULL DEFAULT [],
    "feeOre" INTEGER NOT NULL,
    "campaignFeeOre" INTEGER,
    "campaignMonths" INTEGER,
    "energyType" TEXT,
    "energyMilli" INTEGER,
    "campaignMilli" INTEGER,
    "bindingMonths" INTEGER NOT NULL DEFAULT 0,
    "noticeDays" INTEGER NOT NULL DEFAULT 30,
    "newCustomersOnly" BOOLEAN NOT NULL DEFAULT false,
    "quarantineMonths" INTEGER,
    "validFrom" DATETIME,
    "validUntil" DATETIME,
    "campaignUntil" DATETIME,
    "startFeeOre" INTEGER NOT NULL DEFAULT 0,
    "exitFeeType" TEXT,
    "exitFeeOre" INTEGER,
    "welcomeBonusOre" INTEGER NOT NULL DEFAULT 0,
    "welcomeMinMonths" INTEGER NOT NULL DEFAULT 0,
    "dataGb" REAL,
    "complaints" BOOLEAN NOT NULL DEFAULT false,
    "terms" TEXT NOT NULL DEFAULT '',
    "url" TEXT NOT NULL,
    "commission" BOOLEAN NOT NULL DEFAULT false,
    "fetchedAt" DATETIME NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true
);

-- CreateTable
CREATE TABLE "CashbackOffer" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sourceId" TEXT NOT NULL,
    "site" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "amountOre" INTEGER NOT NULL,
    "newCustomersOnly" BOOLEAN NOT NULL DEFAULT true,
    "minActiveMonths" INTEGER NOT NULL DEFAULT 0,
    "stackable" BOOLEAN NOT NULL DEFAULT false,
    "oncePerMember" BOOLEAN NOT NULL DEFAULT true,
    "excludesCampaign" BOOLEAN NOT NULL DEFAULT false,
    "approvalDays" INTEGER,
    "claimDays" INTEGER,
    "terms" TEXT NOT NULL DEFAULT '',
    "url" TEXT NOT NULL,
    "fetchedAt" DATETIME NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true
);

-- CreateTable
CREATE TABLE "SpotMonth" (
    "zone" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "avgMilli" INTEGER NOT NULL,
    "days" INTEGER NOT NULL,
    "fetchedAt" DATETIME NOT NULL,

    PRIMARY KEY ("zone", "month")
);

-- CreateTable
CREATE TABLE "SyncRun" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sourceId" TEXT NOT NULL,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" DATETIME,
    "ok" BOOLEAN NOT NULL DEFAULT false,
    "count" INTEGER NOT NULL DEFAULT 0,
    "message" TEXT NOT NULL DEFAULT ''
);

-- CreateTable
CREATE TABLE "CashbackClaim" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "householdId" TEXT NOT NULL,
    "contractId" TEXT,
    "site" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "amountOre" INTEGER NOT NULL,
    "paidOre" INTEGER,
    "orderedAt" DATETIME NOT NULL,
    "orderRef" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'FORVANTAD',
    "claimDays" INTEGER,
    "approvalDays" INTEGER,
    "keepUntil" DATETIME,
    "claimedAt" DATETIME,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "CashbackClaim_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "CashbackClaim_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "Contract" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "OwnSaving" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "householdId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "yearlyOre" INTEGER NOT NULL,
    CONSTRAINT "OwnSaving_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PlanSnapshot" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "householdId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "likelyOre" INTEGER NOT NULL,
    "steps" JSONB NOT NULL,
    "notified" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "PlanSnapshot_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SentNotice" (
    "key" TEXT NOT NULL PRIMARY KEY,
    "sentAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "ImportedMail" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "householdId" TEXT NOT NULL,
    "receivedAt" DATETIME NOT NULL,
    "title" TEXT NOT NULL,
    "result" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ImportedMail_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "LoginAttempt" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE INDEX "Offer_category_active_idx" ON "Offer"("category", "active");

-- CreateIndex
CREATE INDEX "SyncRun_sourceId_startedAt_idx" ON "SyncRun"("sourceId", "startedAt");

