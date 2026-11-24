import { nilaiIdentitas, type SumberIdentitas } from "@/modules/bersama/domain/identitas-pengusul";

// Kode asal: Achmadghalib725/LKPS_LAM-TEKNIK@184595f (Achmad Ghalib), model IdentitasPT dan src/app/api/identitas.
// Perbedaan (keputusan Adrianne 24 Nov 2026, poin A): kode asal menyimpan satu baris identitas global ("default-pt")
// untuk semua prodi. Di sini isian PT/UPPS milik Identitas institusi (Admin UPPS) dan isian prodi milik identitas
// prodi (Tim Prodi), sama dengan halaman muka LED; nama isian keluaran sama dengan kode asal.

export interface SumberIdentitasLkps extends SumberIdentitas {
  fakultas: (SumberIdentitas["fakultas"] & { kota?: string | null; kodePos?: string | null; tautanSkPendirian?: string | null }) | null;
  /** tsTahunMulai proyek LED terbaru prodi (cadangan bila identitas prodi tidak mengisi tahun TS). */
  tsLed: number | null;
}

export interface IdentitasLkps {
  namaPT: string;
  namaUPPS: string;
  jenisProgram: string;
  namaProdi: string;
  alamat: string;
  kota: string;
  kodePos: string;
  telepon: string;
  email: string;
  website: string;
  noSkPendirianPT: string;
  tanggalSkPT: string;
  pejabatSkPendirianPT: string;
  fileSkPendirianPT: string;
  noSkPembukaanPS: string;
  tanggalSkPS: string;
  pejabatSkPembukaanPS: string;
  fileSkPembukaanPS: string;
  tahunPertama: string;
  peringkatAkreditasi: string;
  nomorSkAkreditasi: string;
  fileSkAkreditasi: string;
  namaPengusul: string;
  tanggalPengusul: string;
  /** Tahun akademik TS, mis. "2025/2026"; kosong bila belum ada. */
  tahunTS: string;
  /** Tahun awal TS (2025 → TS = 2025/2026), null bila belum ada. */
  tsTahunMulai: number | null;
  /** Asal tahun TS: identitas prodi, proyek LED, atau belum ada. */
  asalTs: "prodi" | "led" | null;
}

const isi = (v: string | null | undefined) => (v ?? "").trim();

/** Tahun awal TS: isian identitas prodi lebih dulu, lalu TS proyek LED terbaru. */
export function tahunMulaiTs(identitas: Record<string, string | null | undefined>, tsLed: number | null): { tahun: number | null; asal: IdentitasLkps["asalTs"] } {
  const n = Number(isi(identitas.tsTahunMulai));
  if (Number.isInteger(n) && n >= 2000 && n <= 2100) return { tahun: n, asal: "prodi" };
  if (tsLed) return { tahun: tsLed, asal: "led" };
  return { tahun: null, asal: null };
}

/** Tanggal akhir TS (31 Agustus tahun berikutnya), sama dengan sel Menu!S73 yang dibaca LED. */
export function tanggalAkhirTs(tahunMulai: number | null): string {
  return tahunMulai ? `${tahunMulai + 1}-08-31` : "";
}

export function susunIdentitasLkps(s: SumberIdentitasLkps): IdentitasLkps {
  const v = nilaiIdentitas(s);
  const f = s.fakultas;
  const i = s.identitas;
  const ts = tahunMulaiTs(i, s.tsLed);
  return {
    namaPT: v.perguruanTinggi,
    namaUPPS: v.upps,
    jenisProgram: v.jenisProgram,
    namaProdi: v.namaProdi,
    alamat: v.alamat,
    kota: isi(f?.kota) || isi(i.kota),
    kodePos: isi(f?.kodePos),
    telepon: v.telepon,
    // sheet Menu memisahkan email dan website: masing-masing isian prodi lebih dulu, institusi sebagai cadangan
    email: isi(i.email) || isi(f?.email),
    website: isi(i.laman) || isi(f?.laman),
    noSkPendirianPT: v.skPendirian,
    tanggalSkPT: v.tanggalSkPendirian,
    pejabatSkPendirianPT: v.pejabatSkPendirian,
    fileSkPendirianPT: isi(f?.tautanSkPendirian),
    noSkPembukaanPS: v.skPembukaan,
    tanggalSkPS: v.tanggalSkPembukaan,
    pejabatSkPembukaanPS: v.pejabatSkPembukaan,
    fileSkPembukaanPS: isi(i.tautanSkPembukaan),
    tahunPertama: v.tahunPertamaMenerima,
    peringkatAkreditasi: v.peringkatAkreditasi,
    nomorSkAkreditasi: v.nomorSkAkreditasi,
    fileSkAkreditasi: isi(i.tautanSkAkreditasi),
    namaPengusul: isi(i.namaPengusul),
    tanggalPengusul: isi(i.tanggalPengusul),
    tahunTS: ts.tahun ? `${ts.tahun}/${ts.tahun + 1}` : "",
    tsTahunMulai: ts.tahun,
    asalTs: ts.asal,
  };
}
