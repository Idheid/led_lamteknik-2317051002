// Kode asal: Achmadghalib725/LKPS_LAM-TEKNIK@184595f (Achmad Ghalib), src/app/api/onedata/sync/route.ts bagian 6.
// Kohort Tabel 2.a: mahasiswa baru reguler TS-k = jumlah angkatan (TS − k); mahasiswa aktif reguler = jumlah empat
// angkatan sampai tahun itu (y−3 … y), seperti kode asal (One Data tidak menyediakan status aktif mahasiswa).
// Perbedaan (keputusan B, 24 Nov 2026): tahun angkatan diturunkan dari tahun awal TS, bukan tetap 2020–2024.

export interface Kohort {
  ts: "TS-4" | "TS-3" | "TS-2" | "TS-1" | "TS";
  angkatan: number;
  baru: number;
  aktif: number;
}

const LABEL: Kohort["ts"][] = ["TS-4", "TS-3", "TS-2", "TS-1", "TS"];

/** Angkatan yang perlu dihitung: TS−7 … TS (aktif TS-4 butuh tiga angkatan sebelumnya). */
export function angkatanKohort(tsTahunMulai: number): number[] {
  return Array.from({ length: 8 }, (_, i) => tsTahunMulai - 7 + i);
}

/** Lima baris kohort TS-4 … TS dari jumlah mahasiswa per angkatan. */
export function hitungKohort(tsTahunMulai: number, jumlah: Record<number, number>): Kohort[] {
  const n = (y: number) => jumlah[y] ?? 0;
  return LABEL.map((ts, i) => {
    const y = tsTahunMulai - (4 - i);
    return { ts, angkatan: y, baru: n(y), aktif: n(y - 3) + n(y - 2) + n(y - 1) + n(y) };
  });
}
