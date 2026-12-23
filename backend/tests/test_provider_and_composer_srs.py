import os
import sys
import unittest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

import spacy
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

from database import Base
from models import Sentence
from providers import SQLiteDataProvider
from composer.composer_engine import Composer
from composer.factory import CriteriaType, StrategyContext
from composer.generators import ExerciseType
from composer.exceptions import NoValidWordsError


class TestSQLiteDataProviderWordLookup(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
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
                    (1, 'She runs every morning in the park.', 'Ella corre todas las mañanas en el parque.'),
                    (2, 'They decided to run away from the storm.', 'Decidieron huir de la tormenta.'),
                    (3, 'The cat sleeps on the warm sofa.', 'El gato duerme en el sofá cálido.'),
                    (4, 'A runner won the marathon yesterday.', 'Un corredor ganó el maratón ayer.');
                    """
                )
            )
            conn.execute(text("INSERT INTO sentences_fts(sentences_fts) VALUES('rebuild');"))

    @classmethod
    def tearDownClass(cls):
        cls.engine.dispose()

    def test_get_sentence_by_word_finds_matching_sentence(self):
        provider = SQLiteDataProvider(session_factory=self.Session)
        result = provider.get_sentence_by_word("run")
        self.assertIsNotNone(result)
        self.assertEqual(result["id_sentence"], 2)
        self.assertIn("run", result["original_sentence"].lower())

    def test_get_sentence_by_word_respects_exclude_ids(self):
        provider = SQLiteDataProvider(session_factory=self.Session)
        # Add another sentence with 'cat'
        session = self.Session()
        try:
            session.add(Sentence(id_sentence=5, original_sentence="My black cat loves milk.", traduced_sentence="Mi gato negro ama la leche."))
            session.commit()
            session.execute(text("INSERT INTO sentences_fts(sentences_fts) VALUES('rebuild');"))
            session.commit()
        finally:
            session.close()

        result = provider.get_sentence_by_word("cat", exclude_sentence_ids=[3])
        self.assertIsNotNone(result)
        self.assertEqual(result["id_sentence"], 5)

    def test_get_sentence_by_word_falls_back_if_all_excluded(self):
        provider = SQLiteDataProvider(session_factory=self.Session)
        result = provider.get_sentence_by_word("marathon", exclude_sentence_ids=[4])
        self.assertIsNotNone(result)
        self.assertEqual(result["id_sentence"], 4)

    def test_get_sentence_by_word_returns_none_when_absent(self):
        provider = SQLiteDataProvider(session_factory=self.Session)
        result = provider.get_sentence_by_word("xylophone")
        self.assertIsNone(result)


class TestTargetWordMaskingStrategy(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.nlp = spacy.load("en_core_web_lg")

    def test_masks_exact_target_word(self):
        context = StrategyContext(CriteriaType.TARGET_WORD, target_word="park")
        composer = Composer(self.nlp, context)
        exercise = composer.generate_from_text(
            original_sentence="She walks in the park every afternoon.",
            traduced_sentence="Ella camina en el parque todas las tardes.",
            exercise_type=ExerciseType.COMPLETE_SENTENCE,
        )
        self.assertEqual(exercise["target_word"].lower(), "park")
        self.assertEqual(exercise["lemma"].lower(), "park")
        self.assertIn("___", exercise["masked_sentence"])

    def test_masks_inflected_form_by_lemma(self):
        context = StrategyContext(CriteriaType.TARGET_WORD, target_word="walk")
        composer = Composer(self.nlp, context)
        exercise = composer.generate_from_text(
            original_sentence="Yesterday she walked through the quiet forest.",
            traduced_sentence="Ayer ella caminó por el bosque tranquilo.",
            exercise_type=ExerciseType.COMPLETE_SENTENCE,
        )
        self.assertEqual(exercise["target_word"].lower(), "walked")
        self.assertEqual(exercise["lemma"].lower(), "walk")

    def test_raises_when_target_word_missing(self):
        context = StrategyContext(CriteriaType.TARGET_WORD, target_word="elephant")
        composer = Composer(self.nlp, context)
        with self.assertRaises(NoValidWordsError):
            composer.generate_from_text(
                original_sentence="She walks in the park every afternoon.",
                traduced_sentence="Ella camina en el parque todas las tardes.",
                exercise_type=ExerciseType.COMPLETE_SENTENCE,
            )


if __name__ == "__main__":
    unittest.main()
