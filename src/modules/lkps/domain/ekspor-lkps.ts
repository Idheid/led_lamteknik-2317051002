import { tanggalAkhirTs, type IdentitasLkps } from "@/modules/lkps/domain/identitas-lkps";

// Kode asal: Achmadghalib725/LKPS_LAM-TEKNIK@184595f (Achmad Ghalib), src/app/api/export/route.ts.
// Ghalib menulis ulang ekspor supaya data mengisi baris yang tepat di templat resmi LKPS_Akademik_Vokasi-1.xlsx
// (sel Menu, daftar prodi PS!A17, kerja sama dipisah 1-1/1-2/1-3 mulai baris 12, 2a1 baris 7–11, 3a1!A14, dst.).
// Posisi sel, susunan kolom, dan penanda "V" mengikuti kode asal. Perbedaan:
// - tanpa templat, kode asal menghasilkan workbook kosong; di sini sheet cadangan dibuat dengan judul kolom yang sama
//   (Menu cadangan menulis label di kolom B dan nilai di sel yang sama dengan templat, supaya LED tetap bisa membaca
//   Menu!S73 dan Menu!H23);
// - 2a1: baris dipetakan menurut label TS-4…TS (kode asal mengurutkan teks "TS" < "TS-1", sehingga TS jatuh ke baris
//   TS-4);
// - isian karangan kode asal tidak ditulis (dibiarkan kosong untuk diisi manual): nomor SK Rektor di 9b, "Roadmap KBK…"
//   di 6a, "Pemberdayaan Teknologi Masyarakat" di 7, 120 lulusan di 8a, "Wajib"/"Inti"/"V"/"RPS Tersedia" di 5a-1,
//   tanggal bawaan 2022/2025/2024-01-01, nilai bawaan Menu (alamat, email dekan, "Teknik Informatika", "Baik Sekali");
// - 1-1 tidak diisi semua kerja sama bila tidak ada kerja sama pendidikan (kode asal: cadangan semua kerja sama);
// - Menu!S73 = akhir TS (31 Agustus), bukan tanggal pengusul (kode asal), karena LED membaca S73 sebagai tanggal TS;
// - PS: jumlah mahasiswa aktif dari 2a1 TS prodi itu, nomor SK dan masa berlaku dari riwayat akreditasi (kode asal: "-").

export type Nilai = string | number | null;

/** Satu blok baris: ditulis mulai kolom A pada `barisAwal`; `undefined` = sel templat dibiarkan (mis. rumus). */
export interface BlokBaris {
  sheet: string;
  judul: string[];
  barisAwal: number;
  baris: (Nilai | undefined)[][];
  /** Kolom (1 = A) milik templat: dilewati bila templat ada, ditulis di sheet cadangan (mis. label TS 2a1). */
  kolomTemplat?: number[];
}

/** Sel tunggal sheet Menu dengan labelnya (label dipakai untuk sheet cadangan). */
export interface SelMenu {
  alamat: string;
  label: string;
  nilai: Nilai;
}

