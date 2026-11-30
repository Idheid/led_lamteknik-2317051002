import { randomBytes, timingSafeEqual } from "node:crypto";

/** Cookie sementara alur SSO (Rencana 18 Nov S5): `state` acak dan tujuan sesudah login, berlaku 10 menit. */
export const COOKIE_STATE = "sso_state";
export const COOKIE_KE = "sso_ke";
export const LAMA_STATE_DETIK = 600;

export function buatState(): string {
  return randomBytes(32).toString("base64url");
}

/** Bandingkan state dari penyedia dengan cookie (waktu konstan). Kosong = tidak cocok. */
export function stateCocok(dariPenyedia: string | null | undefined, dariCookie: string | null | undefined): boolean {
  if (!dariPenyedia || !dariCookie) return false;
  const a = Buffer.from(dariPenyedia);
  const b = Buffer.from(dariCookie);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Tujuan setelah login hanya jalur di dalam aplikasi (cegah open redirect), sama dengan form login. */
export function tujuanAman(ke: string | null | undefined): string | null {
  return ke && ke.startsWith("/") && !ke.startsWith("//") && !ke.startsWith("/\\") && !ke.startsWith("/login") && !ke.startsWith("/api/") ? ke : null;
}

export function opsiCookieSso(produksi = process.env.NODE_ENV === "production") {
  return { httpOnly: true, secure: produksi, sameSite: "lax" as const, path: "/api/sso", maxAge: LAMA_STATE_DETIK };
}

/**
 * Masuk otomatis bila sudah login SSO Unila (30 Nov 2026, permintaan Adrianne: login di apps.unila.ac.id, lalu LED LAM
 * Teknik terbuka tanpa login lagi). `sso_diam` menandai alur periksa diam (CAS `gateway`); `sso_dicoba` mencegah
 * pemeriksaan berulang selama 15 menit dan sesudah pengguna sengaja keluar.
 */
export const COOKIE_DIAM = "sso_diam";
export const COOKIE_DICOBA = "sso_dicoba";
export const LAMA_DICOBA_DETIK = 15 * 60;

export function opsiCookieDicoba(produksi = process.env.NODE_ENV === "production") {
  return { httpOnly: true, secure: produksi, sameSite: "lax" as const, path: "/", maxAge: LAMA_DICOBA_DETIK };
}

/**
 * Halaman masuk perlu memeriksa sesi SSO diam-diam? Hanya bila `SSO_MASUK_OTOMATIS=true` (bawaan mati, 30 Nov 2026:
 * alur transkrip Pak Ikhsan 9 baris 86–90 memakai tombol SSO di bawah form login; di alamat yang belum diizinkan CAS,
 * pemeriksaan otomatis menahan pengguna di halaman "Application not authorized"), mode CAS, tanpa galat/keluar, dan
 * belum dicoba.
 */
export function perluPeriksaSsoDiam(x: { aktif: boolean; otomatis: boolean; mode: string; galat?: unknown; keluar?: unknown; sudahDicoba: boolean }): boolean {
  return x.aktif && x.otomatis && x.mode === "cas" && !x.galat && !x.keluar && !x.sudahDicoba;
}

/** `SSO_MASUK_OTOMATIS=true`: periksa sesi SSO Unila diam-diam saat halaman masuk dibuka. */
export function ssoMasukOtomatis(env: Record<string, string | undefined> = process.env): boolean {
  return (env.SSO_MASUK_OTOMATIS ?? "").trim().toLowerCase() === "true";
}
