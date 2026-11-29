import Dexie, { type EntityTable } from "dexie";
import {
  normalizeFinding,
  type Account,
  type AiPrediction,
  type Crop,
  type Finding,
  type MapPackage,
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
  claimedUntil?: number;
};
export type OfflineMap = Omit<MapPackage, "mapTilerKey"> & { key: "karawang"; file: Blob };
export type PublicSnapshot = { key: "radar"; radar: RadarSnapshot; weather: Weather | null };
type DeviceAccount = { key: "account"; account: Account };
type SentReport = { id: string; ownerId: string; reportId: string; sentAt: string };
type OfflineDb = Dexie & {
  queue: EntityTable<QueuedReport, "id">;
  maps: EntityTable<OfflineMap, "key">;
  accounts: EntityTable<DeviceAccount, "key">;
  snapshots: EntityTable<PublicSnapshot, "key">;
  sent: EntityTable<SentReport, "id">;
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
  }
  return storage;
}
