import os
import sys
import unittest
from datetime import datetime, timedelta, timezone

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

import main as app_main
from database import Base, get_db
from models import ExerciseLog, UserVocabularyProgress
from providers import SQLiteDataProvider


class TestSRSApiEndpoints(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.engine = create_engine(
            "sqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(bind=cls.engine)
        cls.Session = sessionmaker(bind=cls.engine)

        with cls.engine.begin() as conn:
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

        cls.orig_data_provider = app_main.data_provider
        app_main.data_provider = SQLiteDataProvider(session_factory=cls.Session)

        def override_get_db():
            db = cls.Session()
            try:
                yield db
            finally:
                db.close()

        app_main.app.dependency_overrides[get_db] = override_get_db
        cls.client = TestClient(app_main.app)

    @classmethod
    def tearDownClass(cls):
        app_main.app.dependency_overrides.clear()
        app_main.data_provider = cls.orig_data_provider
        cls.engine.dispose()

    def setUp(self):
        # Limpiar tablas transaccionales antes de cada test para aislamiento estricto
        db = self.Session()
        try:
            db.query(ExerciseLog).delete()
            db.query(UserVocabularyProgress).delete()
            db.commit()
        finally:
            db.close()

    def test_evaluate_records_srs_and_stats_reflect_attempt(self):
        resp = self.client.post(
            "/exercise/evaluate",
            json={
                "user_answer": "protect",
                "target_word": "protect",
                "lemma": "protect",
                "sentence_id": 1,
                "exercise_mode": "fill",
                "difficulty": "sencilla",
                "hints_used": 0,
                "response_time_ms": 3200,
            },
        )
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertTrue(body["is_correct"])
        self.assertIn("srs", body)
        self.assertEqual(body["srs"]["word"], "protect")
        self.assertEqual(body["srs"]["quality"], 5)

        stats_resp = self.client.get("/srs/stats?days=7")
        self.assertEqual(stats_resp.status_code, 200)
        stats = stats_resp.json()
        self.assertEqual(stats["kpis"]["total_exercises"], 1)
        self.assertEqual(stats["kpis"]["total_tracked_words"], 1)
        self.assertEqual(stats["kpis"]["overall_accuracy"], 100.0)
        self.assertEqual(len(stats["daily_activity"]), 7)

    def test_full_http_srs_review_cycle_from_fail_to_cleared_queue(self):
        """Flujo HTTP completo: fallo -> vence repaso -> /srs/next sirve esa palabra -> acierto -> cola en 0."""
        # 1. Usuario falla 'protect' en oración 1
        fail_resp = self.client.post(
            "/exercise/evaluate",
            json={
                "user_answer": "protec",
                "target_word": "protect",
                "lemma": "protect",
                "sentence_id": 1,
                "exercise_mode": "fill",
                "difficulty": "sencilla",
                "hints_used": 0,
                "response_time_ms": 6000,
            },
        )
        self.assertEqual(fail_resp.status_code, 200)
        self.assertFalse(fail_resp.json()["is_correct"])
        self.assertEqual(fail_resp.json()["srs"]["lapses"], 1)

        # 2. Simular paso de 25 horas para que 'protect' quede vencida
        db = self.Session()
        try:
            prog = db.query(UserVocabularyProgress).filter_by(word_text="protect").one()
            prog.next_review_at = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(hours=1)
            db.commit()
        finally:
            db.close()

        # 3. /srs/due reporta 1 pendiente
        due_before = self.client.get("/srs/due").json()
        self.assertEqual(due_before["due_count"], 1)
        self.assertEqual(due_before["items"][0]["word"], "protect")

        # 4. /srs/next prioriza 'protect' en una oración distinta a la 1 (oración 2)
        next_resp = self.client.get("/srs/next?mode=fill")
        self.assertEqual(next_resp.status_code, 200)
        next_data = next_resp.json()
        self.assertTrue(next_data["srs_meta"]["is_review"])
        self.assertEqual(next_data["srs_meta"]["word"], "protect")
        self.assertEqual(next_data["id_sentence"], 2)
        self.assertEqual(next_data["exercise"]["target_word"].lower(), "protect")

        # 5. Usuario responde correctamente
        pass_resp = self.client.post(
            "/exercise/evaluate",
            json={
                "user_answer": "protect",
                "target_word": "protect",
                "lemma": next_data["exercise"]["lemma"],
                "sentence_id": next_data["id_sentence"],
                "exercise_mode": "fill",
                "difficulty": "srs",
                "hints_used": 0,
                "response_time_ms": 4000,
            },
        )
        self.assertEqual(pass_resp.status_code, 200)
        self.assertTrue(pass_resp.json()["is_correct"])
        self.assertEqual(pass_resp.json()["srs"]["repetitions"], 1)

        # 6. Cola vencida queda en 0 y /srs/next hace fallback a palabra nueva
        due_after = self.client.get("/srs/due").json()
        self.assertEqual(due_after["due_count"], 0)

        fallback_data = self.client.get("/srs/next?mode=choice").json()
        self.assertFalse(fallback_data["srs_meta"]["is_review"])
        self.assertEqual(fallback_data["srs_meta"]["fallback_reason"], "no_due_words")

    def test_vocabulary_filters_legacy_payload_and_validation(self):
        # Compatibilidad hacia atrás con payload mínimo antiguo (solo user_answer y target_word)
        legacy_resp = self.client.post(
            "/exercise/evaluate",
            json={"user_answer": "melody", "target_word": "melody"},
        )
        self.assertEqual(legacy_resp.status_code, 200)
        self.assertTrue(legacy_resp.json()["is_correct"])
        self.assertEqual(legacy_resp.json()["srs"]["word"], "melody")

        # Filtrado en /srs/vocabulary
        vocab_match = self.client.get("/srs/vocabulary?status=learning&search=mel").json()
        self.assertEqual(vocab_match["total"], 1)
        self.assertEqual(vocab_match["items"][0]["word"], "melody")

        vocab_empty = self.client.get("/srs/vocabulary?status=mastered").json()
        self.assertEqual(vocab_empty["total"], 0)

        # Validación de query params
        self.assertEqual(self.client.get("/srs/next?mode=invalid").status_code, 422)
        self.assertEqual(self.client.get("/srs/stats?days=1").status_code, 422)


if __name__ == "__main__":
    unittest.main()