export interface DataEksporLkps {
  identitas: IdentitasLkps;
  daftarProdi: { jenjang: string; nama: string; peringkat: string; nomorSk: string; berlakuSampai: string; mahasiswaAktif: number | null }[];
  kerjasama: { namaLembaga: string; tingkat: string; judulKegiatan: string; manfaat: string; tanggalMulai: Date; tanggalAkhir: Date; jenisKerjasama: string; bukti: string | null }[];
  seleksi: { tahunSemester: string; dayaTampung: number; jumlahPendaftar: number; jumlahLulusSeleksi: number; mahasiswaBaruReguler: number; mahasiswaBaruTransfer: number; mahasiswaAktifReguler: number; mahasiswaAktifTransfer: number }[];
  dosen: {
    nama: string; nidn: string; pendidikanS2: boolean; pendidikanS3: boolean; prodiPascaS2: string | null; prodiPascaS3: string | null;
    bidangKeahlian: string | null; kesesuaianKompetensi: boolean | null; jabatanAkademik: string; noSertifikatPendidik: string | null;
    sertifikasiDosen: boolean; bidangSertifikasi: string | null; sertifikasiKompetensi: boolean; lembagaSertifikasi: string | null;
    mataKuliahDiampu: string | null; kesesuaianBidang: boolean; mataKuliahPSLain: string | null;
  }[];
  luaranDosen: { jenis: string; judul: string; detail: string | null; tahun: number; namaDosen: string; bidangKeahlian: string | null }[];
  dana: { tahunSemester: string; biayaOperasionalPendidikan: number; biayaPenelitianDosen: number; biayaPkmDosen: number; investasiSdm: number; investasiSarana: number; investasiPrasarana: number }[];
  lab: { namaLab: string; jenisPeralatan: string; kepemilikan: string; kondisi: string; jamPenggunaan: number; luasRuangan: number }[];
  mataKuliah: { kode: string; nama: string; sksTeori: number; sksPraktikum: number; cpl: string; rps: string | null; unitPenyelenggara: string | null }[];
  mbkm: { namaMahasiswa: string; nim: string; namaMitra: string; sksKonversi: number; dosenPembimbing: string; tahun: number }[];
  penelitian: { jenis: string; namaDosen: string; judul: string; mahasiswaTerlibat: string; tahun: number }[];
  ipk: { tahunSemester: string; ipkMinimum: number; ipkRataRata: number; ipkMaksimum: number }[];
  prestasi: { namaKegiatan: string; tingkat: string; penghargaan: string; tahun: number; jenis: string }[];
  spmi: { jenisDokumen: string; tersedia: boolean }[];
}

const tgl = (d: Date) => d.toISOString().slice(0, 10);
const kecil = (v: string | null | undefined) => (v ?? "").toLowerCase();

/** Penanda tingkat seperti kode asal: [wilayah, nasional, internasional]; "internasional" memuat kata "nasional". */
export function penandaTingkat(tingkat: string | null | undefined): [string, string, string] {
  const t = kecil(tingkat);
  const inter = t.includes("internasional");
  const nas = !inter && t.includes("nasional");
  return [!inter && !nas ? "V" : "", nas ? "V" : "", inter ? "V" : ""];
}

/** Baris 2a1 templat: TS-4 di baris 7 sampai TS di baris 11. */
export const BARIS_2A1: Record<string, number> = { "TS-4": 7, "TS-3": 8, "TS-2": 9, "TS-1": 10, TS: 11 };

export function selMenu(i: IdentitasLkps): SelMenu[] {
  return [
    { alamat: "H7", label: "Perguruan tinggi", nilai: i.namaPT },
    { alamat: "H9", label: "Unit Pengelola Program Studi (UPPS)", nilai: i.namaUPPS },
    { alamat: "H11", label: "Jenis program", nilai: i.jenisProgram },
    { alamat: "H23", label: "Nama program studi", nilai: i.namaProdi },
    { alamat: "H39", label: "Alamat", nilai: i.alamat },
    { alamat: "L43", label: "Kota/Kabupaten", nilai: i.kota },
    { alamat: "W43", label: "Kode pos", nilai: i.kodePos },
    { alamat: "H45", label: "Nomor telepon", nilai: i.telepon },
    { alamat: "H47", label: "E-mail", nilai: i.email },
    { alamat: "H49", label: "Website", nilai: i.website },
    { alamat: "H51", label: "Nomor SK pendirian PT", nilai: i.noSkPendirianPT },
    { alamat: "H53", label: "Tanggal SK pendirian PT", nilai: i.tanggalSkPT },
    { alamat: "H55", label: "Pejabat penandatangan SK pendirian PT", nilai: i.pejabatSkPendirianPT },
    { alamat: "H57", label: "Nomor SK pembukaan PS", nilai: i.noSkPembukaanPS },
    { alamat: "H59", label: "Tanggal SK pembukaan PS", nilai: i.tanggalSkPS },
    { alamat: "H61", label: "Pejabat penandatangan SK pembukaan PS", nilai: i.pejabatSkPembukaanPS },
    { alamat: "H63", label: "Tahun pertama kali menerima mahasiswa", nilai: i.tahunPertama },
    { alamat: "H65", label: "Peringkat terbaru akreditasi PS", nilai: i.peringkatAkreditasi },
    { alamat: "H67", label: "Nomor SK BAN-PT/LAM", nilai: i.nomorSkAkreditasi },
    { alamat: "S69", label: "Nama pengusul", nilai: i.namaPengusul },
    { alamat: "S71", label: "Tanggal pengajuan", nilai: i.tanggalPengusul },
    { alamat: "S73", label: "TS (akhir tahun akademik)", nilai: tanggalAkhirTs(i.tsTahunMulai) },
  ];
}

