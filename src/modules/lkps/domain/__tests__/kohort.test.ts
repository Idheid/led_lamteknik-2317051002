import { test } from "node:test";
import assert from "node:assert/strict";
import { angkatanKohort, hitungKohort } from "../kohort";

test("kohort: angkatan TS−7…TS; baru = angkatan TS−k; aktif = empat angkatan sampai tahun itu", () => {
  assert.deepEqual(angkatanKohort(2025), [2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025]);
  const jumlah = { 2018: 10, 2019: 20, 2020: 30, 2021: 40, 2022: 50, 2023: 60, 2024: 70, 2025: 80 };
  const k = hitungKohort(2025, jumlah);
  assert.deepEqual(k.map((x) => [x.ts, x.angkatan, x.baru, x.aktif]), [
    ["TS-4", 2021, 40, 10 + 20 + 30 + 40],
    ["TS-3", 2022, 50, 20 + 30 + 40 + 50],
    ["TS-2", 2023, 60, 30 + 40 + 50 + 60],
    ["TS-1", 2024, 70, 40 + 50 + 60 + 70],
    ["TS", 2025, 80, 50 + 60 + 70 + 80],
  ]);
  // angkatan tanpa data dihitung 0
  assert.equal(hitungKohort(2025, {}).every((x) => x.baru === 0 && x.aktif === 0), true);
});
