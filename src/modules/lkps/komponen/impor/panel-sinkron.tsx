"use client";

// Ikut Ghalib H5 (24 Nov 2026): sinkron One Data per bagian atau semua sekaligus, berjalan di worker dengan progres
// seperti penyusunan narasi LED (banner antrean). Arahan Pak Tris 24 Nov (lewat Adrianne); transkrip "Tris 5
// bagian 3": sinkron "langsung ngambil semua, tapi… jangan sering-sering", jadi hanya berjalan saat tombol ditekan.

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { AlertCircle, CheckCircle2, CircleAlert, Globe2, Loader2, RefreshCw, X } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { kirimLkps } from "@/modules/lkps/komponen/bersama/kirim";

interface Tugas {
  id: string;
  domain: string;
  status: "antre" | "berjalan" | "selesai" | "gagal" | "dibatalkan";
  totalLangkah: number;
  langkahKe: number;
  persen: number;
  sedang: string | null;
  hasil: { message?: string; details?: Record<string, string> } | null;
  pesan: string | null;
  selesaiPada: string | null;
}

export const BAGIAN_SINKRON: [string, string][] = [
  ["all", "Semua bagian"],
  ["sdm", "Dosen tetap & publikasi (Kriteria 3)"],
  ["kerjasama", "Kerja sama (Kriteria 1)"],
  ["mahasiswa", "Mahasiswa per angkatan & prestasi (Kriteria 2 dan 8)"],
  ["pendidikan", "Mata kuliah (Kriteria 5)"],
  ["litabmas", "Penelitian & PkM dari Litabmas (Kriteria 6–7)"],
  ["tracer", "Tracer study (Kriteria 8)"],
];

const LABEL_BAGIAN = Object.fromEntries(BAGIAN_SINKRON);
const berjalan = (t: Tugas | null) => t?.status === "antre" || t?.status === "berjalan";
const fmtWaktu = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" });

/** Tugas terbaru prodi aktif; undefined bila gagal dihubungi (coba lagi pada putaran berikutnya). */
async function ambilTugas(): Promise<Tugas | null | undefined> {
  try {
    const res = await fetch("/api/lkps/onedata/sinkron", { cache: "no-store" });
    return res.ok ? ((await res.json()).tugas ?? null) : undefined;
  } catch {
    return undefined;
  }
}

