import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { bacaJawabanCas, layananCas, penyediaCas, URL_CAS_BAWAAN } from "../../src/modules/bersama/sso/cas";
import { konfigurasiSso } from "../../src/modules/bersama/sso/konfigurasi";
import { penyediaSso } from "../../src/modules/bersama/sso";
import { putuskan } from "../../src/modules/bersama/sso/aturan";

/** Penyedia CAS Unila langsung (30 Nov 2026; sumber: paket unila/sso, lihat docs/SSO-CAS-CATATAN.md). */

const fetchAsli = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = fetchAsli;
});

const K = { urlCas: URL_CAS_BAWAAN, urlKembali: "https://led.contoh.invalid/api/sso/kembali" };

const sukses = (aktif: string | null) => `<cas:serviceResponse xmlns:cas="http://www.yale.edu/tp/cas">
  <cas:authenticationSuccess>
    <cas:user>Dosen.Contoh</cas:user>
    <cas:attributes>
      <cas:nm_pengguna>Dr. Dosen &amp; Contoh</cas:nm_pengguna>
      <cas:email>dosen.contoh@eng.unila.ac.id</cas:email>
      ${aktif === null ? "" : `<cas:a_aktif>${aktif}</cas:a_aktif>`}
    </cas:attributes>
  </cas:authenticationSuccess>
</cas:serviceResponse>`;

test("konfigurasi: mode cas, server bawaan login.unila.ac.id/cas, alamat kembali dari BETTER_AUTH_URL bila kosong", () => {
  const k = konfigurasiSso({ SSO_MODE: "cas", BETTER_AUTH_URL: "https://led.contoh.invalid/" });
  assert.equal(k.mode, "cas");
  assert.equal(k.urlCas, "https://login.unila.ac.id/cas");
  assert.equal(k.urlKembali, "https://led.contoh.invalid/api/sso/kembali");
  assert.equal(konfigurasiSso({ SSO_MODE: "cas", SSO_URL_KEMBALI: "https://x.invalid/api/sso/kembali" }).urlKembali, "https://x.invalid/api/sso/kembali");
  assert.throws(() => penyediaSso({ mode: "cas", urlCas: URL_CAS_BAWAAN, urlKembali: null }), /BETTER_AUTH_URL/);
});

test("mulai dan keluar: parameter service seperti phpCAS; state dibawa di alamat kembali", () => {
  const p = penyediaCas(K);
  const masuk = new URL(p.urlMasuk("abc123"));
  assert.equal(masuk.origin + masuk.pathname, "https://login.unila.ac.id/cas/login");
  assert.equal(masuk.searchParams.get("service"), "https://led.contoh.invalid/api/sso/kembali?state=abc123");
  assert.equal(layananCas(K, "abc123"), masuk.searchParams.get("service"));
  assert.equal(masuk.searchParams.get("gateway"), null);
  // periksa diam (phpCAS checkAuthentication): gateway=true
  assert.equal(new URL(p.urlMasuk("abc123", { diam: true })).searchParams.get("gateway"), "true");
  const keluar = new URL(p.urlKeluar("https://led.contoh.invalid/login"));
  assert.equal(keluar.pathname, "/cas/logout");
  assert.equal(keluar.searchParams.get("service"), "https://led.contoh.invalid/login");
});

test("jawaban serviceValidate: user (huruf kecil), nm_pengguna, email, a_aktif; entitas XML diurai", () => {
  const h = bacaJawabanCas(sukses("1"));
  assert.deepEqual(h, { username: "dosen.contoh", nama: "Dr. Dosen & Contoh", email: "dosen.contoh@eng.unila.ac.id", aktif: true, status: null });
  assert.equal(bacaJawabanCas(sukses("1").replace("dosen.contoh@eng", "Dosen.Contoh@ENG")).email, "dosen.contoh@eng.unila.ac.id");
  assert.equal(bacaJawabanCas(sukses("0")).aktif, false);
  assert.equal(bacaJawabanCas(sukses("N")).aktif, false);
  assert.equal(bacaJawabanCas(sukses(null)).aktif, true);
});

test("jawaban gagal: hanya kode CAS di pesan galat, bukan isi jawaban", () => {
  const gagal = `<cas:serviceResponse xmlns:cas="http://www.yale.edu/tp/cas"><cas:authenticationFailure code="INVALID_TICKET">Ticket ST-1 not recognized for rahasia@unila.ac.id</cas:authenticationFailure></cas:serviceResponse>`;
  assert.throws(() => bacaJawabanCas(gagal), (e: Error) => e.message.includes("INVALID_TICKET") && !e.message.includes("rahasia"));
  assert.throws(() => bacaJawabanCas("<html>500</html>"), /gagal/);
});

test("bacaHasil: validasi server-ke-server dengan service yang sama persis; tanpa ticket/state ditolak", async () => {
  let dipanggil = "";
  globalThis.fetch = (async (u: string | URL | Request) => {
    dipanggil = String(u);
    return new Response(sukses("1"), { status: 200 });
  }) as typeof fetch;
  const p = penyediaCas(K);
  const r = await p.bacaHasil(new Request("https://led.contoh.invalid/api/sso/kembali?state=abc123&ticket=ST-9-xyz"));
  assert.equal(r.state, "abc123");
  assert.equal(r.hasil.username, "dosen.contoh");
  const v = new URL(dipanggil);
  assert.equal(v.origin + v.pathname, "https://login.unila.ac.id/cas/serviceValidate");
  assert.equal(v.searchParams.get("ticket"), "ST-9-xyz");
  assert.equal(v.searchParams.get("service"), layananCas(K, "abc123"));
  await assert.rejects(p.bacaHasil(new Request("https://led.contoh.invalid/api/sso/kembali?state=abc123")), /ticket/);

  // alamat belum terdaftar: CAS Unila membalas 500 "Unauthorized Service Access"
  globalThis.fetch = (async () => new Response("Unauthorized Service Access", { status: 500 })) as typeof fetch;
  await assert.rejects(p.bacaHasil(new Request("https://led.contoh.invalid/api/sso/kembali?state=a&ticket=ST-1")), /status 500/);
});

test("aturan: CAS tanpa peran; mahasiswa ditolak lewat domain email, akun nonaktif ditolak", () => {
  const mhs = { ...bacaJawabanCas(sukses("1")), email: "2115061999@students.unila.ac.id" };
  assert.deepEqual(putuskan(mhs, null, { domainEmailDitolak: ["students.unila.ac.id"] }), { jenis: "tolak", kode: "sso_mahasiswa" });
  assert.deepEqual(putuskan(bacaJawabanCas(sukses("0")), null, { domainEmailDitolak: [] }), { jenis: "tolak", kode: "sso_nonaktif" });
  assert.deepEqual(putuskan(bacaJawabanCas(sukses("1")), null, { domainEmailDitolak: ["students.unila.ac.id"] }), { jenis: "buatTamu" });
});
