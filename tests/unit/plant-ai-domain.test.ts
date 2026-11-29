import { describe, expect, test } from "bun:test";
import { aiPredictionSchema, conditionIdsByCrop, isFindingForCrop, normalizeFinding } from "../../lib/domain";

describe("plant AI prediction contract", () => {
  test("each crop accepts its own condition labels and rejects conditions from another crop", () => {
    expect(isFindingForCrop("chili", "disease_anthracnose")).toBe(true);
    expect(isFindingForCrop("corn", "disease_common_rust")).toBe(true);
    expect(isFindingForCrop("rice", "disease_leaf_blast")).toBe(true);
    expect(isFindingForCrop("chili", "disease_common_rust")).toBe(false);
    expect(isFindingForCrop("corn", "disease_leaf_blast")).toBe(false);
    expect(isFindingForCrop("rice", "disease_anthracnose")).toBe(false);
    expect(isFindingForCrop("rice", "unknown")).toBe(true);
  });

  test("legacy rice findings normalize to the model's canonical condition IDs", () => {
    expect(normalizeFinding("blast")).toBe("disease_leaf_blast");
    expect(normalizeFinding("blight")).toBe("disease_bacterial_leaf_blight");
    expect(normalizeFinding("planthopper")).toBe("pest_brown_planthopper");
  });

  test("prediction requires a valid crop head and at most three known condition candidates", () => {
    const valid = {
      modelVersion: "a".repeat(64),
      crop: { label: "chili", confidence: 0.9 },
      condition: { label: "disease_anthracnose", category: "disease", confidence: 0.8 },
      topConditions: [
        { label: "disease_anthracnose", category: "disease", confidence: 0.8 },
        { label: "healthy", category: "healthy", confidence: 0.15 },
        { label: "pest_thrips", category: "pest", confidence: 0.05 },
      ],
    };
    expect(aiPredictionSchema.safeParse(valid).success).toBe(true);
    expect(aiPredictionSchema.safeParse({ ...valid, crop: { label: "rice", confidence: 1.01 } }).success).toBe(false);
    expect(
      aiPredictionSchema.safeParse({ ...valid, topConditions: [...valid.topConditions, valid.topConditions[0]] })
        .success,
    ).toBe(false);
    expect(conditionIdsByCrop.chili).toHaveLength(18);
    expect(conditionIdsByCrop.corn).toHaveLength(15);
    expect(conditionIdsByCrop.rice).toHaveLength(44);
  });
});
