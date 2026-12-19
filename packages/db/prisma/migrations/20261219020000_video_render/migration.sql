-- CreateTable
CREATE TABLE "VideoRender" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "ideaId" TEXT,
    "createdById" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "resolution" TEXT NOT NULL,
    "aspectRatio" TEXT NOT NULL DEFAULT '9:16',
    "audio" BOOLEAN NOT NULL DEFAULT true,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "clips" JSONB NOT NULL DEFAULT '[]',
    "estimateUsd" DOUBLE PRECISION NOT NULL,
    "costUsd" DOUBLE PRECISION,
    "mediaId" TEXT,
    "error" TEXT,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VideoRender_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "VideoRender_brandId_createdAt_idx" ON "VideoRender"("brandId", "createdAt");

-- CreateIndex
CREATE INDEX "VideoRender_ideaId_createdAt_idx" ON "VideoRender"("ideaId", "createdAt");

-- AddForeignKey
ALTER TABLE "VideoRender" ADD CONSTRAINT "VideoRender_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Closed to the platform's public data API, like every other table (docs/security/README.md).
ALTER TABLE "VideoRender" ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON TABLE "VideoRender" FROM anon; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON TABLE "VideoRender" FROM authenticated; END IF;
END $$;
