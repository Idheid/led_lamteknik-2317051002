import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { wajibPeran } from "@/modules/bersama/sesi";
import { dataCetakLkps } from "@/modules/lkps/data/ekspor";
import { penandaTingkat } from "@/modules/lkps/domain/ekspor-lkps";
import { prodiAktifHalaman } from "@/modules/lkps/komponen/prodi-halaman";
import { TombolCetak } from "./tombol-cetak";

// Kode asal: Achmadghalib725/LKPS_LAM-TEKNIK@184595f (Achmad Ghalib), src/app/export/cetak/page.tsx.
// Naskah cetak LKPS (dicetak browser ke PDF): halaman muka, identitas pengusul, daftar prodi UPPS, tim penyusun,
// tabel kriteria, dan pengesahan. Di luar layout /lkps supaya tanpa sidebar, seperti /export/cetak kode asal.
// Perbedaan: hak sama dengan ekspor Excel (prodi aktif; Tamu tidak); isian karangan kode asal tidak ditampilkan
// (alamat/email/pejabat SK bawaan, "Baik Sekali", 3 anggota tim contoh, "[ TTD Asli ]", NIP dekan, 120 lulusan,
// nomor SK Rektor di Tabel 9.b, "SPK/MoA", "Inti"); tabel 9 memakai dokumen SPMI prodi; semua baris ditampilkan
// (kode asal memotong mata kuliah 40 baris dan penelitian/PkM/prestasi 25 baris).

export const metadata: Metadata = { title: "Cetak LKPS" };

const fmtTanggal = new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "UTC" });
const tanggal = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? fmtTanggal.format(new Date(v)) : v);
const kosong = (v: string | number | null | undefined) => (v === null || v === undefined || v === "" ? "-" : v);

function Judul({ children }: { children: ReactNode }) {
  return <h2 className="mb-1 mt-8 text-[12pt] font-bold">{children}</h2>;
}

function SubJudul({ children }: { children: ReactNode }) {
  return <h3 className="mb-2 text-[10.5pt] font-semibold">{children}</h3>;
}

function Tabel({ kepala, kosongTeks, children }: { kepala: ReactNode; kosongTeks: string; children: ReactNode[] }) {
  return (
    <table className="tabel-cetak mb-4 w-full border-collapse text-[9pt]">
      <thead>{kepala}</thead>
      <tbody>
        {children.length ? children : (
          <tr><td colSpan={20} className="text-center italic text-neutral-500">{kosongTeks}</td></tr>
        )}
      </tbody>
    </table>
  );
}

function BarisData({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <tr>
      <td className="w-[42%] py-0.5 pr-2 align-top">{label}</td>
      <td className="w-3 py-0.5 align-top">:</td>
      <td className="py-0.5 align-top">{children || "-"}</td>
    </tr>
  );
}

