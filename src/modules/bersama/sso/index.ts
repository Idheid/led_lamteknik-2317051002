import type { KonfigurasiSso } from "./konfigurasi";
import type { PenyediaSso } from "./penyedia";
import { penyediaAkses } from "./akses";
import { penyediaTiruan } from "./tiruan";
import { GalatSso } from "./penyedia";
import { penyediaCas } from "./cas";

/** Penyedia sesuai `SSO_MODE`. */
export function penyediaSso(k: Pick<KonfigurasiSso, "mode"> & Partial<Pick<KonfigurasiSso, "urlCas" | "urlKembali">>): PenyediaSso {
  if (k.mode === "tiruan") return penyediaTiruan;
  if (k.mode === "cas") {
    if (!k.urlCas || !k.urlKembali) throw new GalatSso("Mode CAS butuh SSO_URL_KEMBALI atau BETTER_AUTH_URL.");
    return penyediaCas({ urlCas: k.urlCas, urlKembali: k.urlKembali });
  }
  return penyediaAkses;
}
