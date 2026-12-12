import { z } from "zod";

export const cropIds = ["chili", "corn", "rice"] as const;
export const cropSchema = z.enum(cropIds);
export type Crop = z.infer<typeof cropSchema>;

export const cropLabels: Record<Crop, string> = { chili: "Cabai", corn: "Jagung", rice: "Padi" };

export const conditionIdsByCrop = {
  chili: [
    "deficiency_nutrient",
    "disease_anthracnose",
    "disease_bacterial_spot",
    "disease_bbwv2_virus",
    "disease_blight",
    "disease_cercospora_leaf_spot",
    "disease_fruit_rot",
    "disease_leaf_curl_virus",
    "disease_leaf_spot",
    "disease_powdery_mildew",
    "disease_root_rot",
    "disease_viral_infection",
    "disease_white_spot",
    "healthy",
    "pest_mites",
    "pest_mites_and_thrips",
    "pest_thrips",
    "stress_overwatering",
  ],
  corn: [
    "disease_bacterial_leaf_streak",
    "disease_common_rust",
    "disease_ear_rot",
    "disease_gray_leaf_spot",
    "disease_leaf_blight",
    "disease_leaf_spot",
    "disease_maize_streak_virus",
    "disease_northern_leaf_blight",
    "healthy",
    "pest_armyworm",
    "pest_corn_borer",
    "pest_fall_armyworm",
    "pest_grasshopper",
    "pest_insect_damage",
    "pest_leaf_beetle",
  ],
  rice: [
    "deficiency_potassium",
    "disease_bacterial_leaf_blight",
    "disease_bacterial_leaf_streak",
    "disease_bacterial_panicle_blight",
    "disease_brown_spot",
    "disease_downy_mildew",
    "disease_leaf_blast",
    "disease_leaf_scald",
    "disease_leaf_smut",
    "disease_narrow_brown_spot",
    "disease_neck_blast",
    "disease_rice_stem_rot",
    "disease_sheath_blight",
    "disease_tungro",
    "healthy",
    "pest_asiatic_rice_borer",
    "pest_beet_armyworm",
    "pest_black_cutworm",
    "pest_brown_planthopper",
    "pest_cotton_bollworm",
    "pest_fall_armyworm",
    "pest_grain_spreader_thrips",
    "pest_green_leafhopper",
    "pest_green_rice_caterpillar",
    "pest_mole_cricket",
    "pest_paddy_stem_maggot",
    "pest_pink_stem_borer",
    "pest_rice_bug",
    "pest_rice_ear_borer",
    "pest_rice_gall_midge",
    "pest_rice_hispa",
    "pest_rice_leaf_caterpillar",
    "pest_rice_leaf_roller",
    "pest_rice_leafhopper",
    "pest_rice_shell_pest",
    "pest_rice_stemfly",
    "pest_rice_water_weevil",
    "pest_small_brown_planthopper",
    "pest_stem_borer",
    "pest_stem_borer_dead_heart",
    "pest_tobacco_cutworm",
    "pest_white_backed_planthopper",
    "pest_whorl_maggot",
    "pest_yellow_rice_borer",
  ],
} as const;

export type ModelCondition = (typeof conditionIdsByCrop)[Crop][number];
const modelConditionIds = [
  ...conditionIdsByCrop.chili,
  ...conditionIdsByCrop.corn,
  ...conditionIdsByCrop.rice,
] as const;
const legacyFindingIds = ["blast", "blight", "tungro", "planthopper", "brown_spot"] as const;
const findingIds = ["unknown", ...modelConditionIds, ...legacyFindingIds] as const;
export const findLabel = z.enum(findingIds);
export const modelConditionSchema = z.enum(modelConditionIds);
export type Finding = z.infer<typeof findLabel>;

