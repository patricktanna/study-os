-- Migration 064: fixes from the privacy review (owner 2026-12-02, decisions 2, 4(a), 4(e), 5).

-- (1) AI cost records are not linked to anyone (decision 1: "AI cost records not linked to her").
-- Since the privacy work the gateway writes no user_id (ai.ts logUsage); rows written before it still
-- carry one. Unlink them all now, rather than waiting for the 90 days (retention.ts).
UPDATE ai_usage SET user_id = NULL WHERE user_id IS NOT NULL;

-- (2) Deleting a note deletes the quiz questions made from that note alone (notes.ts deleteNote).
-- Before this update, a quiz made from a WHOLE COURSE of several notes was stored with the first
-- note's id, so deleting that one note would have deleted the whole course quiz with her answers,
-- flashcards and review history. The table cannot tell those rows apart from a quiz of one note, so
-- every question whose note shares its course with another of her notes is unlinked from its note
-- (kept, as a course quiz is). A quiz from a note that is alone in its course is unaffected.
UPDATE questions SET note_id = NULL
WHERE note_id IS NOT NULL AND EXISTS (
  SELECT 1 FROM notes n JOIN notes o ON o.user_id = n.user_id AND o.course_code = n.course_code AND o.id <> n.id
  WHERE n.id = questions.note_id
);

-- (3) Which "generation" of her data the account is on (decision 4(a)). Reset account raises it, and
-- every signed-in answer carries it (accountHeader.ts), so an offline copy of Today or the flashcards
-- made before a Reset, on another of her devices, is deleted and never shown (client/src/offlineCopy.ts).
ALTER TABLE users ADD COLUMN data_epoch INTEGER NOT NULL DEFAULT 0;
