"""Offline authoring/import regression tests with synthetic, non-course material.

Also proves a student's own imported transcript is never read or used (owner 2026-12-02,
decision 8). Run: python3 -I scripts/test_lecture_quiz_bank.py (server/test/privateTranscripts.test.ts runs it too)."""

import copy
import hashlib
import importlib.util
import json
import sqlite3
import tempfile
import unittest
from pathlib import Path

SOURCE = Path(__file__).with_name("lecture-quiz-bank.py")
MARKER = "PRIVATE-TRANSCRIPT-MARKER"
SPEC = importlib.util.spec_from_file_location("lecture_quiz_bank", SOURCE)
quiz = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(quiz)
MOCK_SPEC = importlib.util.spec_from_file_location("mock_exam_bank", SOURCE.with_name("mock-exam-bank.py"))
mock_bank = importlib.util.module_from_spec(MOCK_SPEC)
MOCK_SPEC.loader.exec_module(mock_bank)


class QuizBankTest(unittest.TestCase):
    def test_authoring_rejects_positional_options_before_any_shuffle(self):
        for text in ["ถูกทุกข้อข้างต้น", "ถูกต้องทุกข้อ", "ทั้งหมดที่กล่าวมาข้างต้น", "ไม่มีข้อใดข้างต้นถูกต้อง", "ทั้ง ก และ ข", "ข้อ 1 และ 2", "Both 1 and 2"]:
            for n in [4, 5]:
                options = [f"ตัวอย่างคำตอบ {i}" for i in range(n - 1)] + [text]
                with self.subTest(text=text, choices=n), self.assertRaises(ValueError):
                    mock_bank.options_ok(options, n)

    def test_authoring_keeps_ordinary_numbers_and_legal_references(self):
        quiz.options_ok(["1.5", "2.5", "3.5", "4.5"])
        quiz.options_ok(["ข้อ 1 ของระเบียบ", "ข้อ 2 ของระเบียบ", "ข้อ 3 ของระเบียบ", "ข้อ 4 ของระเบียบ"])
        quiz.options_ok(["All of the above-average students", "Some students", "Most students", "One student"])

    def test_authoring_rejects_positional_stems_and_explanations(self):
        for field in ["stem", "explanation"]:
            bank = copy.deepcopy(self.banks[0])
            bank["questions"][0][field] = "ตัวอย่างนี้อ้างอิง ข้อ 1 และ 2 ของตัวเลือก"
            with self.subTest(field=field), self.assertRaisesRegex(ValueError, "positional"):
                quiz.validate(bank, self.sources[0])

    def test_pool_build_rejects_more_than_35_percent_in_one_position(self):
        questions = [{"correct_index": i % 4} for i in range(20)]
        quiz.assert_answer_balance(questions, "sample-course")
        for q in questions[:8]:
            q["correct_index"] = 0
        with self.assertRaisesRegex(ValueError, "35%"):
            quiz.assert_answer_balance(questions, "sample-course")

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.folder = Path(self.temp.name)
        self.db = self.folder / "test.sqlite"
        schema = (
            SOURCE.parent.parent / "server/migrations/054_lecture_quizzes.sql"
        ).read_text()
        self.cues = [
            {
                "text": "เมื่อย้ายวัตถุจากกล่องหนึ่งไปอีกกล่อง จำนวนรวมจะเท่าเดิม",
                "startMs": 1000,
                "endMs": 9000,
            }
        ]
        with sqlite3.connect(self.db) as conn:
            conn.executescript("""CREATE TABLE users(id TEXT PRIMARY KEY);
                CREATE TABLE courses(code TEXT PRIMARY KEY);
                CREATE TABLE shared_lecture_transcripts(id INTEGER PRIMARY KEY, course_code TEXT,
                  session_no INTEGER, source_url TEXT, cues TEXT);
                CREATE TABLE lecture_transcripts(id INTEGER PRIMARY KEY, user_id TEXT, course_code TEXT,
                  session_no INTEGER, source_url TEXT, cues TEXT);""")
            conn.executescript(schema)
            conn.executescript((SOURCE.parent.parent / "server/migrations/058_lecture_quiz_exhibits.sql").read_text())
            conn.execute("INSERT INTO users VALUES ('student')")
            conn.execute("INSERT INTO courses VALUES ('TEST')")
            conn.execute(
                "INSERT INTO shared_lecture_transcripts VALUES (3,'TEST',1,'fixture:shared',?)",
                (json.dumps(self.cues),),
            )
            # A student's own imported transcript, which must never be read.
            private = [{"text": MARKER + " ข้อความส่วนตัวของนักศึกษา", "startMs": 1000, "endMs": 9000}]
            conn.execute(
                "INSERT INTO lecture_transcripts VALUES (8,'student','TEST',2,'fixture:private',?)",
                (json.dumps(private),),
            )
        self.sources = quiz.read_sources(database=self.db)
        self.banks = []
        for source in self.sources:
            bank = self.make_bank(source)
            self.banks.append(bank)
            self.save(source, bank)

    def make_bank(self, source):
        questions = []
        for slot in range(1, 26):
            # Unique synthetic texts keep these fixtures independent of real course material.
            uid = hashlib.sha256(f"{quiz.name(source)}-{slot}".encode()).hexdigest()
            questions.append(
                quiz.make_question(
                    {
                        "stem": f"ตรวจรายการตัวอย่าง {uid} แล้วจำนวนวัตถุเป็นอย่างไร",
                        "concept": "การนับ",
                        "correct": "เท่ากับจำนวนเดิม",
                        "distractors": ["เหลือหนึ่งชิ้น", "เพิ่มหนึ่งชิ้น", "ลดลงหนึ่งชิ้น"],
                        "explanation": "การย้ายภาชนะไม่ได้เพิ่มหรือลดจำนวนวัตถุ",
                        "cue": 0,
                        "quote": "จำนวนรวมจะเท่าเดิม",
                    },
                    source,
                    slot,
                )
            )
        bank = {k: v for k, v in source.items() if k != "cues"}
        bank.update(
            model=quiz.MODEL,
            prompt_version=quiz.VERSION,
            calls=[{"model": quiz.MODEL, "response_id": "fixture"}],
            questions=questions,
        )
        return bank

    def save(self, source, bank):
        quiz.write_json(self.folder / (quiz.name(source) + ".json"), bank)

    def install(self, dry=False):
        return quiz.import_banks(self.db, self.folder, self.sources, dry)

    def test_exact_complete_quote_beats_nearby_partial_match(self):
        common = "กรณีที่กำลังพิจารณานี้มีผลต่อจำนวนเงิน"
        cues = [
            {"text": common + " โดยไม่มีข้อยกเว้น", "startMs": 0},
            {"text": common + " เมื่อมีเงื่อนไขเพิ่มเติม", "startMs": 12},
        ]
        self.assertEqual(
            quiz.source_quote(cues, 0, cues[1]["text"]), (12, cues[1]["text"])
        )
        with self.assertRaisesRegex(ValueError, "quote not in"):
            quiz.source_quote(cues, 0, common + " ข้อความที่แต่งขึ้น")

    def test_requires_model_evidence_valid_key_and_current_prompt(self):
        source, bank = self.sources[0], self.banks[0]
        for field, value in (
            ("calls", [{"model": "wrong", "response_id": "fixture"}]),
            ("prompt_version", "old"),
        ):
            with self.subTest(field=field), self.assertRaises(ValueError):
                quiz.validate({**bank, field: value}, source)
        for field, value in (
            ("correct_index", 4),
            ("evidence_quote", "ข้อความที่แต่งขึ้น"),
            ("options", ["A", "B", "A", "C"]),
        ):
            change = copy.deepcopy(bank)
            change["questions"][0][field] = value
            with self.subTest(field=field), self.assertRaises(ValueError):
                quiz.validate(change, source)
        with self.assertRaisesRegex(ValueError, "never used"):
            quiz.validate({**bank, "user_id": "student"}, source)

    def test_dry_run_and_repeated_import_preserve_results(self):
        self.assertEqual(self.install(True), (1, 0))
        with sqlite3.connect(self.db) as conn:
            self.assertEqual(
                conn.execute("SELECT count(*) FROM lecture_quiz_banks").fetchone()[0], 0
            )
        self.assertEqual(self.install(), (1, 0))
        with sqlite3.connect(self.db) as conn:
            qid = conn.execute("SELECT min(id) FROM lecture_quiz_questions").fetchone()[
                0
            ]
            conn.execute(
                "INSERT INTO lecture_quiz_attempts(id,user_id,course_code,session_no,slot,initial,score) VALUES(1,'student','TEST',1,1,1,1)"
            )
            conn.execute(
                "INSERT INTO lecture_quiz_items VALUES (1,?,0,'[0,1,2,3]',0)", (qid,)
            )
        self.assertEqual(self.install(), (0, 1))
        self.banks[0]["questions"][0]["explanation"] += " จากเงื่อนไขที่กำหนดไว้"
        self.save(self.sources[0], self.banks[0])
        with self.assertRaisesRegex(ValueError, "student attempts"):
            self.install()
        with sqlite3.connect(self.db) as conn:
            self.assertEqual(
                conn.execute("SELECT question_id FROM lecture_quiz_items").fetchone(),
                (qid,),
            )

    def test_reviewed_revision_preserves_ids_and_rejects_stale_baseline(self):
        self.install()
        original = self.folder / "prior"
        original.mkdir()
        for src, bank in zip(self.sources, self.banks):
            quiz.write_json(original / (quiz.name(src) + ".json"), bank)
        q = self.banks[0]["questions"][0]
        q["stimulus"] = {"kind": "table", "title": "Counts", "text": "", "columns": ["Side", "Count"],
                         "rows": [["Left", "2"], ["Right", "3"]]}
        self.save(self.sources[0], self.banks[0])
        def revise(dry=False):
            return quiz.import_banks(self.db, self.folder, self.sources, dry, original)
        with sqlite3.connect(self.db) as db:
            old_ids = db.execute("SELECT id FROM lecture_quiz_questions ORDER BY id").fetchall()
            qid = old_ids[0][0]
            db.execute("INSERT INTO lecture_quiz_attempts(id,user_id,course_code,session_no,slot,initial) VALUES(1,'student','TEST',1,1,1)")
            db.execute("INSERT INTO lecture_quiz_items VALUES(1,?,0,'[0,1,2,3]',NULL)", (qid,))
        self.assertEqual(revise(True), (1, 0))
        self.assertEqual(revise(), (1, 0))
        self.assertEqual(revise(), (0, 1))
        with sqlite3.connect(self.db) as db:
            self.assertEqual(db.execute("SELECT id FROM lecture_quiz_questions ORDER BY id").fetchall(), old_ids)
            self.assertEqual(db.execute("SELECT stimulus FROM lecture_quiz_item_snapshots WHERE question_id=?", (qid,)).fetchone(), (None,))
            db.execute("UPDATE lecture_quiz_questions SET explanation='Another published edit' WHERE id=?", (qid,))
        with self.assertRaisesRegex(ValueError, "reviewed baseline"):
            revise()

    def test_concurrent_source_change_rolls_back_batch(self):
        with sqlite3.connect(self.db) as conn:
            conn.execute("UPDATE shared_lecture_transcripts SET cues='[]' WHERE id=3")
        with self.assertRaisesRegex(ValueError, "Transcript changed"):
            self.install()
        with sqlite3.connect(self.db) as conn:
            self.assertEqual(
                conn.execute("SELECT count(*) FROM lecture_quiz_banks").fetchone()[0], 0
            )

    def test_detects_number_substitution_across_lectures(self):
        source = {**self.sources[0], "source_url": "fixture:second", "session_no": 3}
        partner = self.make_bank(source)
        stem = "หากร้านหนึ่งได้รับเงิน 2400 บาท จากนั้นยังเหลือลูกหนี้อย่างไร"
        self.banks[0]["questions"][0]["stem"] = stem
        partner["questions"][0]["stem"] = stem.replace("2400", "5800")
        self.save(self.sources[0], self.banks[0])
        self.save(source, partner)
        with self.assertRaisesRegex(ValueError, "Repeated question"):
            quiz.checked_banks(self.folder, [self.sources[0], source])

    # --- A student's own imported transcript is never read, generated from or installed. ---

    def test_only_shared_transcripts_are_sources(self):
        self.assertEqual([s["source_url"] for s in self.sources], ["fixture:shared"])
        self.assertNotIn(MARKER, json.dumps(self.sources, ensure_ascii=False))
        for source in self.sources:
            self.assertFalse(set(source) & set(quiz.PRIVATE_KEYS))

    def test_the_connection_cannot_read_a_student_transcript(self):
        for mode in ("ro", "rw"):
            db = quiz.connect(self.db, mode)
            try:
                for sql in (
                    "SELECT cues FROM lecture_transcripts",
                    "SELECT * FROM lecture_transcripts",
                    "SELECT count(*) FROM lecture_transcripts",
                    "SELECT user_id FROM lecture_transcripts WHERE id=8",
                    "SELECT (SELECT cues FROM lecture_transcripts LIMIT 1)",
                    "UPDATE lecture_transcripts SET cues='[]'",
                    "DELETE FROM lecture_transcripts",
                    "ATTACH DATABASE ':memory:' AS other",
                ):
                    with self.subTest(mode=mode, sql=sql), self.assertRaises(sqlite3.DatabaseError):
                        db.execute(sql).fetchall()
                with self.assertRaises(sqlite3.DatabaseError):
                    db.execute("CREATE TEMP VIEW peek AS SELECT cues FROM lecture_transcripts")
                    db.execute("SELECT * FROM peek").fetchall()
            finally:
                db.close()
        # open_readonly is built on the same connection.
        db = quiz.open_readonly(self.db)
        try:
            with self.assertRaises(sqlite3.DatabaseError):
                db.execute("SELECT cues FROM lecture_transcripts").fetchall()
        finally:
            db.close()

    def test_an_import_still_works_with_foreign_keys(self):
        self.assertEqual(self.install(), (1, 0))
        with sqlite3.connect(self.db) as conn:
            self.assertEqual(conn.execute("PRAGMA foreign_key_check").fetchall(), [])
            self.assertEqual(
                conn.execute("SELECT count(*) FROM lecture_quiz_banks WHERE private_transcript_id IS NOT NULL").fetchone()[0], 0
            )

    def test_a_bank_or_source_from_a_student_transcript_is_refused(self):
        source = {**self.sources[0], "private_transcript_id": 8, "user_id": "student"}
        bank = {**self.banks[0], "private_transcript_id": 8, "user_id": "student"}
        for b, s in ((bank, self.sources[0]), (self.banks[0], source)):
            with self.assertRaisesRegex(ValueError, "never used"):
                quiz.validate(b, s)
        with self.assertRaisesRegex(ValueError, "never used"):
            quiz.import_banks(self.db, self.folder, [source], False)
        with sqlite3.connect(self.db) as conn:
            self.assertEqual(conn.execute("SELECT count(*) FROM lecture_quiz_banks").fetchone()[0], 0)

    def test_no_model_call_for_a_student_transcript(self):
        source = {**self.sources[0], "private_transcript_id": 8, "user_id": "student"}
        original = quiz.call_model

        def never(*_args, **_kwargs):
            raise AssertionError("a student's transcript reached the model")

        quiz.call_model = never
        try:
            for action in ("generate", "polish"):
                with self.subTest(action=action), self.assertRaisesRegex(ValueError, "never used"):
                    quiz.process_source(action, source, self.folder / "out", {})
        finally:
            quiz.call_model = original
        self.assertFalse((self.folder / "out").exists())


if __name__ == "__main__":
    unittest.main()