export function PanelSinkron({ oneDataAktif, canEdit }: { oneDataAktif: boolean; canEdit: boolean }) {
  const [bagian, setBagian] = useState("all");
  const [syncLoading, setSyncLoading] = useState(false);
  const [membatalkan, setMembatalkan] = useState(false);
  const [tugas, setTugas] = useState<Tugas | null>(null);

  const muat = useCallback(async () => {
    const t = await ambilTugas();
    if (t !== undefined) setTugas(t);
  }, []);

  // muat awal, lalu pantau setiap 3 detik selama tugas antre/berjalan (pola banner antrean LED)
  const aktif = berjalan(tugas);
  useEffect(() => {
    let batal = false;
    const putaran = async () => {
      const t = await ambilTugas();
      if (!batal && t !== undefined) setTugas(t);
    };
    void putaran();
    if (!aktif) return () => {
      batal = true;
    };
    const t = setInterval(() => void putaran(), 3000);
    return () => {
      batal = true;
      clearInterval(t);
    };
  }, [aktif]);

  async function mulai() {
    setSyncLoading(true);
    try {
      const res = await kirimLkps("/api/lkps/onedata/sinkron", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ domain: bagian }),
      });
      if (res.ok) setTugas((await res.json()).tugas);
    } finally {
      setSyncLoading(false);
    }
  }

  async function batalkan() {
    setMembatalkan(true);
    try {
      const res = await kirimLkps("/api/lkps/onedata/sinkron", { method: "DELETE" });
      if (res.ok) {
        toast.success("Sinkron dibatalkan. Data yang sudah tertarik tetap tersimpan.");
        await muat();
      }
    } finally {
      setMembatalkan(false);
    }
  }

  return (
    <Card className="border-primary/20 bg-primary/[0.03]">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Globe2 className="size-4 text-primary" aria-hidden />Sinkron langsung dari One Data (per prodi)</CardTitle>
        <CardDescription>
          Menarik data milik program studi aktif hanya saat tombol ditekan. Pilih satu bagian atau semua sekaligus;
          sinkron berjalan di server, jadi halaman ini boleh ditinggal.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 text-sm">
        {!oneDataAktif && (
          <p role="status" className="font-medium">Sinkron One Data belum diaktifkan. Impor berkas di bawah tetap bisa dipakai.</p>
        )}
        <div className="flex flex-wrap items-end gap-3">
          <Field className="w-full max-w-sm">
            <FieldLabel htmlFor="sinkron-bagian">Bagian yang ditarik</FieldLabel>
            <Select value={bagian} onValueChange={setBagian} disabled={!oneDataAktif || !canEdit || aktif}>
              <SelectTrigger id="sinkron-bagian" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{BAGIAN_SINKRON.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
            </Select>
            <FieldDescription>Penelitian &amp; PkM memeriksa kegiatan setiap dosen, jadi paling lama.</FieldDescription>
          </Field>
          <Button
            onClick={() => void mulai()} disabled={syncLoading || !oneDataAktif || !canEdit || aktif}
            title={oneDataAktif ? undefined : "Sinkron One Data belum diaktifkan"}
          >
            <RefreshCw className={syncLoading ? "animate-spin" : undefined} aria-hidden />
            {syncLoading ? "Memulai…" : "Tarik data terbaru"}
          </Button>
        </div>

        {tugas && aktif && (
          <div className="rounded-lg border border-primary/30 bg-background px-4 py-3" role="status" aria-live="polite">
            <div className="flex flex-wrap items-start gap-3">
              <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-primary" aria-hidden />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-medium">
                  {tugas.status === "antre" ? "Menunggu antrean" : "Menarik data One Data"} · {LABEL_BAGIAN[tugas.domain] ?? tugas.domain}
                  <span className="ml-2 font-normal tabular-nums text-muted-foreground">
                    {tugas.langkahKe ? `Langkah ${tugas.langkahKe} dari ${tugas.totalLangkah} · ` : ""}{tugas.persen}%
                  </span>
                </p>
                <p className="text-muted-foreground">
                  {tugas.sedang ? `Sedang: ${tugas.sedang}. ` : ""}
                  {tugas.status === "antre" ? "Sinkron dikerjakan worker server (npm run worker). " : ""}
                  Anda boleh meninggalkan halaman ini.
                </p>
                <Progress value={tugas.persen} className="mt-1 h-1.5" aria-label="Progres sinkron One Data" />
              </div>
              {canEdit && (
                <Button size="sm" variant="outline" disabled={membatalkan} onClick={() => void batalkan()}>
                  <X aria-hidden />Batalkan
                </Button>
              )}
            </div>
          </div>
        )}

        {tugas && tugas.status === "selesai" && tugas.hasil && (
          <Alert>
            <CheckCircle2 aria-hidden />
            <AlertTitle>
              {tugas.hasil.message} · {LABEL_BAGIAN[tugas.domain] ?? tugas.domain}
              {tugas.selesaiPada && <span className="ml-2 font-normal text-muted-foreground">{fmtWaktu.format(new Date(tugas.selesaiPada))} WIB</span>}
            </AlertTitle>
            <AlertDescription>
              <ul className="list-disc pl-5">
                {Object.entries(tugas.hasil.details ?? {}).map(([k, v]) => <li key={k}>{v}</li>)}
              </ul>
            </AlertDescription>
          </Alert>
        )}
        {tugas && (tugas.status === "gagal" || tugas.status === "dibatalkan") && (
          <Alert variant={tugas.status === "gagal" ? "destructive" : "default"}>
            <CircleAlert aria-hidden />
            <AlertTitle>{tugas.status === "gagal" ? "Sinkron berhenti" : "Sinkron dibatalkan"}</AlertTitle>
            {tugas.pesan && <AlertDescription>{tugas.pesan}</AlertDescription>}
          </Alert>
        )}

        <p className="flex items-start gap-2 text-muted-foreground">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
          One Data hanya menyediakan data teks. Berkas fisik (PDF MoU, SK, sertifikat, RPS) tetap diunggah di halaman kriteria masing-masing.
          Daya tampung, pendaftar, dan lulus seleksi (Tabel 2.a) tidak ada di One Data dan diisi manual.
        </p>
      </CardContent>
    </Card>
  );
}
