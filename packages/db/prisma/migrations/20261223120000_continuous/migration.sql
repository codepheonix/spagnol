-- Update 010: continuous discovery, the technology knowledge base, the editorial director's briefs, the rolling calendar,
-- performance reviews and per-account publishing policies. Row level security on; the platform's public roles hold nothing.
-- CreateTable
CREATE TABLE "DiscoveryRun" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "cycle" TEXT NOT NULL,
    "trigger" TEXT NOT NULL DEFAULT 'schedule',
    "status" TEXT NOT NULL,
    "found" INTEGER NOT NULL DEFAULT 0,
    "added" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "at" TIMESTAMP(3) NOT NULL,
    "simulated" BOOLEAN NOT NULL DEFAULT false,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "DiscoveryRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TechSubject" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "aliases" TEXT[],
    "watch" JSONB NOT NULL DEFAULT '{}',
    "origin" TEXT NOT NULL DEFAULT 'default',
    "lastCheckedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TechSubject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TechFact" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "statement" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "sourceTitle" TEXT NOT NULL,
    "sourceUrl" TEXT NOT NULL,
    "observedAt" TIMESTAMP(3) NOT NULL,
    "timeSensitive" BOOLEAN NOT NULL DEFAULT false,
    "supersededAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TechFact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EditorialBrief" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "subjectSlug" TEXT,
    "series" TEXT,
    "lessonNumber" INTEGER,
    "level" TEXT NOT NULL,
    "audience" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "form" TEXT NOT NULL,
    "durationSec" INTEGER NOT NULL DEFAULT 60,
    "why" TEXT NOT NULL DEFAULT '',
    "demonstrations" TEXT NOT NULL DEFAULT '',
    "method" TEXT NOT NULL DEFAULT '',
    "hook" TEXT NOT NULL DEFAULT '',
    "sources" JSONB NOT NULL DEFAULT '[]',
    "status" TEXT NOT NULL DEFAULT 'proposed',
    "holdReason" TEXT,
    "breaking" BOOLEAN NOT NULL DEFAULT false,
    "campaignId" TEXT,
    "dayKey" TEXT NOT NULL,
    "simulated" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EditorialBrief_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CalendarEntry" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,
    "platform" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "accountId" TEXT,
    "briefId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'open',
    "bumpedBriefId" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CalendarEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PerformanceReview" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "briefId" TEXT,
    "postTargetId" TEXT,
    "platform" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "checkpoint" TEXT NOT NULL,
    "metrics" JSONB NOT NULL,
    "source" TEXT NOT NULL,
    "test" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PerformanceReview_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PublishingPolicy" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "socialAccountId" TEXT NOT NULL,
    "mode" TEXT NOT NULL DEFAULT 'approval',
    "paused" BOOLEAN NOT NULL DEFAULT false,
    "maxPerDay" INTEGER NOT NULL DEFAULT 1,
    "autoCategories" TEXT[],
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PublishingPolicy_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DiscoveryRun_brandId_provider_startedAt_idx" ON "DiscoveryRun"("brandId", "provider", "startedAt");

-- CreateIndex
CREATE INDEX "DiscoveryRun_brandId_startedAt_idx" ON "DiscoveryRun"("brandId", "startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "TechSubject_brandId_slug_key" ON "TechSubject"("brandId", "slug");

-- CreateIndex
CREATE INDEX "TechFact_subjectId_observedAt_idx" ON "TechFact"("subjectId", "observedAt");

-- CreateIndex
CREATE UNIQUE INDEX "TechFact_brandId_key_key" ON "TechFact"("brandId", "key");

-- CreateIndex
CREATE INDEX "EditorialBrief_brandId_status_idx" ON "EditorialBrief"("brandId", "status");

-- CreateIndex
CREATE INDEX "EditorialBrief_brandId_series_lessonNumber_idx" ON "EditorialBrief"("brandId", "series", "lessonNumber");

-- CreateIndex
CREATE INDEX "CalendarEntry_brandId_at_idx" ON "CalendarEntry"("brandId", "at");

-- CreateIndex
CREATE UNIQUE INDEX "CalendarEntry_brandId_platform_language_at_key" ON "CalendarEntry"("brandId", "platform", "language", "at");

-- CreateIndex
CREATE INDEX "PerformanceReview_brandId_platform_checkpoint_idx" ON "PerformanceReview"("brandId", "platform", "checkpoint");

-- CreateIndex
CREATE UNIQUE INDEX "PublishingPolicy_socialAccountId_key" ON "PublishingPolicy"("socialAccountId");

-- AddForeignKey
ALTER TABLE "DiscoveryRun" ADD CONSTRAINT "DiscoveryRun_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TechSubject" ADD CONSTRAINT "TechSubject_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TechFact" ADD CONSTRAINT "TechFact_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TechFact" ADD CONSTRAINT "TechFact_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "TechSubject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EditorialBrief" ADD CONSTRAINT "EditorialBrief_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CalendarEntry" ADD CONSTRAINT "CalendarEntry_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CalendarEntry" ADD CONSTRAINT "CalendarEntry_briefId_fkey" FOREIGN KEY ("briefId") REFERENCES "EditorialBrief"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PerformanceReview" ADD CONSTRAINT "PerformanceReview_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublishingPolicy" ADD CONSTRAINT "PublishingPolicy_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "DiscoveryRun" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TechSubject" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TechFact" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "EditorialBrief" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CalendarEntry" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PerformanceReview" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PublishingPolicy" ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "DiscoveryRun" FROM anon;
    REVOKE ALL ON TABLE "TechSubject" FROM anon;
    REVOKE ALL ON TABLE "TechFact" FROM anon;
    REVOKE ALL ON TABLE "EditorialBrief" FROM anon;
    REVOKE ALL ON TABLE "CalendarEntry" FROM anon;
    REVOKE ALL ON TABLE "PerformanceReview" FROM anon;
    REVOKE ALL ON TABLE "PublishingPolicy" FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE "DiscoveryRun" FROM authenticated;
    REVOKE ALL ON TABLE "TechSubject" FROM authenticated;
    REVOKE ALL ON TABLE "TechFact" FROM authenticated;
    REVOKE ALL ON TABLE "EditorialBrief" FROM authenticated;
    REVOKE ALL ON TABLE "CalendarEntry" FROM authenticated;
    REVOKE ALL ON TABLE "PerformanceReview" FROM authenticated;
    REVOKE ALL ON TABLE "PublishingPolicy" FROM authenticated;
  END IF;
END $$;
