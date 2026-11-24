import { test } from "node:test";
import assert from "node:assert/strict";
import { susunIdentitasLkps, tahunMulaiTs, tanggalAkhirTs } from "../identitas-lkps";

const fakultas = {
  nama: "Fakultas Teknik", perguruanTinggi: "Universitas Lampung", alamat: "Jl. Soemantri Brojonegoro 1", telepon: "(0721) 704947",
  kota: "Bandar Lampung", kodePos: "35145", email: "ft@unila.ac.id", laman: "https://eng.unila.ac.id",
  skPendirian: "SK 1/1965", tanggalSkPendirian: "23 September 1965", pejabatSkPendirian: "Presiden RI", tautanSkPendirian: "https://contoh.invalid/sk-pt",
};

test("identitas LKPS: institusi untuk PT/UPPS, prodi lebih dulu untuk kontak, institusi sebagai cadangan", () => {
  const i = susunIdentitasLkps({
    fakultas,
    identitas: { email: "ti@eng.unila.ac.id", skPembukaan: "SK 2/2001", tautanSkPembukaan: "https://contoh.invalid/sk-ps", namaPengusul: "Dekan FT", tanggalPengusul: "2026-03-01", peringkatAkreditasi: "Baik Sekali" },
    prodi: { nama: "Teknik Informatika", namaJenjang: "Sarjana" },
    tsLed: 2025,
  });
  assert.equal(i.namaPT, "Universitas Lampung");
  assert.equal(i.namaUPPS, "Fakultas Teknik");
  assert.equal(i.jenisProgram, "Sarjana");
  assert.equal(i.alamat, "Jl. Soemantri Brojonegoro 1"); // prodi kosong → institusi
  assert.equal(i.email, "ti@eng.unila.ac.id"); // prodi lebih dulu
  assert.equal(i.website, "https://eng.unila.ac.id"); // prodi kosong → institusi
  assert.equal(i.noSkPendirianPT, "SK 1/1965");
  assert.equal(i.fileSkPendirianPT, "https://contoh.invalid/sk-pt");
  assert.equal(i.noSkPembukaanPS, "SK 2/2001");
  assert.equal(i.fileSkPembukaanPS, "https://contoh.invalid/sk-ps");
  assert.equal(i.peringkatAkreditasi, "Baik Sekali");
  assert.equal(i.namaPengusul, "Dekan FT");
  assert.equal(i.tanggalPengusul, "2026-03-01");
  assert.equal(i.tahunTS, "2025/2026");
  assert.equal(i.asalTs, "led");
});

test("tahun TS: isian identitas prodi lebih dulu, lalu TS proyek LED; tanggal akhir TS 31 Agustus", () => {
  assert.deepEqual(tahunMulaiTs({ tsTahunMulai: "2024" }, 2025), { tahun: 2024, asal: "prodi" });
  assert.deepEqual(tahunMulaiTs({ tsTahunMulai: "" }, 2025), { tahun: 2025, asal: "led" });
  assert.deepEqual(tahunMulaiTs({ tsTahunMulai: "abc" }, null), { tahun: null, asal: null });
  assert.equal(tanggalAkhirTs(2025), "2026-08-31");
  assert.equal(tanggalAkhirTs(null), "");
});