export default async function CetakLkps() {
  const p = await wajibPeran("ADMIN", "TIM_PRODI", "ASESOR");
  const prodiId = await prodiAktifHalaman(p);
  if (!prodiId) {
    return (
      <main className="mx-auto flex max-w-xl flex-col gap-4 p-8">
        <p>Pilih program studi di halaman LKPS terlebih dahulu.</p>
        <Link href="/lkps/ekspor" className="text-primary underline-offset-4 hover:underline">Kembali ke Ekspor</Link>
      </main>
    );
  }
  const d = await dataCetakLkps(p, prodiId);
  const i = d.identitas;
  const jenjang = i.jenisProgram; // nama jenjang, mis. "Sarjana"
  const kerjasama = d.kerjasama;
  const seleksi = [...d.seleksi].sort((a, b) => urutTs(a.tahunSemester) - urutTs(b.tahunSemester));
  const dosen = [...d.dosen].sort((a, b) => a.nama.localeCompare(b.nama, "id"));
  const mk = [...d.mataKuliah].sort((a, b) => a.kode.localeCompare(b.kode));
  const litab = (j: string) => d.penelitian.filter((x) => x.jenis === j).sort((a, b) => b.tahun - a.tahun);
  const prestasi = [...d.prestasi].sort((a, b) => b.tahun - a.tahun);

  return (
    <div className="min-h-screen bg-neutral-600 pb-16 text-black print:bg-white print:pb-0">
      <style>{`
        @page { size: A4 portrait; margin: 20mm 18mm; }
        .tabel-cetak th, .tabel-cetak td { border: 1px solid #000; padding: 3px 5px; vertical-align: top; }
        .tabel-cetak th { background: #e5e7eb; font-weight: 600; text-align: center; vertical-align: middle; }
        @media print { .tabel-cetak th { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
      `}</style>

      <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 bg-neutral-900 px-6 py-3 text-white print:hidden">
        <div className="flex items-center gap-3 text-sm">
          <Link href="/lkps/ekspor" className="inline-flex items-center gap-1.5 text-neutral-300 hover:text-white"><ArrowLeft className="size-4" aria-hidden />Kembali ke Ekspor</Link>
          <span className="text-neutral-500">|</span>
          <span className="font-semibold">Pratinjau cetak LKPS – {i.namaProdi}</span>
        </div>
        <TombolCetak />
      </div>

      <article className="mx-auto mt-6 max-w-[210mm] bg-white px-[18mm] py-[20mm] font-serif text-[11pt] leading-relaxed shadow-xl print:mt-0 print:max-w-none print:p-0 print:shadow-none">
        {/* Halaman muka */}
        <section className="flex min-h-[230mm] flex-col items-center justify-between text-center break-after-page">
          <p className="text-[16pt] font-bold tracking-[0.4em]">HALAMAN MUKA</p>
          <div className="flex flex-col items-center gap-2">
            <p className="text-[14pt] font-bold uppercase">Laporan Kinerja Program Studi</p>
            <p className="text-[12pt] font-bold uppercase">Akreditasi Program Studi</p>
            <p className="mt-6 text-[13pt] font-bold uppercase">Program {jenjang} {i.namaProdi}</p>
          </div>
          <div className="flex flex-col items-center gap-1 text-[12pt] font-bold uppercase">
            <p>{kosong(i.namaPT)}</p>
            <p>{kosong(i.namaUPPS)}</p>
            {i.kota && <p>{i.kota}</p>}
            <p>Tahun {i.tahunTS || "-"}</p>
          </div>
        </section>

        {/* Identitas pengusul */}
        <section className="break-after-page">
          <h2 className="mb-4 text-center text-[13pt] font-bold">IDENTITAS PENGUSUL</h2>
          <table className="w-full text-[10.5pt]">
            <tbody>
              <BarisData label="Perguruan Tinggi">{i.namaPT}</BarisData>
              <BarisData label="Unit Pengelola Program Studi">{i.namaUPPS}</BarisData>
              <BarisData label="Jenis Program">{i.jenisProgram}</BarisData>
              <BarisData label="Nama Program Studi">{i.namaProdi}</BarisData>
              <BarisData label="Alamat">{[i.alamat, i.kota, i.kodePos].filter(Boolean).join(", ")}</BarisData>
              <BarisData label="Nomor Telepon">{i.telepon}</BarisData>
              <BarisData label="E-Mail dan Website">{[i.email, i.website].filter(Boolean).join(" / ")}</BarisData>
              <BarisData label={<>Nomor SK Pendirian PT <sup>1)</sup></>}>{i.noSkPendirianPT}</BarisData>
              <BarisData label="Tanggal SK Pendirian PT">{tanggal(i.tanggalSkPT)}</BarisData>
              <BarisData label="Pejabat Penandatangan SK Pendirian PT">{i.pejabatSkPendirianPT}</BarisData>
              <BarisData label={<>Nomor SK Pembukaan PS <sup>2)</sup></>}>{i.noSkPembukaanPS}</BarisData>
              <BarisData label="Tanggal SK Pembukaan PS">{tanggal(i.tanggalSkPS)}</BarisData>
              <BarisData label="Pejabat Penandatangan SK Pembukaan PS">{i.pejabatSkPembukaanPS}</BarisData>
              <BarisData label="Tahun Pertama Kali Menerima Mahasiswa">{i.tahunPertama}</BarisData>
              <BarisData label={<>Peringkat Terbaru Akreditasi PS <sup>3)</sup></>}>{i.peringkatAkreditasi}</BarisData>
              <BarisData label="Nomor SK BAN-PT / LAM Teknik">{i.nomorSkAkreditasi}</BarisData>
            </tbody>
          </table>

          <SubJudul><span className="mt-6 block">Daftar Program Studi di Unit Pengelola Program Studi (UPPS)</span></SubJudul>
          <Tabel
            kosongTeks="Belum ada program studi"
            kepala={<tr><th>No.</th><th>Jenis Program</th><th>Nama Program Studi</th><th>Status / Peringkat</th><th>No. dan Tgl. SK</th><th>Tgl. Kedaluwarsa</th><th>Jumlah Mahasiswa saat TS <sup>4)</sup></th></tr>}
          >
            {d.daftarProdi.map((x, n) => (
              <tr key={`${x.jenjang}-${x.nama}`}>
                <td className="text-center">{n + 1}</td>
                <td className="text-center">{x.jenjang}</td>
                <td>{x.nama}{x.nama === i.namaProdi ? " *" : ""}</td>
                <td className="text-center">{kosong(x.peringkat)}</td>
                <td className="text-center">{kosong(x.nomorSk)}</td>
                <td className="text-center">{x.berlakuSampai ? tanggal(x.berlakuSampai) : "-"}</td>
                <td className="text-center">{kosong(x.mahasiswaAktif)}</td>
              </tr>
            ))}
          </Tabel>
          <div className="text-[9pt]">
            <p>Keterangan:</p>
            <p>1) Lampirkan salinan Surat Keputusan Pendirian Perguruan Tinggi.{i.fileSkPendirianPT && <> Salinan: {i.fileSkPendirianPT}</>}</p>
            <p>2) Lampirkan salinan Surat Keputusan Pembukaan Program Studi.{i.fileSkPembukaanPS && <> Salinan: {i.fileSkPembukaanPS}</>}</p>
            <p>3) Lampirkan salinan Surat Keputusan Akreditasi Program Studi terbaru.{i.fileSkAkreditasi && <> Salinan: {i.fileSkAkreditasi}</>}</p>
            <p>4) Diisi dengan jumlah mahasiswa aktif di masing-masing PS saat TS. * Program studi yang diakreditasi.</p>
          </div>
        </section>

        {/* Tim penyusun */}
        <section className="break-after-page">
          <h2 className="text-center text-[13pt] font-bold">IDENTITAS TIM PENYUSUN</h2>
          <p className="mb-6 text-center text-[12pt] font-bold">LAPORAN KINERJA PROGRAM STUDI</p>
          {d.tim.length === 0 && <p className="italic text-neutral-500">Tim penyusun belum diisi di halaman Identitas &amp; Tim Penyusun.</p>}
          <div className="flex flex-col gap-6">
            {d.tim.map((t, n) => (
              <table key={n} className="w-full break-inside-avoid text-[10.5pt]">
                <tbody>
                  <BarisData label="Nama">{t.nama}</BarisData>
                  <BarisData label="NIDN">{t.nidn}</BarisData>
                  <BarisData label="Jabatan">{t.jabatan}</BarisData>
                  <BarisData label="Tanggal Pengisian">{tanggal(i.tanggalPengusul)}</BarisData>
                  <tr>
                    <td className="py-0.5 align-top">Tanda Tangan</td>
                    <td className="align-top">:</td>
                    <td className="h-16 align-top">
                      {/* eslint-disable-next-line @next/next/no-img-element -- gambar bukti prodi dari /api/lkps/bukti */}
                      {t.ttd ? <img src={t.ttd} alt={`Tanda tangan ${t.nama}`} className="h-16 w-auto object-contain" /> : null}
                    </td>
                  </tr>
                </tbody>
              </table>
            ))}
          </div>
        </section>

        {/* Tabel kriteria */}
        <section>
          <Judul>1. Tata Pamong, Tata Kelola dan Kerjasama</Judul>
          <SubJudul>Tabel 1 Kerjasama Tridharma Perguruan Tinggi</SubJudul>
          <Tabel
            kosongTeks="Belum ada data kerja sama"
            kepala={<>
              <tr><th rowSpan={2}>No.</th><th rowSpan={2}>Lembaga Mitra</th><th colSpan={3}>Tingkat</th><th rowSpan={2}>Judul Kegiatan Kerjasama</th><th rowSpan={2}>Manfaat bagi PS</th><th rowSpan={2}>Waktu &amp; Durasi</th><th rowSpan={2}>Bukti Kerjasama</th></tr>
              <tr><th>Internasional</th><th>Nasional</th><th>Wilayah</th></tr>
            </>}
          >
            {kerjasama.map((k, n) => {
              const [wil, nas, inter] = penandaTingkat(k.tingkat);
              return (
                <tr key={n}>
                  <td className="text-center">{n + 1}</td>
                  <td>{k.namaLembaga}</td>
                  <td className="text-center">{inter || "-"}</td>
                  <td className="text-center">{nas || "-"}</td>
                  <td className="text-center">{wil || "-"}</td>
                  <td>{k.judulKegiatan}</td>
                  <td>{kosong(k.manfaat)}</td>
                  <td className="text-center">{k.tanggalMulai.toISOString().slice(0, 10)} s/d {k.tanggalAkhir.toISOString().slice(0, 10)}</td>
                  <td className="break-all">{kosong(k.bukti)}</td>
                </tr>
              );
            })}
          </Tabel>

          <Judul>2. Mahasiswa</Judul>
          <SubJudul>Tabel 2.a.1) Seleksi Mahasiswa</SubJudul>
          <Tabel
            kosongTeks="Belum ada data seleksi mahasiswa"
            kepala={<>
              <tr><th rowSpan={2}>Tahun Akademik</th><th rowSpan={2}>Daya Tampung</th><th colSpan={2}>Jumlah Calon Mahasiswa</th><th colSpan={2}>Jumlah Mahasiswa Baru</th><th colSpan={2}>Jumlah Mahasiswa Aktif</th></tr>
              <tr><th>Pendaftar</th><th>Lulus Seleksi</th><th>Reguler</th><th>Transfer</th><th>Reguler</th><th>Transfer</th></tr>
            </>}
          >
            {seleksi.map((m) => (
              <tr key={m.tahunSemester} className="text-center">
                <td className="font-semibold">{m.tahunSemester}</td><td>{m.dayaTampung}</td><td>{m.jumlahPendaftar}</td><td>{m.jumlahLulusSeleksi}</td>
                <td>{m.mahasiswaBaruReguler}</td><td>{m.mahasiswaBaruTransfer}</td><td>{m.mahasiswaAktifReguler}</td><td>{m.mahasiswaAktifTransfer}</td>
              </tr>
            ))}
          </Tabel>

          <Judul>3. Sumber Daya Manusia</Judul>
          <SubJudul>Tabel 3.a.1) Dosen Tetap Perguruan Tinggi yang Ditugaskan sebagai Pengampu Mata Kuliah (DTPS)</SubJudul>
          <Tabel
            kosongTeks="Belum ada data dosen tetap"
            kepala={<tr><th>No.</th><th>Nama Dosen</th><th>NIDN</th><th>Pendidikan Magister</th><th>Pendidikan Doktor</th><th>Bidang Keahlian</th><th>Kesesuaian Kompetensi</th><th>Jabatan Akademik</th><th>Mata Kuliah Diampu</th></tr>}
          >
            {dosen.map((x, n) => (
              <tr key={n}>
                <td className="text-center">{n + 1}</td><td>{x.nama}</td><td className="break-all text-center">{kosong(x.nidn)}</td>
                <td>{kosong(x.prodiPascaS2)}</td><td>{kosong(x.prodiPascaS3)}</td><td>{kosong(x.bidangKeahlian)}</td>
                <td className="text-center">{(x.kesesuaianKompetensi ?? true) ? "V" : "-"}</td><td className="text-center">{x.jabatanAkademik}</td><td>{kosong(x.mataKuliahDiampu)}</td>
              </tr>
            ))}
          </Tabel>

          <Judul>5. Pendidikan</Judul>
          <SubJudul>Tabel 5.a.1) Struktur Kurikulum dan Rencana Pembelajaran Mata Kuliah</SubJudul>
          <Tabel
            kosongTeks="Belum ada data mata kuliah"
            kepala={<tr><th>No.</th><th>Kode MK</th><th>Nama Mata Kuliah</th><th>SKS Teori</th><th>SKS Praktikum</th><th>CPL yang Dipetakan</th><th>Unit Penyelenggara</th></tr>}
          >
            {mk.map((m, n) => (
              <tr key={n}>
                <td className="text-center">{n + 1}</td><td className="text-center font-semibold">{m.kode}</td><td>{m.nama}</td>
                <td className="text-center">{m.sksTeori}</td><td className="text-center">{m.sksPraktikum}</td><td>{kosong(m.cpl)}</td><td>{m.unitPenyelenggara || i.namaProdi}</td>
              </tr>
            ))}
          </Tabel>

          {(["Penelitian", "PkM"] as const).map((j) => (
            <div key={j}>
              <Judul>{j === "Penelitian" ? "6. Penelitian" : "7. Pengabdian kepada Masyarakat"}</Judul>
              <SubJudul>{j === "Penelitian" ? "Tabel 6.a Penelitian DTPS yang Melibatkan Mahasiswa" : "Tabel 7 PkM DTPS yang Melibatkan Mahasiswa"}</SubJudul>
              <Tabel
                kosongTeks={`Belum ada data ${j === "Penelitian" ? "penelitian" : "PkM"}`}
                kepala={<tr><th>No.</th><th>Nama Dosen</th><th>Judul Kegiatan {j}</th><th>Nama Mahasiswa yang Terlibat</th><th>Tahun</th></tr>}
              >
                {litab(j).map((x, n) => (
                  <tr key={n}>
                    <td className="text-center">{n + 1}</td><td>{x.namaDosen}</td><td>{x.judul}</td>
                    <td>{x.mahasiswaTerlibat && x.mahasiswaTerlibat !== "-" ? x.mahasiswaTerlibat : "-"}</td><td className="text-center">{x.tahun}</td>
                  </tr>
                ))}
              </Tabel>
            </div>
          ))}

          <Judul>8. Luaran dan Capaian Tridharma</Judul>
          <SubJudul>Tabel 8.a IPK Lulusan</SubJudul>
          <Tabel
            kosongTeks="Belum ada data IPK lulusan"
            kepala={<tr><th>No.</th><th>Tahun Lulus</th><th>Jumlah Lulusan</th><th>IPK Minimum</th><th>IPK Rata-Rata</th><th>IPK Maksimum</th></tr>}
          >
            {d.ipk.map((x, n) => (
              <tr key={n} className="text-center">
                <td>{n + 1}</td><td className="font-semibold">{x.tahunSemester}</td><td>-</td><td>{x.ipkMinimum}</td><td className="font-semibold">{x.ipkRataRata}</td><td>{x.ipkMaksimum}</td>
              </tr>
            ))}
          </Tabel>
          <SubJudul>Tabel 8.b Prestasi Mahasiswa</SubJudul>
          <Tabel
            kosongTeks="Belum ada data prestasi mahasiswa"
            kepala={<tr><th>No.</th><th>Nama Kegiatan / Kompetisi</th><th>Jenis</th><th>Waktu Perolehan</th><th>Tingkat</th><th>Prestasi yang Dicapai</th></tr>}
          >
            {prestasi.map((x, n) => (
              <tr key={n}>
                <td className="text-center">{n + 1}</td><td>{x.namaKegiatan}</td><td className="text-center">{kosong(x.jenis)}</td>
                <td className="text-center">{x.tahun}</td><td className="text-center">{kosong(x.tingkat)}</td><td>{kosong(x.penghargaan)}</td>
              </tr>
            ))}
          </Tabel>

          <Judul>9. Penjaminan Mutu (SPMI)</Judul>
          <SubJudul>Tabel 9 Ketersediaan Dokumen/Buku Sistem Penjaminan Mutu Internal</SubJudul>
          <Tabel
            kosongTeks="Belum ada data dokumen SPMI"
            kepala={<tr><th>No.</th><th>Jenis Dokumen Penjaminan Mutu</th><th>Status</th></tr>}
          >
            {[...d.spmi].sort((a, b) => a.jenisDokumen.localeCompare(b.jenisDokumen, "id")).map((s, n) => (
              <tr key={n}>
                <td className="text-center">{n + 1}</td><td>{s.jenisDokumen}</td><td className="text-center">{s.tersedia ? "Tersedia" : "Belum ada"}</td>
              </tr>
            ))}
          </Tabel>
        </section>

        {/* Pengesahan */}
        <section className="mt-12 flex justify-end break-inside-avoid text-[11pt]">
          <div className="w-72">
            <p>{[i.kota, i.tanggalPengusul ? tanggal(i.tanggalPengusul) : ""].filter(Boolean).join(", ") || "……………, ……………"}</p>
            <p>Pengusul,</p>
            <p>{i.namaUPPS}</p>
            <div className="h-20" />
            <p className="font-semibold underline">{i.namaPengusul || "……………………………………"}</p>
          </div>
        </section>
      </article>
    </div>
  );
}

function urutTs(ts: string): number {
  const m = /^TS(?:-(\d))?$/.exec(ts.trim().toUpperCase().replace(/\s+/g, ""));
  return m ? -(Number(m[1] ?? 0)) : 99;
}
