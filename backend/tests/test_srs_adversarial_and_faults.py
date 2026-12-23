import math
import os
import sys
import unittest
from datetime import datetime, timedelta, timezone

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

import spacy
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

from database import Base
from models import ExerciseLog, UserVocabularyProgress
from providers import SQLiteDataProvider
from composer.interfaces import IDataProvider
from srs.algorithm import (
    MAX_EASE_FACTOR,
    MAX_INTERVAL_DAYS,
    MIN_EASE_FACTOR,
    calculate_sm2,
    compute_quality,
)
from srs.service import SRSService


class CountingFailingSentenceProvider(IDataProvider):
    """Proveedor de prueba que inyecta fallas controladas para verificar resiliencia del SRS."""

    def __init__(self, word_sentences: dict[str, list[dict]], fallback_sentences: list[dict]):
        self.word_sentences = word_sentences
        self.fallback_sentences = fallback_sentences
        self.word_calls: list[tuple[str, list[int]]] = []
        self.fallback_idx = 0

    def get_random_sentence(self, tag: str = None) -> dict:
        if not self.fallback_sentences:
            raise ValueError("Dataset vacío simulado")
        s = self.fallback_sentences[self.fallback_idx % len(self.fallback_sentences)]
        self.fallback_idx += 1
        return s

    def get_sentence_by_word(self, word: str, exclude_sentence_ids=None):
        excluded = list(exclude_sentence_ids or [])
        self.word_calls.append((word, excluded))
        candidates = self.word_sentences.get(word, [])
        if not candidates:
            return None
        available = [c for c in candidates if c["id_sentence"] not in excluded]
        return available[0] if available else candidates[0]