export function susunEksporLkps(d: DataEksporLkps): { menu: SelMenu[]; blok: BlokBaris[] } {
  const blok: BlokBaris[] = [];
  const tambah = (sheet: string, judul: string[], barisAwal: number, baris: (Nilai | undefined)[][], kolomTemplat?: number[]) => {
    if (baris.length) blok.push({ sheet, judul, barisAwal, baris, ...(kolomTemplat ? { kolomTemplat } : {}) });
  };

  tambah("PS", ["No.", "Jenis Program", "Nama Program Studi", "Status / Peringkat", "No. dan Tgl. SK", "Tgl. Kedaluwarsa", "Jumlah Mahasiswa saat TS"], 17,
    d.daftarProdi.map((p, i) => [i + 1, p.jenjang, p.nama, p.peringkat || "-", p.nomorSk || "-", p.berlakuSampai || "-", p.mahasiswaAktif]));

  // 1-1, 1-2, 1-3: mulai baris 12; J (durasi) dan K (validitas) rumus templat
  const judulKs = ["No.", "Lembaga Mitra", "Internasional", "Nasional", "Wilayah/Lokal", "Judul Kegiatan", "Manfaat", "Tanggal Mulai", "Tanggal Akhir", "Durasi", "Validitas", "Bukti"];
  const barisKs = (items: DataEksporLkps["kerjasama"]) => items.map((k, i) => {
    const [wil, nas, inter] = penandaTingkat(k.tingkat);
    return [i + 1, k.namaLembaga, inter, nas, wil, k.judulKegiatan, k.manfaat || "", tgl(k.tanggalMulai), tgl(k.tanggalAkhir), undefined, undefined, k.bukti || "-"];
  });
  const jenis = (k: { jenisKerjasama: string }, kode: string, ...kata: string[]) => k.jenisKerjasama === kode || kata.some((x) => kecil(k.jenisKerjasama).includes(x));
  tambah("1-1", judulKs, 12, barisKs(d.kerjasama.filter((k) => jenis(k, "N1", "pendidikan"))));
  tambah("1-2", judulKs, 12, barisKs(d.kerjasama.filter((k) => jenis(k, "N2", "penelitian"))));
  tambah("1-3", judulKs, 12, barisKs(d.kerjasama.filter((k) => jenis(k, "N3", "pkm", "pengabdian"))));

  // 2a1: satu baris per TS (baris 7–11); kolom A (label TS) milik templat, ditulis hanya di sheet cadangan
  for (const m of d.seleksi) {
    const baris = BARIS_2A1[m.tahunSemester.trim().toUpperCase().replace(/\s+/g, "")];
    if (!baris) continue;
    tambah("2a1", ["Tahun Semester", "Daya Tampung", "Pendaftar", "Lulus Seleksi", "Baru Reguler", "Baru Transfer", "Aktif Reguler", "Aktif Transfer"], baris,
      [[m.tahunSemester, m.dayaTampung, m.jumlahPendaftar, m.jumlahLulusSeleksi, m.mahasiswaBaruReguler, m.mahasiswaBaruTransfer, m.mahasiswaAktifReguler, m.mahasiswaAktifTransfer]], [1]);
  }

  tambah("3a1",
    ["No.", "Nama Dosen", "NIDN / NIDK", "Magister (S2)", "Doktor (S3)", "Bidang Keahlian", "Kesesuaian Kompetensi Inti", "Jabatan Akademik",
      "No. Sertifikat Pendidik", "Bidang Sertifikasi", "Lembaga Penerbit", "Mata Kuliah Diampu PS Akreditasi", "Kesesuaian dg MK", "Mata Kuliah Diampu PS Lain"],
    14,
    [...d.dosen].sort((a, b) => a.nama.localeCompare(b.nama, "id")).map((x, i) => [
      i + 1, x.nama, x.nidn || "-",
      x.prodiPascaS2 || (x.pendidikanS2 ? "Magister (S2)" : "-"),
      x.prodiPascaS3 || (x.pendidikanS3 ? "Doktor (S3)" : "-"),
      x.bidangKeahlian || "-",
      (x.kesesuaianKompetensi ?? true) ? "V" : "-",
      x.jabatanAkademik,
      x.noSertifikatPendidik || (x.sertifikasiDosen ? "V" : "-"),
      x.bidangSertifikasi || (x.sertifikasiKompetensi ? "V" : "-"),
      x.lembagaSertifikasi || "-",
      x.mataKuliahDiampu || "-",
      x.kesesuaianBidang ? "V" : "-",
      x.mataKuliahPSLain || "-",
    ]));

  const luaran = [...d.luaranDosen].sort((a, b) => b.tahun - a.tahun);
  const ada = (l: { jenis: string }, ...kata: string[]) => kata.some((x) => l.jenis.includes(x));
  tambah("3b1", ["No.", "Nama Dosen", "Bidang Keahlian", "Rekognisi dan Bukti Pendukung", "Wilayah", "Nasional", "Internasional", "Tahun"], 11,
    luaran.filter((l) => ada(l, "Rekognisi", "Staf Ahli", "Visiting")).map((r, i) => {
      const [wil, nas, inter] = penandaTingkat(r.detail);
      return [i + 1, r.namaDosen || "-", r.bidangKeahlian || "-", r.judul, wil, nas, inter, r.tahun];
    }));
  const empat = (l: DataEksporLkps["luaranDosen"][number], i: number) => [i + 1, l.namaDosen || "-", l.judul, l.detail || "-"];
  const lima = (l: DataEksporLkps["luaranDosen"][number], i: number) => [...empat(l, i), l.tahun];
  tambah("3b6", ["No.", "Nama Dosen", "Judul Artikel yang Disitasi", "Jumlah Sitasi / Keterangan"], 6, luaran.filter((l) => ada(l, "Sitasi")).map(empat));
  tambah("3b7", ["No.", "Nama Dosen", "Nama Produk/Jasa", "Deskripsi & Bukti", "Tahun"], 6, luaran.filter((l) => ada(l, "Produk", "Jasa")).map(lima));
  tambah("3b8-1", ["No.", "Nama Dosen", "Judul Paten", "Keterangan", "Tahun"], 9, luaran.filter((l) => ada(l, "Paten")).map(lima));
  tambah("3b8-2", ["No.", "Nama Dosen", "Judul Hak Cipta / HKI", "Keterangan", "Tahun"], 9, luaran.filter((l) => ada(l, "Hak Cipta", "HKI")).map(lima));
  tambah("3b8-4", ["No.", "Nama Dosen", "Judul Buku", "Keterangan", "Tahun"], 9, luaran.filter((l) => ada(l, "Buku")).map(lima));

  tambah("4a", ["Tahun Semester", "Operasional Pendidikan", "Penelitian Dosen", "PkM Dosen", "Investasi SDM", "Investasi Sarana", "Investasi Prasarana"], 7,
    d.dana.map((x) => [x.tahunSemester, x.biayaOperasionalPendidikan, x.biayaPenelitianDosen, x.biayaPkmDosen, x.investasiSdm, x.investasiSarana, x.investasiPrasarana]));
  tambah("4b", ["No.", "Nama Laboratorium", "Peralatan Utama", "Kepemilikan", "Kondisi", "Jam Penggunaan", "Luas Ruangan (m2)"], 9,
    d.lab.map((l, i) => [i + 1, l.namaLab, l.jenisPeralatan, l.kepemilikan, l.kondisi, l.jamPenggunaan, l.luasRuangan]));

  // 5a-1 (14 kolom kode asal); jenis MK, unsur capaian (4 kolom V) tidak disimpan → kosong
  tambah("5a-1",
    ["No.", "Jenis Mata Kuliah", "Kode MK", "Nama Mata Kuliah", "CPL", "SKS Kuliah", "SKS Seminar", "SKS Praktikum",
      "Sikap", "Pengetahuan", "Keterampilan Umum", "Keterampilan Khusus", "Dokumen RPS", "Unit Penyelenggara"],
    10,
    [...d.mataKuliah].sort((a, b) => a.kode.localeCompare(b.kode)).map((m, i) => [
      i + 1, "", m.kode, m.nama, m.cpl || "", m.sksTeori, 0, m.sksPraktikum, "", "", "", "", m.rps || "", m.unitPenyelenggara || d.identitas.namaProdi,
    ]));
  tambah("5b-1", ["No.", "Nama Mahasiswa", "NIM", "Nama Mitra", "SKS Konversi", "Dosen Pembimbing", "Tahun"], 16,
    d.mbkm.map((b, i) => [i + 1, b.namaMahasiswa, b.nim, b.namaMitra, b.sksKonversi, b.dosenPembimbing, b.tahun]));

  // 6a dan 7: kolom tema/roadmap tidak disimpan → kosong (kode asal: teks tetap)
  const litab = (jenisKeg: string) => [...d.penelitian].filter((p) => p.jenis === jenisKeg).sort((a, b) => b.tahun - a.tahun)
    .map((p, i) => [i + 1, p.namaDosen, "", p.mahasiswaTerlibat && p.mahasiswaTerlibat !== "-" ? p.mahasiswaTerlibat : "-", p.judul, p.tahun]);
  tambah("6a", ["No.", "Nama Dosen", "Tema Penelitian sesuai Roadmap", "Nama Mahasiswa", "Judul Kegiatan", "Tahun"], 11, litab("Penelitian"));
  tambah("7", ["No.", "Nama Dosen", "Tema PkM sesuai Roadmap", "Nama Mahasiswa", "Judul Kegiatan", "Tahun"], 6, litab("PkM"));

  // 8a: jumlah lulusan tidak disimpan → kosong (kode asal: 120)
  tambah("8a", ["No.", "Tahun Lulus", "Jumlah Lulusan", "IPK Minimum", "IPK Rata-Rata", "IPK Maksimum"], 6,
    d.ipk.map((x, i) => [i + 1, x.tahunSemester, null, x.ipkMinimum, x.ipkRataRata, x.ipkMaksimum]));
  const non = (p: { jenis: string }) => kecil(p.jenis).includes("non");
  const prestasi = [...d.prestasi].sort((a, b) => b.tahun - a.tahun);
  const barisPrestasi = (items: typeof prestasi) => items.map((p, i) => {
    const [wil, nas, inter] = penandaTingkat(p.tingkat);
    return [i + 1, p.namaKegiatan, p.tahun, wil, nas, inter, p.penghargaan || ""];
  });
  const judulPrestasi = ["No.", "Nama Kegiatan", "Waktu Perolehan (Tahun)", "Wilayah", "Nasional", "Internasional", "Prestasi yang Dicapai"];
  tambah("8b1", judulPrestasi, 10, barisPrestasi(prestasi.filter((p) => !non(p))));
  tambah("8b2", judulPrestasi, 11, barisPrestasi(prestasi.filter(non)));

  tambah("9a", ["No.", "Jenis Dokumen", "Ada", "Diterapkan", "Dievaluasi"], 7,
    [...d.spmi].sort((a, b) => a.jenisDokumen.localeCompare(b.jenisDokumen, "id")).map((s, i) => [i + 1, s.jenisDokumen, s.tersedia ? "V" : "-", s.tersedia ? "V" : "-", s.tersedia ? "V" : "-"]));

  return { menu: selMenu(d.identitas), blok };
}
