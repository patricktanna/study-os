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
        bank = {k: v for k, v in source.items() if k not in ("cues", "summary_md")}
        bank.update(
            model=quiz.MODEL,
            prompt_version=quiz.VERSION,
            calls=[{"model": quiz.MODEL, "response_id": "fixture"}],
            questions=questions,
            focus_points=[],
            focus_skipped=[],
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

    # --- Every point the lecturer flags gets a question (owner 2026-12-08). ---

    SUMMARY = """**ใจความ:** ตัวอย่าง

**ประเด็นหลัก**
- หัวข้อทั่วไป [00:05]

**⭐ อาจารย์เน้น**
- นิยามการอนุรักษ์จำนวน "ยังไงก็ต้องออก" [00:01] [1:00:00]
- ข้อสอบปรนัย 100 ข้อ 4 ตัวเลือก [02:00]

**ลองตอบเองก่อนดูวิดีโอ**
1. คำถาม [00:30]
"""

    def flagged_source(self):
        cues = [
            {"text": f"ช่วงที่ {i} อธิบายหลักการตัวอย่างข้อที่ {i} อย่างละเอียด", "startMs": i * 20_000, "endMs": i * 20_000 + 20_000}
            for i in range(20)
        ]
        cues[0]["text"] = self.cues[0]["text"]  # the quote make_bank cites
        cues[15]["text"] = "เรื่องการแบ่งกลุ่มตัวอย่างนี้ออกสอบแน่นอน ต้องเข้าใจเหตุผล"
        return {**quiz.source_row("TEST", 7, "fixture:flagged", cues, self.SUMMARY), "shared_transcript_id": 3}

    def test_checklist_comes_from_the_summary_and_strong_transcript_cues(self):
        points = quiz.focus_points(self.flagged_source())
        self.assertEqual([(p["id"], p["source"], p["ms"]) for p in points],
                         [(1, "summary", [1000, 3_600_000]), (2, "summary", [120_000]), (3, "transcript", [300_000])])
        self.assertNotIn("[", points[0]["text"])  # times are kept apart from the text
        # Main points, review questions and a cue near a summary point add nothing.
        near = self.flagged_source()
        near["cues"][6]["text"] = "ข้อนี้มาแน่ จำให้ดี"  # 120 s: the same moment as point 2
        self.assertEqual(len(quiz.focus_points(near)), 3)
        self.assertEqual(quiz.focus_points({**near, "summary_md": None})[0]["source"], "transcript")

    def test_summary_is_read_from_the_database(self):
        with sqlite3.connect(self.db) as conn:
            conn.execute("CREATE TABLE shared_lecture_summaries(transcript_id INTEGER PRIMARY KEY, summary_md TEXT)")
            conn.execute("INSERT INTO shared_lecture_summaries VALUES (3, ?)", (self.SUMMARY,))
        (source,) = quiz.read_sources(database=self.db)
        self.assertEqual(source["summary_md"], self.SUMMARY)
        self.assertEqual(len(quiz.focus_points(source)), 2)

    def flagged_bank(self, source):
        bank = self.make_bank(source)
        bank["focus_points"] = quiz.focus_points(source)
        return bank

    def test_a_missing_flagged_point_fails_validation(self):
        source = self.flagged_source()
        bank = self.flagged_bank(source)
        with self.assertRaisesRegex(ValueError, r"without a question: \[1, 2, 3\]"):
            quiz.validate(bank, source)
        bank["questions"][0]["focus"] = [1]  # cites 0:01, flagged at 0:01
        bank["questions"][1]["focus"] = [3]  # cites 0:01, flagged at 5:00: too far to count
        bank["focus_skipped"] = [{"id": 2, "reason": "รูปแบบข้อสอบเท่านั้น"}]
        with self.assertRaisesRegex(ValueError, r"without a question: \[3\]"):
            quiz.validate(bank, source)
        self.assertEqual([s["status"] for s in quiz.focus_status(bank)], ["covered", "skipped", "missing"])
        bank["focus_skipped"].append({"id": 3, "reason": "ok"})  # a skip needs a reason
        with self.assertRaisesRegex(ValueError, "invalid skipped"):
            quiz.validate(bank, source)
        bank["focus_skipped"][-1]["reason"] = "คำแนะนำการสอบเท่านั้น"
        quiz.validate(bank, source)
        bank["questions"][2]["focus"] = [9]
        with self.assertRaisesRegex(ValueError, "unknown flagged point"):
            quiz.validate(bank, source)

    def test_a_point_is_covered_by_its_explanation_minutes_later(self):
        source = self.flagged_source()
        point = {"id": 1, "ms": [300_000]}
        for ms, covered in ((300_000 - 120_000, True), (300_000 - 140_000, False), (600_000, True), (620_000, False)):
            with self.subTest(ms=ms):
                self.assertEqual(quiz.covering(point, [{"slot": 1, "focus": [1], "evidence_ms": ms}]), [1] if covered else [])

    def test_published_v1_banks_stay_valid_and_v2_needs_a_checklist(self):
        bank = {**self.banks[0], "prompt_version": "lecture-quiz-v1"}
        bank.pop("focus_points"), bank.pop("focus_skipped")
        quiz.validate(bank, self.sources[0])
        with self.assertRaisesRegex(ValueError, "no checklist"):
            quiz.validate({**bank, "prompt_version": quiz.VERSION}, self.sources[0])

    def test_generation_rebuilds_a_slot_for_an_uncovered_point(self):
        source = self.flagged_source()
        calls = []

        def fake(user, count, system=None, extra=None):
            calls.append(user)
            if extra is not None:
                extra["skipped_focus"] = [{"id": "2", "reason": "รูปแบบข้อสอบเท่านั้น"}, {"id": 1, "reason": "x"}]
            n = len(calls)
            items = []
            for i in range(count):
                cue, focus = 0, []
                if n == 1 and i == 0:
                    focus = ["1"]  # covers point 1 (a number written as text); point 3 left open
                if n == 2:
                    cue, focus = 15, [3]
                items.append({
                    "stem": f"ในรอบที่ {n} ข้อ {i} {hashlib.sha256(f'{n}-{i}'.encode()).hexdigest()} ผลเป็นอย่างไร",
                    "concept": "การนับ", "correct": "เท่ากับจำนวนเดิม",
                    "distractors": ["เหลือหนึ่งชิ้น", "เพิ่มหนึ่งชิ้น", "ลดลงหนึ่งชิ้น"],
                    "explanation": "การย้ายภาชนะไม่ได้เพิ่มหรือลดจำนวนวัตถุ", "cue": cue,
                    "quote": source["cues"][cue]["text"][:20], "focus": focus,
                })
            return items, {"model": quiz.MODEL, "response_id": f"fixture-{n}", "usage": {}}

        original = quiz.call_model
        quiz.call_model = fake
        try:
            result = quiz.process_source("generate", source, self.folder / "gen", {})
        finally:
            quiz.call_model = original
        self.assertEqual(len(calls), 2)
        self.assertIn("#3 (ช่วงเสียง [15])", calls[0])  # the checklist is in the request
        self.assertIn("อาจารย์เน้น #3", calls[1])  # the rebuilt slot is aimed at point 3
        self.assertIn("1 skipped as exam logistics, 0 missing", result)
        bank = json.loads((self.folder / "gen" / (quiz.name(source) + ".json")).read_text())
        self.assertNotIn("summary_md", bank)
        self.assertEqual(bank["focus_skipped"], [{"id": 2, "reason": "รูปแบบข้อสอบเท่านั้น"}])  # "x" refused
        self.assertEqual([s["status"] for s in quiz.focus_status(bank)], ["covered", "skipped", "covered"])
        self.assertEqual(bank["questions"][24]["focus"], [3])  # the latest uncovered slot was rebuilt
        quiz.validate(bank, source)

    def test_a_review_finding_withdraws_a_skip_or_a_tag(self):
        source = self.flagged_source()
        bank = self.flagged_bank(source)
        bank["questions"][0]["focus"] = [1]
        bank["questions"][1]["evidence_ms"], bank["questions"][1]["focus"] = 300_000, [3]
        bank["questions"][1]["evidence_quote"] = source["cues"][15]["text"]
        bank["focus_skipped"] = [{"id": 2, "reason": "รูปแบบข้อสอบเท่านั้น"}]
        quiz.validate(bank, source)
        out = self.folder / "rev"
        out.mkdir()
        quiz.write_json(out / (quiz.name(source) + ".json"), bank)
        seen = []

        def fake(user, count, system=None, extra=None):
            seen.append((user, count))
            extra["skipped_focus"] = [{"id": 2, "reason": "รูปแบบข้อสอบเท่านั้น"}]  # tried again: refused
            return [{
                "stem": f"ข้อแก้ไขใหม่ {i} {hashlib.sha256(str(i).encode()).hexdigest()} ผลเป็นอย่างไร",
                "concept": "การนับ", "correct": "เท่ากับจำนวนเดิม",
                "distractors": ["เหลือหนึ่งชิ้น", "เพิ่มหนึ่งชิ้น", "ลดลงหนึ่งชิ้น"],
                "explanation": "การย้ายภาชนะไม่ได้เพิ่มหรือลดจำนวนวัตถุ", "cue": 6,
                "quote": source["cues"][6]["text"][:20], "focus": [2],
            } for i in range(count)], {"model": quiz.MODEL, "response_id": "fixture-r", "usage": {}}

        original = quiz.call_model
        quiz.call_model = fake
        try:
            quiz.process_source("generate", source, out, {}, {2: "The point names a testable concept"})
        finally:
            quiz.call_model = original
        self.assertEqual(seen[0][1], 1)
        self.assertIn("The point names a testable concept", seen[0][0])
        bank = json.loads((out / (quiz.name(source) + ".json")).read_text())
        self.assertEqual(bank["focus_skipped"], [])
        self.assertEqual([s["status"] for s in quiz.focus_status(bank)], ["covered", "covered", "covered"])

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

    def test_regional_and_central_banks_do_not_collide_and_cues_is_shared_only(self):
        import subprocess
        import sys

        with sqlite3.connect(self.db) as conn:
            conn.executescript("""
                CREATE TABLE course_lectures(
                  id INTEGER PRIMARY KEY, course_code TEXT, session_no INTEGER,
                  url TEXT, source TEXT, shared_transcript_id INTEGER);
            """)
            conn.execute(
                "INSERT INTO course_lectures VALUES (3,'TEST',1,'fixture:shared','ru-ondemand',3)"
            )
            conn.execute(
                "INSERT INTO shared_lecture_transcripts VALUES (4,'TEST',1,'fixture:regional',?)",
                (json.dumps(self.cues),),
            )
            conn.execute(
                "INSERT INTO course_lectures VALUES (4,'TEST',1,'fixture:regional','ru-ondemand-regional',4)"
            )
        sources = quiz.read_sources(database=self.db)
        names = {quiz.name(s): s for s in sources}
        self.assertEqual(set(names), {"TEST_L01", "TEST_L01_R"})
        self.assertEqual(names["TEST_L01_R"].get("campus"), "regional")
        self.assertNotIn("campus", names["TEST_L01"])
        out = self.folder / "campus"
        out.mkdir()
        for src in sources:
            quiz.write_json(out / (quiz.name(src) + ".json"), self.make_bank(src))
        self.assertEqual(len(quiz.checked_banks(out, sources)), 2)
        self.assertEqual(quiz.import_banks(self.db, out, sources, False), (2, 0))
        proc = subprocess.run(
            [sys.executable, "-I", str(SOURCE), "cues", "--database", str(self.db), "--only", "TEST_L01_R"],
            check=True, capture_output=True, text=True,
        )
        payload = json.loads(proc.stdout)
        self.assertEqual([s["name"] for s in payload["sessions"]], ["TEST_L01_R"])
        self.assertEqual([s["url"] for s in payload["sessions"]], ["fixture:regional"])
        self.assertNotIn(MARKER, proc.stdout)

    def test_repair_excerpt_skips_silent_tail_chunks(self):
        # 30 speech cues followed by 30 silence markers: repair pass must not get trapped in the silent tail.
        cues = [
            {"text": f"ช่วงที่ {i} อธิบายหลักการตัวอย่างข้อที่ {i} อย่างชัดเจนและครบถ้วน", "startMs": i * 20_000, "endMs": i * 20_000 + 20_000}
            for i in range(30)
        ] + [
            {"text": "[ไม่มีเสียงพูดที่ตรวจพบ] [ช่วงเงียบต่อเนื่อง ผลถอดความหลอนตัดออก]", "startMs": (30 + i) * 20_000, "endMs": (30 + i) * 20_000 + 20_000}
            for i in range(30)
        ]
        source = {**quiz.source_row("TEST", 9, "fixture:silent-tail", cues), "shared_transcript_id": 9}
        seen = []

        def fake(user, count, system=None, extra=None):
            seen.append(user)
            if len(seen) == 1:
                # Pass 1 fills 24 slots from speech cues and leaves slot 25 invalid so attempt 1 triggers excerpt selection.
                items = []
                for i in range(count):
                    items.append({
                        "stem": f"คำถามช่วงพูดข้อ {i} {hashlib.sha256(f's-{i}'.encode()).hexdigest()} เป็นอย่างไร",
                        "concept": "หลักการ", "correct": "คำตอบถูก",
                        "distractors": ["ผิดหนึ่ง", "ผิดสอง", "ผิดสาม"],
                        "explanation": "อธิบายตามเนื้อหาในคาบเรียน", "cue": i,
                        "quote": "ไม่ตรงกับต้นฉบับ" if i == 24 else cues[i]["text"][:20],
                    })
                return items, {"model": quiz.MODEL, "response_id": "s-1", "usage": {}}
            # Attempt 1 excerpt must contain real speech cues, not only silence markers.
            self.assertIn("อธิบายหลักการตัวอย่าง", user)
            return [{
                "stem": f"คำถามแก้ไขข้อสุดท้าย {hashlib.sha256(b'last').hexdigest()} เป็นอย่างไร",
                "concept": "หลักการ", "correct": "คำตอบถูก",
                "distractors": ["ผิดหนึ่ง", "ผิดสอง", "ผิดสาม"],
                "explanation": "อธิบายตามเนื้อหาในคาบเรียน", "cue": 0,
                "quote": cues[0]["text"][:20],
            }], {"model": quiz.MODEL, "response_id": "s-2", "usage": {}}

        original = quiz.call_model
        quiz.call_model = fake
        try:
            quiz.process_source("generate", source, self.folder / "silent", {})
        finally:
            quiz.call_model = original
        self.assertEqual(len(seen), 2)


if __name__ == "__main__":
    unittest.main()
