import { NextResponse } from "next/server";
import { jalankanRute } from "@/modules/bersama/rute";
import { prodiAktifWajib } from "@/modules/lkps/data/prodi-aktif";
import { batalkanSinkronOneData, GalatOneDataMati, mulaiSinkronOneData, statusSinkronOneData } from "@/modules/lkps/data/onedata/sinkron";

/**
 * Gabung LKPS G6: pengganti /api/onedata/sync kode asal (Achmadghalib725/LKPS_LAM-TEKNIK@c718eff). Mati secara bawaan:
 * tanpa LKPS_ONEDATA_AKTIF=true dan variabel MYUNILA_* lengkap → 503 "Sinkron One Data belum diaktifkan".
 * Ikut Ghalib H5 (24 Nov 2026): sinkron berjalan di worker dengan progres.
 * - POST `{ domain }` → `{ tugas }` (202): tugas baru di antrean;
 * - GET → `{ tugas }`: tugas terbaru prodi aktif (progres, hasil);
 * - DELETE → `{ dibatalkan }`: batalkan tugas yang masih berjalan.
 */
export function POST(req: Request) {
  return jalankanRute(async (p) => {
    const prodiId = await prodiAktifWajib(p, req);
    const masukan = await req.json().catch(() => ({}));
    try {
      return NextResponse.json({ tugas: await mulaiSinkronOneData(p, prodiId, masukan) }, { status: 202 });
    } catch (e) {
      if (e instanceof GalatOneDataMati) return NextResponse.json({ pesan: e.message }, { status: 503 });
      throw e;
    }
  });
}

export function GET(req: Request) {
  return jalankanRute(async (p) => NextResponse.json({ tugas: await statusSinkronOneData(p, await prodiAktifWajib(p, req)) }));
}

export function DELETE(req: Request) {
  return jalankanRute(async (p) => NextResponse.json(await batalkanSinkronOneData(p, await prodiAktifWajib(p, req))));
}
