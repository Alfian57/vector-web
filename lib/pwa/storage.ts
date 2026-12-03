import Dexie, { type EntityTable } from "dexie";
import type { FarmerSurvey } from "../surveys";
import {
  normalizeFinding,
  reportIdConflictMessage,
  type Account,
  type AiPrediction,
  type Crop,
  type Finding,
  type MapPackage,
  type RadarPoint,
  type RadarSnapshot,
  type ReportInput,
  type Weather,
} from "../domain";

export type QueuedReport = {
  id: string;
  ownerId: string;
  report: ReportInput;
  photo: Blob;
  aiPrediction?: AiPrediction;
  aiProof?: string;
  error?: string;
  idConflict?: boolean;
  surveyRejected?: boolean;
  claimedUntil?: number;
  claimToken?: string;
};

export function hasReportIdConflict(item?: QueuedReport) {
  return item?.idConflict === true || item?.error === reportIdConflictMessage;
}

export type OfflineMap = Omit<MapPackage, "mapTilerKey"> & { key: "karawang"; file: Blob };
export type PublicSnapshot = {
  key: "radar";
  radar: RadarSnapshot;
  demoPoints?: RadarPoint[];
  weather: Weather | null;
};
type DeviceAccount = { key: "account"; account: Account; signOutMarker?: string | null };
type SentReport = { id: string; ownerId: string; reportId: string; sentAt: string };
type DeviceSurvey = { key: string; ownerId: string; survey: FarmerSurvey };
type OfflineDb = Dexie & {
  queue: EntityTable<QueuedReport, "id">;
  maps: EntityTable<OfflineMap, "key">;
  accounts: EntityTable<DeviceAccount, "key">;
  snapshots: EntityTable<PublicSnapshot, "key">;
  sent: EntityTable<SentReport, "id">;
  surveys: EntityTable<DeviceSurvey, "key">;
};

let storage: OfflineDb | undefined;

export function offlineDb() {
  if (!storage) {
    storage = new Dexie("vektor") as OfflineDb;
    storage
      .version(1)
      .stores({ queue: "id, ownerId", maps: "key", accounts: "key", snapshots: "key", sent: "id, ownerId" });
    storage
      .version(2)
      .stores({ queue: "id, ownerId", maps: "key", accounts: "key", snapshots: "key", sent: "id, ownerId" })
      .upgrade(async (transaction) => {
        await transaction
          .table("queue")
          .toCollection()
          .modify((value: QueuedReport) => {
            const legacy = value.report as ReportInput & { crop?: Crop };
            legacy.crop ??= "rice";
            legacy.finding = normalizeFinding(legacy.finding as Finding);
          });
        await transaction
          .table("snapshots")
          .toCollection()
          .modify((value: PublicSnapshot) => {
            for (const row of value.radar.summaries as Array<
              PublicSnapshot["radar"]["summaries"][number] & { crop?: Crop }
            >) {
              row.crop ??= "rice";
              row.finding = normalizeFinding(row.finding as Finding);
            }
          });
      });
    storage.version(3).stores({ surveys: "key, ownerId" });
  }
  return storage;
}
