import os
import sys
import unittest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

import main as app_main
from database import Base, get_db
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
                    (2, 'Heavy rain helped protect the valley.', 'La lluvia intensa ayudó a proteger el valle.');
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
        self.assertGreaterEqual(stats["kpis"]["total_exercises"], 1)
        self.assertGreaterEqual(stats["kpis"]["total_tracked_words"], 1)
        self.assertEqual(len(stats["daily_activity"]), 7)

    def test_srs_next_due_and_vocabulary_endpoints(self):
        next_resp = self.client.get("/srs/next?mode=fill")
        self.assertEqual(next_resp.status_code, 200)
        data = next_resp.json()
        self.assertIn("exercise", data)
        self.assertIn("srs_meta", data)

        due_resp = self.client.get("/srs/due?limit=10")
        self.assertEqual(due_resp.status_code, 200)
        due_data = due_resp.json()
        self.assertIn("due_count", due_data)
        self.assertIn("items", due_data)

        vocab_resp = self.client.get("/srs/vocabulary?limit=10")
        self.assertEqual(vocab_resp.status_code, 200)
        vocab_data = vocab_resp.json()
        self.assertIn("total", vocab_data)
        self.assertIn("items", vocab_data)


if __name__ == "__main__":
    unittest.main()
