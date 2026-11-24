import { test } from "node:test";
import assert from "node:assert/strict";
import { daftarMahasiswaTerlibat } from "../mahasiswa-terlibat";

test("mahasiswa terlibat: dipisah koma dan dipangkas; '-' atau kosong berarti tidak ada", () => {
  assert.deepEqual(daftarMahasiswaTerlibat("Andi,  Budi , Citra"), ["Andi", "Budi", "Citra"]);
  assert.deepEqual(daftarMahasiswaTerlibat("Tim Riset"), ["Tim Riset"]);
  assert.deepEqual(daftarMahasiswaTerlibat("-"), []);
  assert.deepEqual(daftarMahasiswaTerlibat(" "), []);
  assert.deepEqual(daftarMahasiswaTerlibat(null), []);
  assert.deepEqual(daftarMahasiswaTerlibat("Andi,,Budi"), ["Andi", "Budi"]);
});
