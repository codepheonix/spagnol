-- CreateTable
CREATE TABLE "VideoProject" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "tags" JSONB NOT NULL DEFAULT '{}',
    "options" JSONB NOT NULL DEFAULT '{}',
    "plan" JSONB,
    "status" TEXT NOT NULL DEFAULT 'planning',
    "aiProvider" TEXT,
    "aiModel" TEXT,
    "error" TEXT,
    "finishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VideoProject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VideoVariant" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "index" INTEGER NOT NULL,
    "theme" INTEGER NOT NULL DEFAULT 0,
    "angle" TEXT NOT NULL DEFAULT '',
    "hook" TEXT NOT NULL,
    "script" TEXT NOT NULL DEFAULT '',
    "scenes" JSONB NOT NULL DEFAULT '[]',
    "cta" TEXT NOT NULL,
    "ctaSub" TEXT,
    "captions" JSONB NOT NULL DEFAULT '{}',
    "hashtags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "suggestedTimes" JSONB NOT NULL DEFAULT '[]',
    "status" TEXT NOT NULL DEFAULT 'queued',
    "qc" JSONB,
    "mediaId" TEXT,
    "thumbnailMediaId" TEXT,
    "renderMs" INTEGER,
    "error" TEXT,
    "postIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "scheduledFor" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VideoVariant_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "VideoProject_brandId_createdAt_idx" ON "VideoProject"("brandId", "createdAt");

-- CreateIndex
CREATE INDEX "VideoVariant_brandId_status_idx" ON "VideoVariant"("brandId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "VideoVariant_projectId_index_key" ON "VideoVariant"("projectId", "index");

-- AddForeignKey
ALTER TABLE "VideoProject" ADD CONSTRAINT "VideoProject_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoVariant" ADD CONSTRAINT "VideoVariant_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "VideoProject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoVariant" ADD CONSTRAINT "VideoVariant_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Closed to the platform's public data API, like every other table (docs/security/README.md).
ALTER TABLE "VideoProject" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "VideoVariant" ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON TABLE "VideoProject", "VideoVariant" FROM anon; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON TABLE "VideoProject", "VideoVariant" FROM authenticated; END IF;
END $$;
