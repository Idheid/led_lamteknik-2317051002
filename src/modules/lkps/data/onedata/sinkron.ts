import { z } from "zod";
import { GalatPengguna, type Pengguna } from "@/modules/bersama/akses";
import { prisma } from "@/modules/bersama/db";
import { kirimTugas, ANTREAN } from "@/modules/bersama/antrean";
import { pastikanTulisLkps } from "@/modules/lkps/domain/akses";
import { idSmsProdi } from "@/modules/lkps/domain/onedata-prodi";
import { angkatanKohort, hitungKohort } from "@/modules/lkps/domain/kohort";
import { pastikanBacaProdiLkps } from "@/modules/lkps/data/akses";
import { identitasLkpsProdi } from "@/modules/lkps/data/identitas";
import { ambilOneData } from "@/modules/lkps/data/onedata/klien";
import { PESAN_ONEDATA_MATI, statusOneData, type KonfigurasiOneData } from "@/modules/lkps/data/onedata/konfigurasi";

// Kode asal: Achmadghalib725/LKPS_LAM-TEKNIK@c718eff dan @184595f (Achmad Ghalib), src/app/api/onedata/sync/route.ts.
// Gabung LKPS G6: endpoint, pemetaan kolom, dan nilai pengisi diambil dari kode asal; perbedaannya:
// - mati secara bawaan (LKPS_ONEDATA_AKTIF) → GalatOneDataMati (rute: 503 "Sinkron One Data belum diaktifkan");
// - hanya Tim Prodi untuk prodinya (kode asal: siapa pun yang login; prodi ditebak dari nama akun, cadangan
//   "S1 Arsitektur"); semua tulis/hapus dibatasi prodi aktif (kode asal: deleteMany tanpa prodi bila prodi kosong);
// - data yang ada hanya diganti bila One Data mengembalikan baris (kode asal mengosongkan kerja sama dan mata kuliah
//   walau hasil One Data kosong);
// - blok yang mengarang data dibuang: seleksi mahasiswa baru contoh (5 kohort angka tetap), 4 penelitian/PkM contoh,
//   penghapusan penelitian lintas prodi menurut nama dosen contoh, persentase tempat kerja 30/60/10 dan skor kepuasan
//   3,7 di tracer (diisi 0, dilengkapi manual), cadangan 85% dan 3,2 bulan; tahun tracer = tahun berjalan (asal 2024);
// - NIDN kosong: kunci `UNILA-SDM-<id_sdm>` tanpa angka acak (baris tanpa id_sdm dilewati); kode MK kosong dilewati;
//   `fileMou` tidak diisi (kode asal menulis nama PDF yang tidak ada di penyimpanan).
// Ghalib @184595f (Ikut Ghalib H5, 24 Nov 2026):
// - mahasiswa (Kriteria 2): mahasiswa baru per angkatan dari /v1/mahasiswa/list_mahasiswa; aktif = 4 angkatan
//   terakhir (One Data tidak menyediakan status aktif). Perbedaan: tahun angkatan dari tahun TS identitas LKPS
//   (keputusan B; kode asal tetap 2020–2024) dan jumlah dari `meta.total` dengan saringan `angkatan` (kode asal
//   menelusuri paling banyak 6 halaman × 100 sehingga prodi > 600 mahasiswa terpotong);
// - litabmas (Kriteria 6–7): kegiatan penelitian/PkM tiap dosen prodi beserta mahasiswa anggotanya. Perbedaan: nama
//   mahasiswa juga diambil dari baris detail litabmas (`nm_pd`); kegiatan tanpa tahun dilewati (kode asal: 2024);
// - berjalan di worker (antrean pg-boss) dengan progres per langkah, bisa per bagian atau semua sekaligus, dan bisa
//   dibatalkan (arahan Pak Tris 24 Nov lewat Adrianne). Kode asal: satu permintaan HTTP sampai semua selesai.

export class GalatOneDataMati extends Error {
  constructor() {
    super(PESAN_ONEDATA_MATI);
    this.name = "GalatOneDataMati";
  }
}

export class GalatSinkronDibatalkan extends Error {
  constructor() {
    super("Sinkron dibatalkan.");
    this.name = "GalatSinkronDibatalkan";
  }
}

