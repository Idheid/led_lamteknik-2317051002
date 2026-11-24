-- Ghalib @184595f: kontak institusi dan tautan SK pendirian PT untuk sheet Menu LKPS.
-- AlterTable
ALTER TABLE "Fakultas" ADD COLUMN     "email" TEXT,
ADD COLUMN     "laman" TEXT,
ADD COLUMN     "tautanSkPendirian" TEXT;
