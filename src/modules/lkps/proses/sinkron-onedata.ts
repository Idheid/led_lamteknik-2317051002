import { prisma } from "@/modules/bersama/db";
import { domainTugas, GalatSinkronDibatalkan, jalankanSinkron } from "@/modules/lkps/data/onedata/sinkron";

/**
 * Ikut Ghalib H5 (24 Nov 2026): pengerja tugas sinkron One Data (antrean "lkps-sinkron-onedata"). Progres disimpan di
 * LkpsTugasSinkron paling sering sekali per detik; setiap simpan sekaligus memeriksa apakah tugas dibatalkan.
 */
export async function prosesSinkronOneData(tugasId: string, opsi: { selangMs?: number } = {}): Promise<string> {
  const tugas = await prisma.lkpsTugasSinkron.findUnique({ where: { id: tugasId } });
  if (!tugas || !["antre", "berjalan"].includes(tugas.status)) return "dilewati";
  await prisma.lkpsTugasSinkron.update({ where: { id: tugasId }, data: { status: "berjalan", langkahKe: 0, persen: 0, pesan: null } });
  const selang = opsi.selangMs ?? 1000;
  let terakhir = 0;
  try {
    const hasil = await jalankanSinkron(tugas.prodiId, domainTugas(tugas.domain), async ({ langkahKe, total, bagian, sedang }) => {
      const sekarang = Date.now();
      if (sekarang - terakhir < selang && bagian > 0) return;
      terakhir = sekarang;
      const persen = Math.min(99, Math.floor(((langkahKe - 1 + Math.min(1, Math.max(0, bagian))) / Math.max(1, total)) * 100));
      const r = await prisma.lkpsTugasSinkron.updateMany({
        where: { id: tugasId, status: "berjalan" },
        data: { langkahKe, totalLangkah: total, persen, sedang },
      });
      if (r.count === 0) throw new GalatSinkronDibatalkan();
    });
    const r = await prisma.lkpsTugasSinkron.updateMany({
      where: { id: tugasId, status: "berjalan" },
      data: { status: "selesai", persen: 100, sedang: null, hasil: JSON.parse(JSON.stringify(hasil)), selesaiPada: new Date() },
    });
    return r.count ? "selesai" : "dibatalkan";
  } catch (e) {
    if (e instanceof GalatSinkronDibatalkan) return "dibatalkan";
    await prisma.lkpsTugasSinkron.updateMany({
      where: { id: tugasId, status: "berjalan" },
      data: { status: "gagal", sedang: null, pesan: e instanceof Error ? e.message : "Galat tidak dikenal.", selesaiPada: new Date() },
    });
    return "gagal";
  }
}

/** Tugas yang terputus saat worker mati (masih antre/berjalan) dikembalikan ke antrean. */
export async function tugasSinkronTerputus(): Promise<string[]> {
  const t = await prisma.lkpsTugasSinkron.findMany({ where: { status: { in: ["antre", "berjalan"] } }, select: { id: true } });
  if (t.length) await prisma.lkpsTugasSinkron.updateMany({ where: { id: { in: t.map((x) => x.id) } }, data: { status: "antre" } });
  return t.map((x) => x.id);
}
