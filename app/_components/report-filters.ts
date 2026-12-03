import { cropSchema, findLabel, isFindingForCrop, normalizeFinding, type Crop, type Finding } from "@/lib/domain";

export type ReportFilters = {
  status: "" | "pending" | "verified" | "rejected" | "needs_info";
  crop: Crop | "";
  finding: Finding | "";
};

export function readReportFilters(href: string): ReportFilters {
  const params = new URL(href, "https://vektor.invalid").searchParams;
  const status = params.get("status") ?? "";
  const crop = params.get("crop") ?? "";
  const finding = params.get("finding") ?? "";

  const parsedCrop = cropSchema.safeParse(crop);
  const normalizedCrop: Crop | "" = parsedCrop.success ? parsedCrop.data : "";
  const parsedFinding = findLabel.safeParse(finding);
  const normalizedFinding: Finding | "" = parsedFinding.success ? normalizeFinding(parsedFinding.data) : "";

  return {
    status: status === "pending" || status === "verified" || status === "rejected" ? status : "",
    crop: normalizedCrop,
    finding:
      normalizedCrop && normalizedFinding && !isFindingForCrop(normalizedCrop, normalizedFinding)
        ? ""
        : normalizedFinding,
  };
}
