import { existsSync } from "node:fs";
import ExcelJS from "exceljs";
import type { Pengguna } from "@/modules/bersama/akses";
import { prisma } from "@/modules/bersama/db";
import { pastikanEksporProdiLkps } from "@/modules/lkps/data/akses";
import { identitasLkpsProdi } from "@/modules/lkps/data/identitas";
import { alamatBukti } from "@/modules/lkps/domain/bukti";
import { susunEksporLkps, type BlokBaris, type DataEksporLkps, type SelMenu } from "@/modules/lkps/domain/ekspor-lkps";

// Kode asal: Achmadghalib725/LKPS_LAM-TEKNIK@184595f (Achmad Ghalib), src/app/api/export/route.ts.
// Gabung LKPS G4: `xlsx` diganti `exceljs` (masalah 7); jalur templat dari `LKPS_TEMPLAT_EKSPOR` di .env (kode asal:
// jalur tetap di laptop pengembang, masalah 6). Ghalib @184595f: posisi sel dan susunan kolom templat resmi, lihat
// domain/ekspor-lkps.ts (juga daftar perbedaannya). Data hanya prodi aktif; sheet PS memuat semua prodi UPPS.

/** Tulis blok mulai kolom A; di templat, kolom milik templat dan nilai `undefined` dilewati (rumus tetap). */
function tulisBlok(wb: ExcelJS.Workbook, b: BlokBaris, cadangan: Set<string>): void {
  let ws = wb.getWorksheet(b.sheet);
  if (!ws) {
    ws = wb.addWorksheet(b.sheet);
    cadangan.add(b.sheet);
  }
  const sheetCadangan = cadangan.has(b.sheet);
  // sheet cadangan: judul kolom sekali, satu baris di atas data pertama; posisi data sama dengan templat
  if (sheetCadangan && !cadangan.has(`${b.sheet}#judul`)) {
    ws.getRow(Math.max(1, b.barisAwal - 1)).values = b.judul;
    cadangan.add(`${b.sheet}#judul`);
  }
  b.baris.forEach((nilai, i) => {
    const row = ws.getRow(b.barisAwal + i);
    nilai.forEach((v, k) => {
      if (v === undefined) return;
      if (!sheetCadangan && b.kolomTemplat?.includes(k + 1)) return;
      row.getCell(k + 1).value = v;
    });
    row.commit();
  });
}

/** Sel Menu: di templat hanya nilai; di sheet cadangan label di kolom B pada baris yang sama. */
function tulisMenu(wb: ExcelJS.Workbook, sel: SelMenu[]): void {
  let ws = wb.getWorksheet("Menu");
  const sheetCadangan = !ws;
  ws ??= wb.addWorksheet("Menu");
  for (const s of sel) {
    const c = ws.getCell(s.alamat);
    if (sheetCadangan) ws.getCell(`B${c.row}`).value = s.label;
    c.value = s.nilai === "" ? null : s.nilai;
  }
}

export function jalurTemplatEkspor(): string | null {
  const j = process.env.LKPS_TEMPLAT_EKSPOR?.trim();
  return j && existsSync(j) ? j : null;
}

const teksJson = (o: unknown, k: string) => {
  const v = o && typeof o === "object" ? (o as Record<string, unknown>)[k] : null;
  return typeof v === "string" ? v : "";
};

