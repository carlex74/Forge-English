from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
)
from sqlalchemy.orm import relationship
from database import Base

def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)

class Sentence(Base):
    __tablename__ = "sentences"

    id_sentence = Column(Integer, primary_key=True, index=True)
    original_sentence = Column(String, nullable=False)
    traduced_sentence = Column(String, nullable=False)


# --- FASE 1.5: DOMINIO ESTÁTICO (DICCIONARIO) ---

class WordTag(Base):
    __tablename__ = "word_tag"
    
    id_word = Column(Integer, ForeignKey("word.id"), primary_key=True)
    id_tag = Column(Integer, ForeignKey("tags.id"), primary_key=True)

class Word(Base):
    __tablename__ = "word"
    
    id = Column(Integer, primary_key=True, index=True)
    word = Column(String, nullable=False, unique=True, index=True)
    
    # Relación 1:1 con Explanation
    explanation = relationship("Explanation", back_populates="word", uselist=False)
    # Relación N:M con Tag
    tags = relationship("Tag", secondary="word_tag", back_populates="words")

class Explanation(Base):
    __tablename__ = "explanation"
    
    id_word = Column(Integer, ForeignKey("word.id"), primary_key=True) 
    traduction = Column(String, nullable=False)
    examples = Column(String, nullable=True) # JSON o texto largo separado por saltos de línea
    
    word = relationship("Word", back_populates="explanation")

class Tag(Base):
    __tablename__ = "tags"
    
    id = Column(Integer, primary_key=True, index=True)
    type = Column(String, nullable=False, index=True) # Ej: 'Level', 'Syntax', 'Topic', 'Tense'
    description = Column(String, nullable=False) # Ej: 'B1', 'Verbo', 'Mecánica'
    
    words = relationship("Word", secondary="word_tag", back_populates="tags")


# --- FASE 5: MOTOR SRS Y TABLAS TRANSACCIONALES ESCALABLES ---

class UserVocabularyProgress(Base):
    """
    Estado SRS (SM-2) por palabra normalizada.
    Usa surrogate PK (id) y FK opcional a word.id para permanecer desacoplada y escalable
    ante futuras features (ej. listas personalizadas o tabla de palabras deseadas).
    """
    __tablename__ = "user_vocabulary_progress"
    __table_args__ = (
        Index("ix_uvp_next_review_status", "next_review_at", "status"),
    )

    id = Column(Integer, primary_key=True, autoincrement=True)
    word_text = Column(String, nullable=False, unique=True, index=True)
    word_id = Column(Integer, ForeignKey("word.id", ondelete="SET NULL"), nullable=True, index=True)

    # Discriminador de origen extensible (ej. 'practice', futuro 'wishlist', 'manual')
    source = Column(String, nullable=False, default="practice", index=True)
    # Estado pedagógico: 'new' | 'learning' | 'review' | 'mastered'
    status = Column(String, nullable=False, default="learning", index=True)

    # Parámetros del algoritmo SM-2
    repetitions = Column(Integer, nullable=False, default=0)
    interval_days = Column(Float, nullable=False, default=0.0)
    ease_factor = Column(Float, nullable=False, default=2.5)
    lapses = Column(Integer, nullable=False, default=0)

    # Contadores agregados
    correct_count = Column(Integer, nullable=False, default=0)
    incorrect_count = Column(Integer, nullable=False, default=0)

    last_reviewed_at = Column(DateTime, nullable=True)
    next_review_at = Column(DateTime, nullable=True, index=True)
    created_at = Column(DateTime, nullable=False, default=utcnow)
    updated_at = Column(DateTime, nullable=False, default=utcnow, onupdate=utcnow)

    word = relationship("Word")
    logs = relationship("ExerciseLog", back_populates="progress")


class ExerciseLog(Base):
    """
    Bitácora inmutable de eventos de práctica.
    Fuente de verdad para estadísticas, rachas, retención y recálculos futuros de SRS.
    """
    __tablename__ = "exercise_log"

    id = Column(Integer, primary_key=True, autoincrement=True)
    progress_id = Column(
        Integer,
        ForeignKey("user_vocabulary_progress.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    sentence_id = Column(
        Integer,
        ForeignKey("sentences.id_sentence", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    word_id = Column(
        Integer,
        ForeignKey("word.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    target_word = Column(String, nullable=False, index=True)
    lemma = Column(String, nullable=True, index=True)
    user_answer = Column(String, nullable=False)
    is_correct = Column(Boolean, nullable=False, index=True)
    quality = Column(Integer, nullable=False, default=0)

    exercise_mode = Column(String, nullable=False, default="fill", index=True)
    difficulty = Column(String, nullable=False, default="sencilla")
    hints_used = Column(Integer, nullable=False, default=0)
    response_time_ms = Column(Integer, nullable=True)
    created_at = Column(DateTime, nullable=False, default=utcnow, index=True)

    progress = relationship("UserVocabularyProgress", back_populates="logs")
    sentence = relationship("Sentence")
    word = relationship("Word")
