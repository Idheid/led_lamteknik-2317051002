"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Kode asal: Achmadghalib725/LKPS_LAM-TEKNIK@184595f, src/app/export/cetak/print-button.tsx. */
export function TombolCetak() {
  return (
    <Button size="sm" onClick={() => window.print()}>
      <Printer aria-hidden />
      Cetak / Simpan sebagai PDF
    </Button>
  );
}
