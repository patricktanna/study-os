-- Official 2564 RU Business Administration, Humanities, and Education handbook courses
-- missing from `courses` (used by transfer / pre-2565 students recording past passes
-- and credit transfers). Kept catalogue_only = 1 so they never appear in 2565+ term offerings.
-- Sources:
--   - BA 2564 handbook: https://www.ru.ac.th/th/Center_study_plan/16/04_64.pdf (pp. 19, 96, 114–115, 130, etc.)
--   - Humanities 2564 handbook: https://www.ru.ac.th/th/Center_study_plan/16/05_64.pdf (pp. 17–18)
--   - Education 2564 handbook: https://www.ru.ac.th/th/Center_study_plan/16/06_64.pdf (p. 53, 83)

INSERT OR IGNORE INTO courses (code, name_th, name_en, credits, category, notes, catalogue_only) VALUES
('ACC2130', 'การบัญชีเพื่อการตัดสินใจ', 'Accounting for Decision Making', 3, 'FREE', 'Official RU BA 2564 handbook p. 19 / 04_64.pdf.', 1),
('ACC3345', 'การบัญชีสหกรณ์', 'Accounting for Co-Operatives', 3, 'MAJOR_ELEC', 'Official RU BA 2564 handbook p. 114 / 04_64.pdf.', 1),
('ACC3346', 'การบัญชีธนาคาร', 'Bank Accounting', 3, 'MAJOR_ELEC', 'Official RU BA 2564 handbook p. 114 / 04_64.pdf.', 1),
('ACC3347', 'การบัญชีโรงพยาบาล', 'Hospital Accounting', 3, 'MAJOR_ELEC', 'Official RU BA 2564 handbook p. 114 / 04_64.pdf.', 1),
('ACC3353', 'การบัญชีรัฐบาล', 'Governmental Accounting', 3, 'MAJOR_ELEC', 'Official RU BA 2564 handbook pp. 114, 130 / 04_64.pdf.', 1),
('ACC4340', 'การสอบบัญชีสำหรับกิจการที่ทำบัญชีด้วยคอมพิวเตอร์', 'Computer Auditing', 3, 'MAJOR_ELEC', 'Official RU BA 2564 handbook pp. 114, 130 / 04_64.pdf.', 1),
('ACC4345', 'ทฤษฎีการบัญชี', 'Accounting Theory', 3, 'MAJOR_ELEC', 'Official RU BA 2564 handbook pp. 114, 130 / 04_64.pdf.', 1),
('FIN4314', 'ระบบและนโยบายธนาคารกลาง', 'Systems and Policies of Central Banks', 3, 'MAJOR_ELEC', 'Official RU BA 2564 handbook p. 96 / 04_64.pdf.', 1),
('FIN4315', 'การดำเนินงานธนาคารพาณิชย์', 'Bank Operation', 3, 'MAJOR_ELEC', 'Official RU BA 2564 handbook p. 96 / 04_64.pdf.', 1),
('FIN4317', 'การสัมมนาปัญหาธนาคารพาณิชย์', 'Seminar in Commercial Bank Problems', 3, 'MAJOR_ELEC', 'Official RU BA 2564 handbook p. 96 / 04_64.pdf.', 1),
('LOG4301', 'การจัดการการขนส่งทางน้ำ', 'Marine Transportation Management', 3, 'MAJOR_ELEC', 'Official RU BA 2564 handbook PDF p. 31 / 04_64.pdf.', 1),
('LOG4403', 'ระบบเศรษฐกิจพอเพียงกับการจัดการโลจิสติกส์และโซ่อุปทาน', 'Sufficiency Economy with Logistics and Supply Chain Management', 3, 'MAJOR_ELEC', 'Official RU BA 2564 handbook PDF p. 32 / 04_64.pdf.', 1),
('LOG4404', 'พิธีการทางศุลกากร', 'Customs Clearance', 3, 'MAJOR_ELEC', 'Official RU BA 2564 handbook PDF p. 32 / 04_64.pdf.', 1),
('MKT3312', 'การโฆษณาและการส่งเสริมการขาย', 'Advertising and Sales Promotion', 3, 'MAJOR_ELEC', 'Official RU BA 2564 handbook PDF p. 19 / 04_64.pdf.', 1),
('MKT3314', 'การจัดการการค้าปลีก', 'Retailing Management', 3, 'MAJOR_ELEC', 'Official RU BA 2564 handbook PDF p. 19 / 04_64.pdf.', 1),
('MKT3315', 'การจัดการการค้าส่ง', 'Wholesaling Management', 3, 'MAJOR_ELEC', 'Official RU BA 2564 handbook PDF p. 19 / 04_64.pdf.', 1),
('SBM3201', 'การสื่อสารในธุรกิจโรงแรม', 'Hotel Business Communication', 3, 'MAJOR_ELEC', 'Official RU BA 2564 handbook PDF p. 23 / 04_64.pdf.', 1),
('SBM4103', 'การวิจัยเพื่อธุรกิจบริการ', 'Research Methods in Service Business', 3, 'MAJOR_ELEC', 'Official RU BA 2564 handbook PDF p. 23 / 04_64.pdf.', 1),
('SBM4245', 'การจัดการอาคารชุดและเซอร์วิสอพาร์ทเมนท์', 'Condominium and Service Apartment Management', 3, 'MAJOR_ELEC', 'Official RU BA 2564 handbook PDF p. 23 / 04_64.pdf.', 1),
('SBM4247', 'การบริหารคลับและสปา', 'Club and Spa Management', 3, 'MAJOR_ELEC', 'Official RU BA 2564 handbook PDF p. 23 / 04_64.pdf.', 1),
('SBM4248', 'การจัดการแผนกช่างและรักษาความปลอดภัย', 'Maintenance and Security Management', 3, 'MAJOR_ELEC', 'Official RU BA 2564 handbook PDF p. 23 / 04_64.pdf.', 1),
('SBM4516', 'การจัดการการขนส่งทางอากาศ', 'Air Transportation Management', 3, 'MAJOR_ELEC', 'Official RU BA 2564 handbook PDF p. 23 / 04_64.pdf.', 1),
('LIS1003', 'การใช้ห้องสมุด', 'Using the Library', 1, 'GE', 'Official RU Education 2564 handbook PDF pp. 53, 83 / 06_64.pdf.', 1),
('FRE1001', 'ภาษาฝรั่งเศสเพื่อการสื่อสาร 1', 'French for Communication 1', 3, 'GE', 'Official RU Humanities 2564 handbook PDF p. 17 / 05_64.pdf.', 1),
('FRE1002', 'ภาษาฝรั่งเศสเพื่อการสื่อสาร 2', 'French for Communication 2', 3, 'GE', 'Official RU Humanities 2564 handbook PDF p. 17 / 05_64.pdf.', 1),
('FRE2001', 'ภาษาฝรั่งเศสเพื่อการสื่อสาร 3', 'French for Communication 3', 3, 'GE', 'Official RU Humanities 2564 handbook PDF p. 17 / 05_64.pdf.', 1),
('FRE2002', 'ภาษาฝรั่งเศสเพื่อการสื่อสาร 4', 'French for Communication 4', 3, 'GE', 'Official RU Humanities 2564 handbook PDF p. 17 / 05_64.pdf.', 1),
('GER1001', 'ภาษาเยอรมันเพื่อการสื่อสาร 1', 'German for Communication 1', 3, 'GE', 'Official RU Humanities 2564 handbook PDF p. 17 / 05_64.pdf.', 1),
('GER1002', 'ภาษาเยอรมันเพื่อการสื่อสาร 2', 'German for Communication 2', 3, 'GE', 'Official RU Humanities 2564 handbook PDF p. 17 / 05_64.pdf.', 1),
('GER2001', 'ภาษาเยอรมันเพื่อการสื่อสาร 3', 'German for Communication 3', 3, 'GE', 'Official RU Humanities 2564 handbook PDF p. 17 / 05_64.pdf.', 1),
('GER2002', 'ภาษาเยอรมันเพื่อการสื่อสาร 4', 'German for Communication 4', 3, 'GE', 'Official RU Humanities 2564 handbook PDF p. 17 / 05_64.pdf.', 1),
('JPN1001', 'ภาษาญี่ปุ่นชั้นต้น 1', 'Basic Japanese 1', 3, 'GE', 'Official RU Humanities 2564 handbook PDF p. 18 / 05_64.pdf.', 1),
('JPN1002', 'ภาษาญี่ปุ่นชั้นต้น 2', 'Basic Japanese 2', 3, 'GE', 'Official RU Humanities 2564 handbook PDF p. 18 / 05_64.pdf.', 1),
('JPN2001', 'ภาษาญี่ปุ่นชั้นต้น 3', 'Basic Japanese 3', 3, 'GE', 'Official RU Humanities 2564 handbook PDF p. 18 / 05_64.pdf.', 1),
('JPN2002', 'ภาษาญี่ปุ่นชั้นต้น 4', 'Basic Japanese 4', 3, 'GE', 'Official RU Humanities 2564 handbook PDF p. 18 / 05_64.pdf.', 1),
('RUS1001', 'ภาษารัสเซียเพื่อการสื่อสาร 1', 'Russian for Communication 1', 3, 'GE', 'Official RU Humanities 2564 handbook PDF p. 18 / 05_64.pdf.', 1),
('RUS1002', 'ภาษารัสเซียเพื่อการสื่อสาร 2', 'Russian for Communication 2', 3, 'GE', 'Official RU Humanities 2564 handbook PDF p. 18 / 05_64.pdf.', 1),
('RUS2001', 'ภาษารัสเซียเพื่อการสื่อสาร 3', 'Russian for Communication 3', 3, 'GE', 'Official RU Humanities 2564 handbook PDF p. 18 / 05_64.pdf.', 1),
('RUS2002', 'ภาษารัสเซียเพื่อการสื่อสาร 4', 'Russian for Communication 4', 3, 'GE', 'Official RU Humanities 2564 handbook PDF p. 18 / 05_64.pdf.', 1);
