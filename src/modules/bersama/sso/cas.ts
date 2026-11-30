import { GalatSso, type HasilSso, type PenyediaSso } from "./penyedia";

/**
 * Penyedia CAS Unila langsung (30 Nov 2026), setara paket Laravel `unila/sso` (github.com/muhammadikhsan94/sso-unila,
 * Muhammad Ikhsan / Pak Ihsan): phpCAS, protokol CAS 2.0, server `login.unila.ac.id`, uri `/cas`, port 443.
 * Sumber dan hasil uji di docs/SSO-CAS-CATATAN.md; tidak ada nama parameter yang ditebak:
 * - mulai: `<cas>/login?service=<alamat kembali>` (phpCAS `forceAuthentication`);
 * - CAS mengembalikan browser ke `<alamat kembali>&ticket=ST-…` (GET);
 * - validasi server-ke-server: `<cas>/serviceValidate?service=…&ticket=…` (phpCAS `getServerServiceValidateURL`),
 *   jawaban XML `cas:authenticationSuccess` → `cas:user` + `cas:attributes` (`nm_pengguna`, `email`, `a_aktif`,
 *   sama dengan `SSO::getUser()`);
 * - keluar: `<cas>/logout?service=<alamat>` (phpCAS `logoutWithRedirectService`);
 * - periksa diam: `<cas>/login?service=…&gateway=true` (phpCAS `checkAuthentication` → `getServerLoginURL(gateway)`;
 *   dipakai `SSO::check()`): bila browser sudah login SSO Unila (mis. lewat apps.unila.ac.id), CAS langsung kembali
 *   dengan tiket; bila belum, kembali tanpa tiket dan tanpa menampilkan form.
 * Perbedaan dari paket PHP: sertifikat TLS server CAS tetap diperiksa (paket memanggil `setNoCasServerValidation`),
 * dan `state` acak dibawa di alamat kembali supaya tiket milik orang lain tidak bisa disisipkan (CSRF login).
 * CAS tidak mengirim peran (dosen/mahasiswa); mahasiswa ditolak lewat `SSO_DOMAIN_EMAIL_DITOLAK`.
 */

export const URL_CAS_BAWAAN = "https://login.unila.ac.id/cas";
const BATAS_WAKTU_MS = 20_000;

export interface KonfigurasiCas {
  urlCas: string;
  /** Alamat kembali absolut tanpa query, mis. https://<domain>/api/sso/kembali (harus terdaftar di CAS Unila). */
  urlKembali: string;
}

/** Alamat kembali yang dikirim ke CAS; harus sama persis saat mulai dan saat validasi. */
export function layananCas(k: KonfigurasiCas, state: string): string {
  const u = new URL(k.urlKembali);
  u.searchParams.set("state", state);
  return u.toString();
}

const ENTITAS: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function urai(teks: string): string {
  return teks
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (asli, e: string) => {
      if (e[0] === "#") {
        const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(n) ? String.fromCodePoint(n) : asli;
      }
      return ENTITAS[e.toLowerCase()] ?? asli;
    })
    .trim();
}

/** Isi elemen pertama bernama `nama` (awalan namespace apa pun, mis. `cas:`), atau null. */
function elemen(xml: string, nama: string): string | null {
  const m = new RegExp(`<(?:[\\w-]+:)?${nama}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?${nama}>`, "i").exec(xml);
  return m ? urai(m[1]) : null;
}

/** Nilai `a_aktif` yang berarti tidak aktif. Bentuk nilai sungguhan belum diketahui; kosong dianggap aktif. */
const TIDAK_AKTIF = new Set(["0", "false", "f", "n", "no", "tidak", "nonaktif", "non-aktif", "tidak aktif"]);

/**
 * Jawaban `serviceValidate` CAS 2.0 → HasilSso. Galat bila gagal (`cas:authenticationFailure`) atau bentuk tidak
 * dikenal; pesan galat hanya memuat kode CAS, bukan isi jawaban (bisa memuat data pribadi).
 */
export function bacaJawabanCas(xml: string): HasilSso {
  const sukses = elemen(xml, "authenticationSuccess");
  if (sukses === null) {
    const kode = /<(?:[\w-]+:)?authenticationFailure[^>]*\scode="([^"]*)"/i.exec(xml)?.[1];
    throw new GalatSso(`Validasi tiket CAS gagal${kode ? ` (${kode})` : ""}.`);
  }
  const username = elemen(sukses, "user")?.toLowerCase();
  if (!username) throw new GalatSso("Jawaban CAS tanpa user.");
  const atribut = elemen(sukses, "attributes") ?? "";
  const aktif = elemen(atribut, "a_aktif");
  return {
    username,
    nama: elemen(atribut, "nm_pengguna") || username,
    // dinormalkan huruf kecil seperti username (pencocokan email bentrok dan domain mahasiswa)
    email: elemen(atribut, "email")?.toLowerCase() || null,
    aktif: aktif === null || !TIDAK_AKTIF.has(aktif.trim().toLowerCase()),
    status: null,
  };
}

export function penyediaCas(k: KonfigurasiCas): PenyediaSso {
  const dasar = k.urlCas.replace(/\/+$/, "");
  return {
    urlMasuk(state, opsi) {
      return `${dasar}/login?service=${encodeURIComponent(layananCas(k, state))}${opsi?.diam ? "&gateway=true" : ""}`;
    },
    async bacaHasil(permintaan) {
      const url = new URL(permintaan.url);
      const tiket = url.searchParams.get("ticket");
      const state = url.searchParams.get("state");
      if (!tiket || !state) throw new GalatSso("Kiriman CAS tanpa ticket atau state.");
      const validasi = `${dasar}/serviceValidate?service=${encodeURIComponent(layananCas(k, state))}&ticket=${encodeURIComponent(tiket)}`;
      let res: Response;
      try {
        res = await fetch(validasi, { cache: "no-store", signal: AbortSignal.timeout(BATAS_WAKTU_MS) });
      } catch {
        throw new GalatSso("Server CAS tidak dapat dihubungi.");
      }
      // CAS Unila membalas 500 "Unauthorized Service Access" untuk alamat yang belum terdaftar (uji 30 Nov 2026)
      if (!res.ok) throw new GalatSso(`Validasi tiket CAS ditolak (status ${res.status}).`);
      return { hasil: bacaJawabanCas(await res.text()), state };
    },
    urlKeluar(kembaliKe) {
      return `${dasar}/logout?service=${encodeURIComponent(kembaliKe)}`;
    },
  };
}
