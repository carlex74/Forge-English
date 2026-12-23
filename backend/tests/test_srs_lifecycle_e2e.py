import os
import sys
import time
import unittest
from datetime import datetime, timedelta

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

import spacy
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

from database import Base, DB_PATH
from models import ExerciseLog, Sentence, UserVocabularyProgress, Word
from providers import SQLiteDataProvider
from composer.composer_engine import Composer
from composer.factory import CriteriaType, StrategyContext
from composer.generators import ExerciseType
from srs.service import SRSService


class TestSRSLifecycleAndEdgeCases(unittest.TestCase):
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
                    (1, 'She walked slowly along the quiet beach.', 'Ella caminó lentamente por la playa tranquila.'),
                    (2, 'They enjoy walking together every morning.', 'Ellos disfrutan caminar juntos todas las mañanas.'),
                    (3, 'We decided to build a wooden bridge.', 'Decidimos construir un puente de madera.'),
                    (4, 'Engineers build safe houses for families.', 'Los ingenieros construyen casas seguras para familias.'),
                    (5, 'A gentle breeze cooled the summer evening.', 'Una brisa suave refrescó la tarde de verano.'),
                    (6, 'Short ok.', 'Corto ok.'),
                    (7, 'The bright lantern illuminated the narrow alley.', 'La linterna brillante iluminó el callejón estrecho.');
                    """
                )
            )
            conn.execute(text("INSERT INTO sentences_fts(sentences_fts) VALUES('rebuild');"))

        self.provider = SQLiteDataProvider(session_factory=self.Session)
        self.service = SRSService()

    def tearDown(self):
        self.engine.dispose()

    def test_full_sm2_lifecycle_from_failure_to_mastery_and_relapse(self):
        """Simula semanas de repaso: fallo -> aprendizaje -> repaso -> dominio -> olvido y recuperación."""
        db = self.Session()
        try:
            t0 = datetime(2026, 12, 1, 9, 0, 0)

            # Día 0: fallo inicial
            s0 = self.service.record_attempt(
                db=db, target_word="bridge", lemma="bridge", user_answer="brige",
                is_correct=False, sentence_id=3, exercise_mode="fill",
                hints_used=0, response_time_ms=9000, now=t0,
            )
            self.assertEqual(s0["status"], "learning")
            self.assertEqual(s0["repetitions"], 0)
            self.assertEqual(s0["interval_days"], 0.0)
            self.assertEqual(s0["lapses"], 1)
            self.assertGreaterEqual(s0["ease_factor"], 2.4)

            # Día 1: acierto con pista (q=3) -> rep=1, intervalo=1 día
            t1 = t0 + timedelta(days=1)
            s1 = self.service.record_attempt(
                db=db, target_word="bridge", lemma="bridge", user_answer="bridge",
                is_correct=True, sentence_id=3, exercise_mode="fill",
                hints_used=1, response_time_ms=6000, now=t1,
            )
            self.assertEqual(s1["quality"], 3)
            self.assertEqual(s1["repetitions"], 1)
            self.assertEqual(s1["interval_days"], 1.0)
            self.assertEqual(s1["status"], "learning")

            # Día 2: acierto normal sin pistas (q=4) -> rep=2, intervalo=6 días, status=review
            t2 = t1 + timedelta(days=1)
            s2 = self.service.record_attempt(
                db=db, target_word="bridge", lemma="bridge", user_answer="bridge",
                is_correct=True, sentence_id=3, exercise_mode="fill",
                hints_used=0, response_time_ms=10000, now=t2,
            )
            self.assertEqual(s2["quality"], 4)
            self.assertEqual(s2["repetitions"], 2)
            self.assertEqual(s2["interval_days"], 6.0)
            self.assertEqual(s2["status"], "review")

            # Día 8: acierto rápido (q=5) -> rep=3, intervalo = round(6 * EF, 2)
            t3 = t2 + timedelta(days=6)
            s3 = self.service.record_attempt(
                db=db, target_word="bridge", lemma="bridge", user_answer="bridge",
                is_correct=True, sentence_id=3, exercise_mode="fill",
                hints_used=0, response_time_ms=3000, now=t3,
            )
            self.assertEqual(s3["quality"], 5)
            self.assertEqual(s3["repetitions"], 3)
            self.assertGreater(s3["interval_days"], 6.0)

            # Siguiente repaso rápido (q=5) -> rep=4, intervalo >= 21 -> mastered!
            t4 = t3 + timedelta(days=s3["interval_days"])
            s4 = self.service.record_attempt(
                db=db, target_word="bridge", lemma="bridge", user_answer="bridge",
                is_correct=True, sentence_id=3, exercise_mode="fill",
                hints_used=0, response_time_ms=2500, now=t4,
            )
            self.assertEqual(s4["repetitions"], 4)
            self.assertGreaterEqual(s4["interval_days"], 21.0)
            self.assertEqual(s4["status"], "mastered")

            # Olvido posterior (relapse): reinicia repeticiones e intervalo, incrementa lapses y mantiene piso EF >= 1.3
            t5 = t4 + timedelta(days=s4["interval_days"])
            s5 = self.service.record_attempt(
                db=db, target_word="bridge", lemma="bridge", user_answer="wrong",
                is_correct=False, sentence_id=3, exercise_mode="fill",
                hints_used=2, response_time_ms=15000, now=t5,
            )
            self.assertEqual(s5["quality"], 0)
            self.assertEqual(s5["repetitions"], 0)
            self.assertEqual(s5["interval_days"], 0.0)
            self.assertEqual(s5["status"], "learning")
            self.assertEqual(s5["lapses"], 2)
            self.assertGreaterEqual(s5["ease_factor"], 1.3)

            # Confirmar que hubo exactamente 1 fila de progreso y 6 eventos en el log
            self.assertEqual(db.query(UserVocabularyProgress).count(), 1)
            self.assertEqual(db.query(ExerciseLog).count(), 6)
        finally:
            db.close()

    def test_due_queue_priority_orders_by_oldest_due_then_lowest_ease_factor(self):
        """Verifica orden exacto de prioridad: más vencida primero; en empate, menor ease_factor primero; futuras excluidas."""
        db = self.Session()
        try:
            now = datetime(2026, 12, 23, 12, 0, 0)
            db.add_all(
                [
                    UserVocabularyProgress(
                        word_text="word_a", status="review", ease_factor=2.5,
                        next_review_at=now - timedelta(days=3), created_at=now, updated_at=now,
                    ),
                    UserVocabularyProgress(
                        word_text="word_b", status="learning", ease_factor=1.5,
                        next_review_at=now - timedelta(days=1), created_at=now, updated_at=now,
                    ),
                    UserVocabularyProgress(
                        word_text="word_c", status="learning", ease_factor=1.8,
                        next_review_at=now - timedelta(days=3), created_at=now, updated_at=now,
                    ),
                    UserVocabularyProgress(
                        word_text="word_future", status="review", ease_factor=1.3,
                        next_review_at=now + timedelta(days=1), created_at=now, updated_at=now,
                    ),
                ]
            )
            db.commit()

            due = self.service.get_due_words(db=db, limit=10, now=now)
            ordered_words = [item.word_text for item in due]
            self.assertEqual(ordered_words, ["word_c", "word_a", "word_b"])
            self.assertEqual(self.service.count_due_words(db=db, until=now), 3)
        finally:
            db.close()

    def test_inflected_forms_share_single_canonical_progress_row(self):
        """'walked' y 'walking' con lemma 'walk' actualizan la misma tarjeta SRS pero conservan target_word exacto en el log."""
        db = self.Session()
        try:
            t1 = datetime(2026, 12, 20, 10, 0, 0)
            t2 = datetime(2026, 12, 21, 10, 0, 0)

            self.service.record_attempt(
                db=db, target_word="walked", lemma="walk", user_answer="walked",
                is_correct=True, sentence_id=1, exercise_mode="fill", now=t1,
            )
            self.service.record_attempt(
                db=db, target_word="walking", lemma="walk", user_answer="walking",
                is_correct=True, sentence_id=2, exercise_mode="listen", now=t2,
            )

            rows = db.query(UserVocabularyProgress).all()
            self.assertEqual(len(rows), 1)
            self.assertEqual(rows[0].word_text, "walk")
            self.assertEqual(rows[0].repetitions, 2)
            self.assertEqual(rows[0].correct_count, 2)

            logs = db.query(ExerciseLog).order_by(ExerciseLog.id.asc()).all()
            self.assertEqual([l.target_word for l in logs], ["walked", "walking"])
            self.assertEqual([l.lemma for l in logs], ["walk", "walk"])
        finally:
            db.close()

    def test_select_next_skips_unmatchable_due_word_and_serves_next_valid_word(self):
        """Si la primera palabra vencida no tiene oración válida (inexistente o <3 palabras), salta limpiamente a la siguiente."""
        db = self.Session()
        try:
            now = datetime(2026, 12, 23, 12, 0, 0)
            db.add_all(
                [
                    UserVocabularyProgress(
                        word_text="nonexistentword", status="learning", ease_factor=1.5,
                        next_review_at=now - timedelta(days=5), created_at=now, updated_at=now,
                    ),
                    UserVocabularyProgress(
                        word_text="short", status="learning", ease_factor=1.6,
                        next_review_at=now - timedelta(days=4), created_at=now, updated_at=now,
                    ),
                    UserVocabularyProgress(
                        word_text="breeze", status="learning", ease_factor=2.2,
                        next_review_at=now - timedelta(days=2), created_at=now, updated_at=now,
                    ),
                ]
            )
            db.commit()

            result = self.service.select_next_srs_exercise(
                db=db, data_provider=self.provider, spacy_model=self.nlp, mode="fill", now=now,
            )
            self.assertTrue(result["srs_meta"]["is_review"])
            self.assertEqual(result["srs_meta"]["word"], "breeze")
            self.assertEqual(result["exercise"]["target_word"].lower(), "breeze")
            self.assertEqual(result["id_sentence"], 5)
        finally:
            db.close()

    def test_select_next_supports_all_exercise_modes(self):
        """Verifica generación de repaso SRS en modos fill, choice y listen."""
        db = self.Session()
        try:
            now = datetime(2026, 12, 23, 12, 0, 0)
            db.add(
                UserVocabularyProgress(
                    word_text="lantern", status="learning", ease_factor=2.1,
                    next_review_at=now - timedelta(hours=2), created_at=now, updated_at=now,
                )
            )
            db.commit()

            for mode, expected_type in [
                ("fill", ExerciseType.COMPLETE_SENTENCE.value),
                ("choice", ExerciseType.MULTIPLE_CHOICE.value),
                ("listen", ExerciseType.AUDIO_COMPLETION.value),
            ]:
                res = self.service.select_next_srs_exercise(
                    db=db, data_provider=self.provider, spacy_model=self.nlp, mode=mode, now=now,
                )
                self.assertTrue(res["srs_meta"]["is_review"])
                self.assertEqual(res["exercise"]["type"], expected_type)
                self.assertEqual(res["exercise"]["target_word"].lower(), "lantern")
                if mode == "choice":
                    self.assertIn("options", res["exercise"])
                    self.assertIn("lantern", [o.lower() for o in res["exercise"]["options"]])
        finally:
            db.close()

    def test_streaks_and_upcoming_review_forecast_edge_cases(self):
        """Verifica racha activa desde ayer, racha rota tras 2 días y buckets del pronóstico de 7 días."""
        db = self.Session()
        try:
            today = datetime(2026, 12, 23, 14, 0, 0)
            # Practicó hace 3, 2 y 1 días (ayer) -> hoy todavía no practicó, racha debe seguir en 3
            for delta in [3, 2, 1]:
                ts = today - timedelta(days=delta)
                # Dos ejercicios el mismo día solo deben contar como 1 día de racha
                for _ in range(2):
                    db.add(
                        ExerciseLog(
                            target_word="build", lemma="build", user_answer="build",
                            is_correct=True, quality=5, exercise_mode="fill",
                            difficulty="srs", hints_used=0, created_at=ts,
                        )
                    )

            # Configurar pronóstico: 1 vencida ayer + 1 hoy -> Hoy=2; 1 mañana -> Mañana=1; 1 en +4d; 1 en +15d (fuera)
            db.add_all(
                [
                    UserVocabularyProgress(word_text="w_overdue", status="learning", next_review_at=today - timedelta(days=1), created_at=today, updated_at=today),
                    UserVocabularyProgress(word_text="w_today", status="learning", next_review_at=today + timedelta(hours=2), created_at=today, updated_at=today),
                    UserVocabularyProgress(word_text="w_tomorrow", status="review", next_review_at=today + timedelta(days=1), created_at=today, updated_at=today),
                    UserVocabularyProgress(word_text="w_day4", status="review", next_review_at=today + timedelta(days=4), created_at=today, updated_at=today),
                    UserVocabularyProgress(word_text="w_far", status="mastered", next_review_at=today + timedelta(days=15), created_at=today, updated_at=today),
                ]
            )
            db.commit()

            stats = self.service.get_dashboard_stats(db=db, days=7, now=today)
            self.assertEqual(stats["kpis"]["current_streak_days"], 3)
            self.assertEqual(stats["kpis"]["longest_streak_days"], 3)
            self.assertEqual(stats["kpis"]["due_today"], 2)
            self.assertEqual(stats["kpis"]["overdue_now"], 1)

            forecast = stats["upcoming_reviews"]
            self.assertEqual(forecast[0]["label"], "Hoy")
            self.assertEqual(forecast[0]["due_count"], 2)
            self.assertEqual(forecast[1]["label"], "Mañana")
            self.assertEqual(forecast[1]["due_count"], 1)
            self.assertEqual(forecast[4]["due_count"], 1)
            self.assertEqual(sum(day["due_count"] for day in forecast), 4)  # w_far excluida

            # Si avanzamos 2 días sin practicar, la racha actual cae a 0 pero longest permanece en 3
            stats_later = self.service.get_dashboard_stats(db=db, days=7, now=today + timedelta(days=2))
            self.assertEqual(stats_later["kpis"]["current_streak_days"], 0)
            self.assertEqual(stats_later["kpis"]["longest_streak_days"], 3)
        finally:
            db.close()

    def test_sqlite_provider_like_fallback_without_fts_table(self):
        """Si una DB SQLite no tiene `sentences_fts`, `get_sentence_by_word` funciona igual con fallback LIKE."""
        plain_engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
        Base.metadata.create_all(bind=plain_engine)
        PlainSession = sessionmaker(bind=plain_engine)
        try:
            s = PlainSession()
            try:
                s.add(Sentence(id_sentence=10, original_sentence="The silver compass points north.", traduced_sentence="La brújula plateada apunta al norte."))
                s.commit()
            finally:
                s.close()

            provider = SQLiteDataProvider(session_factory=PlainSession)
            found = provider.get_sentence_by_word("compass")
            self.assertIsNotNone(found)
            self.assertEqual(found["id_sentence"], 10)
            # No debe coincidir por subcadena parcial ('pass' no es palabra completa en 'compass')
            self.assertIsNone(provider.get_sentence_by_word("pass"))
        finally:
            plain_engine.dispose()

    def test_readonly_real_db_fts5_and_composer_smoke(self):
        """Prueba de humo de solo lectura sobre db/app.db real: valida FTS5 + Composer en milisegundos."""
        if not os.path.exists(DB_PATH):
            self.skipTest("db/app.db no existe en el entorno actual.")

        provider = SQLiteDataProvider()
        for word in ["important", "decide", "quickly", "beautiful"]:
            t0 = time.perf_counter()
            sentence = provider.get_sentence_by_word(word)
            elapsed_ms = (time.perf_counter() - t0) * 1000

            self.assertIsNotNone(sentence, f"No se encontró oración en db/app.db para '{word}'")
            self.assertLess(elapsed_ms, 250.0, f"Búsqueda FTS5 demasiado lenta para '{word}': {elapsed_ms:.1f} ms")

            composer = Composer(self.nlp, StrategyContext(CriteriaType.TARGET_WORD, target_word=word))
            ex = composer.generate_from_text(
                original_sentence=sentence["original_sentence"],
                traduced_sentence=sentence["traduced_sentence"],
                exercise_type=ExerciseType.COMPLETE_SENTENCE,
            )
            self.assertIn("___", ex["masked_sentence"])
            self.assertTrue(
                ex["target_word"].lower() == word or ex["lemma"].lower() == word,
                f"Palabra oculta inesperada: target={ex['target_word']}, lemma={ex['lemma']}",
            )


if __name__ == "__main__":
    unittest.main()
