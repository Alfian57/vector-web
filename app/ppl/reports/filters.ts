import { cropSchema, findLabel, isFindingForCrop, normalizeFinding, type Crop, type Finding } from "@/lib/domain";
import { parsePageIndex } from "@/lib/query-state";

type ReportQueueStatus = "" | "pending" | "verified" | "rejected";
type ReportQueueFilters = { status: ReportQueueStatus; crop: Crop | ""; finding: Finding | ""; page: number };

export function reportQueueFilters(params: Pick<URLSearchParams, "get">): ReportQueueFilters {
  const status = params.get("status");
  const crop = cropSchema.safeParse(params.get("crop"));
  const finding = findLabel.safeParse(params.get("finding"));
  const cropValue: Crop | "" = crop.success ? crop.data : "";
  const normalizedFinding: Finding | "" = finding.success ? normalizeFinding(finding.data) : "";
  const statusValue: ReportQueueStatus =
    status === "" ? "" : status === "verified" || status === "rejected" ? status : "pending";
  return {
    status: statusValue,
    crop: cropValue,
    finding: cropValue && normalizedFinding && !isFindingForCrop(cropValue, normalizedFinding) ? "" : normalizedFinding,
    page: parsePageIndex(params.get("page")),
  };
}

export function reportQueueQuery({ status, crop, finding, page }: ReturnType<typeof reportQueueFilters>) {
  const params = new URLSearchParams();
  if (status !== "pending") params.set("status", status);
  if (crop) params.set("crop", crop);
  if (finding) params.set("finding", finding);
  if (page) params.set("page", String(page));
  return params;
}

export function withReportQuery(path: string, query: URLSearchParams) {
  return query.size ? `${path}?${query}` : path;
}
