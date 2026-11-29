BEGIN;

CREATE TYPE crop AS ENUM ('chili', 'corn', 'rice');

ALTER TYPE finding RENAME TO finding_legacy;
CREATE TYPE finding AS ENUM (
  'unknown',
  'healthy',
  'deficiency_nutrient',
  'disease_anthracnose',
  'disease_bacterial_spot',
  'disease_bbwv2_virus',
  'disease_blight',
  'disease_cercospora_leaf_spot',
  'disease_fruit_rot',
  'disease_leaf_curl_virus',
  'disease_leaf_spot',
  'disease_powdery_mildew',
  'disease_root_rot',
  'disease_viral_infection',
  'disease_white_spot',
  'pest_mites',
  'pest_mites_and_thrips',
  'pest_thrips',
  'stress_overwatering',
  'disease_bacterial_leaf_streak',
  'disease_common_rust',
  'disease_ear_rot',
  'disease_gray_leaf_spot',
  'disease_leaf_blight',
  'disease_maize_streak_virus',
  'disease_northern_leaf_blight',
  'pest_armyworm',
  'pest_corn_borer',
  'pest_fall_armyworm',
  'pest_grasshopper',
  'pest_insect_damage',
  'pest_leaf_beetle',
  'deficiency_potassium',
  'disease_bacterial_leaf_blight',
  'disease_bacterial_panicle_blight',
  'disease_brown_spot',
  'disease_downy_mildew',
  'disease_leaf_blast',
  'disease_leaf_scald',
  'disease_leaf_smut',
  'disease_narrow_brown_spot',
  'disease_neck_blast',
  'disease_rice_stem_rot',
  'disease_sheath_blight',
  'disease_tungro',
  'pest_asiatic_rice_borer',
  'pest_beet_armyworm',
  'pest_black_cutworm',
  'pest_brown_planthopper',
  'pest_cotton_bollworm',
  'pest_grain_spreader_thrips',
  'pest_green_leafhopper',
  'pest_green_rice_caterpillar',
  'pest_mole_cricket',
  'pest_paddy_stem_maggot',
  'pest_pink_stem_borer',
  'pest_rice_bug',
  'pest_rice_ear_borer',
  'pest_rice_gall_midge',
  'pest_rice_hispa',
  'pest_rice_leaf_caterpillar',
  'pest_rice_leaf_roller',
  'pest_rice_leafhopper',
  'pest_rice_shell_pest',
  'pest_rice_stemfly',
  'pest_rice_water_weevil',
  'pest_small_brown_planthopper',
  'pest_stem_borer',
  'pest_stem_borer_dead_heart',
  'pest_tobacco_cutworm',
  'pest_white_backed_planthopper',
  'pest_whorl_maggot',
  'pest_yellow_rice_borer',
  'blast',
  'blight',
  'tungro',
  'planthopper',
  'brown_spot'
);

ALTER TABLE reports ADD COLUMN crop crop NOT NULL DEFAULT 'rice';
ALTER TABLE reports ADD COLUMN ai_prediction jsonb;
ALTER TABLE reports ALTER COLUMN finding TYPE finding USING (
  CASE finding::text
    WHEN 'blast' THEN 'disease_leaf_blast'
    WHEN 'blight' THEN 'disease_bacterial_leaf_blight'
    WHEN 'tungro' THEN 'disease_tungro'
    WHEN 'planthopper' THEN 'pest_brown_planthopper'
    WHEN 'brown_spot' THEN 'disease_brown_spot'
    ELSE finding::text
  END
)::finding;

ALTER TABLE report_review_history ADD COLUMN crop crop NOT NULL DEFAULT 'rice';
ALTER TABLE report_review_history ALTER COLUMN finding TYPE finding USING (
  CASE finding::text
    WHEN 'blast' THEN 'disease_leaf_blast'
    WHEN 'blight' THEN 'disease_bacterial_leaf_blight'
    WHEN 'tungro' THEN 'disease_tungro'
    WHEN 'planthopper' THEN 'pest_brown_planthopper'
    WHEN 'brown_spot' THEN 'disease_brown_spot'
    ELSE finding::text
  END
)::finding;

ALTER TABLE alerts ADD COLUMN crop crop;
ALTER TABLE alerts ALTER COLUMN finding TYPE finding USING (
  CASE finding::text
    WHEN 'blast' THEN 'disease_leaf_blast'
    WHEN 'blight' THEN 'disease_bacterial_leaf_blight'
    WHEN 'tungro' THEN 'disease_tungro'
    WHEN 'planthopper' THEN 'pest_brown_planthopper'
    WHEN 'brown_spot' THEN 'disease_brown_spot'
    ELSE finding::text
  END
)::finding;

ALTER TABLE radar_counts ADD COLUMN crop crop NOT NULL DEFAULT 'rice';
ALTER TABLE radar_counts ALTER COLUMN finding TYPE finding USING (
  CASE finding::text
    WHEN 'blast' THEN 'disease_leaf_blast'
    WHEN 'blight' THEN 'disease_bacterial_leaf_blight'
    WHEN 'tungro' THEN 'disease_tungro'
    WHEN 'planthopper' THEN 'pest_brown_planthopper'
    WHEN 'brown_spot' THEN 'disease_brown_spot'
    ELSE finding::text
  END
)::finding;
ALTER TABLE radar_counts DROP CONSTRAINT radar_counts_pkey;
ALTER TABLE radar_counts ADD CONSTRAINT radar_counts_pkey PRIMARY KEY (district_id, crop, finding);

DROP TYPE finding_legacy;

CREATE INDEX reports_crop_finding_status_idx ON reports (crop, finding, status, observed_at DESC);

COMMIT;
