-- Ikut Ghalib H5 (24 Nov 2026): tugas sinkron One Data di worker dengan progres.

-- CreateTable
CREATE TABLE "lkps_tugas_sinkron" (
    "id" TEXT NOT NULL,
    "prodiId" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'antre',
    "totalLangkah" INTEGER NOT NULL DEFAULT 0,
    "langkahKe" INTEGER NOT NULL DEFAULT 0,
    "persen" INTEGER NOT NULL DEFAULT 0,
    "sedang" TEXT,
    "hasil" JSONB,
    "pesan" TEXT,
    "dibuatOlehId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "selesaiPada" TIMESTAMP(3),

    CONSTRAINT "lkps_tugas_sinkron_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "lkps_tugas_sinkron_prodiId_createdAt_idx" ON "lkps_tugas_sinkron"("prodiId", "createdAt");

-- AddForeignKey
ALTER TABLE "lkps_tugas_sinkron" ADD CONSTRAINT "lkps_tugas_sinkron_prodiId_fkey" FOREIGN KEY ("prodiId") REFERENCES "Prodi"("id") ON DELETE CASCADE ON UPDATE CASCADE;
