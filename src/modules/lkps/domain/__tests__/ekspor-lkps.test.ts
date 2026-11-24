import { test } from "node:test";
import assert from "node:assert/strict";
import { BARIS_2A1, penandaTingkat, selMenu } from "../ekspor-lkps";
import { susunIdentitasLkps } from "../identitas-lkps";

test("penanda tingkat: internasional tidak ikut tercentang nasional; selain keduanya = wilayah", () => {
  assert.deepEqual(penandaTingkat("Internasional"), ["", "", "V"]);
  assert.deepEqual(penandaTingkat("Nasional"), ["", "V", ""]);
  assert.deepEqual(penandaTingkat("Wilayah"), ["V", "", ""]);
  assert.deepEqual(penandaTingkat(null), ["V", "", ""]);
});

test("2a1: TS-4 di baris 7 sampai TS di baris 11", () => {
  assert.deepEqual(Object.entries(BARIS_2A1).sort((a, b) => a[1] - b[1]).map(([k]) => k), ["TS-4", "TS-3", "TS-2", "TS-1", "TS"]);
});

test("sel Menu: alamat sel kode asal; S73 = akhir TS (dibaca LED), tanpa nilai bawaan karangan", () => {
  const i = susunIdentitasLkps({ fakultas: null, identitas: { tsTahunMulai: "2025" }, prodi: { nama: "Teknik X", namaJenjang: "Sarjana" }, tsLed: null });
  const sel = Object.fromEntries(selMenu(i).map((s) => [s.alamat, s.nilai]));
  assert.equal(sel.H23, "Teknik X");
  assert.equal(sel.H11, "Sarjana");
  assert.equal(sel.S73, "2026-08-31");
  assert.equal(sel.H7, ""); // kode asal: "Universitas Lampung" bila kosong
  assert.equal(sel.S69, ""); // kode asal: "Dekan Fakultas Teknik"
});
