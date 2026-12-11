import Dexie, { type EntityTable } from "dexie";
import { legacyDatasetId } from "../data-identity";
import type { FarmerSurvey, OfficerSurveyCopy } from "../surveys";
import {
  normalizeFinding,
  reportIdConflictMessage,
  type Account,
  type AiPrediction,
  type Crop,
  type EducationArticle,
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
  datasetId?: string;
  datasetChanged?: boolean;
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
  datasetId?: string;
  radar: RadarSnapshot;
  demoPoints?: RadarPoint[];
  weather: Weather | null;
};
export type DeviceAccount = { key: "account"; account: Account; datasetId?: string; signOutMarker?: string | null };
type SentReport = { id: string; ownerId: string; datasetId?: string; reportId: string; sentAt: string };
type DeviceSurvey = { key: string; ownerId: string; datasetId?: string; survey: FarmerSurvey };
export type SavedEducationArticle = {
  slug: string;
  article: EducationArticle;
  images: Record<string, Blob>;
};
export type SavedOfficerSurveyCopy = OfficerSurveyCopy & { ownerId: string; datasetId?: string; signOutMarker: string | null };
type OfflineDb = Dexie & {
  queue: EntityTable<QueuedReport, "id">;
  maps: EntityTable<OfflineMap, "key">;
  accounts: EntityTable<DeviceAccount, "key">;
  snapshots: EntityTable<PublicSnapshot, "key">;
  sent: EntityTable<SentReport, "id">;
  surveys: EntityTable<DeviceSurvey, "key">;
  education: EntityTable<SavedEducationArticle, "slug">;
  officerSurveys: EntityTable<SavedOfficerSurveyCopy, "ownerId">;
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
    storage.version(4).stores({ education: "slug", officerSurveys: "ownerId" });
    storage
      .version(5)
      .stores({
        queue: "id, ownerId, datasetId, [datasetId+ownerId]",
        maps: "key",
        accounts: "key",
        snapshots: "key, datasetId",
        sent: "id, ownerId, datasetId, [datasetId+ownerId]",
        surveys: "key, ownerId, datasetId, [datasetId+ownerId]",
        education: "slug",
        officerSurveys: "ownerId, datasetId",
      })
      .upgrade(async (transaction) => {
        for (const tableName of ["queue", "accounts", "snapshots", "sent", "surveys", "officerSurveys"]) {
          await transaction
            .table(tableName)
            .toCollection()
            .modify((value: { datasetId?: string }) => {
              value.datasetId ??= legacyDatasetId;
            });
        }
      });
  }
  return storage;
}
