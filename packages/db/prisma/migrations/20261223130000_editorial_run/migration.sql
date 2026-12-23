-- Update 010: the record of each day and week of the editorial director. Row level security on; the platform's public roles hold nothing.
CREATE TABLE "EditorialRun" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "dayKey" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'working',
    "answers" JSONB NOT NULL DEFAULT '{}',
    "report" JSONB NOT NULL DEFAULT '{}',
    "error" TEXT,
    "at" TIMESTAMP(3) NOT NULL,
    "simulated" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    CONSTRAINT "EditorialRun_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "EditorialRun_brandId_kind_dayKey_key" ON "EditorialRun"("brandId", "kind", "dayKey");
CREATE INDEX "EditorialRun_brandId_createdAt_idx" ON "EditorialRun"("brandId", "createdAt");
ALTER TABLE "EditorialRun" ADD CONSTRAINT "EditorialRun_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EditorialRun" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "EditorialBrief" ADD COLUMN "producedDay" TEXT, ADD COLUMN "subject" TEXT, ADD COLUMN "research" JSONB;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON TABLE "EditorialRun" FROM anon; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON TABLE "EditorialRun" FROM authenticated; END IF;
END $$;

-- Model experiments: the whole record of each measurement.
CREATE TABLE "ModelExperiment" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "task" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "measuredAt" TIMESTAMP(3) NOT NULL,
    "record" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ModelExperiment_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ModelExperiment_brandId_key_key" ON "ModelExperiment"("brandId", "key");
CREATE INDEX "ModelExperiment_brandId_task_idx" ON "ModelExperiment"("brandId", "task");
ALTER TABLE "ModelExperiment" ADD CONSTRAINT "ModelExperiment_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ModelExperiment" ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON TABLE "ModelExperiment" FROM anon; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON TABLE "ModelExperiment" FROM authenticated; END IF;
END $$;