export const DOMAIN_SINKRON = ["all", "sdm", "kerjasama", "pendidikan", "tracer", "prestasi", "luaran", "mahasiswa", "litabmas"] as const;
export type DomainSinkron = (typeof DOMAIN_SINKRON)[number];

const skemaSinkron = z
  .object({
    domain: z.preprocess(
      // nama domain kode asal @184595f: "penelitian" dan "pkm" menjalankan sinkron Litabmas
      (v) => (v === "penelitian" || v === "pkm" ? "litabmas" : v),
      z.enum(DOMAIN_SINKRON, { message: "Bagian sinkron tidak dikenal." }).default("all"),
    ),
  })
  .default({ domain: "all" });

type Baris = Record<string, unknown>;

function teks(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s && s !== "-" ? s : null;
}

/** Baris `data` dari setiap id_sms prodi digabung (kode asal: satu permintaan per id_sms, limit 100). */
async function barisPerProdi(k: KonfigurasiOneData, endpoint: string, idSms: readonly string[]): Promise<Baris[]> {
  const hasil: Baris[] = [];
  for (const id of idSms) {
    const res = (await ambilOneData(k, endpoint, { id_sms: id, limit: 100 })) as { data?: unknown };
    if (Array.isArray(res?.data)) hasil.push(...(res.data as Baris[]));
  }
  return hasil;
}

const jeda = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface HasilSinkron {
  success: true;
  message: string;
  prodi: string;
  prodiId: string;
  id_sms_unila: readonly string[];
  sumber: string;
  waktuSinkronisasi: string;
  details: Record<string, string>;
  stats: Record<string, number>;
}

/** Laporan progres: langkah ke berapa (1..total), bagian langkah berjalan (0..1), dan keterangan. */
export type LaporProgres = (p: { langkahKe: number; total: number; bagian: number; sedang: string }) => Promise<void>;

interface Konteks {
  k: KonfigurasiOneData;
  prodiId: string;
  namaProdi: string;
  idSms: readonly string[];
  hasil: HasilSinkron;
  /** Progres di dalam langkah (0..1) dengan keterangan; juga titik pemeriksaan pembatalan. */
  sub: (bagian: number, sedang: string) => Promise<void>;
}

interface Langkah {
  kunci: string;
  label: string;
  domain: DomainSinkron[];
  jalankan: (c: Konteks) => Promise<void>;
}

// 1. Dosen tetap (Kriteria 3)
async function langkahSdm({ k, prodiId, namaProdi, idSms, hasil }: Konteks) {
  let baris = await barisPerProdi(k, "/v1/sdm/penugasan_sdm", idSms);
  if (!baris.length) {
    const res = (await ambilOneData(k, "/v1/sdm/list_sdm", { limit: 50 })) as { data?: unknown };
    if (Array.isArray(res?.data)) baris = res.data as Baris[];
  }
  const dilihat = new Set<string>();
  let n = 0;
  for (const s of baris) {
    const nama = teks(s.nm_sdm);
    const idSdm = teks(s.id_sdm);
    const nidn = teks(s.nidn) ?? (idSdm ? `UNILA-SDM-${idSdm}` : null);
    if (!nama || !nidn || dilihat.has(nidn)) continue;
    dilihat.add(nidn);
    const jabatanAkademik = s.nm_stat_pegawai === "PNS" ? "Lektor" : "Asisten Ahli";
    const doktor = nama.toLowerCase().includes("dr.");
    await prisma.lkpsDosenTetap.upsert({
      where: { prodiId_nidn: { prodiId, nidn } },
      update: { nama, jabatanAkademik, kesesuaianBidang: true, kesesuaianKompetensi: true, sertifikasiDosen: true },
      create: {
        nidn,
        nama,
        pendidikanS2: true,
        pendidikanS3: doktor || nama.toLowerCase().includes("prof."),
        prodiPascaS2: `Magister ${namaProdi}`,
        prodiPascaS3: doktor ? `Doktor ${namaProdi}` : null,
        jabatanAkademik,
        bidangKeahlian: namaProdi,
        mataKuliahDiampu: `Mata Kuliah Keahlian ${namaProdi}`,
        kesesuaianBidang: true,
        kesesuaianKompetensi: true,
        sertifikasiDosen: true,
        sertifikasiKompetensi: false,
        prodiId,
      },
    });
    n++;
  }
  hasil.details.sdm = `${n} dosen tetap ${namaProdi} disinkronkan`;
  hasil.stats.sdm = n;
}

