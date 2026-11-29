"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown, ListFilter } from "lucide-react";

export function RadarDistrictDetails({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="radar-district-details" data-open={open || undefined} aria-labelledby="radar-details-title">
      <button type="button" className="radar-details-toggle" aria-expanded={open} aria-controls="radar-details-content" onClick={() => setOpen((value) => !value)}>
        <ListFilter size={21} aria-hidden="true" />
        <span><strong id="radar-details-title">Rincian temuan per kecamatan</strong><small>Lihat klaster dan temuan terverifikasi menurut wilayah.</small></span>
        <ChevronDown className="radar-details-chevron" size={20} aria-hidden="true" />
      </button>
      <div className="radar-details-reveal" id="radar-details-content" aria-hidden={!open} inert={!open}>
        <div className="radar-details-inner">{children}</div>
      </div>
    </section>
  );
}
