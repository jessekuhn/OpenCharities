"use client";

import { Download } from "lucide-react";
import { Button } from "@/components/brand";

/** US-10: downloads the report CSV built on the server; nothing is sent anywhere. */
export function CsvDownload({ csv, filename, label }: { csv: string; filename: string; label: string }) {
  return (
    <Button
      type="button"
      variant="secondary"
      data-testid="report-csv"
      onClick={() => {
        const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
      }}
    >
      <Download size={16} aria-hidden="true" /> {label}
    </Button>
  );
}