// 2. Publikasi dosen (Kriteria 3.b); kode asal tanpa saringan id_sms
async function langkahPublikasi({ k, prodiId, hasil }: Konteks) {
  const res = (await ambilOneData(k, "/v1/penelitian/publikasi", { limit: 50 })) as { data?: unknown };
  const baris = Array.isArray(res?.data) ? (res.data as Baris[]) : [];
  let n = 0;
  for (const b of baris) {
    const judul = teks(b.judul);
    if (!judul) continue;
    const terbit = teks(b.tgl_terbit) ? new Date(String(b.tgl_terbit)).getFullYear() : NaN;
    const detail = [
      teks(b.nama_jurnal) ? `Jurnal: ${teks(b.nama_jurnal)}` : null,
      teks(b.vol) ? `Vol ${teks(b.vol)} No ${teks(b.no) ?? 1}` : null,
      teks(b.doi) ? `DOI: ${teks(b.doi)}` : null,
    ].filter(Boolean).join(", ");
    const ada = await prisma.lkpsLuaranDosen.findFirst({ where: { judul, prodiId }, select: { id: true } });
    if (ada) continue;
    await prisma.lkpsLuaranDosen.create({
      data: {
        judul,
        jenis: teks(b.nm_jns_pub) ?? "Jurnal Internasional Bereputasi",
        tahun: Number.isNaN(terbit) ? 2024 : terbit,
        detail: detail || teks(b.url) || "-",
        namaDosen: teks(b.penerbit) ?? "Dosen Peneliti",
        prodiId,
      },
    });
    n++;
  }
  hasil.details.publikasi = `${n} publikasi baru disinkronkan`;
  hasil.stats.publikasi = n;
}

// 3. Kerja sama (Kriteria 1)
async function langkahKerjasama({ k, prodiId, namaProdi, idSms, hasil }: Konteks) {
  const baris = await barisPerProdi(k, "/v1/kerjasama/sms_kerjasama", idSms);
  const data = baris.flatMap((b) => {
    const judul = teks(b.judul_mou);
    if (!judul) return [];
    const kecil = judul.toLowerCase();
    const jenisKerjasama = kecil.includes("pengabdian") || kecil.includes("pkm") ? "N3" : kecil.includes("penelitian") || kecil.includes("riset") ? "N2" : "N1";
    return [{
      namaLembaga: teks(b.nm_sms) ?? `Mitra Kerjasama ${namaProdi}`,
      tingkat: teks(b.nm_tingkat_kerjasama) ?? "Nasional",
      judulKegiatan: judul,
      manfaat: `Penguatan keilmuan dan praktik profesi ${namaProdi}`,
      tanggalMulai: teks(b.create_date) ? new Date(String(b.create_date)) : new Date(),
      tanggalAkhir: new Date(Date.now() + 3 * 365 * 24 * 60 * 60 * 1000),
      jenisKerjasama,
      prodiId,
    }];
  });
  if (data.length) {
    await prisma.$transaction([
      prisma.lkpsKerjasama.deleteMany({ where: { prodiId } }),
      prisma.lkpsKerjasama.createMany({ data }),
    ]);
  }
  hasil.details.kerjasama = data.length ? `${data.length} kerja sama ${namaProdi} disinkronkan` : "One Data tidak mengembalikan kerja sama; data lama tidak diubah";
  hasil.stats.kerjasama = data.length;
}

// 4. Mata kuliah (Kriteria 5)
async function langkahPendidikan({ k, prodiId, namaProdi, idSms, hasil }: Konteks) {
  const baris = await barisPerProdi(k, "/v1/akademik/list_matkul", idSms);
  const dilihat = new Set<string>();
  const data = baris.flatMap((m) => {
    const nama = teks(m.nm_mk);
    const kode = teks(m.kode_mk);
    if (!nama || !kode || dilihat.has(kode)) return [];
    dilihat.add(kode);
    return [{
      kode,
      nama,
      sksTeori: Number(m.sks_tm ?? m.sks_mk ?? 2) || 0,
      sksPraktikum: Number(m.sks_prak ?? 0) || 0,
      cpl: `CPL Sikap, Pengetahuan, Keterampilan Perancangan ${namaProdi}`,
      unitPenyelenggara: namaProdi,
      prodiId,
    }];
  });
  if (data.length) {
    await prisma.$transaction([
      prisma.lkpsMataKuliah.deleteMany({ where: { prodiId } }),
      prisma.lkpsMataKuliah.createMany({ data }),
    ]);
  }
  hasil.details.pendidikan = data.length ? `${data.length} mata kuliah ${namaProdi} disinkronkan` : "One Data tidak mengembalikan mata kuliah; data lama tidak diubah";
  hasil.stats.pendidikan = data.length;
}