export const findings: Record<Finding, string> = {
  unknown: "Belum diketahui",
  deficiency_nutrient: "Kekurangan nutrisi",
  disease_anthracnose: "Antraknosa",
  disease_bacterial_spot: "Bercak bakteri",
  disease_bbwv2_virus: "Virus BBWV2",
  disease_blight: "Hawar",
  disease_cercospora_leaf_spot: "Bercak daun Cercospora",
  disease_fruit_rot: "Busuk buah",
  disease_leaf_curl_virus: "Virus keriting daun",
  disease_leaf_spot: "Bercak daun",
  disease_powdery_mildew: "Embun tepung",
  disease_root_rot: "Busuk akar",
  disease_viral_infection: "Infeksi virus",
  disease_white_spot: "Bercak putih",
  healthy: "Sehat",
  pest_mites: "Tungau",
  pest_mites_and_thrips: "Tungau dan trips",
  pest_thrips: "Trips",
  stress_overwatering: "Stres akibat kelebihan air",
  disease_bacterial_leaf_streak: "Hawar garis bakteri",
  disease_common_rust: "Karat daun umum",
  disease_ear_rot: "Busuk tongkol",
  disease_gray_leaf_spot: "Bercak daun abu-abu",
  disease_leaf_blight: "Hawar daun",
  disease_maize_streak_virus: "Virus garis jagung",
  disease_northern_leaf_blight: "Hawar daun utara",
  pest_armyworm: "Ulat grayak",
  pest_corn_borer: "Penggerek jagung",
  pest_fall_armyworm: "Ulat grayak jagung",
  pest_grasshopper: "Belalang",
  pest_insect_damage: "Kerusakan akibat serangga",
  pest_leaf_beetle: "Kumbang daun",
  deficiency_potassium: "Kekurangan kalium",
  disease_bacterial_leaf_blight: "Hawar daun bakteri",
  disease_bacterial_panicle_blight: "Hawar malai bakteri",
  disease_brown_spot: "Bercak cokelat",
  disease_downy_mildew: "Bulai",
  disease_leaf_blast: "Blas daun",
  disease_leaf_scald: "Lepuh daun",
  disease_leaf_smut: "Jelaga daun",
  disease_narrow_brown_spot: "Bercak cokelat sempit",
  disease_neck_blast: "Blas leher malai",
  disease_rice_stem_rot: "Busuk batang padi",
  disease_sheath_blight: "Hawar pelepah",
  disease_tungro: "Tungro",
  pest_asiatic_rice_borer: "Penggerek padi Asia",
  pest_beet_armyworm: "Ulat grayak bit",
  pest_black_cutworm: "Ulat tanah hitam",
  pest_brown_planthopper: "Wereng batang cokelat",
  pest_cotton_bollworm: "Ulat buah",
  pest_grain_spreader_thrips: "Trips penyebar gabah",
  pest_green_leafhopper: "Wereng hijau",
  pest_green_rice_caterpillar: "Ulat hijau padi",
  pest_mole_cricket: "Orong-orong",
  pest_paddy_stem_maggot: "Lalat penggerek batang padi",
  pest_pink_stem_borer: "Penggerek batang merah muda",
  pest_rice_bug: "Walang sangit",
  pest_rice_ear_borer: "Penggerek malai padi",
  pest_rice_gall_midge: "Lalat puru padi",
  pest_rice_hispa: "Hispa padi",
  pest_rice_leaf_caterpillar: "Ulat daun padi",
  pest_rice_leaf_roller: "Penggulung daun padi",
  pest_rice_leafhopper: "Wereng daun padi",
  pest_rice_shell_pest: "Hama kulit padi",
  pest_rice_stemfly: "Lalat batang padi",
  pest_rice_water_weevil: "Kumbang air padi",
  pest_small_brown_planthopper: "Wereng cokelat kecil",
  pest_stem_borer: "Penggerek batang",
  pest_stem_borer_dead_heart: "Penggerek batang (sundep)",
  pest_tobacco_cutworm: "Ulat grayak tembakau",
  pest_white_backed_planthopper: "Wereng punggung putih",
  pest_whorl_maggot: "Lalat pucuk",
  pest_yellow_rice_borer: "Penggerek padi kuning",
  blast: "Blas daun",
  blight: "Hawar daun bakteri",
  tungro: "Tungro",
  planthopper: "Wereng batang cokelat",
  brown_spot: "Bercak cokelat",
};

