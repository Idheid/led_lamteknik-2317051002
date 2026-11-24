import "./siapan";
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { prisma } from "@/modules/bersama/db";
import { GalatAkses, type Pengguna } from "@/modules/bersama/akses";
import { simpanFakultas, simpanIdentitasProdi } from "@/modules/bersama/data/organisasi";
import { dataCetakLkps, eksporLkps } from "@/modules/lkps/data/ekspor";
import { bacaIdentitas } from "@/modules/lkps/data/identitas";
import { bersihkanDb, buatAdmin, buatTimProdi, imporSeed } from "./bantu";

/** Ikut Ghalib H2–H3 (24 Nov 2026): identitas LKPS 25 isian dan ekspor Excel dengan posisi sel templat resmi. */

let admin: Pengguna, tim: Pengguna;
let prodiId: string;

before(async () => {
  await bersihkanDb();
  await imporSeed();
  admin = await buatAdmin();
  prodiId = (await prisma.prodi.create({ data: { nama: "Teknik Ekspor", jenjang: "S1" } })).id;
  await prisma.prodi.create({ data: { nama: "Teknik Lain", jenjang: "D3", identitas: { peringkatAkreditasi: "Baik" } } });
  tim = await buatTimProdi(admin, prodiId, "tim.ekspor@uji.test");
  delete process.env.LKPS_TEMPLAT_EKSPOR;
});

after(() => prisma.$disconnect());

test("identitas LKPS: institusi + identitas prodi; tahun TS dari isian prodi", async () => {
  await simpanFakultas(admin, {
    nama: "Fakultas Teknik", perguruanTinggi: "Universitas Lampung", kota: "Bandar Lampung", kodePos: "35145",
    email: "ft@uji.test", laman: "https://ft.uji.test", tautanSkPendirian: "https://contoh.invalid/sk-pt",
  });
  await simpanIdentitasProdi(tim, prodiId, {
    skPembukaan: "SK 2/2001", tautanSkPembukaan: "https://contoh.invalid/sk-ps", namaPengusul: "Dekan Uji", tanggalPengusul: "2026-03-01", tsTahunMulai: "2025",
  });
  const { identitas } = await bacaIdentitas(tim, prodiId);
  assert.equal(identitas.namaPT, "Universitas Lampung");
  assert.equal(identitas.kodePos, "35145");
  assert.equal(identitas.email, "ft@uji.test");
  assert.equal(identitas.fileSkPendirianPT, "https://contoh.invalid/sk-pt");
  assert.equal(identitas.noSkPembukaanPS, "SK 2/2001");
  assert.equal(identitas.namaPengusul, "Dekan Uji");
  assert.equal(identitas.tahunTS, "2025/2026");
  // tanggal pengajuan harus TTTT-BB-HH
  await assert.rejects(simpanIdentitasProdi(tim, prodiId, { tanggalPengusul: "1 Maret 2026" }));
});

test("data cetak PDF: tim penyusun ikut; Tim Prodi prodi lain ditolak", async () => {
  await prisma.lkpsTimPenyusun.create({ data: { nama: "Ketua Uji", nidn: "0011", jabatan: "Ketua Tim Penyusun", prodiId } });
  const d = await dataCetakLkps(tim, prodiId);
  assert.deepEqual(d.tim.map((t) => t.nama), ["Ketua Uji"]);
  assert.equal(d.tim[0].ttd, null);
  const lain = (await prisma.prodi.findFirstOrThrow({ where: { nama: "Teknik Lain" } })).id;
  const timLain = await buatTimProdi(admin, lain, "tim.lain@uji.test");
  await assert.rejects(dataCetakLkps(timLain, prodiId), GalatAkses);
});

test("ekspor tanpa templat: sheet cadangan dengan posisi sel templat (Menu, PS, 1-2, 2a1, 6a)", async () => {
  await prisma.lkpsKerjasama.createMany({
    data: [
      { namaLembaga: "Mitra Didik", tingkat: "Nasional", judulKegiatan: "Magang", manfaat: "M", tanggalMulai: new Date("2025-01-01"), tanggalAkhir: new Date("2027-01-01"), jenisKerjasama: "N1", prodiId },
      { namaLembaga: "Mitra Riset", tingkat: "Internasional", judulKegiatan: "Riset", manfaat: "R", tanggalMulai: new Date("2025-02-01"), tanggalAkhir: new Date("2027-02-01"), jenisKerjasama: "N2", prodiId },
    ],
  });
  await prisma.lkpsSeleksiMahasiswaBaru.createMany({
    data: [
      { tahunSemester: "TS", dayaTampung: 120, mahasiswaBaruReguler: 110, mahasiswaAktifReguler: 430, prodiId },
      { tahunSemester: "TS-4", dayaTampung: 100, mahasiswaBaruReguler: 90, mahasiswaAktifReguler: 360, prodiId },
    ],
  });
  await prisma.lkpsPenelitianDosen.create({ data: { judul: "Riset A", namaDosen: "Dosen A", mahasiswaTerlibat: "Andi, Budi", tahun: 2025, jenis: "Penelitian", prodiId } });

  const { nama, isi } = await eksporLkps(tim, prodiId);
  assert.match(nama, /^LKPS_LAM_Teknik_Teknik_Ekspor_\d{4}-\d{2}-\d{2}\.xlsx$/);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(isi as unknown as ArrayBuffer);

  const menu = wb.getWorksheet("Menu")!;
  assert.equal(menu.getCell("H7").value, "Universitas Lampung");
  assert.equal(menu.getCell("H23").value, "Teknik Ekspor");
  assert.equal(menu.getCell("S73").value, "2026-08-31"); // dibaca LED sebagai tanggal TS
  assert.equal(menu.getCell("B23").value, "Nama program studi");

  // PS: semua prodi UPPS mulai baris 17, jumlah mahasiswa saat TS dari 2a1
  const ps = wb.getWorksheet("PS")!;
  const namaPs = [17, 18].map((r) => ps.getCell(`C${r}`).value);
  assert.deepEqual(namaPs.sort(), ["Teknik Ekspor", "Teknik Lain"]);
  const barisEkspor = [17, 18].find((r) => ps.getCell(`C${r}`).value === "Teknik Ekspor")!;
  assert.equal(ps.getCell(`G${barisEkspor}`).value, 430);

  // kerja sama dipisah per jenis, mulai baris 12, penanda tingkat
  assert.equal(wb.getWorksheet("1-1")!.getCell("B12").value, "Mitra Didik");
  assert.equal(wb.getWorksheet("1-1")!.getCell("D12").value, "V");
  assert.equal(wb.getWorksheet("1-2")!.getCell("B12").value, "Mitra Riset");
  assert.equal(wb.getWorksheet("1-2")!.getCell("C12").value, "V");
  assert.equal(wb.getWorksheet("1-3"), undefined);

  // 2a1: TS-4 di baris 7, TS di baris 11 (bukan menurut urutan teks)
  const s2 = wb.getWorksheet("2a1")!;
  assert.equal(s2.getCell("A7").value, "TS-4");
  assert.equal(s2.getCell("B7").value, 100);
  assert.equal(s2.getCell("A11").value, "TS");
  assert.equal(s2.getCell("G11").value, 430);

  // 6a mulai baris 11; tema roadmap tidak dikarang
  const s6 = wb.getWorksheet("6a")!;
  assert.equal(s6.getCell("B11").value, "Dosen A");
  assert.equal(s6.getCell("C11").value, "");
  assert.equal(s6.getCell("D11").value, "Andi, Budi");
  assert.equal(s6.getCell("E11").value, "Riset A");
});
