"use client";

import { DashboardFormDialog } from "@/app/_components/dashboard-form-dialog";
import {
  conditionIdsByCrop,
  cropIds,
  cropLabels,
  findings,
  findLabel,
  isFindingForCrop,
  isModelCondition,
  normalizeFinding,
  statuses,
  type Crop,
  type Finding,
} from "@/lib/domain";
import { tw } from "@/lib/tw";
import { Filter } from "lucide-react";
import { useState, type FormEvent } from "react";
import type { ReportFilters } from "./report-filters";

export function ReportFiltersDialog({
  filters,
  onApply,
  disabled = false,
  allowClarifications = false,
}: {
  filters: ReportFilters;
  onApply: (filters: ReportFilters) => void;
  disabled?: boolean;
  allowClarifications?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(filters);
  const activeFilterCount =
    Number(Boolean(filters.crop)) + Number(Boolean(filters.finding)) + Number(Boolean(filters.status));
  const draftFilterCount = Number(Boolean(draft.crop)) + Number(Boolean(draft.finding)) + Number(Boolean(draft.status));

  function changeOpen(nextOpen: boolean) {
    if (nextOpen) setDraft(filters);
    setOpen(nextOpen);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onApply(draft);
    setOpen(false);
  }

  function changeCrop(value: string) {
    const crop = cropIds.includes(value as Crop) ? (value as Crop) : "";
    setDraft((current) => ({
      ...current,
      crop,
      finding:
        !current.finding ||
        current.finding === "unknown" ||
        !crop ||
        (isModelCondition(current.finding as Finding) &&
          (conditionIdsByCrop[crop] as readonly string[]).includes(current.finding))
          ? current.finding
          : "",
    }));
  }

  return (
    <DashboardFormDialog
      open={open}
      onOpenChange={changeOpen}
      trigger={
        <button type="button" className={tw("secondary dashboard-filter-trigger")} disabled={disabled}>
          <Filter size={16} aria-hidden="true" />
          Filter
          {activeFilterCount > 0 && <span className="dashboard-filter-count">{activeFilterCount}</span>}
        </button>
      }
      title="Filter laporan"
      description="Tampilkan laporan menurut komoditas, temuan, atau status verifikasi."
    >
      <form className="dashboard-admin-filter-form" aria-label="Filter laporan" onSubmit={submit}>
        <div className="dashboard-admin-filter-fields dashboard-report-filter-fields">
          <label>
            Komoditas <span>(opsional)</span>
            <select value={draft.crop} onChange={(event) => changeCrop(event.target.value)}>
              <option value="">Semua komoditas</option>
              {cropIds.map((crop) => (
                <option value={crop} key={crop}>
                  {cropLabels[crop]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Temuan <span>(opsional)</span>
            <select
              value={draft.finding}
              onChange={(event) => {
                const parsed = findLabel.safeParse(event.currentTarget.value);
                const finding = parsed.success ? normalizeFinding(parsed.data) : "";
                setDraft((current) => ({
                  ...current,
                  finding: current.crop && finding && !isFindingForCrop(current.crop, finding) ? "" : finding,
                }));
              }}
            >
              <option value="">Semua temuan</option>
              {Object.entries(findings)
                .filter(
                  ([value]) =>
                    value === "unknown" ||
                    (isModelCondition(value as Finding) &&
                      (!draft.crop || (conditionIdsByCrop[draft.crop] as readonly string[]).includes(value))),
                )
                .map(([value, label]) => (
                  <option value={value} key={value}>
                    {label}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Status <span>(opsional)</span>
            <select
              value={draft.status}
              onChange={(event) => {
                const value = event.currentTarget.value;
                const status = value === "pending" || value === "verified" || value === "rejected" || (allowClarifications && value === "needs_info")
                  ? value : "";
                setDraft((current) => ({ ...current, status }));
              }}
            >
              <option value="">Semua status</option>
              {allowClarifications && <option value="needs_info">Menunggu kelengkapan</option>}
              {Object.entries(statuses).map(([value, label]) => (
                <option value={value} key={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="dashboard-admin-filter-actions">
          <button
            type="button"
            className={tw("secondary")}
            disabled={draftFilterCount === 0}
            onClick={() => setDraft({ status: "", crop: "", finding: "" })}
          >
            Hapus pilihan
          </button>
          <div className="dashboard-admin-filter-buttons">
            <button type="button" className={tw("secondary")} onClick={() => setOpen(false)}>
              Batal
            </button>
            <button type="submit" className={tw("primary")}>
              Terapkan filter
            </button>
          </div>
        </div>
      </form>
    </DashboardFormDialog>
  );
}
