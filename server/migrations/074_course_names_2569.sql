-- Checked Thai course display names. See docs/research/course-name-audit-2026-12-05.json.
-- Name-only updates: course credits, English names, requirements and student records are unchanged.
-- HOT2202/HIT3301 use the user-selected Humanities2569 titles; official Business aliases remain documented.
-- CDM3405/CDM4211 use the user-selected regional2569 titles; official central aliases remain documented.
UPDATE courses SET name_th = 'ทักษะการใช้ภาษาไทย' WHERE code = 'RAM1101';
UPDATE courses SET name_th = 'ทักษะการเข้าใจดิจิทัล' WHERE code = 'RAM1131';
UPDATE courses SET name_th = 'ทักษะทางสารสนเทศ' WHERE code = 'RAM1132';
UPDATE courses SET name_th = 'การพัฒนาคุณภาพชีวิตและสังคม' WHERE code = 'RAM1142';
UPDATE courses SET name_th = 'ศิลป์สร้างสรรค์' WHERE code = 'RAM1202';
UPDATE courses SET name_th = 'ศาสตร์การคิดเปลี่ยนโลก' WHERE code = 'RAM1203';
UPDATE courses SET name_th = 'คณิตศาสตร์และสถิติเพื่อการดำเนินชีวิตในโลกสมัยใหม่' WHERE code = 'RAM1204';
UPDATE courses SET name_th = 'ภูมิปัญญาท้องถิ่นกับการพัฒนานวัตกรรมเพื่อสังคมและเศรษฐกิจ' WHERE code = 'RAM1213';
UPDATE courses SET name_th = 'วิถีวิทย์สู่โมเดลเศรษฐกิจ BCG' WHERE code = 'RAM1214';
UPDATE courses SET name_th = 'ศิลปะและวัฒนธรรมในท้องถิ่นไทย' WHERE code = 'RAM1311';
UPDATE courses SET name_th = 'วัฒนธรรมร่วมสมัยกับการเปลี่ยนฉับพลันทางดิจิทัล' WHERE code = 'RAM1312';
UPDATE courses SET name_th = 'หลักการจัดการธุรกิจ' WHERE code = 'MGT2101';
UPDATE courses SET name_th = 'ทักษะทางภาษาเพื่อการสื่อสารทางธุรกิจระดับโลก' WHERE code = 'DBC2101';
UPDATE courses SET name_th = 'สื่อใหม่เพื่อการสื่อสารธุรกิจยุคดิจิทัล' WHERE code = 'DBC3112';
UPDATE courses SET name_th = 'หลักการมัคคุเทศก์' WHERE code = 'HOT2202';
UPDATE courses SET name_th = 'ศิลปสถาปัตยกรรมไทยเพื่อการท่องเที่ยว' WHERE code = 'HIT3301';
UPDATE courses SET name_th = 'การว่าความและการจัดทำเอกสารทางกฎหมาย' WHERE code = 'LAW4102';
UPDATE courses SET name_th = 'ยิมนาสติก' WHERE code = 'GAS2621';
UPDATE courses SET name_th = 'หลักกลยุทธ์การสื่อสารดิจิทัลเพื่อการรณรงค์' WHERE code = 'CDM3405';
UPDATE courses SET name_th = 'สื่ออาเซียนและระบบการสื่อสารโลก' WHERE code = 'CDM4211';
