# Rencana 30 November 2026: tampilan dokumen LED (cover sampai lampiran)

Disusun 30 November 2026 dari diskusi Adrianne dan Claude Code. Dijalankan di branch baru `dokumen-led` dari
`sinkron-ghalib`.

## Keputusan Adrianne (30 Nov 2026)

- LED ditampilkan sebagai **satu dokumen utuh bergaya Word**, dari cover sampai lampiran, bukan halaman sub-bagian yang
  terpisah-pisah. Sub-bagian hanyalah bagian di dalam dokumen itu.
- **Mengedit di tampilan dokumen = mengedit sub-bagiannya.** Tidak ada salinan kedua; isi disimpan ke draf sub-bagian
  yang sama (`BagianDraf` / `VersiDraf`), jadi perubahan terlihat di kedua tempat.
- **Revisi asesor terlihat di dokumen**: teks yang direvisi disorot, catatannya tampil seperti komentar Word.
- Mengikuti usulan Claude untuk semua pilihan:
  - A. "Dokumen" menjadi tampilan utama LED. Halaman sub-bagian lama tetap ada lewat "Buka detail".
  - B. Satu dokumen penuh yang bisa digulir, dengan daftar isi di samping; bagian yang belum terlihat dimuat bertahap.
  - C. Asesor memakai tampilan dokumen yang sama untuk membaca dan memberi catatan.
  - D. Pratinjau persis (PDF lewat LibreOffice) ikut dikerjakan (D5).
- Alat per sub-bagian pindah ke **panel samping** yang terbuka saat sebuah bagian diklik (lihat "Pembagian").
- **Ikon memakai ikon vektor** (lucide-react, seperti seluruh website), **bukan emoji** atau karakter simbol.
- "Petunjuk halaman ini" **tertutup saat pertama dibuka**, dibuka dengan klik (sudah dikerjakan 30 Nov sebelum D1).

## Pembagian dokumen dan panel samping

```
+--------------+--------------------------------+-----------------------+
| Daftar isi   |  kertas A4 bergaya templat     | Panel: sub-bagian     |
| (status per  |  narasi diedit di tempat       | yang sedang aktif     |
|  sub-bagian) |  sub kosong: kotak "belum      | (butir, Generate,     |
|              |  diisi" + tombol Generate      |  bukti, versi, ...)   |
+--------------+--------------------------------+-----------------------+
```

| Kebutuhan | Tempat |
|---|---|
| Menulis, mengedit, membaca utuh, alur antarbagian | Dokumen (tampilan utama) |
| Butir penilaian, target kata, isian jawaban/nilai manual, metrik LKPS | Panel samping |
| Generate satu sub-bagian, Periksa dengan AI, kutipan bukti | Panel samping, efeknya langsung di dokumen |
| Generate semua (satu kriteria atau seluruh dokumen) | Tombol di atas dokumen + banner antrean yang sudah ada |
| Riwayat versi, Bandingkan, Pulihkan | Panel samping; perbedaan versi ditampilkan di dokumen |
| Catatan asesor | Sorotan + balon di pinggir dokumen; daftar di panel samping |
| Tandai selesai | Panel samping |
| Jumlah halaman pasti, tata letak persis | Pratinjau persis (PDF) |

### Generate AI di tampilan dokumen

- Satu sub-bagian: tombol Generate (ikon `Sparkles`) di panel samping, dan di kotak "belum diisi" untuk sub kosong.
  Selama disusun, bagian itu tampil sebagai kotak "Sedang disusun AI" dengan progres dan **dikunci sementara**; bagian
  lain tetap bisa diedit. Selesai → teks muncul di tempatnya.
- Generate semua: banner antrean yang sudah ada ("Menyusun C.3 · 5/23 sub-bagian"); daftar isi memberi status per
  sub-bagian (antre, disusun, selesai) dengan ikon vektor; dokumen terisi bertahap; halaman boleh ditinggal.
- Generate ulang sub yang sudah berisi membuat **versi baru** (teks lama bisa dipulihkan). Bila versi aktif berasal dari
  suntingan manual, minta konfirmasi dulu.

### Riwayat versi

- Tetap per sub-bagian (versi memang disimpan per sub-bagian; suntingan beruntun oleh orang yang sama digabung lewat
  `JENDELA_SUNTING_MS`, jadi menyunting di dokumen tidak membuat ratusan versi).
- Tab "Riwayat versi" di panel samping: asal (generate, sunting, pulihkan, perbaikan revisi), waktu, pengubah.
- Klik versi → bagian itu di dokumen menampilkan perbedaan seperti *Track Changes* (hapus: coret merah, tambah: hijau)
  dengan tombol "Pulihkan versi ini" dan "Tutup". "Bandingkan" dua versi tetap ada.