// 5. Tracer study (Kriteria 8): hanya angka yang dihitung dari One Data
async function langkahTracer({ k, prodiId, namaProdi, idSms, hasil }: Konteks) {
  const baris = await barisPerProdi(k, "/v1/tracer/hasil_tracer", idSms);
  if (!baris.length) return;
  const waktu = baris.map((t) => Number(t.wkt_tunggu)).filter((v, i) => baris[i].wkt_tunggu !== null && !Number.isNaN(v));
  const rata = waktu.length ? waktu.reduce((a, b) => a + b, 0) / waktu.length : 0;
  const sesuai = baris.filter((t) => Number(t.tkt_kesesuaian) >= 2 || Number(t.hub_bidang_kerja) >= 2).length;
  await prisma.$transaction([
    prisma.lkpsTracerStudy.deleteMany({ where: { prodiId } }),
    prisma.lkpsTracerStudy.create({
      data: {
        tahun: new Date().getFullYear(),
        jumlahResponden: baris.length,
        rataWaktuTunggu: Number(rata.toFixed(1)),
        persenSesuaiBidang: Math.round((sesuai / baris.length) * 100),
        prodiId,
      },
    }),
  ]);
  hasil.details.tracer = `${baris.length} responden tracer ${namaProdi}; tempat kerja dan kepuasan pengguna diisi manual`;
  hasil.stats.tracer = baris.length;
}

// 6. Prestasi mahasiswa (Kriteria 8)
async function langkahPrestasi({ k, prodiId, namaProdi, idSms, hasil }: Konteks) {
  const baris = await barisPerProdi(k, "/v1/kontribusi/list_prestasi", idSms);
  const data = baris.flatMap((b) => {
    const namaKegiatan = teks(b.nm_prestasi);
    if (!namaKegiatan) return [];
    return [{
      namaMahasiswa: teks(b.nm_pd) ?? `Mahasiswa ${namaProdi}`,
      namaKegiatan,
      tingkat: teks(b.nm_tkt_prestasi) ?? "Nasional",
      penghargaan: `Juara ${teks(b.peringkat) ?? 1}`,
      tahun: Number(b.thn_prestasi) || 2024,
      jenis: teks(b.nm_jenis_prestasi) ?? "Akademik",
      prodiId,
    }];
  });
  if (!data.length) return;
  await prisma.$transaction([
    prisma.lkpsPrestasiMahasiswa.deleteMany({ where: { prodiId } }),
    prisma.lkpsPrestasiMahasiswa.createMany({ data }),
  ]);
  hasil.details.prestasi = `${data.length} prestasi mahasiswa ${namaProdi} disinkronkan`;
  hasil.stats.prestasi = data.length;
}

