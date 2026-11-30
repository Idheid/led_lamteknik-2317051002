import "./siapan";
import { after, afterEach, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { prisma } from "@/modules/bersama/db";
import { auth } from "@/modules/bersama/auth";
import { aturAktifAkun, buatAkunAsesor, buatAkunTimProdi, simpanProdi } from "@/modules/bersama/data/organisasi";
import { PENYEDIA_SSO, type HasilSso } from "@/modules/bersama/sso/penyedia";
import { GET as mulai } from "@/app/api/sso/mulai/route";
import { GET as kembali } from "@/app/api/sso/kembali/route";
import { POST as keluar } from "@/app/api/sso/keluar/route";
import { bersihkanDb, buatAdmin, imporSeed, siapkanFakultas } from "./bantu";

/**
 * Rencana 18 Nov S5–S6 lewat rute sungguhan. Sejak 30 Nov 2026 penyedia tiruan dihapus: alur memakai CAS Unila
 * (`SSO_MODE=cas`) dengan server CAS palsu yang membalas `serviceValidate` seperti CAS 2.0 (docs/SSO-CAS-CATATAN.md).
 */

const ASAL = "http://localhost:3000";
const CAS = "https://login.unila.ac.id/cas";
let admin: Awaited<ReturnType<typeof buatAdmin>>;
const fetchAsli = globalThis.fetch;

/** Tiket → hasil SSO yang akan dibalas CAS palsu. */
const tiketCas = new Map<string, HasilSso>();
let nomorTiket = 0;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function casPalsu() {
  globalThis.fetch = (async (masukan: string | URL | Request) => {
    const u = new URL(String(masukan));
    if (u.origin + u.pathname !== `${CAS}/serviceValidate`) return fetchAsli(masukan);
    const h = tiketCas.get(u.searchParams.get("ticket") ?? "");
    if (!h) {
      return new Response(`<cas:serviceResponse xmlns:cas="http://www.yale.edu/tp/cas"><cas:authenticationFailure code="INVALID_TICKET">tidak dikenal</cas:authenticationFailure></cas:serviceResponse>`);
    }
    return new Response(`<cas:serviceResponse xmlns:cas="http://www.yale.edu/tp/cas"><cas:authenticationSuccess>
      <cas:user>${esc(h.username)}</cas:user><cas:attributes>
      <cas:nm_pengguna>${esc(h.nama)}</cas:nm_pengguna>${h.email ? `<cas:email>${esc(h.email)}</cas:email>` : ""}
      <cas:a_aktif>${h.aktif ? "1" : "0"}</cas:a_aktif></cas:attributes></cas:authenticationSuccess></cas:serviceResponse>`);
  }) as typeof fetch;
}

before(async () => {
  process.env.SSO_AKTIF = "true";
  process.env.SSO_MODE = "cas";
  process.env.BETTER_AUTH_URL = ASAL;
  delete process.env.SSO_DOMAIN_EMAIL_DITOLAK; // bawaan students.unila.ac.id
  delete process.env.SSO_URL_KEMBALI;
  await bersihkanDb();
  await imporSeed();
  admin = await buatAdmin();
});
beforeEach(() => {
  process.env.SSO_AKTIF = "true";
  casPalsu();
});
afterEach(() => {
  globalThis.fetch = fetchAsli;
});
after(() => prisma.$disconnect());

const PERSONA = {
  dosenTerdaftar: { username: "dosen.contoh", nama: "Dosen Contoh Terdaftar", email: "dosen.contoh@unila.ac.id", aktif: true, status: null },
  dosenBaru: { username: "dosen.baru", nama: "Dosen Baru", email: "dosen.baru@unila.ac.id", aktif: true, status: null },
  mahasiswa: { username: "2115061999", nama: "Mahasiswa Contoh", email: "2115061999@students.unila.ac.id", aktif: true, status: null },
  nonaktif: { username: "tendik.nonaktif", nama: "Tendik Nonaktif", email: "tendik.nonaktif@unila.ac.id", aktif: false, status: null },
} satisfies Record<string, HasilSso>;

/** Mulai login (cookie state), "login di CAS" (tiket), lalu browser kembali ke alamat service dengan `ticket`. */
async function loginSso(hasil: HasilSso, opsi: { ke?: string; stateLain?: string; tiket?: string } = {}) {
  const r1 = await mulai(new NextRequest(`${ASAL}/api/sso/mulai${opsi.ke ? `?ke=${encodeURIComponent(opsi.ke)}` : ""}`));
  assert.equal(r1.status, 303);
  const keCas = new URL(r1.headers.get("location")!);
  assert.equal(keCas.origin + keCas.pathname, `${CAS}/login`);
  const state = r1.cookies.get("sso_state")!.value;
  assert.ok(state.length >= 40);
  const ke = r1.cookies.get("sso_ke")?.value;
  const cookie = `sso_state=${state}${ke ? `; sso_ke=${encodeURIComponent(ke)}` : ""}`;
  const tiket = opsi.tiket ?? `ST-${++nomorTiket}-uji`;
  if (!opsi.tiket) tiketCas.set(tiket, hasil);
  const service = new URL(keCas.searchParams.get("service")!);
  assert.equal(service.origin + service.pathname, `${ASAL}/api/sso/kembali`);
  if (opsi.stateLain) service.searchParams.set("state", opsi.stateLain);
  service.searchParams.set("ticket", tiket);
  const r2 = await kembali(new NextRequest(service, { headers: { cookie } }));
  const lokasi = new URL(r2.headers.get("location")!);
  const setCookie = r2.headers.getSetCookie();
  return {
    status: r2.status, jalur: lokasi.pathname + lokasi.search,
    sesi: setCookie.some((c) => /session_token=[^;]+/.test(c) && !/Max-Age=0/i.test(c)),
    cookie: setCookie.filter((c) => !/Max-Age=0/i.test(c)),
  };
}

const ringkas = ({ status, jalur, sesi }: { status: number; jalur: string; sesi: boolean }) => ({ status, jalur, sesi });

test("SSO: dosen terdaftar masuk dengan perannya ke tujuan; sesi lewatSso; Account sso-unila; log tanpa UNILA ID", async () => {
  await siapkanFakultas(admin);
  const prodi = await simpanProdi(admin, { nama: "Teknik Mesin", jenjang: "S1", kodePddikti: "21201", identitas: {} });
  const tim = await buatAkunTimProdi(admin, { nama: "Dosen Mesin", email: "dosen.mesin@uji.test", kataSandi: "SandiMesin#123", prodiId: prodi.id, usernameSso: "dosen.contoh" });

  const r = await loginSso(PERSONA.dosenTerdaftar, { ke: "/led" });
  assert.deepEqual([r.status, r.jalur, r.sesi], [303, "/led", true]);
  const u = await prisma.user.findUniqueOrThrow({ where: { id: tim.id }, include: { accounts: true, sessions: true } });
  assert.equal(u.role, "TIM_PRODI", "SSO tidak mengubah peran");
  assert.deepEqual(u.accounts.map((a) => a.providerId).sort(), ["credential", PENYEDIA_SSO]);
  assert.equal(u.sessions.length, 1);
  assert.equal(u.sessions[0].lewatSso, true);
  // 30 Nov 2026: sesi SSO 15 menit (sama dengan sesi SSO Unila), tidak diperpanjang saat dipakai
  const sisaMenit = (u.sessions[0].expiresAt.getTime() - Date.now()) / 60_000;
  assert.ok(sisaMenit > 14.5 && sisaMenit <= 15, `sisa ${sisaMenit} menit`);
  assert.ok(r.cookie.some((c) => /dont_remember=/.test(c)), "cookie dont_remember (tanpa perpanjangan)");
  const jamSesi = r.cookie.map((c) => c.split(";")[0]).join("; ");
  await prisma.session.update({ where: { id: u.sessions[0].id }, data: { createdAt: new Date(Date.now() - 2 * 86_400_000), updatedAt: new Date(Date.now() - 2 * 86_400_000) } });
  const sesi = await auth.api.getSession({ headers: new Headers({ cookie: jamSesi }) });
  assert.equal(sesi?.user.id, tim.id);
  const sesudah = await prisma.session.findUniqueOrThrow({ where: { id: u.sessions[0].id } });
  assert.equal(sesudah.expiresAt.getTime(), u.sessions[0].expiresAt.getTime(), "tidak diperpanjang");
  assert.ok(u.loginTerakhir, "hook session.create tetap mengisi login terakhir");
  const log = await prisma.logAktivitas.findFirstOrThrow({ where: { aksi: "masuk_sso", objekId: tim.id } });
  assert.doesNotMatch(JSON.stringify(log.detail), /dosen\.contoh|@/);

  const r2 = await loginSso(PERSONA.dosenTerdaftar);
  assert.equal(r2.jalur.startsWith("/led"), true);
  assert.equal(await prisma.account.count({ where: { userId: tim.id, providerId: PENYEDIA_SSO } }), 1);
  assert.equal((await loginSso(PERSONA.dosenTerdaftar, { ke: "//jahat.test" })).jalur.startsWith("/led"), true);
});

test("SSO: UNILA ID dari CAS huruf besar tetap cocok (dinormalkan huruf kecil)", async () => {
  const r = await loginSso({ ...PERSONA.dosenTerdaftar, username: "Dosen.Contoh" });
  assert.equal(r.sesi, true);
  assert.equal(await prisma.user.count({ where: { usernameSso: "dosen.contoh" } }), 1);
});

test("SSO: dosen belum terdaftar menjadi Tamu tanpa sandi; Admin UPPS mendapat pemberitahuan", async () => {
  const r = await loginSso(PERSONA.dosenBaru);
  assert.deepEqual([r.status, r.jalur, r.sesi], [303, "/dashboard", true]);
  const u = await prisma.user.findUniqueOrThrow({ where: { usernameSso: "dosen.baru" }, include: { accounts: true } });
  assert.deepEqual([u.role, u.name, u.email, u.emailVerified, u.wajibGantiSandi], ["TAMU", "Dosen Baru", "dosen.baru@unila.ac.id", true, false]);
  assert.deepEqual(u.accounts.map((a) => [a.providerId, a.accountId, a.password]), [[PENYEDIA_SSO, "dosen.baru", null]]);
  const p = await prisma.pemberitahuan.findFirstOrThrow({ where: { userId: admin.id, pesan: { contains: "Tamu baru masuk lewat SSO" } } });
  assert.equal(p.tautan, "/admin/akun?saring=tamu");
  await loginSso(PERSONA.dosenBaru);
  assert.equal(await prisma.user.count({ where: { usernameSso: "dosen.baru" } }), 1);
  assert.equal(await prisma.pemberitahuan.count({ where: { userId: admin.id, pesan: { contains: "Tamu baru masuk lewat SSO" } } }), 1);
});

test("SSO: email SSO sudah dipakai akun ber-UNILA ID lain → Tamu memakai <username>@sso.invalid", async () => {
  await buatAkunAsesor(admin, { nama: "Pemilik Email", email: "rebutan@unila.ac.id", kataSandi: "SandiRebut#123", usernameSso: "pemilik.lain" });
  const r = await loginSso({ username: "orang.lain", nama: "Orang Lain", email: "rebutan@unila.ac.id", aktif: true, status: null });
  assert.equal(r.jalur, "/dashboard");
  assert.equal((await prisma.user.findUniqueOrThrow({ where: { usernameSso: "orang.lain" } })).email, "orang.lain@sso.invalid");
});

test("SSO: akun tanpa UNILA ID TIDAK dicocokkan lewat email (keputusan ⏸ S5) → masuk sebagai Tamu baru", async () => {
  const a = await buatAkunAsesor(admin, { nama: "Reviewer Email", email: "reviewer.email@unila.ac.id", kataSandi: "SandiRev#123" });
  const r = await loginSso({ username: "reviewer.email", nama: "Reviewer Email", email: "Reviewer.Email@unila.ac.id", aktif: true, status: null });
  assert.equal(r.jalur, "/dashboard");
  const u = await prisma.user.findUniqueOrThrow({ where: { id: a.id } });
  assert.deepEqual([u.role, u.usernameSso], ["ASESOR", null], "akun lama tidak disentuh");
  const tamu = await prisma.user.findUniqueOrThrow({ where: { usernameSso: "reviewer.email" } });
  assert.deepEqual([tamu.role, tamu.email], ["TAMU", "reviewer.email@sso.invalid"]);
  await prisma.user.delete({ where: { id: tamu.id } });
  await prisma.user.update({ where: { id: a.id }, data: { usernameSso: "reviewer.email" } });
  await loginSso({ username: "reviewer.email", nama: "Reviewer Email", email: null, aktif: true, status: null });
  assert.equal(await prisma.session.count({ where: { userId: a.id, lewatSso: true } }), 1);
});

test("SSO: mahasiswa (domain email), akun SSO nonaktif (a_aktif=0), dan akun aplikasi nonaktif ditolak", async () => {
  const sebelum = await prisma.user.count();
  const sesiSebelum = await prisma.session.count();
  assert.deepEqual(ringkas(await loginSso(PERSONA.mahasiswa)), { status: 303, jalur: "/login?galat=sso_mahasiswa", sesi: false });
  assert.deepEqual(ringkas(await loginSso(PERSONA.nonaktif)), { status: 303, jalur: "/login?galat=sso_nonaktif", sesi: false });
  assert.equal(await prisma.user.count(), sebelum);

  const a = await buatAkunAsesor(admin, { nama: "Reviewer Nonaktif", email: "nonaktif@uji.test", kataSandi: "SandiNon#123", usernameSso: "reviewer.nonaktif" });
  await aturAktifAkun(admin, a.id, false);
  const r = await loginSso({ username: "reviewer.nonaktif", nama: "R", email: null, aktif: true, status: null });
  assert.deepEqual([r.jalur, r.sesi], ["/login?galat=sso_dinonaktifkan", false]);
  assert.equal(await prisma.session.count(), sesiSebelum);
  const log = await prisma.logAktivitas.findMany({ where: { aksi: "sso_ditolak" } });
  assert.deepEqual(new Set(log.map((l) => (l.detail as { kode: string }).kode)), new Set(["sso_mahasiswa", "sso_nonaktif", "sso_dinonaktifkan"]));
  for (const l of log) assert.doesNotMatch(JSON.stringify(l.detail), /@|2115061999|reviewer\.nonaktif/);
});

test("SSO: state salah, tiket tidak dikenal CAS, CAS menolak alamat; SSO mati → sso_mati; Access belum siap → sso_gagal", async () => {
  const sebelum = await prisma.user.count();
  assert.deepEqual(ringkas(await loginSso(PERSONA.dosenBaru, { stateLain: "state-lain" })), { status: 303, jalur: "/login?galat=sso_gagal", sesi: false });
  assert.deepEqual(ringkas(await loginSso(PERSONA.dosenBaru, { tiket: "ST-palsu" })), { status: 303, jalur: "/login?galat=sso_gagal", sesi: false });
  globalThis.fetch = (async () => new Response("Unauthorized Service Access", { status: 500 })) as typeof fetch;
  assert.deepEqual(ringkas(await loginSso(PERSONA.dosenBaru)), { status: 303, jalur: "/login?galat=sso_gagal", sesi: false });
  casPalsu();
  assert.equal(await prisma.user.count(), sebelum);

  process.env.SSO_AKTIF = "false";
  for (const r of [await mulai(new NextRequest(`${ASAL}/api/sso/mulai`)), await kembali(new NextRequest(`${ASAL}/api/sso/kembali`))]) {
    assert.equal(new URL(r.headers.get("location")!).search, "?galat=sso_mati");
  }
  process.env.SSO_AKTIF = "true";

  process.env.SSO_MODE = "akses";
  try {
    const r = await mulai(new NextRequest(`${ASAL}/api/sso/mulai`));
    assert.equal(new URL(r.headers.get("location")!).search, "?galat=sso_gagal");
  } finally {
    process.env.SSO_MODE = "cas";
  }
});

test("Masuk otomatis: sudah login SSO Unila → gateway mengembalikan tiket, langsung masuk tanpa form", async () => {
  const r1 = await mulai(new NextRequest(`${ASAL}/api/sso/mulai?diam=1&ke=%2Fled`));
  const keCas = new URL(r1.headers.get("location")!);
  assert.equal(keCas.searchParams.get("gateway"), "true");
  assert.equal(r1.cookies.get("sso_diam")?.value, "1");
  assert.equal(r1.cookies.get("sso_dicoba")?.value, "1", "tidak dicoba ulang selama 15 menit");
  assert.equal(r1.cookies.get("sso_dicoba")?.path, "/");
  const state = r1.cookies.get("sso_state")!.value;
  const cookie = `sso_state=${state}; sso_ke=${encodeURIComponent("/led")}; sso_diam=1`;

  // belum login SSO: CAS kembali tanpa ticket → halaman masuk biasa, tanpa pesan galat dan tanpa sesi
  const tanpa = await kembali(new NextRequest(keCas.searchParams.get("service")!, { headers: { cookie } }));
  assert.equal(tanpa.headers.get("location"), `${ASAL}/login`);
  assert.equal(tanpa.headers.getSetCookie().some((c) => /session_token=[^;]+/.test(c) && !/Max-Age=0/i.test(c)), false);

  // sudah login SSO: CAS kembali dengan ticket → masuk
  tiketCas.set("ST-gateway", PERSONA.dosenBaru);
  const service = new URL(keCas.searchParams.get("service")!);
  service.searchParams.set("ticket", "ST-gateway");
  const ada = await kembali(new NextRequest(service, { headers: { cookie } }));
  // tujuan /led diteruskan; penjaga halaman LED mengalihkan Tamu ke dashboard
  assert.equal(new URL(ada.headers.get("location")!).pathname, "/led");
  assert.ok(ada.headers.getSetCookie().some((c) => /session_token=[^;]+/.test(c) && !/Max-Age=0/i.test(c)));
});

test("SSO: endpoint pembuat sesi hanya bisa dipanggil server, tidak lewat HTTP /api/auth", async () => {
  const u = await prisma.user.findFirstOrThrow({ where: { role: "ADMIN" } });
  const r = await auth.handler(new Request(`${ASAL}/api/auth/sso-unila/masuk`, {
    method: "POST", headers: { "content-type": "application/json", origin: ASAL }, body: JSON.stringify({ userId: u.id }),
  }));
  assert.equal(r.status, 404);
  assert.equal(r.headers.getSetCookie().length, 0);
});

const jadikanCookie = (setCookie: string[]) => setCookie.map((c) => c.split(";")[0]).join("; ");

async function keluarDengan(cookie: string) {
  const r = await keluar(new NextRequest(`${ASAL}/api/sso/keluar`, { method: "POST", headers: { cookie, origin: ASAL } }));
  assert.equal(r.status, 200);
  return { alamat: ((await r.json()) as { alamat: string }).alamat, setCookie: r.headers.getSetCookie() };
}

test("S6: keluar dari sesi SSO → sesi terhapus, ke CAS logout lalu kembali ke /login?keluar=sso; tidak masuk otomatis lagi", async () => {
  const r = await loginSso(PERSONA.dosenBaru);
  const u = await prisma.user.findUniqueOrThrow({ where: { usernameSso: "dosen.baru" } });
  await prisma.session.deleteMany({ where: { userId: u.id } });
  const r2 = await loginSso(PERSONA.dosenBaru);
  assert.equal(r.sesi && r2.sesi, true);
  assert.equal(await prisma.session.count({ where: { userId: u.id } }), 1);

  const k = await keluarDengan(jadikanCookie(r2.cookie));
  const tujuan = new URL(k.alamat);
  assert.equal(tujuan.origin + tujuan.pathname, `${CAS}/logout`);
  assert.equal(tujuan.searchParams.get("service"), `${ASAL}/login?keluar=sso`);
  assert.equal(await prisma.session.count({ where: { userId: u.id } }), 0, "sesi aplikasi terhapus");
  assert.ok(k.setCookie.some((c) => /session_token=;|session_token=.*Max-Age=0/i.test(c)), "cookie sesi dihapus");
  assert.ok(k.setCookie.some((c) => /^sso_dicoba=1/.test(c)), "halaman masuk tidak langsung memeriksa SSO lagi");
});

test("S6: keluar dari login kata sandi → sesi terhapus, ke /login (tanpa SSO); tanpa sesi tetap /login", async () => {
  await buatAkunAsesor(admin, { nama: "Reviewer Sandi", email: "reviewer.sandi@uji.test", kataSandi: "SandiRev#123" });
  const masuk = await auth.api.signInEmail({ body: { email: "reviewer.sandi@uji.test", password: "SandiRev#123" }, returnHeaders: true });
  const userId = masuk.response.user.id;
  assert.equal(await prisma.session.count({ where: { userId } }), 1);
  const k = await keluarDengan(jadikanCookie(masuk.headers.getSetCookie()));
  assert.equal(k.alamat, "/login");
  assert.equal(await prisma.session.count({ where: { userId } }), 0);
  assert.equal((await keluarDengan("")).alamat, "/login");
});

test("S6: penyedia Access belum dikonfigurasi → sesi SSO tetap terhapus, ke /login", async () => {
  const r = await loginSso(PERSONA.dosenTerdaftar);
  const sebelum = await prisma.session.count({ where: { lewatSso: true } });
  process.env.SSO_MODE = "akses";
  try {
    const k = await keluarDengan(jadikanCookie(r.cookie));
    assert.equal(k.alamat, "/login");
    assert.equal(await prisma.session.count({ where: { lewatSso: true } }), sebelum - 1);
  } finally {
    process.env.SSO_MODE = "cas";
  }
});
