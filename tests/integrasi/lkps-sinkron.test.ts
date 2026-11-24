import "./siapan";
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "@/modules/bersama/db";
import { GalatPengguna, type Pengguna } from "@/modules/bersama/akses";
import { simpanIdentitasProdi } from "@/modules/bersama/data/organisasi";
import { lupakanTokenOneData } from "@/modules/lkps/data/onedata/klien";
import { batalkanSinkronOneData, mulaiSinkronOneData, sinkronOneData, statusSinkronOneData } from "@/modules/lkps/data/onedata/sinkron";
import { prosesSinkronOneData } from "@/modules/lkps/proses/sinkron-onedata";
import { bersihkanDb, buatAdmin, buatTimProdi, imporSeed } from "./bantu";

/** Ikut Ghalib H5 (24 Nov 2026): sinkron mahasiswa per angkatan, Litabmas, dan tugas worker dengan progres. */

let admin: Pengguna, tim: Pengguna;
let prodiId: string;
const envAsli = { ...process.env };
const fetchAsli = globalThis.fetch;
let permintaan: string[] = [];

/** One Data palsu: 3 id_sms Teknik Informatika; tiap angkatan 10 mahasiswa per id_sms; dua dosen, tiga kegiatan. */
function oneDataPalsu() {
  permintaan = [];
  globalThis.fetch = (async (masukan: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(masukan));
    permintaan.push(url.pathname + url.search);
    const q = url.searchParams;
    if (url.pathname.endsWith("/v1/auth/login")) return Response.json({ data: { access_token: "t", expires_in: 3600 } });
    if (url.pathname.endsWith("/v1/auth/check-token")) return Response.json({ success: init?.method === "POST" });
    if (url.pathname.endsWith("/v1/mahasiswa/list_mahasiswa")) {
      const angkatan = Number(q.get("angkatan"));
      return Response.json({ data: [{ angkatan }], meta: { page: 1, limit: 1, total: angkatan >= 2020 ? 10 : 0 } });
    }
    if (url.pathname.endsWith("/v1/sdm/penugasan_sdm")) return Response.json({ data: [{ id_sdm: "S1", nm_sdm: "Dosen Satu" }, { id_sdm: "S2", nm_sdm: "Dosen Dua" }] });
    if (url.pathname.endsWith("/v1/penelitian/list_sdm_anggota_litabmas")) {
      const sdm = q.get("id_sdm");
      return Response.json({ data: sdm === "S1"
        ? [{ id_litabmas: "L1", nm_litabmas: "Riset Satu", nm_sdm: "Dosen Satu" }, { id_litabmas: "P1", nm_litabmas: "Abdimas Satu", nm_sdm: "Dosen Satu" }]
        : [{ id_litabmas: "L1", nm_litabmas: "Riset Satu", nm_sdm: "Dosen Dua" }, { id_litabmas: "X1", nm_litabmas: "Tanpa Tahun", nm_sdm: "Dosen Dua" }] });
    }
    if (url.pathname.endsWith("/v1/penelitian/litabmas")) {
      const id = q.get("id_litabmas");
      if (id === "L1") return Response.json({ data: [{ judul_litabmas: "Riset Satu", jns_litabmas: "L", id_thn_kegiatan: 2025, nm_pd: "Budi" }, { judul_litabmas: "Riset Satu", jns_litabmas: "L", id_thn_kegiatan: 2025, nm_pd: "Citra" }] });
      if (id === "P1") return Response.json({ data: [{ judul_litabmas: "Abdimas Satu", jns_litabmas: "P", id_thn_kegiatan: 2024, nm_pd: null }] });
      return Response.json({ data: [{ judul_litabmas: "Tanpa Tahun", jns_litabmas: "L", id_thn_kegiatan: null, id_thn_laks: null }] });
    }
    if (url.pathname.endsWith("/v1/penelitian/list_pd_anggota_litabmas")) {
      return Response.json({ data: q.get("id_litabmas") === "L1" ? [{ nm_pd: "Andi" }, { nm_pd: "Budi" }] : [] });
    }
    return Response.json({ data: [] });
  }) as typeof fetch;
}

before(async () => {
  await bersihkanDb();
  await imporSeed();
  admin = await buatAdmin();
  prodiId = (await prisma.prodi.create({ data: { nama: "Teknik Informatika", jenjang: "S1" } })).id;
  tim = await buatTimProdi(admin, prodiId, "tim.sinkron@uji.test");
  Object.assign(process.env, {
    LKPS_ONEDATA_AKTIF: "true", MYUNILA_API_URL: "https://contoh.invalid", MYUNILA_APP_ID: "a", MYUNILA_USERNAME: "u", MYUNILA_PASSWORD: "p",
  });
});

beforeEach(() => {
  lupakanTokenOneData();
  oneDataPalsu();
});

after(async () => {
  process.env = envAsli;
  globalThis.fetch = fetchAsli;
  lupakanTokenOneData();
  await prisma.$disconnect();
});

test("mahasiswa: tanpa tahun TS tidak menulis apa pun dan memberi arahan", async () => {
  const h = await sinkronOneData(tim, prodiId, { domain: "mahasiswa" });
  assert.match(h.details.mahasiswa, /Tahun TS belum ada/);
  assert.equal(await prisma.lkpsSeleksiMahasiswaBaru.count({ where: { prodiId } }), 0);
});

