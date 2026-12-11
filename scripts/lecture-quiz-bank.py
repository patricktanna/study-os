"""Generate and install transcript-grounded Thai quiz banks. Keep all generated files outside git.

Only SHARED lecture transcripts (the owner's, shared_lecture_transcripts or his notes folder) are
used. A student's own imported transcripts (PRIVATE_TABLES) are NEVER read or sent to AI
(owner 2026-12-02, decision 8): every database connection is made by connect(), which installs an
SQLite authorizer that refuses any read of that table except its key (needed by foreign-key
checks), and any bank or source carrying a student's transcript or id is refused before any work.
server/test/privateTranscripts.test.ts keeps it so."""

import argparse
import bisect
import fcntl
import hashlib
import json
import os
import random
import re
import sqlite3
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from contextlib import contextmanager
from difflib import SequenceMatcher
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.error import HTTPError
from urllib.parse import quote as encode_component
from urllib.request import Request, urlopen

MODEL = "deepseek-v4-pro"
LOCAL_QWEN_MODEL = os.environ.get("LOCAL_QWEN_MODEL", "qwen4-worker")
ACCEPTED_MODELS = (MODEL, LOCAL_QWEN_MODEL)
VERSION = "lecture-quiz-v2"  # v2: every point the lecturer flags gets a question
ACCEPTED_VERSIONS = ("lecture-quiz-v1", VERSION)  # published v1 banks stay valid
SIZE = 25
PROMPT = Path(__file__).with_name("lecture-quiz-prompt.txt")
USE_LOCAL_QWEN = bool(os.environ.get("LOCAL_QWEN_URL", "").strip())


def active_model():
    return LOCAL_QWEN_MODEL if USE_LOCAL_QWEN else MODEL


def local_qwen_key():
    env_key = os.environ.get("LOCAL_QWEN_API_KEY", "").strip()
    if env_key:
        return env_key
    key_file = Path(os.environ.get("LOCAL_QWEN_KEY_FILE", str(Path.home() / "Weights/qwen4-worker/api-key")))
    return key_file.read_text(encoding="utf-8").strip()


class UnconfirmedModelError(Exception):
    """A response without the required provider/model identity must never be used."""