const legacyFindingMap: Record<(typeof legacyFindingIds)[number], ModelCondition> = {
  blast: "disease_leaf_blast",
  blight: "disease_bacterial_leaf_blight",
  tungro: "disease_tungro",
  planthopper: "pest_brown_planthopper",
  brown_spot: "disease_brown_spot",
};
const legacyFindingByCanonical = Object.fromEntries(
  Object.entries(legacyFindingMap).map(([legacy, canonical]) => [canonical, legacy]),
) as Partial<Record<ModelCondition, (typeof legacyFindingIds)[number]>>;

export function normalizeFinding(value: Finding): Finding {
  return value in legacyFindingMap ? legacyFindingMap[value as keyof typeof legacyFindingMap] : value;
}

export function legacyFindingFor(value: Finding): Finding {
  return legacyFindingByCanonical[normalizeFinding(value) as ModelCondition] ?? value;
}

export function isFindingForCrop(crop: Crop, finding: Finding) {
  const normalized = normalizeFinding(finding);
  return normalized === "unknown" || (conditionIdsByCrop[crop] as readonly string[]).includes(normalized);
}

export function isModelCondition(value: Finding): value is ModelCondition {
  return (modelConditionIds as readonly string[]).includes(value);
}

export const aiConditionCategorySchema = z.enum(["healthy", "disease", "pest", "deficiency", "stress", "other"]);
export const aiPredictionSchema = z.object({
  modelVersion: z.string().min(1),
  crop: z.object({ label: cropSchema, confidence: z.number().min(0).max(1) }),
  condition: z.object({
    label: modelConditionSchema,
    category: aiConditionCategorySchema,
    confidence: z.number().min(0).max(1),
  }),
  topConditions: z
    .array(
      z.object({
        label: modelConditionSchema,
        category: aiConditionCategorySchema,
        confidence: z.number().min(0).max(1),
      }),
    )
    .max(3),
});
export type AiPrediction = z.infer<typeof aiPredictionSchema>;

export const aiPredictionResponseSchema = aiPredictionSchema.extend({ proof: z.string().min(1) });
export type AiPredictionResponse = z.infer<typeof aiPredictionResponseSchema>;

export const severities = {
  mild: "Ringan",
  moderate: "Sedang",
  severe: "Berat",
} as const;

export const statuses = {
  pending: "Menunggu verifikasi",
  verified: "Terverifikasi",
  rejected: "Ditolak",
} as const;

const severity = z.enum(Object.keys(severities) as (keyof typeof severities)[]);
export const uuid = z.uuid();
const note = z.string().trim().max(600);
export const position = z.object({
  longitude: z.number().gte(-180).lte(180),
  latitude: z.number().gte(-90).lte(90),
});
export const reportIdConflictMessage = "ID laporan sudah digunakan.";