// 7. Mahasiswa per angkatan (Kriteria 2, Ghalib @184595f)
async function langkahMahasiswa({ k, prodiId, idSms, hasil, sub }: Konteks) {
  const { tsTahunMulai } = await identitasLkpsProdi(prodiId);
  if (!tsTahunMulai) {
    hasil.details.mahasiswa = "Tahun TS belum ada: isi Tahun awal TS di Identitas prodi atau buat LED prodi ini, lalu sinkron lagi";
    hasil.stats.mahasiswa = 0;
    return;
  }
  const angkatan = angkatanKohort(tsTahunMulai);
  const jumlah: Record<number, number> = {};
  let ke = 0;
  for (const tahun of angkatan) {
    await sub(ke++ / angkatan.length, `Mahasiswa: angkatan ${tahun}`);
    let n = 0;
    for (const id of idSms) {
      const res = (await ambilOneData(k, "/v1/mahasiswa/list_mahasiswa", { id_sms: id, angkatan: tahun, limit: 1 })) as { data?: unknown; meta?: { total?: unknown } };
      const total = Number(res?.meta?.total);
      n += Number.isFinite(total) ? total : Array.isArray(res?.data) ? res.data.length : 0;
    }
    jumlah[tahun] = n;
  }
  const kohort = hitungKohort(tsTahunMulai, jumlah);
  for (const c of kohort) {
    const ada = await prisma.lkpsSeleksiMahasiswaBaru.findFirst({ where: { prodiId, tahunSemester: c.ts } });
    if (ada) {
      // hanya angka yang tersedia di One Data diganti; daya tampung, pendaftar, lulus seleksi, transfer tetap (manual)
      await prisma.lkpsSeleksiMahasiswaBaru.update({ where: { id: ada.id }, data: { mahasiswaBaruReguler: c.baru, mahasiswaAktifReguler: c.aktif } });
    } else {
      await prisma.lkpsSeleksiMahasiswaBaru.create({ data: { tahunSemester: c.ts, mahasiswaBaruReguler: c.baru, mahasiswaAktifReguler: c.aktif, prodiId } });
    }
  }
  hasil.details.mahasiswa = `${kohort.length} periode kohort mahasiswa (angkatan ${kohort[0].angkatan}–${kohort[kohort.length - 1].angkatan}) dihitung dari One Data; ` +
    "mahasiswa aktif = perkiraan 4 angkatan terakhir; daya tampung, pendaftar, dan lulus seleksi diisi manual";
  hasil.stats.mahasiswa = kohort.length;
}

// 8. Litabmas: penelitian dan PkM dosen beserta mahasiswa anggota (Kriteria 6–7, Ghalib @184595f)
async function langkahLitabmas({ k, prodiId, idSms, hasil, sub }: Konteks) {
  const idSdm = new Set<string>();
  for (const id of idSms) {
    const res = (await ambilOneData(k, "/v1/sdm/penugasan_sdm", { id_sms: id, limit: 100 })) as { data?: unknown };
    if (Array.isArray(res?.data)) for (const b of res.data as Baris[]) if (teks(b.id_sdm)) idSdm.add(String(b.id_sdm));
  }
  const daftarSdm = [...idSdm];
  const dilihat = new Set<string>();
  let baru = 0;
  let gagal = 0;
  for (const [ke, sdm] of daftarSdm.entries()) {
    await sub(ke / Math.max(1, daftarSdm.length), `Litabmas: dosen ${ke + 1} dari ${daftarSdm.length}`);
    await jeda(40); // kode asal: jeda kecil supaya tidak membanjiri One Data
    let kegiatan: Baris[] = [];
    try {
      const anggota = (await ambilOneData(k, "/v1/penelitian/list_sdm_anggota_litabmas", { id_sdm: sdm, limit: 20 })) as { data?: unknown };
      if (Array.isArray(anggota?.data)) kegiatan = anggota.data as Baris[];
    } catch {
      // kode asal: galat satu dosen dilewati (try/catch per dosen); dicatat sebagai gagal
      gagal++;
      continue;
    }
    for (const [j, item] of kegiatan.entries()) {
      const idLitabmas = teks(item.id_litabmas);
      if (!idLitabmas || dilihat.has(idLitabmas)) continue;
      dilihat.add(idLitabmas);
      // satu dosen bisa sampai 20 kegiatan × 2–3 permintaan: progres per kegiatan supaya tidak tampak macet
      await sub((ke + j / kegiatan.length) / daftarSdm.length, `Litabmas: dosen ${ke + 1} dari ${daftarSdm.length}, kegiatan ${j + 1} dari ${kegiatan.length}`);
      // sinkron ulang: kegiatan yang judulnya sudah ada tidak diminta detailnya lagi
      const namaKegiatan = teks(item.nm_litabmas);
      if (namaKegiatan && (await prisma.lkpsPenelitianDosen.findFirst({ where: { prodiId, judul: namaKegiatan }, select: { id: true } }))) continue;
      try {
        await jeda(30);
        const detail = (await ambilOneData(k, "/v1/penelitian/litabmas", { id_litabmas: idLitabmas })) as { data?: unknown };
        const barisDetail = Array.isArray(detail?.data) ? (detail.data as Baris[]) : [];
        const det = barisDetail[0];
        if (!det) continue;
        const judul = teks(det.judul_litabmas) ?? namaKegiatan;
        const tahun = Number(det.id_thn_kegiatan ?? det.id_thn_laks);
        if (!judul || !Number.isInteger(tahun) || tahun < 1900) continue;
        const ada = await prisma.lkpsPenelitianDosen.findFirst({ where: { prodiId, judul }, select: { id: true } });
        if (ada) continue;
        const mhs = (await ambilOneData(k, "/v1/penelitian/list_pd_anggota_litabmas", { id_litabmas: idLitabmas, limit: 10 })) as { data?: unknown };
        const nama = [...(Array.isArray(mhs?.data) ? (mhs.data as Baris[]) : []), ...barisDetail].map((m) => teks(m.nm_pd)).filter((x): x is string => Boolean(x));
        await prisma.lkpsPenelitianDosen.create({
          data: {
            judul,
            namaDosen: teks(item.nm_sdm) ?? "Dosen Peneliti",
            mahasiswaTerlibat: [...new Set(nama)].join(", ") || "-",
            tahun,
            jenis: det.jns_litabmas === "L" ? "Penelitian" : "PkM",
            prodiId,
          },
        });
        baru++;
      } catch {
        // One Data kadang membalas 500 untuk satu kegiatan (uji 24 Nov): lewati, lanjutkan kegiatan berikutnya
        gagal++;
        dilihat.delete(idLitabmas);
      }
    }
  }
  hasil.details.litabmas = `${baru} kegiatan penelitian & PkM baru dari Litabmas One Data (${daftarSdm.length} dosen diperiksa)` +
    (gagal ? `; ${gagal} permintaan gagal di One Data dan dilewati (jalankan sinkron lagi untuk mencoba ulang)` : "");
  hasil.stats.litabmas = baru;
}

