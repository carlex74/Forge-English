import os
import sys
import unittest
from datetime import datetime, timedelta

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

import spacy
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

from database import Base
from models import Word, UserVocabularyProgress, ExerciseLog
from providers import SQLiteDataProvider
from srs.algorithm import compute_quality, calculate_sm2, normalize_word
from srs.service import SRSService


class TestSM2Algorithm(unittest.TestCase):
    def test_normalize_word_strips_punctuation_and_lowercases(self):
        self.assertEqual(normalize_word("  Running! "), "running")
        self.assertEqual(normalize_word("Don't."), "don't")

    def test_compute_quality_automatic_scoring(self):
        self.assertEqual(compute_quality(is_correct=False, hints_used=0), 1)
        self.assertEqual(compute_quality(is_correct=False, hints_used=2), 0)
        self.assertEqual(compute_quality(is_correct=True, hints_used=0, response_time_ms=3000, mode="fill"), 5)
        self.assertEqual(compute_quality(is_correct=True, hints_used=0, response_time_ms=11000, mode="fill"), 4)
        self.assertEqual(compute_quality(is_correct=True, hints_used=1, response_time_ms=4000, mode="fill"), 3)
        self.assertEqual(compute_quality(is_correct=True, hints_used=0, response_time_ms=25000, mode="fill"), 3)

    def test_sm2_progression_and_mastery(self):
        now = datetime(2026, 12, 23, 12, 0, 0)

        # 1st successful review
        r1 = calculate_sm2(repetitions=0, interval_days=0.0, ease_factor=2.5, quality=5, lapses=0, now=now)
        self.assertEqual(r1.repetitions, 1)
        self.assertEqual(r1.interval_days, 1.0)
        self.assertAlmostEqual(r1.ease_factor, 2.6, places=2)
        self.assertEqual(r1.status, "learning")
        self.assertEqual(r1.next_review_at, now + timedelta(days=1))

        # 2nd successful review
        r2 = calculate_sm2(repetitions=r1.repetitions, interval_days=r1.interval_days, ease_factor=r1.ease_factor, quality=4, lapses=0, now=now)
        self.assertEqual(r2.repetitions, 2)
        self.assertEqual(r2.interval_days, 6.0)
        self.assertEqual(r2.status, "review")

        # 3rd successful review
        r3 = calculate_sm2(repetitions=r2.repetitions, interval_days=r2.interval_days, ease_factor=r2.ease_factor, quality=5, lapses=0, now=now)
        self.assertEqual(r3.repetitions, 3)
        self.assertGreater(r3.interval_days, 14.0)

        # 4th successful review -> crosses 21 days -> mastered
        r4 = calculate_sm2(repetitions=r3.repetitions, interval_days=r3.interval_days, ease_factor=r3.ease_factor, quality=5, lapses=0, now=now)
        self.assertEqual(r4.repetitions, 4)
        self.assertGreaterEqual(r4.interval_days, 21.0)
        self.assertEqual(r4.status, "mastered")

    def test_sm2_lapse_resets_interval_and_respects_ease_floor(self):
        now = datetime(2026, 12, 23, 12, 0, 0)
        res = calculate_sm2(repetitions=5, interval_days=30.0, ease_factor=1.35, quality=0, lapses=2, now=now)
        self.assertEqual(res.repetitions, 0)
        self.assertEqual(res.interval_days, 0.0)
        self.assertEqual(res.lapses, 3)
        self.assertEqual(res.status, "learning")
        self.assertGreaterEqual(res.ease_factor, 1.3)
        self.assertEqual(res.next_review_at, now + timedelta(minutes=10))


