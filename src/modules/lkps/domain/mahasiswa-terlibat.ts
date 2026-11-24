// Kode asal: Achmadghalib725/LKPS_LAM-TEKNIK@184595f (Achmad Ghalib), src/app/(dashboard)/penelitian/page.tsx:
// "mahasiswaTerlibat" berisi nama dipisah koma; "-" atau kosong berarti tidak ada mahasiswa (sinkron Litabmas
// menulis "-" bila kegiatan tanpa mahasiswa).

/** Nama mahasiswa terlibat sebagai daftar (dipangkas, tanpa yang kosong); "-" atau kosong → []. */
export function daftarMahasiswaTerlibat(teks: string | null | undefined): string[] {
  const t = (teks ?? "").trim();
  if (!t || t === "-") return [];
  return t.split(",").map((s) => s.trim()).filter((s) => s && s !== "-");
}
