import type { PgBoss } from "pg-boss";
import { ANTREAN, kirimTugas } from "@/modules/bersama/antrean";
import { prosesSinkronOneData, tugasSinkronTerputus } from "@/modules/lkps/proses/sinkron-onedata";

/**
 * Pengerja antrean modul LKPS.
 * - lkps-sinkron-onedata: sinkron One Data per prodi dengan progres (Ikut Ghalib H5, 24 Nov 2026).
 * Cara menambah: daftarkan nama antrean berawalan "lkps-" di ANTREAN (src/modules/bersama/antrean.ts), lalu
 * `await bos.work(...)` di sini dengan fungsi proses dari src/modules/lkps/proses/.
 */
export async function daftarkanPengerjaLkps(bos: PgBoss): Promise<void> {
  // satu sinkron sekali jalan supaya One Data tidak dibanjiri (transkrip Tris 5 bagian 3: "jangan sering-sering")
  await bos.work<{ tugasId: string }>(ANTREAN.lkpsSinkron, { localConcurrency: 1 }, async ([tugas]) => {
    console.log(`[lkps-sinkron] ${tugas.data.tugasId} ${await prosesSinkronOneData(tugas.data.tugasId)}`);
  });
}

/** Sinkron yang terputus saat worker mati dikirim ulang. */
export async function pulihkanPekerjaanLkps(): Promise<void> {
  for (const id of await tugasSinkronTerputus()) await kirimTugas(ANTREAN.lkpsSinkron, { tugasId: id });
}
