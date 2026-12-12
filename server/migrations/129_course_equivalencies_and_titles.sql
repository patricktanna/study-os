-- Migration 129: Restore verified Thai titles for legacy course codes cleared by migration 087.
-- Sources:
--   - LAW2016 (Business Law, 3 cr): official 2/2569 MR30 & RU BBA handbooks (equivalent to LAW2116 กฎหมายธุรกิจ).
--   - LAW1004 (Introduction to Law, 3 cr): official 2/2569 MR30 & RU Law handbook (equivalent to LAW1104 ความรู้เบื้องต้นเกี่ยวกับกฎหมายทั่วไป).
-- Preserves catalogue_only = 1 on legacy courses so they do not enter new-cohort elective pools.

UPDATE courses SET name_th = 'กฎหมายธุรกิจ' WHERE code = 'LAW2016' AND COALESCE(name_th, '') = '';
UPDATE courses SET name_th = 'ความรู้เบื้องต้นเกี่ยวกับกฎหมายทั่วไป' WHERE code = 'LAW1004' AND COALESCE(name_th, '') = '';