export const reportInput = position.extend({
  id: uuid,
  observedAt: z.iso.datetime(),
  crop: cropSchema.default("rice"),
  finding: findLabel,
  notes: note,
  surveyId: uuid.optional(),
  plotId: uuid.optional(),
});
export const reviewInput = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("verified"),
    crop: cropSchema.default("rice"),
    finding: findLabel.exclude(["unknown"]),
    severity,
    note,
    evidenceRevision: z.int().nonnegative().optional(),
  }),
  z.object({ status: z.literal("rejected"), note: note.min(1), evidenceRevision: z.int().nonnegative().optional() }),
]);
const correction = z.object({ revision: z.int().nonnegative(), reason: note.min(1) });
export const reviewCorrectionInput = reviewInput.and(correction);
export const plotInput = position.extend({ id: uuid.optional(), name: z.string().trim().min(1).max(80) });
const districtId = z.string().regex(/^[a-z0-9-]{1,50}$/);
export const broadcastInput = z.object({
  id: uuid.optional(),
  districtId,
  title: z.string().trim().min(1).max(100),
  body: note.min(1),
});
export const followUpInput = z.object({
  districtId,
  kind: z.enum(["outreach", "assistance"]),
  status: z.enum(["planned", "complete"]),
  note: note.min(1),
});
export const followUpSubmission = followUpInput.extend({ id: uuid.optional() });
export const maxAidQuantity = 1_000_000;
const aidQuantity = z.int().min(1).max(maxAidQuantity);
export const aidAllocationInput = z.object({
  id: uuid,
  districtId,
  item: z.string().trim().min(1).max(100),
  quantity: aidQuantity,
  unit: z.string().trim().min(1).max(30),
  note: note.default(""),
});
export const aidDeliveryInput = z.object({
  id: uuid,
  recipient: z.string().trim().min(1).max(100),
  quantity: aidQuantity,
  note: note.default(""),
});
export const aidCorrectionInput = z.discriminatedUnion("target", [
  correction.extend(aidAllocationInput.omit({ id: true }).shape).extend({ target: z.literal("allocation") }),
  correction
    .extend(aidDeliveryInput.omit({ id: true }).shape)
    .extend({ target: z.literal("delivery"), deliveryId: uuid }),
  correction.extend({ target: z.literal("void-delivery"), deliveryId: uuid }),
]);
export const subscriptionInput = z.object({
  endpoint: z
    .url()
    .max(2048)
    .refine((value) => {
      const url = new URL(value);
      return (
        url.protocol === "https:" &&
        !url.username &&
        !url.password &&
        !url.port &&
        (["fcm.googleapis.com", "updates.push.services.mozilla.com", "web.push.apple.com"].includes(url.hostname) ||
          url.hostname.endsWith(".push.apple.com"))
      );
    }, "Layanan push perangkat ini belum didukung."),
  keys: z.object({
    p256dh: z.string().regex(/^[\w-]{87}$/),
    auth: z.string().regex(/^[\w-]{22}$/),
  }),
});

export type Position = z.infer<typeof position>;
export type ReportInput = z.infer<typeof reportInput>;
export type ReviewInput = z.infer<typeof reviewInput>;
export type ReviewCorrection = z.infer<typeof reviewCorrectionInput>;
export type AccountRole = "farmer" | "officer" | "admin";
export type Account = { id: string; name: string; role: AccountRole; whatsappLinked?: boolean; image?: string | null };
export type AccountProfile = {
  name: string;
  role: AccountRole;
  email: string | null;
  phoneNumber: string | null;
  image: string | null;
};
export type EducationStatus = "draft" | "published" | "archived";
export type EducationArticle = {
  id: string;
  slug: string;
  title: string;
  category: string;
  summary: string;
  content: Record<string, unknown>;
  thumbnailSrc: string | null;
  status: EducationStatus;
  author: string;
  updatedAt: string;
  publishedAt: string | null;
};
export type EducationArticleSummary = Omit<EducationArticle, "content">;
export type ActivityLog = {
  id: string;
  kind: "audit" | "system";
  category: string;
  action: string;
  outcome: "success" | "failure";
  severity: "warn" | "error" | null;
  actorId: string | null;
  actorName: string | null;
  actorRole: AccountRole | null;
  targetType: string | null;
  targetId: string | null;
  summary: string;
  createdAt: string;
};
export type AdminOverview = {
  asOf: string;
  accounts: { total: number; banned: number; farmers: number; officers: number; admins: number };
  reports: { pending: number; verified: number; rejected: number };
  education: { draft: number; published: number };
  worker: Array<{ job: string; lastAttemptAt: string; lastSuccessAt: string | null; lastErrorCode: string | null }>;
  push: { pending: number; failed: number };
  weatherFetchedAt: string | null;
};
export type AdminSearchResults = {
  accounts: Array<{ id: string; name: string; email: string; role: AccountRole; banned: boolean }>;
  education: Array<{ id: string; title: string; category: string; status: EducationStatus }>;
  logs: Array<{ id: string; action: string; category: string; summary: string; createdAt: string }>;
};
export type DashboardSearchKind = "report" | "plot" | "follow-up" | "aid-allocation" | "education";
export type DashboardSearchEntry = {
  id: string;
  kind: DashboardSearchKind;
  label: string;
  description: string;
  href: string;
};
export type DashboardSearchResponse = { entries: DashboardSearchEntry[] };
export type Report = ReportInput & {
  aiPrediction: AiPrediction | null;
  status: keyof typeof statuses;
  severity: keyof typeof severities | null;
  reviewNote: string | null;
  reviewRevision: number;
  evidenceRevision?: number;
  submittedAt?: string;
  readyForReviewAt?: string;
  openClarificationId?: string;
  districtId: string;
  districtName: string;
};
export type ReviewEntry = Pick<Report, "status" | "finding" | "severity" | "reviewNote" | "reviewRevision"> & {
  crop: Crop;
  reason: string | null;
  reviewer: string | null;
  recordedAt: string;
};
export type Plot = Position & { id: string; name: string; districtName: string };
export type AlertAction =
  | { kind: "cluster"; crop: Crop; finding: Finding }
  | { kind: "survey"; surveyId: string }
  | { kind: "clarification"; reportId: string };
