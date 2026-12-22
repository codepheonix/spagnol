-- AlterTable
ALTER TABLE "VideoVariant" ADD COLUMN     "dryRun" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "storyboard" JSONB;

-- CreateTable
CREATE TABLE "VideoReference" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "url" TEXT,
    "externalId" TEXT,
    "title" TEXT NOT NULL DEFAULT '',
    "author" TEXT,
    "rights" TEXT NOT NULL DEFAULT 'reference_only',
    "mediaId" TEXT,
    "metrics" JSONB,
    "metricsSource" TEXT,
    "metricsAt" TIMESTAMP(3),
    "inspiration" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'saved',
    "analysis" JSONB,
    "sheetMediaId" TEXT,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VideoReference_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CreativeWorker" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "paused" BOOLEAN NOT NULL DEFAULT false,
    "stats" JSONB,
    "lastSeenAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CreativeWorker_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CreativeJob" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "variantId" TEXT,
    "referenceId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "progress" INTEGER NOT NULL DEFAULT 0,
    "stage" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 3,
    "workerId" TEXT,
    "heartbeatAt" TIMESTAMP(3),
    "result" JSONB,
    "error" TEXT,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CreativeJob_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "VideoReference_brandId_createdAt_idx" ON "VideoReference"("brandId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "VideoReference_brandId_url_key" ON "VideoReference"("brandId", "url");

-- CreateIndex
CREATE UNIQUE INDEX "CreativeWorker_tokenHash_key" ON "CreativeWorker"("tokenHash");

-- CreateIndex
CREATE INDEX "CreativeWorker_ownerId_idx" ON "CreativeWorker"("ownerId");

-- CreateIndex
CREATE INDEX "CreativeJob_ownerId_status_createdAt_idx" ON "CreativeJob"("ownerId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "CreativeJob_brandId_createdAt_idx" ON "CreativeJob"("brandId", "createdAt");

-- AddForeignKey
ALTER TABLE "VideoReference" ADD CONSTRAINT "VideoReference_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreativeWorker" ADD CONSTRAINT "CreativeWorker_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreativeJob" ADD CONSTRAINT "CreativeJob_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Closed to the platform's public data API, like every other table (docs/security/README.md).
ALTER TABLE "VideoReference" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CreativeWorker" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CreativeJob" ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON TABLE "VideoReference", "CreativeWorker", "CreativeJob" FROM anon; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON TABLE "VideoReference", "CreativeWorker", "CreativeJob" FROM authenticated; END IF;
END $$;