class TestSRSAdversarialAndFaultInjection(unittest.TestCase):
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
                    (1, 'She is a well-known architect in the city.', 'Ella es una arquitecta muy conocida en la ciudad.'),
                    (2, 'They always protect the animals in winter.', 'Ellos siempre protegen a los animales en invierno.');
                    """
                )
            )
            conn.execute(text("INSERT INTO sentences_fts(sentences_fts) VALUES('rebuild');"))

        self.provider = SQLiteDataProvider(session_factory=self.Session)
        self.service = SRSService()

    def tearDown(self):
        self.engine.dispose()

    def test_aware_and_naive_datetime_mix_never_crashes(self):
        """Mezclar datetimes UTC-aware con naive (como los leídos de SQLite) no debe lanzar TypeError."""
        naive_prev = datetime(2026, 12, 20, 10, 0, 0)
        naive_due = datetime(2026, 12, 26, 10, 0, 0)
        aware_now = datetime(2026, 12, 27, 10, 0, 0, tzinfo=timezone.utc)

        res = calculate_sm2(
            repetitions=2,
            interval_days=6.0,
            ease_factor=2.5,
            quality=5,
            lapses=0,
            now=aware_now,
            last_reviewed_at=naive_prev,
            existing_next_review_at=naive_due,
        )
        self.assertEqual(res.repetitions, 3)
        self.assertGreater(res.interval_days, 6.0)
        self.assertIsNone(res.next_review_at.tzinfo)

    def test_corrupt_nan_inf_and_negative_inputs_are_sanitized(self):
        """Entradas corruptas (NaN, Inf, negativos, calidad fuera de rango) no deben causar OverflowError ni propagar NaN."""
        now = datetime(2026, 12, 23, 12, 0, 0)

        for bad_ef in [float("nan"), float("inf"), float("-inf"), -10.0, 999.0]:
            for bad_interval in [float("nan"), float("inf"), float("-inf"), -5.0, 99999.0]:
                res = calculate_sm2(
                    repetitions=-3,
                    interval_days=bad_interval,
                    ease_factor=bad_ef,
                    quality=99,
                    lapses=-2,
                    now=now,
                )
                self.assertTrue(math.isfinite(res.ease_factor))
                self.assertTrue(math.isfinite(res.interval_days))
                self.assertGreaterEqual(res.ease_factor, MIN_EASE_FACTOR)
                self.assertLessEqual(res.ease_factor, MAX_EASE_FACTOR)
                self.assertGreaterEqual(res.interval_days, 0.0)
                self.assertLessEqual(res.interval_days, MAX_INTERVAL_DAYS)
                self.assertGreaterEqual(res.lapses, 0)
                self.assertGreaterEqual(res.repetitions, 0)

        # Calidad extremadamente negativa tampoco rompe
        res_neg_q = calculate_sm2(
            repetitions=2, interval_days=float("nan"), ease_factor=float("nan"),
            quality=-50, lapses=-1, now=now,
        )
        self.assertEqual(res_neg_q.repetitions, 0)
        self.assertEqual(res_neg_q.interval_days, 0.0)
        self.assertGreaterEqual(res_neg_q.lapses, 1)

    def test_clock_skew_backward_handled_safely(self):
        """Si el reloj del sistema retrocede (now < last_reviewed_at), el algoritmo no falla ni infla la tarjeta."""
        t_future = datetime(2026, 12, 25, 10, 0, 0)
        t_due = t_future + timedelta(days=6)
        t_clock_back = datetime(2026, 12, 24, 10, 0, 0)

        res = calculate_sm2(
            repetitions=2,
            interval_days=6.0,
            ease_factor=2.5,
            quality=5,
            lapses=0,
            now=t_clock_back,
            last_reviewed_at=t_future,
            existing_next_review_at=t_due,
        )
        self.assertEqual(res.repetitions, 2)
        self.assertEqual(res.interval_days, 6.0)
        self.assertGreaterEqual(res.next_review_at, t_due)

    def test_fts5_injection_and_punctuation_only_queries_never_crash(self):
        """Consultas maliciosas o solo signos de puntuación en get_sentence_by_word no lanzan OperationalError."""
        adversarial_inputs = [
            "",
            "   ",
            "---",
            "'''",
            "\"\"",
            "OR NOT * (protect)",
            "'; DROP TABLE sentences; --",
            "NEAR/3 \"protect\"",
            "!!!???...",
        ]
        for bad_word in adversarial_inputs:
            res = self.provider.get_sentence_by_word(bad_word)
            self.assertTrue(res is None or isinstance(res, dict), f"Fallo con entrada: {bad_word!r}")

        # Palabra compuesta con guion válida sigue funcionando
        found = self.provider.get_sentence_by_word("well-known")
        self.assertIsNotNone(found)
        self.assertEqual(found["id_sentence"], 1)

    def test_audio_mode_alias_counts_under_listen_and_negative_time_sanitized(self):
        """exercise_mode='audio' debe contabilizarse como 'listen' en estadísticas y tiempos negativos limpiarse a None."""
        db = self.Session()
        try:
            now = datetime(2026, 12, 23, 12, 0, 0)
            self.service.record_attempt(
                db=db,
                target_word="protect",
                lemma="protect",
                user_answer="protect",
                is_correct=True,
                sentence_id=2,
                exercise_mode="audio",
                hints_used=-3,
                response_time_ms=-5000,
                now=now,
            )
            log = db.query(ExerciseLog).one()
            self.assertEqual(log.exercise_mode, "listen")
            self.assertEqual(log.hints_used, 0)
            self.assertIsNone(log.response_time_ms)

            stats = self.service.get_dashboard_stats(db=db, days=7, now=now)
            listen_row = next(m for m in stats["mode_breakdown"] if m["mode"] == "listen")
            fill_row = next(m for m in stats["mode_breakdown"] if m["mode"] == "fill")
            self.assertEqual(listen_row["total"], 1)
            self.assertEqual(fill_row["total"], 0)
        finally:
            db.close()

    def test_empty_or_punctuation_target_word_does_not_pollute_progress_table(self):
        """Palabras vacías o solo signos no deben crear filas basura en user_vocabulary_progress."""
        db = self.Session()
        try:
            summary = self.service.record_attempt(
                db=db,
                target_word="!!!",
                lemma="",
                user_answer="!!!",
                is_correct=False,
                exercise_mode="fill",
            )
            self.assertEqual(db.query(UserVocabularyProgress).count(), 0)
            self.assertEqual(summary["word"], "!!!")
        finally:
            db.close()

    def test_fault_injection_stops_retrying_same_rejected_sentence_and_falls_back(self):
        """Si el proveedor repite la misma oración rechazada (<3 palabras), el servicio corta el ciclo sin re-procesar 3 veces."""
        db = self.Session()
        try:
            now = datetime(2026, 12, 23, 12, 0, 0)
            db.add(
                UserVocabularyProgress(
                    word_text="tiny",
                    status="learning",
                    next_review_at=now - timedelta(hours=1),
                    created_at=now,
                    updated_at=now,
                )
            )
            db.commit()

            provider = CountingFailingSentenceProvider(
                word_sentences={
                    "tiny": [{"id_sentence": 99, "original_sentence": "Tiny.", "traduced_sentence": "Pequeño."}]
                },
                fallback_sentences=[
                    {"id_sentence": 100, "original_sentence": "The bright stars shine across the valley.", "traduced_sentence": "Las estrellas brillantes brillan sobre el valle."}
                ],
            )

            res = self.service.select_next_srs_exercise(
                db=db, data_provider=provider, spacy_model=self.nlp, mode="fill", now=now,
            )
            # Debe haber hecho fallback sin colgarse y como máximo 2 consultas para detectar el duplicado id=99
            self.assertFalse(res["srs_meta"]["is_review"])
            self.assertEqual(res["id_sentence"], 100)
            self.assertLessEqual(len(provider.word_calls), 2)
        finally:
            db.close()

    def test_alternating_pass_fail_chaos_preserves_all_sm2_invariants(self):
        """30 eventos alternando aciertos, pistas, olvidos y retrasos aleatorios nunca violan invariantes SM-2."""
        now = datetime(2026, 1, 1, 8, 0, 0)
        r = calculate_sm2(0, 0.0, 2.5, 5, 0, now)
        last_rev = now

        pattern = [5, 1, 3, 4, 0, 5, 5, 4, 1, 3, 5, 5, 5, 5, 0, 4, 3, 5, 4, 1, 5, 4, 5, 5, 5, 0, 3, 4, 5, 5]
        for idx, q in enumerate(pattern):
            # Alternar entre repaso puntual, tardío y temprano
            if idx % 5 == 0:
                delta = timedelta(minutes=30)
            elif idx % 3 == 0:
                delta = timedelta(days=max(1.0, r.interval_days) + 10)
            else:
                delta = max(timedelta(minutes=15), r.next_review_at - now)

            now = now + delta
            prev_lapses = r.lapses
            r = calculate_sm2(
                repetitions=r.repetitions,
                interval_days=r.interval_days,
                ease_factor=r.ease_factor,
                quality=q,
                lapses=r.lapses,
                now=now,
                last_reviewed_at=last_rev,
                existing_next_review_at=r.next_review_at,
            )
            last_rev = now

            self.assertGreaterEqual(r.ease_factor, MIN_EASE_FACTOR)
            self.assertLessEqual(r.ease_factor, MAX_EASE_FACTOR)
            self.assertGreaterEqual(r.interval_days, 0.0)
            self.assertLessEqual(r.interval_days, MAX_INTERVAL_DAYS)
            self.assertIn(r.status, {"learning", "review", "mastered"})
            self.assertGreater(r.next_review_at, now)
            if q < 3:
                self.assertEqual(r.lapses, prev_lapses + 1)
                self.assertEqual(r.repetitions, 0)
            else:
                self.assertEqual(r.lapses, prev_lapses)


if __name__ == "__main__":
    unittest.main()
