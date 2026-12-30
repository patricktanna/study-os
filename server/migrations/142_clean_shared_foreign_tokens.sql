-- Clean verified leaked foreign tokens in shared study content and the reported LAW2102 case prompt.

UPDATE shared_lecture_summaries
SET summary_md = replace(summary_md, 'อนุচ্ছেท', 'อนุเฉท')
WHERE summary_md LIKE '%อนุচ্ছেท%';

UPDATE shared_lecture_summaries
SET summary_md = replace(
  replace(
    replace(
      replace(summary_md, 'กรณีขาดทุน  затемมาที่หนี้สงสัยจะสูญ', 'กรณีขาดทุน จากนั้นมาที่หนี้สงสัยจะสูญ'),
      'บริบท вокругตัวนักคิด', 'บริบทรอบตัวนักคิด'
    ),
    'และเพราะเหตุใด therefore จึงต้องเทียบกับเหตุสุดวิสัย', 'และเพราะเหตุใดจึงต้องเทียบกับเหตุสุดวิสัย'
  ),
  'ใน chuyệnอิสระและลำดับการพูด', 'ในเรื่องอิสระและลำดับการพูด'
)
WHERE summary_md LIKE '%затем%'
   OR summary_md LIKE '%вокруг%'
   OR summary_md LIKE '%และเพราะเหตุใด therefore จึงต้องเทียบกับเหตุสุดวิสัย%'
   OR summary_md LIKE '%chuyệnอิสระ%';

UPDATE official_study_notes
SET sections_json = replace(
  replace(sections_json, 'เมื่อขนาดตัวอย่าง lớn', 'เมื่อขนาดตัวอย่างใหญ่'),
  '(n lớn,', '(n ใหญ่,'
)
WHERE course_code = 'STA2016'
  AND sections_json LIKE '%lớn%';

UPDATE lecture_quiz_questions
SET stem = replace(stem, 'อนุচ্ছেท', 'อนุเฉท'),
    options = replace(options, 'อนุচ্ছেท', 'อนุเฉท'),
    explanation = replace(explanation, 'อนุচ্ছেท', 'อนุเฉท'),
    concept = replace(concept, 'อนุচ্ছেท', 'อนุเฉท'),
    evidence_quote = replace(evidence_quote, 'อนุচ্ছেท', 'อนุเฉท'),
    stimulus = CASE WHEN stimulus IS NOT NULL THEN replace(stimulus, 'อนุচ্ছেท', 'อนุเฉท') ELSE NULL END
WHERE stem LIKE '%อนุচ্ছেท%'
   OR options LIKE '%อนุচ্ছেท%'
   OR explanation LIKE '%อนุচ্ছেท%'
   OR concept LIKE '%อนุচ্ছেท%'
   OR evidence_quote LIKE '%อนุচ্ছেท%'
   OR (stimulus IS NOT NULL AND stimulus LIKE '%อนุচ্ছেท%');

UPDATE course_mock_papers
SET questions = replace(questions, 'อนุচ্ছেท', 'อนุเฉท')
WHERE questions LIKE '%อนุচ্ছেท%';

UPDATE questions
SET question = replace(question, ' mengenaiกองทรัพย์สิน', ' เกี่ยวกับกองทรัพย์สิน'),
    model_answer = replace(
      replace(
        replace(
          replace(
            replace(model_answer, 'ฝ่ายપassive', 'ฝ่ายนิ่งเฉย (passive)'),
            'สัญญาปลดหนี้ occurringภายหลัง', 'สัญญาปลดหนี้ที่เกิดขึ้นภายหลัง'
          ),
          'แล้ว therefore ปรับบท', 'แล้วจึงปรับบท'
        ),
        char(10) || '(หมายเหตุ: ผู้เขียนเฉลยควรตรวจถ้อยคำในช่อง scenario อีกครั้งก่อนแจกนักศึกษา เพื่อให้แน่ใจว่าไม่มีคำว่า mengenai หรือ occurring หลงเหลืออยู่ในข้อความภาษาไทยจริง)', ''
      ),
      ' (หมายเหตุ: ผู้เขียนเฉลยควรตรวจถ้อยคำในช่อง scenario อีกครั้งก่อนแจกนักศึกษา เพื่อให้แน่ใจว่าไม่มีคำว่า mengenai หรือ occurring หลงเหลืออยู่ในข้อความภาษาไทยจริง)', ''
    ),
    source_ref = replace(
      replace(
        replace(
          replace(
            replace(source_ref, 'ฝ่ายપassive', 'ฝ่ายนิ่งเฉย (passive)'),
            'สัญญาปลดหนี้ occurringภายหลัง', 'สัญญาปลดหนี้ที่เกิดขึ้นภายหลัง'
          ),
          'แล้ว therefore ปรับบท', 'แล้วจึงปรับบท'
        ),
        '\n(หมายเหตุ: ผู้เขียนเฉลยควรตรวจถ้อยคำในช่อง scenario อีกครั้งก่อนแจกนักศึกษา เพื่อให้แน่ใจว่าไม่มีคำว่า mengenai หรือ occurring หลงเหลืออยู่ในข้อความภาษาไทยจริง)', ''
      ),
      ' (หมายเหตุ: ผู้เขียนเฉลยควรตรวจถ้อยคำในช่อง scenario อีกครั้งก่อนแจกนักศึกษา เพื่อให้แน่ใจว่าไม่มีคำว่า mengenai หรือ occurring หลงเหลืออยู่ในข้อความภาษาไทยจริง)', ''
    )
WHERE question LIKE '%mengenaiกองทรัพย์สิน%'
   OR model_answer LIKE '%ฝ่ายપassive%'
   OR model_answer LIKE '%occurringภายหลัง%'
   OR source_ref LIKE '%mengenai%';
