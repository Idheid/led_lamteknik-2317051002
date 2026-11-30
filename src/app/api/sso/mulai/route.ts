import { NextResponse, type NextRequest } from "next/server";
import { konfigurasiSso, ssoAktif } from "@/modules/bersama/sso/konfigurasi";
import { penyediaSso } from "@/modules/bersama/sso";
import { COOKIE_DIAM, COOKIE_DICOBA, COOKIE_KE, COOKIE_STATE, buatState, opsiCookieDicoba, opsiCookieSso, tujuanAman } from "@/modules/bersama/sso/state";
import { alamat, keLogin } from "../bantu";

/**
 * Mulai login SSO Unila (Rencana 18 Nov S5): buat `state` acak (cookie httpOnly 10 menit), simpan tujuan `ke` (hanya
 * jalur di dalam aplikasi), lalu alihkan ke penyedia. SSO mati → `/login?galat=sso_mati`.
 * `?diam=1` (30 Nov 2026): periksa sesi SSO Unila yang sudah ada tanpa form (CAS `gateway=true`); dipanggil halaman
 * masuk sekali per 15 menit (cookie `sso_dicoba`).
 */
export async function GET(req: NextRequest) {
  const diam = req.nextUrl.searchParams.get("diam") === "1";
  if (!ssoAktif()) return diam ? NextResponse.redirect(alamat(req, "/login"), 303) : keLogin(req, "sso_mati");
  let tujuan: string;
  const state = buatState();
  try {
    tujuan = penyediaSso(konfigurasiSso()).urlMasuk(state, { diam });
  } catch (e) {
    console.error("SSO mulai gagal:", e instanceof Error ? e.message : "galat");
    if (diam) {
      const r = NextResponse.redirect(alamat(req, "/login"), 303);
      r.cookies.set(COOKIE_DICOBA, "1", opsiCookieDicoba());
      return r;
    }
    return keLogin(req, "sso_gagal");
  }
  const res = NextResponse.redirect(alamat(req, tujuan), 303);
  const opsi = opsiCookieSso();
  res.cookies.set(COOKIE_STATE, state, opsi);
  const ke = tujuanAman(req.nextUrl.searchParams.get("ke"));
  if (ke) res.cookies.set(COOKIE_KE, ke, opsi);
  else res.cookies.delete({ name: COOKIE_KE, path: opsi.path });
  if (diam) {
    res.cookies.set(COOKIE_DIAM, "1", opsi);
    res.cookies.set(COOKIE_DICOBA, "1", opsiCookieDicoba());
  } else {
    res.cookies.delete({ name: COOKIE_DIAM, path: opsi.path });
  }
  return res;
}
