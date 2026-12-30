-- CreateTable
CREATE TABLE "Household" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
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
    "electricHeating" BOOLEAN NOT NULL DEFAULT false,
    "allowSpot" BOOLEAN NOT NULL DEFAULT true,
    "allowFixed" BOOLEAN NOT NULL DEFAULT true,
    "cashbackSites" TEXT[],

    CONSTRAINT "Household_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Contract" (
    "id" TEXT NOT NULL,
    "householdId" TEXT NOT NULL,
    "slot" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT '',
    "feeOre" INTEGER NOT NULL,
    "campaignFeeOre" INTEGER,
    "campaignUntil" DATE,
    "newFeeOre" INTEGER,
    "newFeeFrom" DATE,
    "energyType" TEXT,
    "energyMilli" INTEGER,
    "campaignMilli" INTEGER,
    "fixedUntil" DATE,
    "assigned" BOOLEAN NOT NULL DEFAULT false,
    "bindingUntil" DATE,
    "noticeDays" INTEGER NOT NULL DEFAULT 30,
    "exitFeeType" TEXT,
    "exitFeeOre" INTEGER,
    "dataGb" INTEGER,
    "startDate" DATE,
    "endDate" DATE,
    "sourceText" TEXT NOT NULL DEFAULT 'Din uppgift',
    "sourceUrl" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Contract_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProviderHistory" (
    "id" TEXT NOT NULL,
    "householdId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "endedAt" DATE NOT NULL,

    CONSTRAINT "ProviderHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Card" (
    "id" TEXT NOT NULL,
    "householdId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "bonusBp" INTEGER NOT NULL,
    "onEl" BOOLEAN NOT NULL DEFAULT true,
    "onMobil" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Card_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Offer" (
    "id" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "zones" TEXT[],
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
    "validFrom" DATE,
    "validUntil" DATE,
    "campaignUntil" DATE,
    "startFeeOre" INTEGER NOT NULL DEFAULT 0,
    "exitFeeType" TEXT,
    "exitFeeOre" INTEGER,
    "welcomeBonusOre" INTEGER NOT NULL DEFAULT 0,
    "welcomeMinMonths" INTEGER NOT NULL DEFAULT 0,
    "dataGb" INTEGER,
    "complaints" BOOLEAN NOT NULL DEFAULT false,
    "terms" TEXT NOT NULL DEFAULT '',
    "url" TEXT NOT NULL,
    "commission" BOOLEAN NOT NULL DEFAULT false,
    "fetchedAt" TIMESTAMP(3) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Offer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CashbackOffer" (
    "id" TEXT NOT NULL,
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
    "fetchedAt" TIMESTAMP(3) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "CashbackOffer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SpotMonth" (
    "zone" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "avgMilli" INTEGER NOT NULL,
    "days" INTEGER NOT NULL,
    "fetchedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SpotMonth_pkey" PRIMARY KEY ("zone","month")
);

-- CreateTable
CREATE TABLE "SyncRun" (
    "id" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "ok" BOOLEAN NOT NULL DEFAULT false,
    "count" INTEGER NOT NULL DEFAULT 0,
    "message" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "SyncRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CashbackClaim" (
    "id" TEXT NOT NULL,
    "householdId" TEXT NOT NULL,
    "contractId" TEXT,
    "site" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "amountOre" INTEGER NOT NULL,
    "paidOre" INTEGER,
    "orderedAt" DATE NOT NULL,
    "orderRef" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'FORVANTAD',
    "claimDays" INTEGER,
    "approvalDays" INTEGER,
    "keepUntil" DATE,
    "claimedAt" DATE,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CashbackClaim_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OwnSaving" (
    "id" TEXT NOT NULL,
    "householdId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "yearlyOre" INTEGER NOT NULL,

    CONSTRAINT "OwnSaving_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlanSnapshot" (
    "id" TEXT NOT NULL,
    "householdId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "likelyOre" INTEGER NOT NULL,
    "steps" JSONB NOT NULL,

    CONSTRAINT "PlanSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SentNotice" (
    "key" TEXT NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SentNotice_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "Offer_category_active_idx" ON "Offer"("category", "active");

-- CreateIndex
CREATE INDEX "SyncRun_sourceId_startedAt_idx" ON "SyncRun"("sourceId", "startedAt");

-- AddForeignKey
ALTER TABLE "Contract" ADD CONSTRAINT "Contract_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProviderHistory" ADD CONSTRAINT "ProviderHistory_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Card" ADD CONSTRAINT "Card_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashbackClaim" ADD CONSTRAINT "CashbackClaim_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashbackClaim" ADD CONSTRAINT "CashbackClaim_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "Contract"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OwnSaving" ADD CONSTRAINT "OwnSaving_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanSnapshot" ADD CONSTRAINT "PlanSnapshot_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;