- Riwayat ekspor (D5): setiap unduh Word atau pengajuan ke asesor tercatat sebagai potret seluruh dokumen (PDF).

## Yang sudah ada dan dipakai ulang

| Bagian | Lokasi |
|---|---|
| Editor narasi Tiptap (paragraf bersumber, tabel, gambar, simpan otomatis) | `src/modules/led/komponen/narasi/editor-narasi.tsx`, `aksiSimpanSuntingan` |
| Sorotan kalimat (verifikasi) dan sorotan catatan asesor (jangkar teks) | `narasi/sorotan-kalimat.ts`, `review/sorotan-catatan.ts`, `CatatanRevisi` |
| Alat per sub-bagian (generate, periksa AI, bukti, versi, bandingkan, pulihkan) | `src/app/led/(tim-prodi)/[proyekId]/bagian/[kode]/panel-draf.tsx` |
| Banner antrean generate | `narasi/banner-antrean.tsx` |
| Urutan sub-bagian per jenjang, data halaman muka, isi tabel, susunan Word | `src/modules/led/proses/ekspor.ts` (`bangunDocx`, `subBagianTemplate`), `src/modules/led/ekspor/*`, `bersama/domain/identitas-pengusul.ts` |
| Hitung halaman dengan LibreOffice (ada di image Docker) | `src/modules/led/ekspor/halaman.ts` |
| Ruang baca asesor | `src/app/led/asesor/[proyekId]/bagian/[kode]/[sub]`, `komponen/review/*` |

## Aturan kerja

- Branch `dokumen-led` dari `sinkron-ghalib`. Commit "Rencana 30 Nov Dx: …", diakhiri
  "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>".
- Setiap tahap: lint (0 galat), typecheck, test:unit, test:integrasi lulus; cek browser untuk perubahan tampilan.
- Catatan di `docs/CATATAN-PENGEMBANGAN.md` bagian "Rencana 30 November 2026".
- Berhenti di setiap ⏸, tunjukkan ringkasan dan tangkapan layar, tunggu "lanjut".
- Ikon hanya dari lucide-react; tidak ada emoji atau karakter simbol (centang, bintang, dsb.) di antarmuka.
- Isi narasi tetap satu sumber (`BagianDraf.versiAktifId`). Tampilan dokumen tidak menyimpan salinan.
- Bagian yang bukan narasi (cover, identitas pengusul, tim penyusun, tabel dari LKPS, daftar isi) hanya baca di
  dokumen; klik membuka tempat mengisinya.
- Hak akses sama dengan halaman sub-bagian: Tim Prodi prodinya mengedit; asesor yang ditugaskan membaca dan memberi
  catatan; Admin UPPS membaca.

## Ringkasan tahap

| Tahap | Isi | Titik henti |
|---|---|---|
| D1 | Kerangka dokumen dari data yang sama dengan ekspor | |
| D2 | Tampilan baca bergaya Word + daftar isi + perkiraan halaman | ⏸ |
| D3 | Edit langsung + panel samping (Generate, versi + perbedaan di dokumen, bukti, butir) | ⏸ |
| D4 | Revisi asesor di dokumen (sorotan, balon, perbaikan, asesor memberi catatan) | ⏸ |
| D5 | Pratinjau persis (PDF) + riwayat ekspor | |
| D6 | Uji, black-box, panduan | ⏸ |

## D1. Kerangka dokumen

- Domain murni `src/modules/led/domain/kerangka-dokumen.ts`: dari urutan bagian/sub-bagian jenjang proyek (sama dengan
  `subBagianTemplate`) menyusun daftar blok berurutan: cover, identitas pengusul, tim penyusun, daftar isi, lalu per
  bagian (judul bab, pengantar) dan per sub-bagian (nomor, judul, grup, status, isi aktif atau "belum diisi"), sampai
  lampiran. Blok bukan narasi diberi tautan sumber isinya.
- Data `kerangkaDokumen(p, proyekId)` di `src/modules/led/data/`: satu kueri isi aktif semua sub-bagian, status,
  jumlah kata, catatan asesor terbuka per sub, status antrean generate.
- Perkiraan halaman per bagian dari jumlah kata dan tabel (rumus sama dengan target kata yang sudah ada), dibanding
  `batasHalamanResmi`.
- Uji: urutan blok sama dengan urutan ekspor Word untuk jenjang S1 dan D3; sub-bagian yang tidak berlaku untuk jenjang
  tidak muncul; hak akses.

## D2. Tampilan baca ⏸

- Halaman `src/app/led/(tim-prodi)/[proyekId]/dokumen-led` (nama akhir menyesuaikan rute yang ada; `dokumen` sudah
  dipakai untuk dokumen sumber). Menu LED: "Dokumen LED" menjadi tautan utama proyek.
