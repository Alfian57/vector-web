import { z } from "zod";
import { cropSchema, findLabel, isFindingForCrop, position, uuid } from "./domain";

export const surveyCluster = z
  .object({
    districtId: z.string().regex(/^[a-z0-9-]{1,50}$/),
    crop: cropSchema,
    finding: findLabel.exclude(["healthy", "unknown"]),
  })
  .refine(({ crop, finding }) => isFindingForCrop(crop, finding), "Temuan tidak sesuai dengan komoditas.");

export const surveyInput = surveyCluster.and(
  z.object({
    id: uuid,
    dueAt: z.iso.datetime(),
    targetPlots: z.int().min(1).max(1000),
  }),
);
export const surveyCloseInput = z.object({ note: z.string().trim().min(1).max(600) });

export const surveyProgressSchema = z.object({
  verified: z.int().nonnegative(),
  targetFinding: z.int().nonnegative(),
  healthy: z.int().nonnegative(),
  otherFinding: z.int().nonnegative(),
  pendingReports: z.int().nonnegative(),
});
export const surveySummarySchema = z.object({
  id: uuid,
  districtId: z.string(),
  districtName: z.string(),
  crop: cropSchema,
  finding: findLabel,
  targetPlots: z.int().positive(),
  dueAt: z.iso.datetime(),
  closedAt: z.iso.datetime().nullable(),
});
export const surveyObservationSchema = z.object({
  reportId: uuid,
  plotName: z.string(),
  observedAt: z.iso.datetime(),
  finding: findLabel,
  status: z.enum(["pending", "verified", "rejected"]),
});
export const officerSurveySchema = surveySummarySchema.extend({
  progress: surveyProgressSchema,
  closeNote: z.string().nullable(),
  observations: z.array(surveyObservationSchema),
  hasMore: z.boolean(),
});
export const surveyPageSchema = z.object({
  entries: z.array(surveySummarySchema),
  hasMore: z.boolean(),
});
export const farmerSurveySchema = surveySummarySchema.extend({
  plots: z.array(position.extend({ id: uuid, name: z.string() })),
});
export const officerSurveyCopySchema = z.object({
  savedAt: z.iso.datetime(),
  validUntil: z.iso.datetime(),
  surveys: z.array(farmerSurveySchema),
});
export type OfficerSurveyCopy = z.infer<typeof officerSurveyCopySchema>;
export type FarmerSurvey = z.infer<typeof farmerSurveySchema>;
export type SurveySummary = z.infer<typeof surveySummarySchema>;
export type SurveyProgress = z.infer<typeof surveyProgressSchema>;
export type OfficerSurvey = z.infer<typeof officerSurveySchema>;
export type SurveyInput = z.infer<typeof surveyInput>;
export const surveyDraftRejectedCode = "SURVEY_DRAFT_REJECTED";
