-- Official 1/2569 registrar: COS3110 p37 and MTT3901 p131 are regular-term offerings.
-- Remove only the summer-only flags inferred from the 2569 recommended study plan.
-- Preserve other course rules, source-backed ENV3901 summer fieldwork, and all student data.
-- COS3110 also requires >=100 accumulated credits (p37). This applies to every use of the course.
-- Evidence: docs/research/practicum-term-audit-2026-12-05.json.
WITH RECURSIVE
rule_patches AS (
  SELECT d.program_id AS row_key, j.fullkey AS rule_path,
    row_number() OVER (PARTITION BY d.program_id ORDER BY j.fullkey) AS patch_index,
    CASE WHEN json_extract(j.value,'$.code')='COS3110' THEN
      json_set(
        CASE WHEN json_extract(j.value,'$.offeredTerms')='["S"]'
          THEN json_remove(j.value,'$.offeredTerms') ELSE j.value END,
        '$.prerequisite', json(CASE
          WHEN json_type(j.value,'$.prerequisite') IS NULL THEN '{"earnedCredits":100}'
          WHEN json_extract(j.value,'$.prerequisite.earnedCredits') >= 100
            OR EXISTS (SELECT 1 FROM json_each(j.value,'$.prerequisite.all') p
                       WHERE json_extract(p.value,'$.earnedCredits') >= 100)
            THEN json_extract(j.value,'$.prerequisite')
          ELSE json_object('all',json_array(json_extract(j.value,'$.prerequisite'),json('{"earnedCredits":100}')))
        END),
        '$.source',json('{"url":"https://www.ru.ac.th/th/images/Mr30/1772764837.pdf","pages":[37],"note":"1/2569 regular-term offering; at least 100 accumulated credits. Guide pp10/54 recommends summer after year 3 and requires the zero-credit internship; it does not prohibit regular-term registration."}'))
      ELSE json_remove(j.value,'$.offeredTerms') END AS replacement
  FROM curriculum_programs d, json_tree(d.definition_json) j
  WHERE j.type='object'
    AND json_extract(j.value,'$.code') IN ('COS3110','MTT3901')
    AND json_extract(j.value,'$.source.url') IN ('https://www.ru.ac.th/th/Center_study_plan/21/08_69.pdf','https://www.ru.ac.th/th/images/Mr30/1772764837.pdf')
    AND (json_extract(j.value,'$.code')='COS3110' OR json_extract(j.value,'$.offeredTerms')='["S"]')
), patched(row_key, patch_index, document) AS (
  SELECT d.program_id,0,d.definition_json FROM curriculum_programs d
  WHERE EXISTS (SELECT 1 FROM rule_patches p WHERE p.row_key=d.program_id)
  UNION ALL
  SELECT p.row_key,p.patch_index,json_set(d.document,p.rule_path,json(p.replacement))
  FROM patched d JOIN rule_patches p ON p.row_key=d.row_key AND p.patch_index=d.patch_index+1
)
UPDATE curriculum_programs AS target SET definition_json=(
  SELECT document FROM patched WHERE row_key=target.program_id ORDER BY patch_index DESC LIMIT 1
) WHERE EXISTS (SELECT 1 FROM rule_patches p WHERE p.row_key=target.program_id);

WITH RECURSIVE
rule_patches AS (
  SELECT d.id AS row_key, j.fullkey AS rule_path,
    row_number() OVER (PARTITION BY d.id ORDER BY j.fullkey) AS patch_index,
    CASE WHEN json_extract(j.value,'$.code')='COS3110' THEN
      json_set(
        CASE WHEN json_extract(j.value,'$.offeredTerms')='["S"]'
          THEN json_remove(j.value,'$.offeredTerms') ELSE j.value END,
        '$.prerequisite', json(CASE
          WHEN json_type(j.value,'$.prerequisite') IS NULL THEN '{"earnedCredits":100}'
          WHEN json_extract(j.value,'$.prerequisite.earnedCredits') >= 100
            OR EXISTS (SELECT 1 FROM json_each(j.value,'$.prerequisite.all') p
                       WHERE json_extract(p.value,'$.earnedCredits') >= 100)
            THEN json_extract(j.value,'$.prerequisite')
          ELSE json_object('all',json_array(json_extract(j.value,'$.prerequisite'),json('{"earnedCredits":100}')))
        END),
        '$.source',json('{"url":"https://www.ru.ac.th/th/images/Mr30/1772764837.pdf","pages":[37],"note":"1/2569 regular-term offering; at least 100 accumulated credits. Guide pp10/54 recommends summer after year 3 and requires the zero-credit internship; it does not prohibit regular-term registration."}'))
      ELSE json_remove(j.value,'$.offeredTerms') END AS replacement
  FROM curriculum_minors d, json_tree(d.definition_json) j
  WHERE j.type='object'
    AND json_extract(j.value,'$.code') IN ('COS3110','MTT3901')
    AND json_extract(j.value,'$.source.url') IN ('https://www.ru.ac.th/th/Center_study_plan/21/08_69.pdf','https://www.ru.ac.th/th/images/Mr30/1772764837.pdf')
    AND (json_extract(j.value,'$.code')='COS3110' OR json_extract(j.value,'$.offeredTerms')='["S"]')
), patched(row_key, patch_index, document) AS (
  SELECT d.id,0,d.definition_json FROM curriculum_minors d
  WHERE EXISTS (SELECT 1 FROM rule_patches p WHERE p.row_key=d.id)
  UNION ALL
  SELECT p.row_key,p.patch_index,json_set(d.document,p.rule_path,json(p.replacement))
  FROM patched d JOIN rule_patches p ON p.row_key=d.row_key AND p.patch_index=d.patch_index+1
)
UPDATE curriculum_minors AS target SET definition_json=(
  SELECT document FROM patched WHERE row_key=target.id ORDER BY patch_index DESC LIMIT 1
) WHERE EXISTS (SELECT 1 FROM rule_patches p WHERE p.row_key=target.id);

