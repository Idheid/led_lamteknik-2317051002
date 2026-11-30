import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { domainEmail, putuskan } from "../../src/modules/bersama/sso/aturan";
import { URL_MULAI_BAWAAN, konfigurasiSso } from "../../src/modules/bersama/sso/konfigurasi";
import { perluPeriksaSsoDiam, ssoMasukOtomatis, stateCocok, tujuanAman } from "../../src/modules/bersama/sso/state";
import type { HasilSso } from "../../src/modules/bersama/sso/penyedia";

/** Rencana 18 Nov S5: aturan login SSO, konfigurasi, state; 30 Nov 2026: penyedia tiruan dihapus, CAS bawaan. */

const akar = join(__dirname, "..", "..");
const k = { domainEmailDitolak: ["students.unila.ac.id"] };
const dosen: HasilSso = { username: "budi", nama: "Budi", email: "budi@unila.ac.id", aktif: true, status: "dosen" };

test("putuskan: semua cabang dan urutannya", () => {
  // 1. nonaktif didahulukan (walaupun mahasiswa dan akunnya ada)
  assert.deepEqual(putuskan({ ...dosen, aktif: false, status: "mahasiswa" }, { id: "u1", banned: true }, k), { jenis: "tolak", kode: "sso_nonaktif" });
  // 2. mahasiswa: lewat status atau domain email, sebelum pencocokan akun
  assert.deepEqual(putuskan({ ...dosen, status: "Mahasiswa" }, { id: "u1", banned: false }, k), { jenis: "tolak", kode: "sso_mahasiswa" });
  assert.deepEqual(putuskan({ ...dosen, email: "x@Students.Unila.ac.id", status: null }, null, k), { jenis: "tolak", kode: "sso_mahasiswa" });
  // 3. akun dinonaktifkan
  assert.deepEqual(putuskan(dosen, { id: "u1", banned: true }, k), { jenis: "tolak", kode: "sso_dinonaktifkan" });
  // 4. akun ada → masuk (banned null = aktif)
  assert.deepEqual(putuskan(dosen, { id: "u1", banned: null }, k), { jenis: "masuk", userId: "u1" });
  assert.deepEqual(putuskan(dosen, { id: "u1", banned: false }, k), { jenis: "masuk", userId: "u1" });
  // 5. tidak ada → Tamu; email kosong boleh
  assert.deepEqual(putuskan({ ...dosen, email: null }, null, k), { jenis: "buatTamu" });
  assert.deepEqual(putuskan(dosen, null, { domainEmailDitolak: [] }), { jenis: "buatTamu" });
  assert.equal(domainEmail("a@B.c"), "b.c");
  assert.equal(domainEmail("tanpa-at"), null);
});

test("konfigurasi: bawaan mati dan mode cas; tiruan tidak ada lagi; domain dinormalkan", () => {
  const b = konfigurasiSso({});
  assert.deepEqual([b.aktif, b.mode, b.appKey, b.urlMulai, b.domainEmailDitolak], [false, "cas", null, URL_MULAI_BAWAAN, ["students.unila.ac.id"]]);
  assert.deepEqual(konfigurasiSso({ SSO_DOMAIN_EMAIL_DITOLAK: "" }).domainEmailDitolak, [], "diisi kosong = tidak ada yang ditolak");
  assert.equal(konfigurasiSso({ SSO_AKTIF: "true", SSO_MODE: "akses" }).mode, "akses");
  assert.throws(() => konfigurasiSso({ SSO_MODE: "tiruan" }), /SSO_MODE/);
  assert.throws(() => konfigurasiSso({ SSO_MODE: "saml" }), /SSO_MODE/);
  assert.deepEqual(konfigurasiSso({ SSO_DOMAIN_EMAIL_DITOLAK: " @Students.Unila.ac.id, ,mhs.test " }).domainEmailDitolak, ["students.unila.ac.id", "mhs.test"]);
});

test("state dan tujuan: waktu konstan, kosong ditolak, hanya jalur dalam aplikasi", () => {
  assert.equal(stateCocok("abc", "abc"), true);
  assert.equal(stateCocok("abc", "abd"), false);
  assert.equal(stateCocok("abc", "abcd"), false);
  assert.equal(stateCocok(null, "abc"), false);
  assert.equal(stateCocok("", ""), false);
  assert.equal(tujuanAman("/led"), "/led");
  for (const x of ["//jahat.test", "/\\jahat.test", "https://jahat.test", "/login", "/api/sso/mulai", "", null]) assert.equal(tujuanAman(x), null, String(x));
});

test("periksa diam: hanya bila SSO_MASUK_OTOMATIS=true, mode cas, tanpa galat/keluar, belum dicoba", () => {
  assert.equal(ssoMasukOtomatis({}), false);
  assert.equal(ssoMasukOtomatis({ SSO_MASUK_OTOMATIS: "true" }), true);
  const dasar = { aktif: true, otomatis: true, mode: "cas", sudahDicoba: false };
  assert.equal(perluPeriksaSsoDiam({ ...dasar, otomatis: false }), false);
  assert.equal(perluPeriksaSsoDiam(dasar), true);
  assert.equal(perluPeriksaSsoDiam({ ...dasar, aktif: false }), false);
  assert.equal(perluPeriksaSsoDiam({ ...dasar, mode: "akses" }), false);
  assert.equal(perluPeriksaSsoDiam({ ...dasar, galat: "sso_gagal" }), false);
  assert.equal(perluPeriksaSsoDiam({ ...dasar, keluar: "sso" }), false);
  assert.equal(perluPeriksaSsoDiam({ ...dasar, sudahDicoba: true }), false);
});

test("penyedia Access belum dikonfigurasi dan tidak menebak parameter", async () => {
  const { penyediaAkses } = await import("../../src/modules/bersama/sso/akses");
  assert.throws(() => penyediaAkses.urlMasuk("s"), /Penyedia Access belum dikonfigurasi/);
  await assert.rejects(penyediaAkses.bacaHasil(new Request("http://x/")), /belum dikonfigurasi/);
  const isi = readFileSync(join(akar, "src/modules/bersama/sso/akses.ts"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(isi, /app_key|nm_pengguna|a_aktif|fetch\(/);
});

test("rute SSO: tanpa penyedia tiruan; endpoint sesi hanya server; sesi tidak ditulis manual", () => {
  assert.equal(existsSync(join(akar, "src/app/api/sso/tiruan")), false);
  assert.equal(existsSync(join(akar, "src/modules/bersama/sso/tiruan.ts")), false);
  const plugin = readFileSync(join(akar, "src/modules/bersama/sso/plugin.ts"), "utf8");
  assert.match(plugin, /SERVER_ONLY: true/);
  assert.match(plugin, /setSessionCookie\(ctx/);
  const kembali = readFileSync(join(akar, "src/app/api/sso/kembali/route.ts"), "utf8");
  assert.doesNotMatch(kembali, /session_token|cookies\.set\(/);
  for (const r of ["mulai", "kembali", "keluar"]) assert.ok(existsSync(join(akar, `src/app/api/sso/${r}/route.ts`)), r);
});

test("S6: tombol Keluar memakai /api/sso/keluar dan berpindah penuh", async () => {
  const menu = readFileSync(join(akar, "src/components/shell/menu-pengguna.tsx"), "utf8");
  assert.match(menu, /fetch\("\/api\/sso\/keluar", \{ method: "POST" \}\)/);
  assert.match(menu, /window\.location\.assign\(tujuan\)/);
  assert.match(menu, /await authClient\.signOut\(\)/, "cadangan bila rute gagal");
});
