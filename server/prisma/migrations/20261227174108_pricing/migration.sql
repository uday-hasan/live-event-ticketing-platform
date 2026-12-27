-- CreateTable
CREATE TABLE "Promotion" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "percent" INTEGER NOT NULL,
    "cutoffAt" TIMESTAMP(3) NOT NULL,
    "sectionNames" TEXT[],

    CONSTRAINT "Promotion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Coupon" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "percent" INTEGER NOT NULL,
    "capPoisha" INTEGER NOT NULL,
    "thresholdPoisha" INTEGER NOT NULL,
    "cutoffAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Coupon_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeeRule" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "percent" INTEGER NOT NULL,
    "minPoisha" INTEGER NOT NULL,
    "maxPoisha" INTEGER NOT NULL,

    CONSTRAINT "FeeRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VatRule" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "percent" INTEGER NOT NULL,

    CONSTRAINT "VatRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RefundTier" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "hours" INTEGER NOT NULL,
    "percent" INTEGER NOT NULL,

    CONSTRAINT "RefundTier_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Promotion_eventId_idx" ON "Promotion"("eventId");

-- CreateIndex
CREATE UNIQUE INDEX "Coupon_eventId_code_key" ON "Coupon"("eventId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "FeeRule_eventId_key" ON "FeeRule"("eventId");

-- CreateIndex
CREATE UNIQUE INDEX "VatRule_eventId_key" ON "VatRule"("eventId");

-- CreateIndex
CREATE INDEX "RefundTier_eventId_hours_idx" ON "RefundTier"("eventId", "hours");
