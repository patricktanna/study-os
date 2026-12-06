-- Central Law entry cohorts 2567-2569: official admission handbooks have identical
-- 2565-revision requirements (all 19 pages differ only in footer year).
-- Evidence: docs/research/law-cohorts-2567-2569.json.
-- Preserve existing course pools, plans, rules, student work and other programmes.
UPDATE curriculum_programs
SET definition_json = json_set(definition_json,
  '$.cohort.entryFrom', 2567,
  '$.cohort.note', 'Verified against the official 2567, 2568 and 2569 central admission handbooks: identical 2565 LL.B. requirements. Transfer credit still requires the student’s actual accepted record.',
  '$.sources', json('[{"url":"https://www.ru.ac.th/th/Center_study_plan/21/04_69.pdf","pages":[2,3,4,5,6,7,8,9,10,11,19],"note":"Official2569 source SHA256 1a873464b81d3144e2ddf94bf34a904c0780fa8b69b460b487a193877624f8b4"},{"url":"https://ram.ru.ac.th/media/studyplans/pdfs/2026/studyplans/pdfs/2567/04.pdf","pages":[2,3,4,5,6,7,8,9,10,11,16,17,18,19],"note":"Official 2567 central admission handbook; 2565 LL.B. revision. All 19 pages match the imported 2569 handbook except footer years. SHA256 2e8845b84080a05b16461acc76e14b2c0b6b66ce16e4168f93b85434dce50427"},{"url":"https://ram.ru.ac.th/media/studyplans/pdfs/2026/studyplans/pdfs/2568/1742269015_04_68.pdf","pages":[2,3,4,5,6,7,8,9,10,11,16,17,18,19],"note":"Official 2568 central admission handbook; 2565 LL.B. revision. All 19 pages match the imported 2569 handbook except footer years. SHA256 557022fe69998a5c91102dc57176674ffb899cd45dad07f283bb946d893baa53"}]'))
WHERE program_id = 'law';