/** Urutan langkah; satu bagian menjalankan langkah yang domainnya cocok, "all" menjalankan semua. */
const LANGKAH: Langkah[] = [
  { kunci: "sdm", label: "Dosen tetap", domain: ["sdm"], jalankan: langkahSdm },
  { kunci: "publikasi", label: "Publikasi dosen", domain: ["sdm", "luaran"], jalankan: langkahPublikasi },
  { kunci: "kerjasama", label: "Kerja sama", domain: ["kerjasama"], jalankan: langkahKerjasama },
  { kunci: "pendidikan", label: "Mata kuliah", domain: ["pendidikan"], jalankan: langkahPendidikan },
  { kunci: "tracer", label: "Tracer study", domain: ["tracer"], jalankan: langkahTracer },
  { kunci: "prestasi", label: "Prestasi mahasiswa", domain: ["prestasi", "mahasiswa"], jalankan: langkahPrestasi },
  { kunci: "mahasiswa", label: "Mahasiswa per angkatan", domain: ["mahasiswa"], jalankan: langkahMahasiswa },
  { kunci: "litabmas", label: "Penelitian & PkM (Litabmas)", domain: ["litabmas"], jalankan: langkahLitabmas },
];

export function langkahDomain(domain: DomainSinkron): string[] {
  return LANGKAH.filter((l) => domain === "all" || l.domain.includes(domain)).map((l) => l.kunci);
}

/** Periksa sebelum sinkron: One Data menyala dan prodi terpetakan ke id_sms. */
async function siapkan(prodiId: string) {
  const status = statusOneData();
  if (!status.aktif) throw new GalatOneDataMati();
  const prodi = await prisma.prodi.findUniqueOrThrow({ where: { id: prodiId }, select: { nama: true } });
  const idSms = idSmsProdi(prodi.nama);
  if (!idSms.length) throw new GalatPengguna(`Program studi ${prodi.nama} belum dipetakan ke id_sms myUnila.`);
  return { k: status.konfigurasi, namaProdi: prodi.nama, idSms };
}

/**
 * Jalankan sinkron satu prodi (tanpa pemeriksaan peran; dipanggil worker atau sinkronOneData). Galat satu langkah
 * dicatat di `details` dan langkah berikutnya tetap berjalan; GalatSinkronDibatalkan dari `lapor` menghentikan semua.
 */