- Kertas A4 (lebar 210 mm, margin templat), font dan ukuran dari templat (Times New Roman 12 / sesuai Template LED),
  judul bernomor, tabel, gambar; mode gelap tetap kertas putih.
- Daftar isi di kiri: bab dan sub-bagian dengan ikon status vektor (`Circle`, `CircleDot`, `CircleCheck`,
  `Loader2`, `MessageSquareWarning` untuk catatan asesor), klik menggulir ke bagian itu; di ponsel menjadi laci.
- Sub kosong: kotak kuning "belum diisi" berisi nomor, judul, target kata.
- Bagian dimuat bertahap saat mendekati layar (IntersectionObserver), supaya dokumen ratusan halaman tetap ringan.
- Perkiraan halaman per kriteria dan total dibanding target di kepala halaman.
- ⏸: tangkapan layar cover, satu kriteria, sub kosong, daftar isi; tampilan ponsel.

## D3. Edit langsung dan panel samping ⏸

- Klik paragraf narasi → editor Tiptap (`editor-narasi.tsx`) dipasang di tempat untuk sub itu saja; simpan otomatis ke
  aksi yang sama (`aksiSimpanSuntingan`). Sub lain tetap tampil statis.
- Panel samping kanan untuk sub aktif, isi diambil dari `panel-draf.tsx` (dipecah menjadi komponen yang bisa dipakai
  di dua tempat): butir dan target, isian jawaban/nilai manual, Generate, Periksa dengan AI, kutipan bukti, Riwayat
  versi, Tandai selesai.
- Generate dari dokumen: kotak "Sedang disusun AI" + kunci sementara; pemantauan status seperti banner antrean.
- Riwayat versi: klik versi → perbedaan ditampilkan di dokumen (coret merah / hijau), Pulihkan / Tutup.
- Penanda "Sedang diedit oleh <nama>" bila sub dibuka orang lain dalam beberapa menit terakhir (pencatatan ringan di
  server, tanpa websocket); simpan ditolak dengan pesan jelas bila versi aktif berubah sejak editor dibuka.
- ⏸: edit di dokumen tampil di halaman sub-bagian lama dan sebaliknya; generate satu sub; pulihkan versi.

## D4. Revisi asesor di dokumen ⏸

- Sorotan catatan (`SorotanCatatan`) di setiap sub yang punya catatan: kuning (terbuka), hijau (diperbaiki), abu
  (diterima); balon catatan di margin kanan dokumen seperti komentar Word, tersambung ke sorotannya.
- Tim Prodi: memperbaiki teks di tempat, lalu "Sudah diperbaiki" (alur status yang sudah ada).
- Asesor: tampilan dokumen hanya baca untuk proyek yang ditugaskan, blok teks → tambah catatan (alur dan jangkar yang
  sudah ada di ruang asesor), daftar catatan per bab.
- ⏸: asesor memberi catatan di dokumen, Tim Prodi melihat sorotan dan memperbaikinya.

## D5. Pratinjau persis (PDF) dan riwayat ekspor

- Tombol "Pratinjau persis (PDF)": membangun Word lewat antrean ekspor yang ada (jenis draf), mengubahnya ke PDF
  dengan LibreOffice, lalu menampilkannya di penampil PDF browser. Tanpa LibreOffice: tombol nonaktif dengan
  keterangan.
- Riwayat ekspor: daftar ekspor (draf/final, tanggal, jumlah halaman) dengan unduh Word dan buka PDF.
- Uji: PDF dibuat bila LibreOffice ada; dilewati di uji bila tidak ada.

## D6. Uji, black-box, dan panduan ⏸

- Skenario black-box baru (`docs/uji/skenario-blackbox-dokumen-led.md`): baca utuh, edit di dokumen ↔ sub-bagian,
  generate satu dan semua, pulihkan versi, catatan asesor dan perbaikan, pratinjau persis, hak akses per peran.
- `docs/PANDUAN-PENGGUNAAN.md` dan `docs/SPESIFIKASI.md` diperbarui.

## Prompt untuk Claude Code

```
Baca docs/RENCANA-30NOV-DOKUMEN.md sampai habis. Kerjakan D1 sampai D6 berurutan di branch baru dokumen-led (dari
sinkron-ghalib), mengikuti "Aturan kerja": lint, typecheck, test:unit, test:integrasi lulus di setiap tahap; commit
"Rencana 30 Nov Dx: …"; catat di docs/CATATAN-PENGEMBANGAN.md; berhenti di setiap ⏸ dan tunggu "lanjut".
Ikon hanya dari lucide-react, tanpa emoji. Isi narasi tetap satu sumber (BagianDraf.versiAktifId).
```