class TestSRSService(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.nlp = spacy.load("en_core_web_lg")

    def setUp(self):
        self.engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
        Base.metadata.create_all(bind=self.engine)
        self.Session = sessionmaker(bind=self.engine)
        with self.engine.begin() as conn:
            conn.execute(
                text(
                    """
                    CREATE VIRTUAL TABLE sentences_fts USING fts5(
                        original_sentence,
                        content='sentences',
                        content_rowid='id_sentence',
                        tokenize='unicode61'
                    );
                    """
                )
            )
            conn.execute(
                text(
                    """
                    INSERT INTO sentences (id_sentence, original_sentence, traduced_sentence) VALUES
                    (1, 'We must protect the forest from fire.', 'Debemos proteger el bosque del fuego.'),
                    (2, 'Heavy rain helped protect the valley.', 'La lluvia intensa ayudó a proteger el valle.'),
                    (3, 'The musicians played a lovely melody.', 'Los músicos tocaron una hermosa melodía.');
                    """
                )
            )
            conn.execute(text("INSERT INTO sentences_fts(sentences_fts) VALUES('rebuild');"))

        session = self.Session()
        try:
            session.add(Word(id=101, word="protect"))
            session.commit()
        finally:
            session.close()

        self.provider = SQLiteDataProvider(session_factory=self.Session)
        self.service = SRSService()

    def tearDown(self):
        self.engine.dispose()

    def test_record_attempt_links_dictionary_word_and_creates_log(self):
        now = datetime(2026, 12, 23, 10, 0, 0)
        db = self.Session()
        try:
            summary = self.service.record_attempt(
                db=db,
                target_word="protect",
                lemma="protect",
                user_answer="protect",
                is_correct=True,
                sentence_id=1,
                exercise_mode="fill",
                difficulty="sencilla",
                hints_used=0,
                response_time_ms=4000,
                now=now,
            )
            self.assertEqual(summary["word"], "protect")
            self.assertEqual(summary["quality"], 5)
            self.assertTrue(summary["is_new_word"])

            prog = db.query(UserVocabularyProgress).filter_by(word_text="protect").one()
            self.assertEqual(prog.word_id, 101)
            self.assertEqual(prog.correct_count, 1)
            self.assertEqual(prog.repetitions, 1)

            logs = db.query(ExerciseLog).all()
            self.assertEqual(len(logs), 1)
            self.assertEqual(logs[0].progress_id, prog.id)
            self.assertEqual(logs[0].sentence_id, 1)
        finally:
            db.close()

    def test_record_attempt_works_when_word_not_in_dictionary(self):
        now = datetime(2026, 12, 23, 10, 0, 0)
        db = self.Session()
        try:
            summary = self.service.record_attempt(
                db=db,
                target_word="melody",
                lemma="melody",
                user_answer="melodie",
                is_correct=False,
                sentence_id=3,
                exercise_mode="fill",
                difficulty="dificil",
                hints_used=0,
                response_time_ms=7000,
                now=now,
            )
            self.assertEqual(summary["word"], "melody")
            self.assertEqual(summary["quality"], 1)
            prog = db.query(UserVocabularyProgress).filter_by(word_text="melody").one()
            self.assertIsNone(prog.word_id)
            self.assertEqual(prog.lapses, 1)
            self.assertEqual(prog.incorrect_count, 1)
        finally:
            db.close()

    def test_select_next_srs_exercise_prioritizes_due_word_and_avoids_recent_sentence(self):
        yesterday = datetime(2026, 12, 22, 10, 0, 0)
        today = datetime(2026, 12, 23, 12, 0, 0)
        db = self.Session()
        try:
            # Failed 'protect' yesterday on sentence 1 -> due today!
            self.service.record_attempt(
                db=db,
                target_word="protect",
                lemma="protect",
                user_answer="protec",
                is_correct=False,
                sentence_id=1,
                exercise_mode="fill",
                difficulty="sencilla",
                hints_used=0,
                response_time_ms=5000,
                now=yesterday,
            )

            result = self.service.select_next_srs_exercise(
                db=db,
                data_provider=self.provider,
                spacy_model=self.nlp,
                mode="fill",
                now=today,
            )
            self.assertTrue(result["srs_meta"]["is_review"])
            self.assertEqual(result["srs_meta"]["word"], "protect")
            self.assertEqual(result["id_sentence"], 2)  # Avoided sentence 1!
            self.assertEqual(result["exercise"]["target_word"].lower(), "protect")
        finally:
            db.close()

    def test_select_next_srs_exercise_falls_back_when_nothing_due(self):
        today = datetime(2026, 12, 23, 12, 0, 0)
        db = self.Session()
        try:
            result = self.service.select_next_srs_exercise(
                db=db,
                data_provider=self.provider,
                spacy_model=self.nlp,
                mode="choice",
                now=today,
            )
            self.assertFalse(result["srs_meta"]["is_review"])
            self.assertEqual(result["srs_meta"]["due_count"], 0)
            self.assertIn("options", result["exercise"])
        finally:
            db.close()

    def test_dashboard_stats_computes_streak_accuracy_and_due_counts(self):
        d1 = datetime(2026, 12, 21, 10, 0, 0)
        d2 = datetime(2026, 12, 22, 11, 0, 0)
        d3 = datetime(2026, 12, 23, 12, 0, 0)
        db = self.Session()
        try:
            self.service.record_attempt(
                db=db, target_word="protect", lemma="protect", user_answer="protect",
                is_correct=True, sentence_id=1, exercise_mode="fill", difficulty="sencilla",
                hints_used=0, response_time_ms=4000, now=d1
            )
            self.service.record_attempt(
                db=db, target_word="melody", lemma="melody", user_answer="wrong",
                is_correct=False, sentence_id=3, exercise_mode="listen", difficulty="dificil",
                hints_used=1, response_time_ms=9000, now=d2
            )
            self.service.record_attempt(
                db=db, target_word="forest", lemma="forest", user_answer="forest",
                is_correct=True, sentence_id=1, exercise_mode="choice", difficulty="srs",
                hints_used=0, response_time_ms=3000, now=d3
            )

            stats = self.service.get_dashboard_stats(db=db, days=7, now=d3)
            self.assertEqual(stats["kpis"]["current_streak_days"], 3)
            self.assertEqual(stats["kpis"]["longest_streak_days"], 3)
            self.assertEqual(stats["kpis"]["total_exercises"], 3)
            self.assertEqual(stats["kpis"]["total_tracked_words"], 3)
            self.assertAlmostEqual(stats["kpis"]["overall_accuracy"], 66.7, places=1)
            self.assertGreaterEqual(stats["kpis"]["due_today"], 2)  # protect (due d2) & melody (due d3)
            self.assertEqual(len(stats["daily_activity"]), 7)
            self.assertEqual(len(stats["upcoming_reviews"]), 7)
        finally:
            db.close()


if __name__ == "__main__":
    unittest.main()
