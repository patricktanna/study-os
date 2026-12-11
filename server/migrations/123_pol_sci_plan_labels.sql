-- Migration 123: Label Faculty of Political Science tracks and regional PA with Plan A / Plan B / Plan C
-- (แผน A การปกครอง, แผน B ความสัมพันธ์ระหว่างประเทศ, แผน C บริหารรัฐกิจ)
-- Presentation-only label update across current (2569) and verified historical cohorts (2565-2568)
-- so RU Political Science students looking for Plan A/B/C immediately see their study plan.

UPDATE programs
SET name_th = 'บริหารรัฐกิจ (แผน C)',
    name_en = 'Public Administration (Plan C)'
WHERE id = 'reg-pa';

UPDATE curriculum_programs
SET definition_json = json_set(
  definition_json,
  '$.name_th', 'บริหารรัฐกิจ (แผน C)',
  '$.name_en', 'Public Administration (Plan C)',
  '$.tracks[0].name_th', 'บริหารรัฐกิจ (แผน C)',
  '$.tracks[0].name_en', 'Public Administration (Plan C)'
)
WHERE program_id = 'reg-pa';

UPDATE curriculum_programs
SET definition_json = json_set(
  definition_json,
  '$.tracks[0].name_th', 'การปกครอง (แผน A)',
  '$.tracks[0].name_en', 'Government (Plan A)',
  '$.tracks[1].name_th', 'ความสัมพันธ์ระหว่างประเทศ (แผน B)',
  '$.tracks[1].name_en', 'International Relations (Plan B)',
  '$.tracks[2].name_th', 'บริหารรัฐกิจ (แผน C)',
  '$.tracks[2].name_en', 'Public Administration (Plan C)',
  '$.cohortVariants[0].tracks[0].name_th', 'การปกครอง (แผน A)',
  '$.cohortVariants[0].tracks[0].name_en', 'Government (Plan A)',
  '$.cohortVariants[0].tracks[1].name_th', 'ความสัมพันธ์ระหว่างประเทศ (แผน B)',
  '$.cohortVariants[0].tracks[1].name_en', 'International Relations (Plan B)',
  '$.cohortVariants[0].tracks[2].name_th', 'บริหารรัฐกิจ (แผน C)',
  '$.cohortVariants[0].tracks[2].name_en', 'Public Administration (Plan C)',
  '$.cohortVariants[1].tracks[0].name_th', 'การปกครอง (แผน A)',
  '$.cohortVariants[1].tracks[0].name_en', 'Government (Plan A)',
  '$.cohortVariants[1].tracks[1].name_th', 'ความสัมพันธ์ระหว่างประเทศ (แผน B)',
  '$.cohortVariants[1].tracks[1].name_en', 'International Relations (Plan B)',
  '$.cohortVariants[1].tracks[2].name_th', 'บริหารรัฐกิจ (แผน C)',
  '$.cohortVariants[1].tracks[2].name_en', 'Public Administration (Plan C)',
  '$.cohortVariants[2].tracks[0].name_th', 'การปกครอง (แผน A)',
  '$.cohortVariants[2].tracks[0].name_en', 'Government (Plan A)',
  '$.cohortVariants[2].tracks[1].name_th', 'ความสัมพันธ์ระหว่างประเทศ (แผน B)',
  '$.cohortVariants[2].tracks[1].name_en', 'International Relations (Plan B)',
  '$.cohortVariants[2].tracks[2].name_th', 'บริหารรัฐกิจ (แผน C)',
  '$.cohortVariants[2].tracks[2].name_en', 'Public Administration (Plan C)'
)
WHERE program_id = 'political-science';