/** Data ekspor satu prodi (dipakai juga halaman cetak). Tanpa pemeriksaan akses: pemanggil sudah memeriksa. */
export async function dataEksporLkps(prodiId: string): Promise<DataEksporLkps> {
  const where = { prodiId };
  const [identitas, semuaProdi, kerjasama, seleksi, dosen, luaranDosen, dana, lab, mataKuliah, mbkm, penelitian, ipk, prestasi, spmi] = await Promise.all([
    identitasLkpsProdi(prodiId),
    prisma.prodi.findMany({
      orderBy: [{ jenjang: "asc" }, { nama: "asc" }],
      select: {
        nama: true, jenjang: true, identitas: true, akreditasiBerlakuSampai: true,
        lkpsSeleksiMahasiswaBaru: { where: { tahunSemester: "TS" }, select: { mahasiswaAktifReguler: true, mahasiswaAktifTransfer: true } },
      },
    }),
    prisma.lkpsKerjasama.findMany({ where, orderBy: { createdAt: "asc" } }),
    prisma.lkpsSeleksiMahasiswaBaru.findMany({ where }),
    prisma.lkpsDosenTetap.findMany({ where }),
    prisma.lkpsLuaranDosen.findMany({ where, include: { dosen: { select: { nama: true, bidangKeahlian: true } } } }),
    prisma.lkpsPenggunaanDana.findMany({ where, orderBy: { tahunSemester: "asc" } }),
    prisma.lkpsLaboratorium.findMany({ where, orderBy: { namaLab: "asc" } }),
    prisma.lkpsMataKuliah.findMany({ where }),
    prisma.lkpsProgramMbkm.findMany({ where, orderBy: { namaMahasiswa: "asc" } }),
    prisma.lkpsPenelitianDosen.findMany({ where }),
    prisma.lkpsIpkLulusan.findMany({ where, orderBy: { tahunSemester: "asc" } }),
    prisma.lkpsPrestasiMahasiswa.findMany({ where }),
    prisma.lkpsDokumenSpmi.findMany({ where }),
  ]);
  return {
    identitas,
    daftarProdi: semuaProdi.map((p) => {
      const ts = p.lkpsSeleksiMahasiswaBaru[0];
      return {
        jenjang: p.jenjang,
        nama: p.nama,
        peringkat: teksJson(p.identitas, "peringkatAkreditasi"),
        nomorSk: teksJson(p.identitas, "nomorSkAkreditasi"),
        berlakuSampai: p.akreditasiBerlakuSampai ? p.akreditasiBerlakuSampai.toISOString().slice(0, 10) : "",
        mahasiswaAktif: ts ? ts.mahasiswaAktifReguler + ts.mahasiswaAktifTransfer : null,
      };
    }),
    kerjasama: kerjasama.map((k) => ({ ...k, bukti: k.berkasNama ?? alamatBukti(k.berkasLokasi) })),
    seleksi,
    dosen,
    luaranDosen: luaranDosen.map((l) => ({
      jenis: l.jenis, judul: l.judul, detail: l.detail, tahun: l.tahun, namaDosen: l.namaDosen || l.dosen?.nama || "", bidangKeahlian: l.dosen?.bidangKeahlian ?? null,
    })),
    dana,
    lab,
    mataKuliah: mataKuliah.map((m) => ({ ...m, rps: m.linkRps || m.berkasNama || alamatBukti(m.berkasLokasi) })),
    mbkm,
    penelitian,
    ipk,
    prestasi,
    spmi,
  };
}

/**
 * Data halaman cetak PDF (Ghalib @184595f, /export/cetak): data ekspor + tim penyusun beserta alamat tanda tangan.
 * Hak sama dengan ekspor Excel.
 */
export async function dataCetakLkps(p: Pengguna, prodiId: string) {
  await pastikanEksporProdiLkps(p, prodiId);
  const [data, tim] = await Promise.all([
    dataEksporLkps(prodiId),
    prisma.lkpsTimPenyusun.findMany({ where: { prodiId }, orderBy: { createdAt: "asc" } }),
  ]);
  return { ...data, tim: tim.map((t) => ({ nama: t.nama, nidn: t.nidn, jabatan: t.jabatan, ttd: alamatBukti(t.berkasLokasi) })) };
}

/** GET `/api/lkps/ekspor` → berkas .xlsx LKPS prodi aktif. */
export async function eksporLkps(p: Pengguna, prodiId: string): Promise<{ nama: string; isi: Buffer }> {
  await pastikanEksporProdiLkps(p, prodiId);
  const data = await dataEksporLkps(prodiId);
  const wb = new ExcelJS.Workbook();
  const templat = jalurTemplatEkspor();
  if (templat) await wb.xlsx.readFile(templat);
  const { menu, blok } = susunEksporLkps(data);
  tulisMenu(wb, menu);
  const cadangan = new Set<string>();
  for (const b of blok) tulisBlok(wb, b, cadangan);
  const isi = Buffer.from(await wb.xlsx.writeBuffer());
  const prodi = data.identitas.namaProdi.replace(/[^a-zA-Z0-9_-]/g, "_") || "LKPS";
  return { nama: `LKPS_LAM_Teknik_${prodi}_${new Date().toISOString().slice(0, 10)}.xlsx`, isi };
}