test("mahasiswa: angkatan dari tahun TS, jumlah dari meta.total; isian manual tetap", async () => {
  await simpanIdentitasProdi(tim, prodiId, { tsTahunMulai: "2025" });
  await prisma.lkpsSeleksiMahasiswaBaru.create({ data: { tahunSemester: "TS", dayaTampung: 150, jumlahPendaftar: 900, prodiId } });
  await sinkronOneData(tim, prodiId, { domain: "mahasiswa" });
  const baris = Object.fromEntries((await prisma.lkpsSeleksiMahasiswaBaru.findMany({ where: { prodiId } })).map((b) => [b.tahunSemester, b]));
  // 3 id_sms × 10 per angkatan (angkatan ≥ 2020); TS = 2025, TS-4 = 2021
  assert.equal(baris.TS.mahasiswaBaruReguler, 30);
  assert.equal(baris.TS.mahasiswaAktifReguler, 120);
  assert.equal(baris["TS-4"].mahasiswaAktifReguler, 60); // 2018, 2019 = 0; 2020, 2021 = 30
  assert.equal(baris.TS.dayaTampung, 150);
  assert.equal(baris.TS.jumlahPendaftar, 900);
  // satu permintaan per angkatan per id_sms, dengan saringan angkatan
  assert.equal(permintaan.filter((p) => p.includes("list_mahasiswa") && p.includes("angkatan=")).length, 8 * 3);
});

test("litabmas: kegiatan unik per prodi, jenis dari jns_litabmas, mahasiswa dari dua sumber, tanpa tahun dilewati", async () => {
  const h = await sinkronOneData(tim, prodiId, { domain: "penelitian" }); // nama domain kode asal
  assert.equal(h.stats.litabmas, 2);
  const keg = await prisma.lkpsPenelitianDosen.findMany({ where: { prodiId }, orderBy: { judul: "asc" } });
  assert.deepEqual(keg.map((k) => [k.judul, k.jenis, k.tahun, k.mahasiswaTerlibat]), [
    ["Abdimas Satu", "PkM", 2024, "-"],
    ["Riset Satu", "Penelitian", 2025, "Andi, Budi, Citra"],
  ]);
  // sinkron ulang tidak menggandakan
  await sinkronOneData(tim, prodiId, { domain: "litabmas" });
  assert.equal(await prisma.lkpsPenelitianDosen.count({ where: { prodiId } }), 2);
});

test("litabmas: galat 500 One Data pada satu kegiatan dilewati, kegiatan lain tetap tersimpan", async () => {
  await prisma.lkpsPenelitianDosen.deleteMany({ where: { prodiId } });
  const fetchPalsu = globalThis.fetch;
  globalThis.fetch = (async (m: string | URL | Request, i?: RequestInit) => {
    const u = new URL(String(m));
    if (u.pathname.endsWith("/v1/penelitian/litabmas") && u.searchParams.get("id_litabmas") === "L1") return new Response("galat", { status: 500 });
    return fetchPalsu(m, i);
  }) as typeof fetch;
  const h = await sinkronOneData(tim, prodiId, { domain: "litabmas" });
  assert.equal(h.stats.litabmas, 1);
  assert.match(h.details.litabmas, /2 permintaan gagal di One Data/); // L1 dicoba lagi lewat dosen kedua
  assert.deepEqual((await prisma.lkpsPenelitianDosen.findMany({ where: { prodiId } })).map((k) => k.judul), ["Abdimas Satu"]);
  globalThis.fetch = fetchPalsu;
});

test("tugas worker: mulai → antre; proses → selesai 100% dengan hasil; satu tugas berjalan per prodi", async () => {
  const t = await mulaiSinkronOneData(tim, prodiId, { domain: "mahasiswa" });
  assert.equal(t.status, "antre");
  assert.equal(t.totalLangkah, 2); // prestasi + mahasiswa per angkatan
  await assert.rejects(mulaiSinkronOneData(tim, prodiId, { domain: "all" }), GalatPengguna);
  assert.equal(await prosesSinkronOneData(t.id, { selangMs: 0 }), "selesai");
  const s = await statusSinkronOneData(tim, prodiId);
  assert.equal(s?.status, "selesai");
  assert.equal(s?.persen, 100);
  assert.match(JSON.stringify(s?.hasil), /periode kohort/);
  assert.equal(await prosesSinkronOneData(t.id), "dilewati");
});

test("tugas worker: dibatalkan saat berjalan berhenti di titik pemeriksaan berikutnya", async () => {
  const t = await mulaiSinkronOneData(tim, prodiId, { domain: "litabmas" });
  const fetchPalsu = globalThis.fetch;
  let batal = false;
  globalThis.fetch = (async (m: string | URL | Request, i?: RequestInit) => {
    if (!batal && String(m).includes("list_sdm_anggota_litabmas")) {
      batal = true;
      assert.equal((await batalkanSinkronOneData(tim, prodiId)).dibatalkan, 1);
    }
    return fetchPalsu(m, i);
  }) as typeof fetch;
  assert.equal(await prosesSinkronOneData(t.id, { selangMs: 0 }), "dibatalkan");
  const s = await statusSinkronOneData(tim, prodiId);
  assert.equal(s?.status, "dibatalkan");
  // sesudah dibatalkan, sinkron baru boleh dimulai
  await mulaiSinkronOneData(tim, prodiId, { domain: "kerjasama" });
});

test("bagian tidak dikenal ditolak", async () => {
  await assert.rejects(sinkronOneData(tim, prodiId, { domain: "semuanya" }), /Bagian sinkron tidak dikenal/);
});
