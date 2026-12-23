"""Add SRS transactional schema and FTS5 index for sentences

Revision ID: b8f4c12d9e01
Revises: 3a2e9399a5a9
Create Date: 2026-12-23 16:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "b8f4c12d9e01"
down_revision: Union[str, Sequence[str], None] = "3a2e9399a5a9"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema with scalable SRS tables and FTS5 sentence search."""
    op.create_table(
        "user_vocabulary_progress",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("word_text", sa.String(), nullable=False),
        sa.Column("word_id", sa.Integer(), nullable=True),
        sa.Column("source", sa.String(), nullable=False, server_default="practice"),
        sa.Column("status", sa.String(), nullable=False, server_default="learning"),
        sa.Column("repetitions", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("interval_days", sa.Float(), nullable=False, server_default="0.0"),
        sa.Column("ease_factor", sa.Float(), nullable=False, server_default="2.5"),
        sa.Column("lapses", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("correct_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("incorrect_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("last_reviewed_at", sa.DateTime(), nullable=True),
        sa.Column("next_review_at", sa.DateTime(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["word_id"], ["word.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_user_vocabulary_progress_word_text"),
        "user_vocabulary_progress",
        ["word_text"],
        unique=True,
    )
    op.create_index(
        op.f("ix_user_vocabulary_progress_word_id"),
        "user_vocabulary_progress",
        ["word_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_user_vocabulary_progress_source"),
        "user_vocabulary_progress",
        ["source"],
        unique=False,
    )
    op.create_index(
        op.f("ix_user_vocabulary_progress_status"),
        "user_vocabulary_progress",
        ["status"],
        unique=False,
    )
    op.create_index(
        op.f("ix_user_vocabulary_progress_next_review_at"),
        "user_vocabulary_progress",
        ["next_review_at"],
        unique=False,
    )
    op.create_index(
        "ix_uvp_next_review_status",
        "user_vocabulary_progress",
        ["next_review_at", "status"],
        unique=False,
    )

    op.create_table(
        "exercise_log",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("progress_id", sa.Integer(), nullable=True),
        sa.Column("sentence_id", sa.Integer(), nullable=True),
        sa.Column("word_id", sa.Integer(), nullable=True),
        sa.Column("target_word", sa.String(), nullable=False),
        sa.Column("lemma", sa.String(), nullable=True),
        sa.Column("user_answer", sa.String(), nullable=False),
        sa.Column("is_correct", sa.Boolean(), nullable=False),
        sa.Column("quality", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("exercise_mode", sa.String(), nullable=False, server_default="fill"),
        sa.Column("difficulty", sa.String(), nullable=False, server_default="sencilla"),
        sa.Column("hints_used", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("response_time_ms", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["progress_id"], ["user_vocabulary_progress.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["sentence_id"], ["sentences.id_sentence"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["word_id"], ["word.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_exercise_log_progress_id"), "exercise_log", ["progress_id"], unique=False)
    op.create_index(op.f("ix_exercise_log_sentence_id"), "exercise_log", ["sentence_id"], unique=False)
    op.create_index(op.f("ix_exercise_log_word_id"), "exercise_log", ["word_id"], unique=False)
    op.create_index(op.f("ix_exercise_log_target_word"), "exercise_log", ["target_word"], unique=False)
    op.create_index(op.f("ix_exercise_log_lemma"), "exercise_log", ["lemma"], unique=False)
    op.create_index(op.f("ix_exercise_log_is_correct"), "exercise_log", ["is_correct"], unique=False)
    op.create_index(op.f("ix_exercise_log_exercise_mode"), "exercise_log", ["exercise_mode"], unique=False)
    op.create_index(op.f("ix_exercise_log_created_at"), "exercise_log", ["created_at"], unique=False)

    # FTS5 external-content index over sentences.original_sentence for <5ms SRS word lookup
    op.execute(
        """
        CREATE VIRTUAL TABLE IF NOT EXISTS sentences_fts USING fts5(
            original_sentence,
            content='sentences',
            content_rowid='id_sentence',
            tokenize='unicode61'
        );
        """
    )
    op.execute(
        """
        CREATE TRIGGER IF NOT EXISTS sentences_ai AFTER INSERT ON sentences BEGIN
            INSERT INTO sentences_fts(rowid, original_sentence)
            VALUES (new.id_sentence, new.original_sentence);
        END;
        """
    )
    op.execute(
        """
        CREATE TRIGGER IF NOT EXISTS sentences_ad AFTER DELETE ON sentences BEGIN
            INSERT INTO sentences_fts(sentences_fts, rowid, original_sentence)
            VALUES ('delete', old.id_sentence, old.original_sentence);
        END;
        """
    )
    op.execute(
        """
        CREATE TRIGGER IF NOT EXISTS sentences_au AFTER UPDATE ON sentences BEGIN
            INSERT INTO sentences_fts(sentences_fts, rowid, original_sentence)
            VALUES ('delete', old.id_sentence, old.original_sentence);
            INSERT INTO sentences_fts(rowid, original_sentence)
            VALUES (new.id_sentence, new.original_sentence);
        END;
        """
    )
    op.execute("INSERT INTO sentences_fts(sentences_fts) VALUES('rebuild');")


def downgrade() -> None:
    """Downgrade schema."""
    op.execute("DROP TRIGGER IF EXISTS sentences_au;")
    op.execute("DROP TRIGGER IF EXISTS sentences_ad;")
    op.execute("DROP TRIGGER IF EXISTS sentences_ai;")
    op.execute("DROP TABLE IF EXISTS sentences_fts;")

    op.drop_index(op.f("ix_exercise_log_created_at"), table_name="exercise_log")
    op.drop_index(op.f("ix_exercise_log_exercise_mode"), table_name="exercise_log")
    op.drop_index(op.f("ix_exercise_log_is_correct"), table_name="exercise_log")
    op.drop_index(op.f("ix_exercise_log_lemma"), table_name="exercise_log")
    op.drop_index(op.f("ix_exercise_log_target_word"), table_name="exercise_log")
    op.drop_index(op.f("ix_exercise_log_word_id"), table_name="exercise_log")
    op.drop_index(op.f("ix_exercise_log_sentence_id"), table_name="exercise_log")
    op.drop_index(op.f("ix_exercise_log_progress_id"), table_name="exercise_log")
    op.drop_table("exercise_log")

    op.drop_index("ix_uvp_next_review_status", table_name="user_vocabulary_progress")
    op.drop_index(op.f("ix_user_vocabulary_progress_next_review_at"), table_name="user_vocabulary_progress")
    op.drop_index(op.f("ix_user_vocabulary_progress_status"), table_name="user_vocabulary_progress")
    op.drop_index(op.f("ix_user_vocabulary_progress_source"), table_name="user_vocabulary_progress")
    op.drop_index(op.f("ix_user_vocabulary_progress_word_id"), table_name="user_vocabulary_progress")
    op.drop_index(op.f("ix_user_vocabulary_progress_word_text"), table_name="user_vocabulary_progress")
    op.drop_table("user_vocabulary_progress")