WITH RECURSIVE
rule_patches AS (
  SELECT d.id AS row_key, j.fullkey AS rule_path,
    row_number() OVER (PARTITION BY d.id ORDER BY j.fullkey) AS patch_index,
    CASE WHEN json_extract(j.value,'$.code')='COS3110' THEN
      json_set(
        CASE WHEN json_extract(j.value,'$.offeredTerms')='["S"]'
          THEN json_remove(j.value,'$.offeredTerms') ELSE j.value END,
        '$.prerequisite', json(CASE
          WHEN json_type(j.value,'$.prerequisite') IS NULL THEN '{"earnedCredits":100}'
          WHEN json_extract(j.value,'$.prerequisite.earnedCredits') >= 100
            OR EXISTS (SELECT 1 FROM json_each(j.value,'$.prerequisite.all') p
                       WHERE json_extract(p.value,'$.earnedCredits') >= 100)
            THEN json_extract(j.value,'$.prerequisite')
          ELSE json_object('all',json_array(json_extract(j.value,'$.prerequisite'),json('{"earnedCredits":100}')))
        END),
        '$.source',json('{"url":"https://www.ru.ac.th/th/images/Mr30/1772764837.pdf","pages":[37],"note":"1/2569 regular-term offering; at least 100 accumulated credits. Guide pp10/54 recommends summer after year 3 and requires the zero-credit internship; it does not prohibit regular-term registration."}'))
      ELSE json_remove(j.value,'$.offeredTerms') END AS replacement
  FROM curriculum_global_rules d, json_tree(d.definition_json) j
  WHERE j.type='object'
    AND json_extract(j.value,'$.code') IN ('COS3110','MTT3901')
    AND json_extract(j.value,'$.source.url') IN ('https://www.ru.ac.th/th/Center_study_plan/21/08_69.pdf','https://www.ru.ac.th/th/images/Mr30/1772764837.pdf')
    AND (json_extract(j.value,'$.code')='COS3110' OR json_extract(j.value,'$.offeredTerms')='["S"]')
), patched(row_key, patch_index, document) AS (
  SELECT d.id,0,d.definition_json FROM curriculum_global_rules d
  WHERE EXISTS (SELECT 1 FROM rule_patches p WHERE p.row_key=d.id)
  UNION ALL
  SELECT p.row_key,p.patch_index,json_set(d.document,p.rule_path,json(p.replacement))
  FROM patched d JOIN rule_patches p ON p.row_key=d.row_key AND p.patch_index=d.patch_index+1
)
UPDATE curriculum_global_rules AS target SET definition_json=(
  SELECT document FROM patched WHERE row_key=target.id ORDER BY patch_index DESC LIMIT 1
) WHERE EXISTS (SELECT 1 FROM rule_patches p WHERE p.row_key=target.id);

INSERT INTO curriculum_global_rules (id,definition_json)
SELECT 'registrar-169-cos3110-100', '{"code":"COS3110","prerequisite":{"earnedCredits":100},"source":{"url":"https://www.ru.ac.th/th/images/Mr30/1772764837.pdf","pages":[37],"note":"1/2569 regular-term offering; at least 100 accumulated credits. Guide pp10/54 recommends summer after year 3 and requires the zero-credit internship; it does not prohibit regular-term registration."}}'
WHERE NOT EXISTS (SELECT 1 FROM curriculum_global_rules WHERE json_extract(definition_json,'$.code')='COS3110' AND json_extract(definition_json,'$.source.url')='https://www.ru.ac.th/th/images/Mr30/1772764837.pdf');
