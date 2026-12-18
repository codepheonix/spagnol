-- AlterEnum
ALTER TYPE "AdapterBackend" ADD VALUE IF NOT EXISTS 'brightbean';

-- CreateTable
CREATE TABLE "BrightBeanConnection" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "connectedById" TEXT NOT NULL,
    "bbWorkspaceId" TEXT,
    "bbWorkspaceName" TEXT,
    "permissions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "ciphertext" TEXT NOT NULL,
    "iv" TEXT NOT NULL,
    "authTag" TEXT NOT NULL,
    "keyVersion" INTEGER NOT NULL DEFAULT 1,
    "accessExpiresAt" TIMESTAMP(3),
    "refreshExpiresAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'configured',
    "lastSyncAt" TIMESTAMP(3),
    "lastSuccessAt" TIMESTAMP(3),
    "lastError" TEXT,
    "lastErrorAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BrightBeanConnection_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BrightBeanConnection_brandId_key" ON "BrightBeanConnection"("brandId");

-- AddForeignKey
ALTER TABLE "BrightBeanConnection" ADD CONSTRAINT "BrightBeanConnection_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Closed to the platform's public data API, like every other table (docs/security/README.md).
ALTER TABLE "BrightBeanConnection" ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON TABLE "BrightBeanConnection" FROM anon; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON TABLE "BrightBeanConnection" FROM authenticated; END IF;
END $$;
