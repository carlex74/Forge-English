import os
import sys
import unittest
from datetime import datetime, timedelta

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

import spacy
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

from database import Base
from models import UserVocabularyProgress
from composer.composer_engine import Composer
from composer.factory import CriteriaType, StrategyContext
from composer.generators import ExerciseType
from srs import algorithm as srs_algo
from srs.algorithm import (
    DEFAULT_EASE_FACTOR,
    MIN_EASE_FACTOR,
    calculate_sm2,
    compute_quality,
)
MAX_EASE_FACTOR = getattr(srs_algo, "MAX_EASE_FACTOR", 3.5)
MAX_INTERVAL_DAYS = getattr(srs_algo, "MAX_INTERVAL_DAYS", 365.0)
RELEARNING_MINUTES = getattr(srs_algo, "RELEARNING_MINUTES", 10)
from srs.service import SRSService


class TestSRSAlgorithmMathematicalAudit(unittest.TestCase):
    """Pruebas rigurosas de propiedades matemáticas y pedagógicas del algoritmo SM-2."""

    def test_failed_card_does_not_cause_ease_hell_on_first_mistakes(self):
        """
        Fallar una palabra nueva no debe desplomar ease_factor en -0.80/-0.54 (anti-ease-hell).
        Solo un olvido tras haber aprendido la palabra penaliza suavemente (-0.20) con piso 1.3.
        """
        now = datetime(2026, 12, 23, 12, 0, 0)

        # Palabra nueva fallada (repetitions=0): no debe desplomar EF
        r_new_fail = calculate_sm2(
            repetitions=0, interval_days=0.0, ease_factor=2.5, quality=0, lapses=0, now=now
        )
        self.assertGreaterEqual(r_new_fail.ease_factor, 2.3)

        # Palabra ya aprendida fallada (repetitions=3): penalización suave (-0.20), nunca -0.80
        r_lapse = calculate_sm2(
            repetitions=3, interval_days=15.0, ease_factor=2.5, quality=1, lapses=0, now=now
        )
        self.assertAlmostEqual(r_lapse.ease_factor, 2.3, places=2)
        self.assertEqual(r_lapse.lapses, 1)
        self.assertEqual(r_lapse.repetitions, 0)

    def test_failed_card_schedules_short_relearning_step_not_full_day(self):
        """
        Una palabra fallada debe programarse en un paso corto de reaprendizaje (ej. 10 min)
        para diferenciarse de una palabra acertada (1 día) y volver a aparecer el mismo día.
        """
        now = datetime(2026, 12, 23, 12, 0, 0)
        res = calculate_sm2(
            repetitions=2, interval_days=6.0, ease_factor=2.5, quality=1, lapses=0, now=now
        )
        self.assertEqual(res.status, "learning")
        self.assertEqual(res.interval_days, 0.0)
        self.assertEqual(res.next_review_at, now + timedelta(minutes=RELEARNING_MINUTES))

    def test_early_reviews_in_same_session_do_not_inflate_interval_or_mastery(self):
        """
        Responder correctamente la misma palabra 5 veces seguidas en 10 minutos (modo aleatorio)
        NO debe inflar el intervalo ni marcar la palabra como 'mastered' sin espaciado real.
        """
        t0 = datetime(2026, 12, 23, 10, 0, 0)
        r = calculate_sm2(
            repetitions=0, interval_days=0.0, ease_factor=2.5, quality=5, lapses=0, now=t0
        )
        self.assertEqual(r.repetitions, 1)
        self.assertEqual(r.interval_days, 1.0)
        first_next_review = r.next_review_at

        # Repetir 4 veces más dentro de los siguientes 10 minutos (repaso prematuro)
        last_reviewed = t0
        for minute in [2, 4, 6, 10]:
            t_early = t0 + timedelta(minutes=minute)
            r = calculate_sm2(
                repetitions=r.repetitions,
                interval_days=r.interval_days,
                ease_factor=r.ease_factor,
                quality=5,
                lapses=r.lapses,
                now=t_early,
                last_reviewed_at=last_reviewed,
                existing_next_review_at=r.next_review_at,
            )
            last_reviewed = t_early

        # No debe haber inflado ni pasado a mastered ni acortado la fecha programada
        self.assertEqual(r.repetitions, 1)
        self.assertEqual(r.interval_days, 1.0)
        self.assertNotEqual(r.status, "mastered")
        self.assertGreaterEqual(r.next_review_at, first_next_review)

    def test_early_failure_still_triggers_lapse_and_relearning(self):
        """Incluso si la palabra aún no vencía, fallarla demuestra olvido y debe reiniciar a reaprendizaje."""
        t0 = datetime(2026, 12, 20, 10, 0, 0)
        due = t0 + timedelta(days=15)
        t_early = t0 + timedelta(days=2)

        r = calculate_sm2(
            repetitions=3,
            interval_days=15.0,
            ease_factor=2.5,
            quality=1,
            lapses=0,
            now=t_early,
            last_reviewed_at=t0,
            existing_next_review_at=due,
        )
        self.assertEqual(r.repetitions, 0)
        self.assertEqual(r.lapses, 1)
        self.assertEqual(r.status, "learning")
        self.assertEqual(r.next_review_at, t_early + timedelta(minutes=RELEARNING_MINUTES))

    def test_overdue_successful_review_grants_bounded_memory_bonus(self):
        """Recordar una palabra 20 días tarde (cuando su intervalo era 6d) otorga bonus mayor que el repaso puntual."""
        t0 = datetime(2026, 12, 1, 10, 0, 0)
        due = t0 + timedelta(days=6)

        on_time = calculate_sm2(
            repetitions=2, interval_days=6.0, ease_factor=2.5, quality=5, lapses=0,
            now=due, last_reviewed_at=t0, existing_next_review_at=due,
        )
        overdue = calculate_sm2(
            repetitions=2, interval_days=6.0, ease_factor=2.5, quality=5, lapses=0,
            now=due + timedelta(days=20), last_reviewed_at=t0, existing_next_review_at=due,
        )
        self.assertGreater(overdue.interval_days, on_time.interval_days)
        self.assertLessEqual(overdue.interval_days, MAX_INTERVAL_DAYS)

    def test_long_horizon_stability_bounds_interval_and_ease_factor(self):
        """Tras 50 aciertos consecutivos espaciados, EF e intervalo permanecen acotados sin desbordarse."""
        now = datetime(2026, 1, 1, 10, 0, 0)
        r = calculate_sm2(0, 0.0, DEFAULT_EASE_FACTOR, 5, 0, now)
        last_rev = now

        for _ in range(50):
            now = r.next_review_at
            r = calculate_sm2(
                repetitions=r.repetitions,
                interval_days=r.interval_days,
                ease_factor=r.ease_factor,
                quality=5,
                lapses=r.lapses,
                now=now,
                last_reviewed_at=last_rev,
                existing_next_review_at=r.next_review_at,
            )
            last_rev = now
            self.assertGreaterEqual(r.ease_factor, MIN_EASE_FACTOR)
            self.assertLessEqual(r.ease_factor, MAX_EASE_FACTOR)
            self.assertLessEqual(r.interval_days, MAX_INTERVAL_DAYS)

        self.assertEqual(r.status, "mastered")

    def test_monotonicity_higher_quality_never_gives_shorter_interval_or_lower_ef(self):
        """Para igual estado inicial, mayor calidad (3 < 4 < 5) siempre produce EF >= y intervalo >=."""
        now = datetime(2026, 12, 23, 12, 0, 0)
        prev = now - timedelta(days=10)
        r3 = calculate_sm2(3, 10.0, 2.3, 3, 0, now, last_reviewed_at=prev, existing_next_review_at=now)
        r4 = calculate_sm2(3, 10.0, 2.3, 4, 0, now, last_reviewed_at=prev, existing_next_review_at=now)
        r5 = calculate_sm2(3, 10.0, 2.3, 5, 0, now, last_reviewed_at=prev, existing_next_review_at=now)

        self.assertLessEqual(r3.ease_factor, r4.ease_factor)
        self.assertLessEqual(r4.ease_factor, r5.ease_factor)
        self.assertLessEqual(r3.interval_days, r4.interval_days)
        self.assertLessEqual(r4.interval_days, r5.interval_days)

    def test_listen_mode_gives_fair_time_threshold_for_audio_playback(self):
        """En modo listening, reproducir el audio consume segundos; 9.5s sin pistas debe seguir siendo calidad 5."""
        self.assertEqual(compute_quality(is_correct=True, hints_used=0, response_time_ms=9500, mode="listen"), 5)
        self.assertEqual(compute_quality(is_correct=True, hints_used=0, response_time_ms=16000, mode="listen"), 4)
        self.assertEqual(compute_quality(is_correct=True, hints_used=0, response_time_ms=28000, mode="listen"), 3)


