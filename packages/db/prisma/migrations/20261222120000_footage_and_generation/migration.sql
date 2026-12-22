-- AlterTable
ALTER TABLE "CreativeJob" ADD COLUMN     "generationId" TEXT,
ADD COLUMN     "projectId" TEXT;

-- AlterTable
ALTER TABLE "VideoProject" ADD COLUMN     "answers" JSONB NOT NULL DEFAULT '{}';

-- AlterTable
ALTER TABLE "VideoVariant" ADD COLUMN     "footage" JSONB;

-- CreateTable
CREATE TABLE "FootageClip" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "mediaId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "externalId" TEXT,
    "sourceUrl" TEXT,
    "author" TEXT,
    "authorUrl" TEXT,
    "licence" TEXT NOT NULL,
    "licenceUrl" TEXT,
    "creditRequired" BOOLEAN NOT NULL DEFAULT false,
    "shows" TEXT NOT NULL DEFAULT '',
    "seconds" DOUBLE PRECISION,
    "width" INTEGER,
    "height" INTEGER,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FootageClip_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VideoGeneration" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "seconds" INTEGER NOT NULL,
    "aspectRatio" TEXT NOT NULL DEFAULT '9:16',
    "resolution" TEXT NOT NULL DEFAULT '720p',
    "estimateUsd" DOUBLE PRECISION NOT NULL,
    "priceSource" TEXT NOT NULL,
    "approvedUsd" DOUBLE PRECISION,
    "approvedAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'estimated',
    "remoteId" TEXT,
    "pollUrl" TEXT,
    "costUsd" DOUBLE PRECISION,
    "clipId" TEXT,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VideoGeneration_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FootageClip_brandId_createdAt_idx" ON "FootageClip"("brandId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "FootageClip_brandId_source_externalId_key" ON "FootageClip"("brandId", "source", "externalId");

-- CreateIndex
CREATE INDEX "VideoGeneration_brandId_createdAt_idx" ON "VideoGeneration"("brandId", "createdAt");

-- CreateIndex
CREATE INDEX "VideoGeneration_status_updatedAt_idx" ON "VideoGeneration"("status", "updatedAt");

-- AddForeignKey
ALTER TABLE "FootageClip" ADD CONSTRAINT "FootageClip_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoGeneration" ADD CONSTRAINT "VideoGeneration_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Closed to the platform's public data API, like every other table (docs/security/README.md).
ALTER TABLE "FootageClip" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "VideoGeneration" ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON TABLE "FootageClip", "VideoGeneration" FROM anon; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON TABLE "FootageClip", "VideoGeneration" FROM authenticated; END IF;
END $$;