export async function jalankanSinkron(prodiId: string, domain: DomainSinkron, lapor?: LaporProgres): Promise<HasilSinkron> {
  const { k, namaProdi, idSms } = await siapkan(prodiId);
  const dipilih = LANGKAH.filter((l) => domain === "all" || l.domain.includes(domain));
  const hasil: HasilSinkron = {
    success: true,
    message: "",
    prodi: namaProdi,
    prodiId,
    id_sms_unila: idSms,
    sumber: "One Data UNILA (myUnila WS API)",
    waktuSinkronisasi: new Date().toISOString(),
    details: {},
    stats: {},
  };
  for (const [i, l] of dipilih.entries()) {
    const sub = async (bagian: number, sedang: string) => {
      await lapor?.({ langkahKe: i + 1, total: dipilih.length, bagian, sedang });
    };
    await sub(0, l.label);
    try {
      await l.jalankan({ k, prodiId, namaProdi, idSms, hasil, sub });
    } catch (e) {
      if (e instanceof GalatSinkronDibatalkan) throw e;
      hasil.details[l.kunci] = `Gagal: ${e instanceof Error ? e.message : "galat tidak dikenal"}`;
    }
  }
  hasil.message = `Sinkronisasi One Data ${namaProdi} selesai`;
  return hasil;
}

/** Sinkron langsung (menunggu sampai selesai), hanya Tim Prodi prodinya. Dipakai uji; halaman memakai antrean. */
export async function sinkronOneData(p: Pengguna, prodiId: string, masukan: unknown): Promise<HasilSinkron> {
  pastikanTulisLkps(p, "kriteria", prodiId);
  const { domain } = skemaSinkron.parse(masukan ?? {});
  return jalankanSinkron(prodiId, domain);
}

// ─── Tugas sinkron di worker ─────────────────────────────────

const BERJALAN = ["antre", "berjalan"];

export interface RingkasTugasSinkron {
  id: string;
  domain: string;
  status: string;
  totalLangkah: number;
  langkahKe: number;
  persen: number;
  sedang: string | null;
  hasil: unknown;
  pesan: string | null;
  createdAt: Date;
  selesaiPada: Date | null;
}

const PILIH_TUGAS = {
  id: true, domain: true, status: true, totalLangkah: true, langkahKe: true, persen: true, sedang: true, hasil: true, pesan: true, createdAt: true, selesaiPada: true,
} as const;

/** POST: buat tugas sinkron dan kirim ke antrean worker. Satu tugas berjalan per prodi. */
export async function mulaiSinkronOneData(p: Pengguna, prodiId: string, masukan: unknown): Promise<RingkasTugasSinkron> {
  pastikanTulisLkps(p, "kriteria", prodiId);
  const { domain } = skemaSinkron.parse(masukan ?? {});
  await siapkan(prodiId);
  const jalan = await prisma.lkpsTugasSinkron.findFirst({ where: { prodiId, status: { in: BERJALAN } }, select: { id: true } });
  if (jalan) throw new GalatPengguna("Sinkron One Data prodi ini masih berjalan. Tunggu sampai selesai atau batalkan dulu.");
  const tugas = await prisma.lkpsTugasSinkron.create({
    data: { prodiId, domain, totalLangkah: langkahDomain(domain).length, dibuatOlehId: p.id },
    select: PILIH_TUGAS,
  });
  await kirimTugas(ANTREAN.lkpsSinkron, { tugasId: tugas.id });
  return tugas;
}

/** GET: tugas sinkron terbaru prodi (untuk progres di halaman). */
export async function statusSinkronOneData(p: Pengguna, prodiId: string): Promise<RingkasTugasSinkron | null> {
  await pastikanBacaProdiLkps(p, "kriteria", prodiId);
  return prisma.lkpsTugasSinkron.findFirst({ where: { prodiId }, orderBy: { createdAt: "desc" }, select: PILIH_TUGAS });
}

/** DELETE: batalkan tugas yang masih antre/berjalan; worker berhenti di titik pemeriksaan berikutnya. */
export async function batalkanSinkronOneData(p: Pengguna, prodiId: string): Promise<{ dibatalkan: number }> {
  pastikanTulisLkps(p, "kriteria", prodiId);
  const r = await prisma.lkpsTugasSinkron.updateMany({
    where: { prodiId, status: { in: BERJALAN } },
    data: { status: "dibatalkan", pesan: "Dibatalkan pengguna. Data yang sudah tertarik tetap tersimpan.", selesaiPada: new Date() },
  });
  return { dibatalkan: r.count };
}

export function domainTugas(nilai: string): DomainSinkron {
  return (DOMAIN_SINKRON as readonly string[]).includes(nilai) ? (nilai as DomainSinkron) : "all";
}
