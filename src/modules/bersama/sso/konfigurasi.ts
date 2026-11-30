import { URL_CAS_BAWAAN } from "./cas";

/**
 * Konfigurasi SSO Unila (Rencana 18 Nov S3/S5). Bawaan mati: tombol "Masuk dengan SSO Unila" hanya tampil dan rute SSO
 * hanya berjalan bila `SSO_AKTIF=true`. Nilai variabel (app_key dsb.) tidak pernah dicetak atau dicatat.
 */

type Env = Record<string, string | undefined>;

export function ssoAktif(env: Env = process.env): boolean {
  return (env.SSO_AKTIF ?? "").trim().toLowerCase() === "true";
}

/**
 * cas = CAS Unila langsung (bawaan sejak 30 Nov 2026); akses = API Manajemen Akses (app_key, belum dikonfigurasi).
 * Penyedia tiruan dihapus 30 Nov 2026 atas permintaan Adrianne: SSO selalu ke login.unila.ac.id yang asli.
 */
export type ModeSso = "akses" | "cas";

export interface KonfigurasiSso {
  aktif: boolean;
  mode: ModeSso;
  /** Rahasia; hanya dipakai penyedia Access. */
  appKey: string | null;
  urlMulai: string;
  /** Alamat kembali absolut. Mode cas: bila kosong, `BETTER_AUTH_URL` + /api/sso/kembali. */
  urlKembali: string | null;
  /** Server CAS Unila (mode cas). */
  urlCas: string;
  urlKeluar: string | null;
  /** Domain email mahasiswa (huruf kecil, tanpa "@"). */
  domainEmailDitolak: string[];
}

export const DOMAIN_MAHASISWA_BAWAAN = "students.unila.ac.id";

export const URL_MULAI_BAWAAN = "https://akses.unila.ac.id/api/live/v1/auth/login/sso";

/** Baca konfigurasi dari env. `SSO_MODE` bawaan `cas`. */
export function konfigurasiSso(env: Env = process.env): KonfigurasiSso {
  const modeMentah = (env.SSO_MODE ?? "").trim().toLowerCase() || "cas";
  if (modeMentah !== "akses" && modeMentah !== "cas") throw new Error("SSO_MODE harus 'cas' atau 'akses'.");
  const mode = modeMentah as ModeSso;
  const kosongNull = (v: string | undefined) => (v && v.trim() ? v.trim() : null);
  return {
    aktif: ssoAktif(env),
    mode,
    appKey: kosongNull(env.SSO_APP_KEY),
    urlMulai: kosongNull(env.SSO_URL_MULAI) ?? URL_MULAI_BAWAAN,
    urlKembali: kosongNull(env.SSO_URL_KEMBALI)
      ?? (mode === "cas" && kosongNull(env.BETTER_AUTH_URL) ? `${kosongNull(env.BETTER_AUTH_URL)!.replace(/\/+$/, "")}/api/sso/kembali` : null),
    urlCas: kosongNull(env.SSO_URL_CAS) ?? URL_CAS_BAWAAN,
    urlKeluar: kosongNull(env.SSO_URL_KELUAR),
    // email mahasiswa Unila: <NPM>@students.unila.ac.id (Adrianne, 30 Nov 2026). Tidak diisi → bawaan itu; diisi kosong
    // ("") → tidak ada domain yang ditolak (mis. untuk mencoba SSO dengan akun mahasiswa)
    domainEmailDitolak: (env.SSO_DOMAIN_EMAIL_DITOLAK ?? DOMAIN_MAHASISWA_BAWAAN)
      .split(",")
      .map((d) => d.trim().toLowerCase().replace(/^@/, ""))
      .filter(Boolean),
  };
}