export type Alert = {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  districtName: string;
  read: boolean;
  action?: AlertAction;
};
export type FollowUp = z.infer<typeof followUpInput> & { updatedAt: string; districtName: string };
export type FollowUpEntry = FollowUp & { id: string; author: string };
export type Page<T> = { entries: T[]; hasMore: boolean; totalPages?: number };
export type District = { id: string; name: string };
export type AidAllocation = z.infer<typeof aidAllocationInput> & {
  districtName: string;
  deliveredQuantity: number;
  hasDeliveryHistory: boolean;
  revision: number;
};
export type AidDelivery = z.infer<typeof aidDeliveryInput> & { recordedAt: string; revision: number; voided: boolean };
export type AidCorrection = {
  id: string;
  kind: z.infer<typeof aidCorrectionInput>["target"];
  reason: string;
  previous:
    | Pick<AidAllocation, "districtName" | "item" | "quantity" | "unit" | "note">
    | Pick<AidDelivery, "recipient" | "quantity" | "note" | "voided">;
  current: AidCorrection["previous"];
  author: string;
  recordedAt: string;
};
export type AidAllocations = { allocations: AidAllocation[]; hasMore: boolean; totalPages?: number };
export type AidHistory = { deliveries: AidDelivery[]; hasMore: boolean; totalPages?: number };
export type DistrictSummary = {
  id: string;
  name: string;
  crop: Crop;
  finding: Finding;
  count: number;
  clustered: boolean;
};
export type ObservedWeek = { startOn: string; endOn: string; count: number };
export const radarDemoZoneSchema = z.discriminatedUnion("shape", [
  z.object({ shape: z.literal("circle") }),
  z.object({
    shape: z.enum(["oval", "wide", "narrow", "fan"]),
    towardDegrees: z.number().gte(0).lt(360),
  }),
]);
export type RadarDemoZone = z.infer<typeof radarDemoZoneSchema>;
export type RadarPoint = Position & {
  id: string;
  districtId: string;
  districtName: string;
  crop: Crop;
  finding: Finding;
  severity: keyof typeof severities | null;
  radiusMeters: 150 | 300 | 500;
  windObservations?: { nearbyCount: number; farthestMeters: number | null };
  demoZone?: RadarDemoZone;
};
export type RadarSnapshot = {
  updatedAt: string;
  summaries: DistrictSummary[];
  trend?: ObservedWeek[];
  demoActiveUntil?: string;
};
export type Weather = {
  observedAt: string;
  fetchedAt: string;
  windSpeed: number;
  windDirection: number;
  humidity: number;
};
export type MapPackage = { url: string; version: string; bytes: number; mapTilerKey?: string };
export const mapCenter: [number, number] = [107.34, -6.28];
export const mapBounds: [[number, number], [number, number]] = [
  [106.97, -6.63],
  [107.74, -5.85],
];
export const districtPath = "/maps/karawang-districts.geojson";
export const maxPhotoBytes = 1_500_000;

export function formatDate(value: string) {
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date(value));
}
