import { mapPackageSchema } from "../api-contracts";
import { accountRequest, apiData, apiSession, ApiError } from "../client";
import { legacyDatasetId } from "../data-identity";
import { officerSurveyCopySchema } from "../surveys";
import { deviceSignOutMarker, officerDeviceAccountKey, recordOfficerDeviceAccount } from "./device-session";
import { downloadOfflineMap } from "./map-package";
import { prepareOfflineLibrary } from "./offline-library";
import { offlineDb, type SavedOfficerSurveyCopy } from "./storage";

export async function saveOfficerSurveys(ownerId: string) {
  const database = offlineDb();
  const marker = deviceSignOutMarker();
  const initialOwner = localStorage.getItem(officerDeviceAccountKey);
  const session = await apiSession();
  if (session.account?.id !== ownerId || session.account.role !== "officer") throw new Error("Sesi PPL berubah.");
  const datasetId = session.datasetId;
  const [copy, tiles] = await Promise.all([
    apiData("ppl/surveys/offline", officerSurveyCopySchema, accountRequest(ownerId)).catch(async (error: unknown) => {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        const previous = await database.officerSurveys.get(ownerId);
        if (previous && previous.signOutMarker === marker) await removeOfficerCopy(previous);
        if (localStorage.getItem(officerDeviceAccountKey) === ownerId && deviceSignOutMarker() === marker) recordOfficerDeviceAccount();
      }
      throw error;
    }),
    apiData("map-package", mapPackageSchema),
    prepareOfflineLibrary(),
  ]);
  const currentSession = await apiSession();
  const activeAccount = currentSession.account;
  if (!activeAccount || activeAccount.id !== ownerId || activeAccount.role !== "officer" || currentSession.datasetId !== datasetId) {
    throw new Error("Database aktif berubah saat survei disiapkan.");
  }
  const previousMap = await database.maps.get("karawang");
  const map = previousMap?.version === tiles.version ? previousMap : await downloadOfflineMap(tiles);
  const assertCurrentOwner = () => {
    const current = localStorage.getItem(officerDeviceAccountKey);
    if (deviceSignOutMarker() !== marker || (current !== initialOwner && current !== ownerId)) {
      throw new Error("Akun perangkat sudah berubah.");
    }
  };
  assertCurrentOwner();
  await database.transaction("rw", database.accounts, database.officerSurveys, database.maps, async () => {
    assertCurrentOwner();
    await database.accounts.put({
      key: "account",
      account: activeAccount,
      datasetId,
      signOutMarker: marker,
    });
    const previous = await database.officerSurveys.get(ownerId);
    if (!previous || previous.savedAt < copy.savedAt) {
      await database.officerSurveys.put({ ...copy, ownerId, datasetId, signOutMarker: marker });
      if (map !== previousMap) await database.maps.put(map);
    }
    assertCurrentOwner();
  });
  assertCurrentOwner();
  recordOfficerDeviceAccount(ownerId);
}

export async function removeOfficerCopy(copy: SavedOfficerSurveyCopy) {
  const { officerSurveys } = offlineDb();
  await officerSurveys.where("ownerId").equals(copy.ownerId).and(({ savedAt }) => savedAt === copy.savedAt).delete();
}

export async function readOfficerCopy(signal: AbortSignal) {
  const ownerId = localStorage.getItem(officerDeviceAccountKey);
  if (!ownerId) return undefined;
  const copy = await offlineDb().officerSurveys.get(ownerId);
  if (!copy) return undefined;
  if (copy.signOutMarker !== deviceSignOutMarker() || Date.parse(copy.validUntil) <= Date.now()) {
    await removeOfficerCopy(copy);
    return undefined;
  }
  const database = offlineDb();
  const cachedAccount = await database.accounts.get("account").catch(() => undefined);
  if (cachedAccount?.account.id !== ownerId || cachedAccount.account.role !== "officer") return undefined;
  const cachedDatasetId = cachedAccount?.datasetId ?? legacyDatasetId;
  if ((copy.datasetId ?? legacyDatasetId) !== cachedDatasetId) return undefined;
  try {
    const session = await apiSession({ signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]) });
    if (session.account?.id !== ownerId || session.account.role !== "officer") {
      await removeOfficerCopy(copy);
      return undefined;
    }
    const savedAccount = await database.accounts.get("account");
    if (savedAccount?.account.id === ownerId) {
      await database.accounts.put({ ...savedAccount, account: session.account, datasetId: session.datasetId });
    }
    if (session.datasetId !== (copy.datasetId ?? legacyDatasetId)) return undefined;
  } catch (error) {
    if (signal.aborted) return undefined;
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
      await removeOfficerCopy(copy);
      return undefined;
    }
    if (!(error instanceof TypeError) && !(error instanceof DOMException && error.name === "TimeoutError")) throw error;
  }
  if (!signal.aborted && copy.signOutMarker === deviceSignOutMarker() &&
    localStorage.getItem(officerDeviceAccountKey) === ownerId && Date.parse(copy.validUntil) > Date.now()) {
    return copy;
  }
  return undefined;
}