class TestContractionAndServiceIntegrationAudit(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.nlp = spacy.load("en_core_web_lg")

    def test_target_word_strategy_handles_english_contractions(self):
        """TargetWordMaskingStrategy debe ocultar contracciones divididas por spaCy como don't o can't."""
        composer = Composer(self.nlp, StrategyContext(CriteriaType.TARGET_WORD, target_word="don't"))
        exercise = composer.generate_from_text(
            original_sentence="I don't understand this complicated chapter.",
            traduced_sentence="No entiendo este capítulo complicado.",
            exercise_type=ExerciseType.COMPLETE_SENTENCE,
        )
        self.assertEqual(exercise["target_word"].lower(), "don't")
        self.assertEqual(exercise["masked_sentence"], "I ___ understand this complicated chapter.")

    def test_service_blocks_same_session_mastery_farming(self):
        """Integración en SRSService: acertar 5 veces la misma palabra en 5 minutos no debe volverla mastered."""
        engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
        Base.metadata.create_all(bind=engine)
        Session = sessionmaker(bind=engine)
        service = SRSService()
        try:
            db = Session()
            try:
                base = datetime(2026, 12, 23, 10, 0, 0)
                for minute in range(5):
                    service.record_attempt(
                        db=db,
                        target_word="decide",
                        lemma="decide",
                        user_answer="decide",
                        is_correct=True,
                        sentence_id=1,
                        exercise_mode="fill",
                        hints_used=0,
                        response_time_ms=3000,
                        now=base + timedelta(minutes=minute),
                    )
                prog = db.query(UserVocabularyProgress).filter_by(word_text="decide").one()
                self.assertEqual(prog.repetitions, 1)
                self.assertEqual(prog.interval_days, 1.0)
                self.assertEqual(prog.status, "learning")
                self.assertEqual(prog.correct_count, 5)
            finally:
                db.close()
        finally:
            engine.dispose()


if __name__ == "__main__":
    unittest.main()