def compact(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def canonical_cues(raw):
    # Match the existing saved-lecture importer's filter, sort order and JSON fields.
    return sorted(
        (
            {key: cue[key] for key in ("startMs", "endMs", "text")}
            for cue in raw
            if cue["text"].strip()
        ),
        key=lambda cue: cue["startMs"],
    )


def source_hash(cues):
    return hashlib.sha256(compact(cues).encode()).hexdigest()


PRIVATE_TABLES = frozenset({"lecture_transcripts"})
PRIVATE_KEYS = ("private_transcript_id", "user_id")


def _guard(action, a1, a2, _db, source):
    # Foreign-key checks of lecture_quiz_banks.private_transcript_id read only the key column.
    if action == sqlite3.SQLITE_READ and a1 in PRIVATE_TABLES:
        return sqlite3.SQLITE_OK if a2 == "id" and source is None else sqlite3.SQLITE_DENY
    if action == sqlite3.SQLITE_ATTACH:
        return sqlite3.SQLITE_DENY
    if a1 in PRIVATE_TABLES or a2 in PRIVATE_TABLES:
        return sqlite3.SQLITE_DENY
    return sqlite3.SQLITE_OK


def connect(database, mode):
    """The ONLY way these scripts open a database: a student's transcripts cannot be read."""
    uri = Path(database).resolve().as_uri()
    db = sqlite3.connect(uri + "?mode=" + mode, uri=True, timeout=30)
    db.set_authorizer(_guard)
    return db


def refuse_private(item):
    if any(key in item for key in PRIVATE_KEYS):
        raise ValueError("A student's own transcript is never used")


def open_readonly(database):
    for mode in ("ro", "rw"):
        db = connect(database, mode)
        try:
            db.execute("PRAGMA query_only=ON")
            db.execute("PRAGMA schema_version").fetchone()
            return db
        except sqlite3.OperationalError as err:
            db.close()
            # A cleanly closed WAL database may need its shared-memory lock file initialized.
            if mode == "rw" or "unable to open database file" not in str(err):
                raise


def read_sources(notes=None, database=None):
    if database:
        connection = open_readonly(database)
        try:
            # The published summary carries the lecturer's flagged points (focus_points()).
            summaries = connection.execute(
                "SELECT 1 FROM sqlite_master WHERE type='table' AND name='shared_lecture_summaries'"
            ).fetchone()
            lectures = connection.execute(
                "SELECT 1 FROM sqlite_master WHERE type='table' AND name='course_lectures'"
            ).fetchone()
            regional_expr = (
                "EXISTS (SELECT 1 FROM course_lectures cl WHERE cl.shared_transcript_id=t.id AND cl.source='ru-ondemand-regional')"
                if lectures
                else "0"
            )
            rows = connection.execute(
                "SELECT t.id,t.course_code,t.session_no,t.source_url,t.cues,"
                + ("s.summary_md" if summaries else "NULL")
                + f",{regional_expr} FROM shared_lecture_transcripts t"
                + (" LEFT JOIN shared_lecture_summaries s ON s.transcript_id=t.id" if summaries else "")
            )
            return [
                {
                    **source_row(code, num, url, json.loads(cues), summary),
                    "shared_transcript_id": tid,
                    **({"campus": "regional"} if is_regional else {}),
                }
                for tid, code, num, url, cues, summary, is_regional in rows
            ]
        finally:
            connection.close()
    released = json.loads(
        (notes / "lecture-summary/summaries/manifest.json").read_text()
    )
    wanted = {meta["source_url"]: meta for meta in released.values()}
    result = []
    for file in sorted((notes / "transcripts/raw").glob("*.json")):
        bundle = json.loads(file.read_text())
        for session in bundle["sessions"]:
            meta = wanted.get(session["url"])
            if meta is None:
                continue
            if (
                meta["session_no"] != session["no"]
                or meta["course_codes"] != bundle["course_codes"]
            ):
                raise ValueError(
                    f"Manifest mismatch in {file.name}, lecture {session['no']}"
                )
            summary = notes / "lecture-summary/summaries" / (
                f"{bundle['course_codes'][0]}_L{session['no']:02d}.md"
            )
            result.append(
                source_row(
                    bundle["course_codes"][0],
                    session["no"],
                    session["url"],
                    session["cues"],
                    summary.read_text() if summary.exists() else None,
                )
            )
    if len(result) != len(wanted) or len({row["source_url"] for row in result}) != len(
        wanted
    ):
        raise ValueError(
            "The published lecture manifest did not match the transcript collection"
        )
    return result


def source_row(code, num, url, raw, summary=None):
    cues = canonical_cues(raw)
    if not cues:
        raise ValueError(f"{code} {num} has no transcript text")
    return {
        "course_code": code,
        "session_no": num,
        "source_url": url,
        "source_hash": source_hash(cues),
        "cues": cues,
        "summary_md": summary,
    }


# Points the lecturer flags as important or examinable. Each must get at least one question that
# tests the point itself and cites the flagged moment (owner 2026-12-08). The checklist comes from
# the published summary's "⭐ อาจารย์เน้น" bullets (with their [m:ss] times), plus transcript cues
# with a strong exam phrase that no summary point already covers. "สำคัญ" and "จำไว้" are left out:
# lecturers say them every few minutes.
FOCUS_HEADING = re.compile(r"^\*\*\s*(?:⭐\s*)?อาจารย์เน้น\s*\*\*$")
STAMP = re.compile(r"\[(\d{1,2}(?::\d{2}){1,2})\]")
EXAM_CUE = re.compile(r"ออกสอบ|ออกข้อสอบ|มาแน่|ต้องออก|ออกแน่")
# A covering question cites from 2 minutes before to 5 minutes after a flagged time: lecturers often
# announce a point ("this page has 6 exam items") and then explain it over the next few minutes.
FOCUS_BEFORE_MS, FOCUS_AFTER_MS = 120_000, 300_000
CUE_GAP_MS = 120_000  # a transcript cue this close to a known point is the same point


def stamp_ms(stamp):
    seconds = 0
    for part in stamp.split(":"):
        seconds = seconds * 60 + int(part)
    return seconds * 1000


def summary_focus(markdown):
    points, inside = [], False
    for line in (markdown or "").splitlines():
        text = line.strip()
        if text.startswith("**"):
            inside = bool(FOCUS_HEADING.match(text))
        elif inside and text.startswith("- "):
            point = re.sub(r"\s+", " ", STAMP.sub("", text[2:])).strip()
            if point:
                ms = sorted({stamp_ms(s) for s in STAMP.findall(text)})
                points.append({"source": "summary", "text": point, "ms": ms})
    return points


def focus_points(source):
    points = summary_focus(source.get("summary_md"))
    taken = [m for p in points for m in p["ms"]]
    for cue in source["cues"]:
        if EXAM_CUE.search(cue["text"]) and all(abs(cue["startMs"] - m) > CUE_GAP_MS for m in taken):
            points.append({"source": "transcript", "text": cue["text"].strip(), "ms": [cue["startMs"]]})
            taken.append(cue["startMs"])
    return [{"id": i, **p} for i, p in enumerate(points, 1)]


def near(ms, stamps):
    return not stamps or any(-FOCUS_BEFORE_MS <= ms - m <= FOCUS_AFTER_MS for m in stamps)


def point_id(value):
    """Models sometimes write a point number as "3"."""
    if type(value) is int:
        return value
    return int(value) if isinstance(value, str) and value.strip().isdigit() else None


def covering(point, questions):
    return [q["slot"] for q in questions if point["id"] in q.get("focus", []) and near(q["evidence_ms"], point["ms"])]


def focus_status(bank):
    """covered / skipped (exam logistics only, confirmed by the blind review) / missing, per point."""
    skipped = {s["id"]: s["reason"] for s in bank.get("focus_skipped", [])}
    result = []
    for p in bank.get("focus_points", []):
        slots = covering(p, bank["questions"])
        status = "covered" if slots else "skipped" if p["id"] in skipped else "missing"
        result.append({"id": p["id"], "status": status, "slots": slots, "reason": skipped.get(p["id"])})
    return result


def focus_line(bank):
    status = focus_status(bank)
    count = {k: sum(s["status"] == k for s in status) for k in ("covered", "skipped", "missing")}
    missing = [s["id"] for s in status if s["status"] == "missing"]
    return (f"{len(status)} flagged points: {count['covered']} covered, {count['skipped']} skipped as exam logistics, "
            f"{count['missing']} missing" + (f" {missing}" if missing else ""))


def name(row):
    code = encode_component(row["course_code"], safe="")
    suffix = "_R" if row.get("campus") == "regional" else ""
    return f"{code}_L{row['session_no']:02d}{suffix}"


def write_json(path, obj):
    with NamedTemporaryFile(
        mode="w", encoding="utf-8", dir=path.parent, delete=False
    ) as f:
        temporary = Path(f.name)
        try:
            json.dump(obj, f, ensure_ascii=False, indent=1)
            f.write("\n")
            f.flush()
            os.fsync(f.fileno())
            temporary.replace(path)
        finally:
            temporary.unlink(missing_ok=True)


@contextmanager
def bank_lock(folder, label):
    folder.mkdir(parents=True, exist_ok=True)
    with (folder / (label + ".lock")).open("a") as lock:
        fcntl.flock(lock.fileno(), fcntl.LOCK_EX)
        yield


def normalize(text):
    return "".join(
        char
        for char in text.casefold()
        if char.isalnum() or "\u0e00" <= char <= "\u0e7f"
    )


def similar(left, right):
    a, b = normalize(left), normalize(right)
    if a == b:
        return True
    if min(len(a), len(b)) < 0.74 * max(len(a), len(b)):
        return False
    return SequenceMatcher(None, a, b, autojunk=False).ratio() > 0.855


def source_quote(cues, index, quote):
    if type(index) is not int or not isinstance(quote, str):
        raise ValueError("missing original source cue or quote")
    quote = quote.strip()
    target = "".join(quote.split())
    if not (8 <= len(target) <= 320):
        raise ValueError("source quote length")
    # Preserve the original words, including qualifiers and negation. An exact phrase
    # from a neighboring cue takes precedence over text that sounds like the phrase.
    nearby = sorted(
        range(max(index - 4, 0), min(index + 5, len(cues))),
        key=lambda i: abs(index - i),
    )

    def locate(cue):
        text = cue["text"]
        positions = [i for i, char in enumerate(text) if not char.isspace()]
        start = "".join(text[i] for i in positions).find(target)
        if start >= 0:
            end = start + len(target) - 1
            return cue["startMs"], text[positions[start] : positions[end] + 1]
        return None

    for i in nearby:
        if hit := locate(cues[i]):
            return hit
    # A unique full-lecture match can resolve a transposed cue number.
    if len(target) >= 18:
        hits = [hit for cue in cues if (hit := locate(cue))]
        if len(hits) == 1:
            return hits[0]
    raise ValueError(
        "quote not in the cited transcript passage; copy one continuous phrase from a single [N] cue line only"
    )


def plain(value, low, high):
    if not isinstance(value, str) or not low <= len(value.strip()) <= high:
        raise ValueError("missing or invalid question text")
    return value.strip()


def clean_stimulus(raw, kind, name=None):
    if kind not in ("case", "table", "grid", "poster", "passage", "record") or not isinstance(raw, dict) or raw.get("kind") != kind:
        raise ValueError("missing or mismatched shared stimulus")
    title = plain(raw.get("title"), 2, 180)
    text = raw.get("text") or ""
    cols, rows = raw.get("columns") or [], raw.get("rows") or []
    if (
        not isinstance(text, str)
        or len(text) > 3500
        or not isinstance(cols, list)
        or not isinstance(rows, list)
    ):
        raise ValueError("invalid stimulus")
    if (
        len(cols) > 6
        or len(rows) > 12
        or any(not isinstance(c, str) or len(c) > 180 for c in cols)
    ):
        raise ValueError("invalid stimulus dimensions")
    if any(
        not isinstance(row, list)
        or len(row) != len(cols)
        or any(not isinstance(x, str) or len(x) > 520 for x in row)
        for row in rows
    ):
        raise ValueError("invalid stimulus cells")
    if kind in ("grid", "table") and (len(cols) < 2 or len(rows) < 2):
        raise ValueError("table needs labelled data")
    if not rows and len(text.strip()) < 25:
        raise ValueError("insufficient shared stimulus")
    return {
        **({"id": name} if name is not None else {}),
        "kind": kind,
        "title": title,
        "text": text.strip(),
        "columns": cols,
        "rows": rows,
    }


POSITIONAL_REFERENCE = re.compile(
    r"(?:ทั้ง\s*(?:ข้อ\s*)?[กขคงจA-E1-5๑-๕]\s*(?:และ|กับ|หรือ)\s*(?:ข้อ\s*)?[กขคงจA-E1-5๑-๕])"
    r"|(?<!\w)(?:ข้อ|ตัวเลือก|คำตอบ)\s*[กขคงจA-E1-5๑-๕]\s*(?:[.)、,]|และ|กับ|หรือ|$)"
    r"|\b(?:both\s+[a-e1-5]\s+and\s+[a-e1-5]|(?:option|choice|answer)\s+[a-e1-5](?:\b|[.)])"
    r"|(?:first|second|third|fourth|fifth)\s+(?:option|choice|answer))\b", re.IGNORECASE,
)
AGGREGATE_OPTION = re.compile(
    r"^(?:ถูก(?:ต้อง)?ทุกข้อ(?:ข้างต้น|ที่กล่าวมา(?:ข้างต้น)?)?|ทุกข้อถูก(?:ต้อง)?|ทุกข้อ(?:ที่กล่าวมา)?ข้างต้น"
    r"|ทั้งหมด(?:ที่กล่าวมา(?:ข้างต้น)?|ข้างต้น)|ไม่มีข้อใด(?:ข้างต้น)?ถูก(?:ต้อง)?|ไม่มีข้อใดข้างต้น|ไม่ถูกทุกข้อ|ถูกทั้งข้อ"
    r"|all(?:\s+of)?\s+(?:the\s+)?(?:above|these)|none(?:\s+of)?\s+(?:the\s+)?(?:above|these))[.!ฯ\s]*$", re.IGNORECASE,
)


def question_text_ok(*texts):
    if any(POSITIONAL_REFERENCE.search(text) for text in texts):
        raise ValueError("positional option reference needs editorial review")


def options_ok(options, n=4):
    if not isinstance(options, list) or len(options) != n:
        raise ValueError(f"need {n} distinct answer options")
    if len({re.sub(r"\s+", " ", plain(o, 1, 600)).casefold() for o in options}) != n:
        raise ValueError(f"need {n} distinct answer options")
    for option in options:
        plain(option, 1, 600)
        if re.match(r"^(?:[กขคงจ][.)]|[A-E][.)]|[1-5][.)]\s)", option) or AGGREGATE_OPTION.search(option):
            raise ValueError("option label or giveaway answer")
        question_text_ok(option)


def make_question(candidate, source, slot):
    stem = plain(candidate.get("stem"), 15, 1250)
    concept = plain(candidate.get("concept"), 2, 180)
    explanation = plain(candidate.get("explanation"), 15, 1100)
    question_text_ok(stem, explanation)
    if not re.search("[ก-๙]", stem) or not re.search("[ก-๙]", explanation):
        raise ValueError("question and explanation must be in Thai")
    if not isinstance(candidate.get("distractors"), list):
        raise ValueError("missing distractors")
    correct = plain(candidate.get("correct"), 1, 600)
    options = [correct] + [plain(o, 1, 600) for o in candidate["distractors"]]
    options_ok(options)
    cue_ms, quote = source_quote(
        source["cues"], candidate.get("cue"), candidate.get("quote")
    )
    # Balanced answer positions even for clients using the stored order.
    positions = list(range(4)) * 6 + [0]
    rnd = random.Random(source["source_hash"])
    rnd.shuffle(positions)
    position = positions[slot - 1]
    options = options[1:]
    random.Random(source["source_hash"] + stem).shuffle(options)
    options.insert(position, correct)
    exhibit = candidate.get("stimulus")
    focus = candidate.get("focus") or []
    focus = sorted({point_id(f) for f in focus} - {None}) if isinstance(focus, list) else []
    return {
        **({"stimulus": clean_stimulus(exhibit, exhibit.get("kind"))} if isinstance(exhibit, dict) else {}),
        "slot": slot,
        "concept": concept,
        "stem": stem,
        "options": options,
        "correct_index": position,
        "explanation": explanation,
        "evidence_ms": cue_ms,
        "evidence_quote": quote,
        "focus": focus,
    }


def call_model(user, count, system=None, extra=None):
    target_model = active_model()
    if USE_LOCAL_QWEN:
        base_url = (os.environ.get("LOCAL_QWEN_URL") or "http://127.0.0.1:9095").rstrip("/")
        effort = os.environ.get("LOCAL_QWEN_EFFORT", "high").strip()
        params = {
            "model": target_model,
            "messages": [
                {"role": "system", "content": system or PROMPT.read_text()},
                {"role": "user", "content": user},
            ],
            "temperature": 0.4,
            "max_tokens": 21800 if count > 10 else 11000,
            "response_format": {"type": "json_object"},
            "reasoning_effort": effort,
            "chat_template_kwargs": {"reasoning_effort": effort},
            "stream": True,
        }
        req = Request(
            f"{base_url}/v1/chat/completions",
            data=compact(params).encode(),
            headers={
                "Authorization": "Bearer " + local_qwen_key(),
                "Content-Type": "application/json",
            },
        )
    else:
        params = {
            "model": MODEL,
            "messages": [
                {"role": "system", "content": system or PROMPT.read_text()},
                {"role": "user", "content": user},
            ],
            "temperature": 0.65,
            "max_tokens": 21800 if count > 10 else 11000,
            "response_format": {"type": "json_object"},
            "thinking": {"type": "disabled"},
            "stream": True,
        }
        req = Request(
            "https://api.deepseek.com/chat/completions",
            data=compact(params).encode(),
            headers={
                "Authorization": "Bearer " + os.environ["DEEPSEEK_API_KEY"],
                "Content-Type": "application/json",
            },
        )
    parts, finish, model, response_id, usage = [], None, None, None, None
    with urlopen(req, timeout=540) as response:
        for line in response:
            line = line.decode().strip()
            if not line.startswith("data:") or line[5:].strip() == "[DONE]":
                continue
            packet = json.loads(line[5:])
            if packet.get("model"):
                if packet["model"] != target_model:
                    raise UnconfirmedModelError(
                        f"unexpected provider model: {packet['model']}"
                    )
                model = packet["model"]
            response_id = packet.get("id") or response_id
            usage = packet.get("usage") or usage
            if packet.get("error"):
                raise RuntimeError("model stream error")
            for choice in packet.get("choices", []):
                if content := choice.get("delta", {}).get("content"):
                    parts.append(content)
                finish = choice.get("finish_reason") or finish
    if model != target_model or not response_id:
        raise UnconfirmedModelError("missing provider model confirmation")
    if finish != "stop":
        raise ValueError(f"incomplete model response ({finish})")
    raw_text = re.sub(r"^\s*```(?:json)?\s*|\s*```\s*$", "", "".join(parts))
    parsed = json.loads(raw_text)
    if not isinstance(parsed.get("questions"), list):
        raise ValueError("model response has no questions")
    if extra is not None:
        extra["skipped_focus"] = parsed.get("skipped_focus")
    return parsed["questions"], {
        "model": model,
        "response_id": response_id,
        "usage": usage,
    }


def validate(bank, source):
    refuse_private(source)
    refuse_private(bank)
    if (
        bank["source_hash"] != source["source_hash"]
        or bank["source_url"] != source["source_url"]
        or bank["course_code"] != source["course_code"]
        or bank["session_no"] != source["session_no"]
    ):
        raise ValueError("bank does not match transcript")
    if bank.get("prompt_version") not in ACCEPTED_VERSIONS:
        raise ValueError("unexpected generation prompt version")
    if bank["prompt_version"] == VERSION and not isinstance(bank.get("focus_points"), list):
        raise ValueError("bank has no checklist of flagged points")
    if (
        bank.get("model") not in ACCEPTED_MODELS
        or not bank.get("calls")
        or any(
            call.get("model") not in ACCEPTED_MODELS or not call.get("response_id")
            for call in bank["calls"]
        )
    ):
        raise ValueError("bank missing confirmed Pro generation metadata")
    questions = bank["questions"]
    if len(questions) != SIZE or [q["slot"] for q in questions] != list(
        range(1, SIZE + 1)
    ):
        raise ValueError("bank must cover slots 1 through 25")
    cues = {}
    for cue in source["cues"]:
        cues.setdefault(cue["startMs"], []).append(cue["text"])
    for i, q in enumerate(questions):
        options_ok(q["options"])
        exhibit = q.get("stimulus")
        if exhibit is not None:
            if not isinstance(exhibit, dict) or clean_stimulus(exhibit, exhibit.get("kind"), exhibit.get("id")) != exhibit:
                raise ValueError(f"invalid exam exhibit in slot {i + 1}")
        if type(q["correct_index"]) is not int or q["correct_index"] not in range(4):
            raise ValueError("invalid answer key")
        plain(q["concept"], 2, 180)
        plain(q["stem"], 15, 1250)
        plain(q["explanation"], 15, 1100)
        question_text_ok(q["stem"], q["explanation"])
        quote = plain(q["evidence_quote"], 8, 500)
        if not any(quote in text for text in cues.get(q["evidence_ms"], [])):
            raise ValueError(f"unverified citation in slot {i + 1}")
        if any(similar(q["stem"], other["stem"]) for other in questions[:i]):
            raise ValueError(f"repeated question in slot {i + 1}")
    ids = {p["id"] for p in bank.get("focus_points", [])}
    if any(not set(q.get("focus", [])) <= ids for q in questions):
        raise ValueError("question tagged with an unknown flagged point")
    if any(s.get("id") not in ids or len(str(s.get("reason", "")).strip()) < 5 for s in bank.get("focus_skipped", [])):
        raise ValueError("invalid skipped flagged point")
    missing = [s["id"] for s in focus_status(bank) if s["status"] == "missing"]
    if missing:
        raise ValueError(f"flagged points without a question: {missing}")


def length_giveaway(question):
    lengths = [len(normalize(option)) for option in question["options"]]
    correct = lengths.pop(question["correct_index"])
    return correct > max(lengths) * 1.4 and correct > max(lengths) + 12


def polish(source, out):
    """Make plausible alternatives comparable in length without changing the tested skill."""
    path = out / (name(source) + ".json")
    bank = json.loads(path.read_text())
    validate(bank, source)
    by_slot = {q["slot"]: q for q in bank["questions"]}

    def margin(q):
        sizes = [len(o.strip()) for o in q["options"]]
        correct = sizes.pop(q["correct_index"])
        return (correct - max(sizes)) / max(1, max(sizes))

    longest = sorted(
        (q for q in bank["questions"] if margin(q) > 0), key=margin, reverse=True
    )
    flagged = {
        q["slot"]: q
        for i, q in enumerate(longest)
        if length_giveaway(q) or i < len(longest) - 6
    }
    if not flagged:
        return "no length giveaways"

    instruction = """Edit Thai university assessment items using their supplied source. Return JSON
{"questions":[{"slot":12,"correct":"...","distractors":["...","...","..."],"explanation":"..."}]}.
Reproduce the input slot number. All assessment text must be Thai (preserve English when tested).
Keep each stem's intended correct meaning. One old option is visibly longer. Redesign its answer and
three plausible distractors using parallel structure and authentic misconceptions. Write a concise
correct option. For two distractors give a specific, plausible but wrong line of reasoning that is
slightly longer than the correct option. Avoid filler, extreme language and irrelevant alternatives.
For a grammatical or numerical item, preserve grammatical validity and comparable notation.
The explanation must describe the principle, without using answer numbers or letters."""
    items = {}
    for slot, q in flagged.items():
        support = next(
            cue["text"]
            for cue in source["cues"]
            if cue["startMs"] == q["evidence_ms"] and q["evidence_quote"] in cue["text"]
        )
        wrong = list(q["options"])
        right = wrong.pop(q["correct_index"])
        items[slot] = {
            "slot": slot,
            "stem": q["stem"],
            **({"stimulus": q["stimulus"]} if q.get("stimulus") else {}),
            "right": right,
            "wrong": wrong,
            "explanation": q["explanation"],
            "evidence": support,
        }

    # When a batch misses a slot number or keeps the old clue, revise that one item
    # on its own. The single-item target is unambiguous even without a returned slot.
    groups = [list(items)]
    unresolved = set(items)
    for attempt in range(3):
        for slots in groups:
            drafts, meta = call_model(
                compact([items[s] for s in slots]), len(slots), instruction
            )
            bank["calls"].append(meta)
            for draft in drafts:
                slot = (
                    slots[0]
                    if len(slots) == 1 and len(drafts) == 1
                    else draft.get("slot")
                )
                if slot not in slots or slot not in unresolved:
                    continue
                q = by_slot[slot]
                try:
                    options = [plain(o, 1, 600) for o in draft["distractors"]]
                    options.insert(q["correct_index"], plain(draft["correct"], 1, 600))
                    options_ok(options)
                    change = {
                        **q,
                        "options": options,
                        "explanation": plain(draft["explanation"], 15, 1100),
                    }
                except (KeyError, TypeError, ValueError):
                    continue
                if margin(change) < 0:
                    q.update(change)
                    unresolved.remove(slot)
        if not unresolved:
            break
        groups = [[slot] for slot in sorted(unresolved)]
    validate(bank, source)
    write_json(path, bank)
    return f"balanced choices for {len(items) - len(unresolved)} items; unresolved {sorted(unresolved)}"


def generate(source, out, repairs, focus_repairs=None):
    """focus_repairs: {point id: blind-review reason} for flagged points the review found uncovered."""
    out.mkdir(parents=True, exist_ok=True)
    focus_repairs = focus_repairs or {}
    label = name(source)
    path = out / (label + ".json")
    bank = {k: v for k, v in source.items() if k not in ("cues", "summary_md")}
    points = focus_points(source)
    bank.update(model=active_model(), prompt_version=VERSION, calls=[], focus_points=points, focus_skipped=[])
    current = {}
    if path.exists():
        prior = json.loads(path.read_text())
        if (
            prior["source_hash"] == source["source_hash"]
            and prior.get("model") in ACCEPTED_MODELS
            and prior.get("prompt_version") == VERSION
            and prior.get("focus_points") == points
        ):
            validate(prior, source)
            if not repairs and not focus_repairs:
                return "already checked"
            bank["calls"] = list(prior["calls"])
            # A skip or a tag the blind review rejected is withdrawn, so the point is planned again.
            bank["focus_skipped"] = [s for s in prior.get("focus_skipped", []) if s["id"] not in focus_repairs]
            current = {
                q["slot"]: {**q, "focus": [f for f in q.get("focus", []) if f not in focus_repairs]}
                for q in prior["questions"]
                if q["slot"] not in repairs
            }
    todo = [s for s in range(1, SIZE + 1) if s not in current]
    cues = source["cues"]
    starts = [cue["startMs"] for cue in cues]
    at = {p["id"]: max(0, bisect.bisect_right(starts, (p["ms"] or [0])[0]) - 1) for p in points}
    transcript = "\n".join(f"[{i}] {cue['text'].strip()}" for i, cue in enumerate(cues))
    checklist = (
        "ประเด็นที่อาจารย์เน้น (ทุกประเด็นต้องมีอย่างน้อยหนึ่งข้อ ใส่หมายเลขใน focus):\n"
        + "\n".join(f"#{p['id']} (ช่วงเสียง [{at[p['id']]}]) {p['text']}" for p in points)
        + "\n"
    ) if points else ""
    guidance = dict(repairs)
    targets = {}  # slot -> flagged point that slot is rebuilt to cover

    def open_points():
        skipped = {s["id"] for s in bank["focus_skipped"]}
        return [p for p in points if p["id"] not in skipped and not covering(p, current.values())]

    for attempt in range(12):
        if not todo:
            # Every slot is filled but a flagged point is still uncovered: rebuild a slot that
            # covers no point (latest slots first), aimed at that point.
            free = [s for s in sorted(current, reverse=True) if not any(
                covering(p, [current[s]]) for p in points)]
            for p in open_points():
                if not free:
                    raise RuntimeError(f"{label}: no free slot for flagged point {p['id']}")
                s = free.pop(0)
                del current[s]
                todo.append(s)
                targets[s] = p
                guidance[s] = " ".join(filter(None, (
                    f"ให้ข้อนี้วัดความเข้าใจประเด็นที่อาจารย์เน้น #{p['id']}: {p['text']} "
                    f"อ้าง cue ใกล้ช่วงเสียง [{at[p['id']]}] และใส่ focus [{p['id']}] "
                    "ถ้าประเด็นนี้เป็นเพียงรูปแบบข้อสอบหรือคำแนะนำการสอบ ให้ใส่ใน skipped_focus แทน",
                    focus_repairs.get(p["id"]),
                )))
            todo.sort()
        request = (
            f"วิชา {source['course_code']} คาบ {source['session_no']}. สร้าง {len(todo)} ข้อ. "
            "ให้คำตอบตามโครง JSON ที่กำหนดตามลำดับ เลือกหลักสำคัญตลอดคาบ กระจายจุดอ้างอิง "
            "โจทย์มีสถานการณ์การใช้จริงที่หลากหลาย กระชับ\n"
        )
        request += checklist
        if current:
            request += (
                "ข้อที่มีแล้ว ห้ามสร้างซ้ำหรือถามด้วยทักษะ/สถานการณ์เดียวกัน:\n"
                + "\n".join(q["stem"] + (f" (focus {q['focus']})" if q.get("focus") else "") for q in current.values())
                + "\n"
            )
            covered = sorted({p["id"] for p in points} - {p["id"] for p in open_points()})
            if covered:
                request += f"ประเด็นที่มีข้อครอบคลุมหรือข้ามแล้ว: {covered}\n"
        if guidance:
            request += (
                "แก้ตามข้อสังเกตของผู้ตรวจ เรียงตามนี้ (ให้เปลี่ยนโจทย์เสียใหม่ถ้าจำเป็น):\n"
                + "\n".join(str(guidance.get(s, "สร้างข้อใหม่ที่ไม่ซ้ำ")) for s in todo)
                + "\n"
            )
        excerpt = transcript
        if attempt > 0:
            # The full recording was used on the first pass. Shorter numbered excerpts help
            # the model transcribe ASR evidence exactly during a replacement pass.
            width = min(len(cues), max(24, min(110, len(todo) * 7)))
            count = max(1, (len(cues) + width - 1) // width)
            coverage = {
                g: sum(
                    1
                    for q in current.values()
                    if cues[min(g * width, len(cues) - 1)]["startMs"]
                    <= q["evidence_ms"]
                    <= cues[min((g + 1) * width - 1, len(cues) - 1)]["startMs"]
                )
                for g in range(count)
            }
            def speech_chars(g):
                lo = g * width
                hi = min(len(cues), lo + width)
                return sum(
                    len(c["text"])
                    for c in cues[lo:hi]
                    if not c["text"].strip().startswith("[ไม่มีเสียงพูด")
                )

            eligible = [g for g in range(count) if speech_chars(g) >= 120] or list(range(count))
            group = min(
                eligible,
                key=lambda g: (
                    coverage[g] / min(width, len(cues) - g * width),
                    (g - attempt) % count,
                ),
            )
            begin = min(group * width, max(0, len(cues) - width))
            aimed = [at[targets[s]["id"]] for s in todo if s in targets]
            if aimed:
                # A rebuilt slot needs the flagged moment in view.
                begin = max(0, min(aimed[0] - width // 2, len(cues) - width))
            excerpt = "\n".join(
                f"[{i}] {cues[i]['text'].strip()}"
                for i in range(begin, min(len(cues), begin + width))
            )
            request += (
                "ใช้เฉพาะช่วงเสียงด้านล่าง เลือกหลักฐานที่อ่านได้ชัด คัดวลีสั้น ๆ โดยตรงจากบรรทัด [หมายเลข] เดียวเท่านั้น ห้ามคัดข้ามบรรทัด\n"
            )
        request += "คำบรรยายพร้อมหมายเลขอ้างอิง:\n" + excerpt
        try:
            extra = {}
            candidates, meta = call_model(request, len(todo), extra=extra)
            bank["calls"].append(meta)
            open_ids = {p["id"] for p in open_points()}
            for skip in extra.get("skipped_focus") or []:
                pid = point_id(skip.get("id")) if isinstance(skip, dict) else None
                if (
                    pid in open_ids
                    and pid not in focus_repairs  # the review said it has content to test
                    and len(str(skip.get("reason", "")).strip()) >= 5
                ):
                    bank["focus_skipped"].append({"id": pid, "reason": str(skip["reason"]).strip()})
                    open_ids.discard(pid)
            for s, item in zip(todo, candidates):
                try:
                    q = make_question(item, source, s)
                    if any(
                        similar(q["stem"], other["stem"]) for other in current.values()
                    ):
                        raise ValueError("near duplicate of another stem")
                    q["focus"] = [f for f in q["focus"] if f in at]
                    current[s] = q
                    targets.pop(s, None)
                except (AttributeError, ValueError, TypeError) as error:
                    guidance[s] = " ".join(filter(None, (repairs.get(s), str(error))))
            todo = [s for s in todo if s not in current]
            if not todo and not open_points():
                bank["focus_skipped"].sort(key=lambda s: s["id"])
                bank["questions"] = [current[s] for s in range(1, SIZE + 1)]
                validate(bank, source)
                write_json(path, bank)
                return "wrote 25; " + focus_line(bank)
            print(
                label,
                "repairing",
                len(todo),
                "items:",
                ", ".join(sorted({str(guidance.get(s, "missing"))[:80] for s in todo})),
                "| open flagged points:",
                [p["id"] for p in open_points()],
                flush=True,
            )
        except (ValueError, OSError, RuntimeError) as error:
            if isinstance(error, HTTPError) and error.code in (400, 401, 402, 403, 404):
                raise
            print(
                label,
                "retry",
                attempt + 1,
                type(error).__name__,
                str(error)[:150],
                flush=True,
            )
            time.sleep(min(20, 2**attempt))
    raise RuntimeError(f"{label}: remaining slots {todo}; open flagged points {[p['id'] for p in open_points()]}")


def assert_answer_balance(questions, label):
    """Build/import gate: every course must keep each answer position <=35%."""
    counts = {}
    for question in questions:
        key = question["correct_index"]
        counts[key] = counts.get(key, 0) + 1
    if not questions or any(n / len(questions) > .35 for n in counts.values()):
        raise ValueError(f"{label}: one answer position exceeds 35%: {counts}")


def checked_banks(folder, sources):
    ready = []
    seen = {}
    for source in sources:
        label = name(source)
        bank = json.loads((folder / (label + ".json")).read_text())
        validate(bank, source)
        # Students can draw questions across lectures in a course. Changing only
        # the numbers in a calculation does not make it a new problem.
        scope = (source["course_code"], source.get("campus", "central"))
        course_stems = seen.setdefault(scope, [])
        for q in bank["questions"]:
            stem = normalize(re.sub(r"\d+(?:[.,]\d+)*", "0", q["stem"]))
            grams = {stem[i : i + 3] for i in range(len(stem) - 2)}
            for other_label, other_slot, other_stem, other_grams in course_stems:
                if label == other_label:
                    continue
                if min(len(stem), len(other_stem)) < 0.82 * max(
                    len(stem), len(other_stem)
                ):
                    continue
                if len(grams & other_grams) < 0.70 * max(len(grams), len(other_grams)):
                    continue
                if (
                    SequenceMatcher(None, stem, other_stem, autojunk=False).ratio()
                    >= 0.9
                ):
                    raise ValueError(
                        f"Repeated question across {other_label} slot {other_slot} and {label} slot {q['slot']}"
                    )
            course_stems.append((label, q["slot"], stem, grams))
        ready.append((source, bank))
    pools = {}
    for source, bank in ready:
        key = source["course_code"] + ("@regional" if source.get("campus") == "regional" else "")
        pools.setdefault(key, []).extend(bank["questions"])
    for course, questions in pools.items():
        assert_answer_balance(questions, course)
    return ready


def question_values(bank):
    return [
        (
            q["slot"],
            q["stem"],
            compact(q["options"]),
            q["correct_index"],
            q["explanation"],
            q["evidence_ms"],
            q["evidence_quote"],
            q["concept"],
            compact(q["stimulus"]) if q.get("stimulus") else None,
        )
        for q in bank["questions"]
    ]


def update_revision(db, bank_id, prior, values, meta):
    changed = [v for old, v in zip(prior, values) if old != v]
    # Free any stems moving between slots before applying the new UNIQUE(bank_id,stem) values.
    stems_by_slot = {v[1]: v[0] for v in prior}
    for v in changed:
        prev_slot = stems_by_slot.get(v[1])
        if prev_slot is not None and prev_slot != v[0]:
            db.execute("UPDATE lecture_quiz_questions SET stem=? WHERE bank_id=? AND slot=?",
                       (f"\0revision-{prev_slot}", bank_id, prev_slot))
    db.executemany(
        """UPDATE lecture_quiz_questions SET stem=?,options=?,correct_index=?,explanation=?,
           evidence_ms=?,evidence_quote=?,concept=?,stimulus=? WHERE bank_id=? AND slot=?""",
        [(*v[1:], bank_id, v[0]) for v in changed],
    )
    db.execute("UPDATE lecture_quiz_banks SET source_hash=?,generator_model=?,prompt_version=? WHERE id=?",
               (*meta, bank_id))


def import_banks(database, folder, sources, dry_run, revise_from=None):
    """Verify the whole set before one atomic import. Re-runs preserve IDs and history."""
    columns = (
        "slot,stem,options,correct_index,explanation,evidence_ms,evidence_quote,concept,stimulus"
    )
    for source in sources:
        refuse_private(source)
    ready = checked_banks(folder, sources)
    originals = {}
    if revise_from is not None:
        for src, old in checked_banks(revise_from, sources):
            originals[name(src)] = (question_values(old), (old["source_hash"], old["model"], old["prompt_version"]))
    db = open_readonly(database) if dry_run else connect(database, "rw")
    new_count = matches = 0
    try:
        db.execute("PRAGMA foreign_keys=ON")
        db.execute("BEGIN" if dry_run else "BEGIN IMMEDIATE")
        for source, bank in ready:
            column = "shared_transcript_id"
            source_id = source[column]
            row = db.execute(
                "SELECT course_code,session_no,source_url,cues FROM shared_lecture_transcripts WHERE id=?",
                (source_id,),
            ).fetchone()
            if (
                not row
                or [row[0], row[1], row[2]]
                != [bank["course_code"], bank["session_no"], bank["source_url"]]
                or source_hash(canonical_cues(json.loads(row[3])))
                != bank["source_hash"]
            ):
                raise ValueError(f"Transcript changed before import of {name(source)}")
            existing = db.execute(
                f"SELECT id,source_hash,generator_model,prompt_version FROM lecture_quiz_banks WHERE {column}=?",
                (source_id,),
            ).fetchone()
            values = question_values(bank)
            meta = (bank["source_hash"], bank["model"], bank["prompt_version"])
            if existing:
                prior = db.execute(
                    f"SELECT {columns} FROM lecture_quiz_questions WHERE bank_id=? ORDER BY slot",
                    (existing[0],),
                ).fetchall()
                if existing[1:] == meta and prior == values:
                    matches += 1
                    continue
                if revise_from is not None:
                    if (prior, existing[1:]) != originals[name(source)]:
                        raise ValueError(f"Published bank differs from the reviewed baseline for {name(source)}")
                    if not dry_run:
                        update_revision(db, existing[0], prior, values, meta)
                    new_count += 1
                    continue
                # Replacing IDs referenced by an attempt would erase scores and missed-question history.
                used = db.execute(
                    "SELECT 1 FROM lecture_quiz_items i JOIN lecture_quiz_questions q ON q.id=i.question_id WHERE q.bank_id=? LIMIT 1",
                    (existing[0],),
                ).fetchone()
                if used:
                    raise ValueError(
                        f"Question bank {name(source)} has student attempts and different published questions"
                    )
                if not dry_run:
                    db.execute(
                        "DELETE FROM lecture_quiz_banks WHERE id=?", (existing[0],)
                    )
            if not dry_run:
                bank_id = db.execute(
                    f"INSERT INTO lecture_quiz_banks({column},source_hash,generator_model,prompt_version) VALUES (?,?,?,?)",
                    (source_id, *meta),
                ).lastrowid
                db.executemany(
                    f"INSERT INTO lecture_quiz_questions(bank_id,{columns}) VALUES (?,?,?,?,?,?,?,?,?,?)",
                    ((bank_id, *v) for v in values),
                )
            new_count += 1
        if dry_run:
            db.rollback()
        else:
            db.commit()
    finally:
        db.close()
    verb = "would install" if dry_run else "installed"
    print(
        f"{verb} {new_count} banks; {matches} identical; {len(ready) * SIZE} questions verified"
    )
    return new_count, matches


def process_source(action, source, output, repairs, focus_repairs=None):
    refuse_private(source)  # before any file, lock or model call
    with bank_lock(output, name(source)):
        if action == "polish":
            return polish(source, output)
        return generate(source, output, repairs, focus_repairs)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("action", choices=["generate", "polish", "check", "import", "cues"])
    source = p.add_mutually_exclusive_group(required=True)
    source.add_argument("--notes-folder", type=Path)
    source.add_argument("--database", type=Path)
    p.add_argument("--output", type=Path)
    p.add_argument("--workers", type=int, default=6)
    p.add_argument("--only", action="append", help="Name, e.g. MGT3204_L01 or ACC1102_L04_R")
    p.add_argument(
        "--repairs",
        type=Path,
        help='JSON object {bank_name: {"1":"review reason", "f3":"review reason", ...}}; rebuild only '
        'listed slots; "f<N>" asks for a question on flagged point N the review found uncovered',
    )
    p.add_argument(
        "--dry-run", action="store_true", help="Validate import without writing"
    )
    p.add_argument("--revise-from", type=Path, metavar="ORIGINAL_BANKS",
                   help="Update reviewed items at their existing lecture/slot and preserve attempts; compare the original banks before writing")
    p.add_argument("--local-qwen", action="store_true",
                   help="Use locally hosted Qwen 4 35B-A3B (http://127.0.0.1:9095, model='qwen4-worker') instead of DeepSeek ($0 API cost)")
    args = p.parse_args()
    global USE_LOCAL_QWEN
    if args.local_qwen:
        USE_LOCAL_QWEN = True
    if args.action != "cues" and not args.output:
        p.error("--output is required")
    if args.revise_from and args.action != "import":
        p.error("--revise-from applies only to import")
    if args.dry_run and args.action != "import":
        p.error("--dry-run applies only to import")
    if args.repairs and args.action != "generate":
        p.error("--repairs applies only to generation")
    sources = read_sources(args.notes_folder, args.database)
    if args.only:
        wanted = set(args.only)
        sources = [s for s in sources if name(s) in wanted]
        if args.action != "cues" and {name(s) for s in sources} != wanted:
            p.error("unknown source in --only")
    if args.action == "cues":
        for s in sources:
            refuse_private(s)
        print(compact({"sessions": [{"name": name(s), "url": s["source_url"], "cues": s["cues"]} for s in sources]}))
        return
    if args.action in ("generate", "polish"):
        repairs = json.loads(args.repairs.read_text()) if args.repairs else {}
        if args.repairs:
            if not isinstance(repairs, dict) or any(
                not isinstance(slots, dict)
                or any(
                    (str(k) not in {str(n) for n in range(1, SIZE + 1)} and not re.fullmatch(r"f[1-9]\d*", str(k)))
                    or not isinstance(v, str)
                    for k, v in slots.items()
                )
                for slots in repairs.values()
            ):
                p.error("invalid repair list or slot")
            if not set(repairs).issubset({name(s) for s in sources}):
                p.error("unknown repair source")
            sources = [s for s in sources if name(s) in repairs]
        if not USE_LOCAL_QWEN and not os.environ.get("DEEPSEEK_API_KEY"):
            p.error("set DEEPSEEK_API_KEY (or pass --local-qwen) for generation")
        failures = []
        with ThreadPoolExecutor(max_workers=max(1, min(args.workers, 24))) as pool:
            jobs = {
                pool.submit(
                    process_source,
                    args.action,
                    s,
                    args.output,
                    {int(k): v for k, v in repairs.get(name(s), {}).items() if not str(k).startswith("f")},
                    {int(k[1:]): v for k, v in repairs.get(name(s), {}).items() if str(k).startswith("f")},
                ): name(s)
                for s in sources
            }
            for future in as_completed(jobs):
                try:
                    print(jobs[future], future.result(), flush=True)
                except Exception as err:
                    failures.append(jobs[future])
                    print(jobs[future], type(err).__name__, str(err), flush=True)
        if failures:
            raise SystemExit(f"Failed: {', '.join(failures)}")
    elif args.action == "check":
        for source, bank in checked_banks(args.output, sources):
            if "focus_points" in bank:
                print(name(source), focus_line(bank))
        print(f"Verified {len(sources)} banks, {len(sources) * SIZE} questions")
    else:
        if not args.database:
            p.error("import requires --database")
        import_banks(args.database, args.output, sources, args.dry_run, args.revise_from)


if __name__ == "__main__":
    main()
