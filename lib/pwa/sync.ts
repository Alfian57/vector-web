import { offlineDb } from "./storage";
import { legacyDatasetId } from "../data-identity";
import { surveyDraftRejectedCode } from "../surveys";

export const syncTag = "vektor-report-sync";

export async function syncReports() {
  const database = offlineDb();
  const account = await database.accounts.get("account");
  const owner = account?.account.id;
  if (!owner) return { waitingForClaim: false };
  const datasetId = account.datasetId ?? legacyDatasetId;
  const ids = await database.queue
    .where("ownerId")
    .equals(owner)
    .filter((item) => (item.datasetId ?? legacyDatasetId) === datasetId)
    .primaryKeys();
  let retry = false;
  let waitingForClaim = false;
  for (const id of ids) {
    const claimToken = crypto.randomUUID();
    const claim = await database.transaction("rw", database.queue, database.accounts, async () => {
      const latest = await database.queue.get(id);
      const active = await database.accounts.get("account");
      if (
        active?.account.id !== owner ||
        (active.datasetId ?? legacyDatasetId) !== datasetId ||
        latest?.ownerId !== owner ||
        (latest.datasetId ?? legacyDatasetId) !== datasetId ||
        (latest.error && !latest.datasetChanged)
      ) return undefined;
      if ((latest.claimedUntil ?? 0) > Date.now()) return { status: "busy" as const };
      const item = latest.datasetChanged ? { ...latest, datasetChanged: false, error: undefined } : latest;
      await database.queue.update(id, { ...item, claimToken, claimedUntil: Date.now() + 45_000 });
      return { status: "claimed" as const, item };
    });
    if (!claim) continue;
    if (claim.status === "busy") {
      waitingForClaim = true;
      continue;
    }
    const { item } = claim;

    const finishClaim = (result: { reportId: string } | { error?: string; idConflict?: boolean; surveyRejected?: boolean; datasetChanged?: boolean }) =>
      database.transaction("rw", database.queue, database.sent, async () => {
        const current = await database.queue.get(id);
        if (current?.ownerId !== owner || current.claimToken !== claimToken) return;
        if ("reportId" in result) {
          await database.sent.put({ id, ownerId: owner, datasetId, reportId: result.reportId, sentAt: new Date().toISOString() });
          await database.queue.delete(id);
        } else {
          await database.queue.update(id, { ...result, claimedUntil: undefined, claimToken: undefined });
        }
      });

    const form = new FormData();
    form.set("report", JSON.stringify(item.report));
    form.set("photo", item.photo, "daun.jpg");
    if (item.aiProof) form.set("aiProof", item.aiProof);
    try {
      const response = await fetch("/api/reports", {
        method: "POST",
        headers: { "x-vektor-account": owner, "x-vektor-dataset": datasetId },
        body: form,
        signal: AbortSignal.timeout(20_000),
      });
      if (response.ok) {
        const result: unknown = await response.json();
        if (!result || typeof result !== "object" || !("id" in result) || typeof result.id !== "string") {
          throw new Error("Invalid report acknowledgement");
        }
        await finishClaim({ reportId: result.id });
      } else if (response.status === 401 || response.status === 403) {
        await finishClaim({});
        waitingForClaim = false;
        break;
      } else if ([409, 413, 422].includes(response.status)) {
        const value: unknown = await response.json().catch(() => null);
        const error =
          value && typeof value === "object" && "message" in value && typeof value.message === "string"
            ? value.message
            : "Periksa kembali data laporan.";
        const surveyRejected =
          item.report.surveyId !== undefined && value && typeof value === "object" &&
          "code" in value && value.code === surveyDraftRejectedCode;
        const datasetChanged = response.status === 409 && value && typeof value === "object" &&
          "code" in value && value.code === "DATASET_CHANGED";
        await finishClaim({
          error: datasetChanged ? "Draf berasal dari database lain. Draf tetap tersimpan di perangkat." : error,
          surveyRejected: Boolean(surveyRejected),
          idConflict: response.status === 409 && !surveyRejected && !datasetChanged,
          datasetChanged: Boolean(datasetChanged),
        });
      } else {
        throw new Error("Retryable report submission");
      }
    } catch {
      await finishClaim({});
      retry = true;
    }
  }
  if (retry) throw new Error("Laporan menunggu percobaan berikutnya.");
  return { waitingForClaim };
}

type SyncRegistration = ServiceWorkerRegistration & { sync?: { register: (tag: string) => Promise<void> } };

export async function scheduleReports() {
  const registration: SyncRegistration | undefined = await navigator.serviceWorker?.getRegistration();
  await registration?.sync?.register(syncTag).catch(() => {});
}
