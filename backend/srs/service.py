"""
Servicio de aplicación para Repetición Espaciada (SRS) y analítica de progreso.
Orquesta repositorios SQLAlchemy, IDataProvider y Composer respetando SRP y DIP.
"""

from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from sqlalchemy import func
from sqlalchemy.orm import Session

from composer.composer_engine import Composer
from composer.exceptions import NoValidWordsError, SentenceLengthError
from composer.factory import CriteriaType, StrategyContext
from composer.generators import ExerciseType
from composer.interfaces import IDataProvider
from models import ExerciseLog, UserVocabularyProgress, Word
from srs.algorithm import DEFAULT_EASE_FACTOR, calculate_sm2, compute_quality, normalize_word


def _utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _normalize_mode(mode: Optional[str]) -> str:
    m = (mode or "fill").strip().lower()
    if m in ("listen", "audio"):
        return "listen"
    if m == "choice":
        return "choice"
    return "fill"


def _resolve_exercise_type(mode: str) -> ExerciseType:
    normalized = _normalize_mode(mode)
    if normalized == "choice":
        return ExerciseType.MULTIPLE_CHOICE
    if normalized == "listen":
        return ExerciseType.AUDIO_COMPLETION
    return ExerciseType.COMPLETE_SENTENCE


def _compute_streaks(activity_dates: list[datetime.date], today: datetime.date) -> tuple[int, int]:
    """Calcula (racha_actual, racha_maxima) a partir de fechas únicas ordenadas."""
    if not activity_dates:
        return 0, 0

    unique_days = sorted(set(activity_dates))

    # Racha más larga histórica
    longest = 1
    run = 1
    for i in range(1, len(unique_days)):
        if (unique_days[i] - unique_days[i - 1]).days == 1:
            run += 1
            if run > longest:
                longest = run
        else:
            run = 1

    # Racha actual (activa si el usuario practicó hoy o ayer)
    day_set = set(unique_days)
    current = 0
    cursor = today if today in day_set else (today - timedelta(days=1))
    while cursor in day_set:
        current += 1
        cursor -= timedelta(days=1)

    return current, longest


class SRSService:
    """Capa de casos de uso para seguimiento SRS, cola de repasos y estadísticas."""

    def _find_dictionary_word_id(self, db: Session, canonical_word: str, fallback_word: str) -> Optional[int]:
        match = db.query(Word.id).filter(Word.word == canonical_word).first()
        if match:
            return match[0]
        if fallback_word and fallback_word != canonical_word:
            match = db.query(Word.id).filter(Word.word == fallback_word).first()
            if match:
                return match[0]
        return None

    def record_attempt(
        self,
        db: Session,
        *,
        target_word: str,
        user_answer: str,
        is_correct: bool,
        lemma: Optional[str] = None,
        sentence_id: Optional[int] = None,
        exercise_mode: str = "fill",
        difficulty: str = "sencilla",
        hints_used: int = 0,
        response_time_ms: Optional[int] = None,
        now: Optional[datetime] = None,
    ) -> dict[str, Any]:
        """
        Registra un evento en `exercise_log` y actualiza el estado SM-2 en `user_vocabulary_progress`.
        """
        ts = now.astimezone(timezone.utc).replace(tzinfo=None) if (now and now.tzinfo) else (now or _utcnow())
        norm_target = normalize_word(target_word)
        norm_lemma = normalize_word(lemma) if lemma else ""
        canonical = norm_lemma or norm_target
        normalized_mode = _normalize_mode(exercise_mode)
        safe_hints = max(0, int(hints_used))
        safe_response_ms = (
            int(response_time_ms)
            if response_time_ms is not None and int(response_time_ms) > 0
            else None
        )

        quality = compute_quality(
            is_correct=is_correct,
            hints_used=safe_hints,
            response_time_ms=safe_response_ms,
            mode=normalized_mode,
        )

        progress: Optional[UserVocabularyProgress] = None
        is_new_word = False
        word_id: Optional[int] = None

        if canonical:
            progress = (
                db.query(UserVocabularyProgress)
                .filter(UserVocabularyProgress.word_text == canonical)
                .first()
            )
            if progress is None:
                is_new_word = True
                word_id = self._find_dictionary_word_id(db, canonical, norm_target)
                progress = UserVocabularyProgress(
                    word_text=canonical,
                    word_id=word_id,
                    source="practice",
                    status="learning",
                    repetitions=0,
                    interval_days=0.0,
                    ease_factor=DEFAULT_EASE_FACTOR,
                    lapses=0,
                    correct_count=0,
                    incorrect_count=0,
                    created_at=ts,
                    updated_at=ts,
                )
                db.add(progress)
                db.flush()
            else:
                word_id = progress.word_id

            sm2 = calculate_sm2(
                repetitions=progress.repetitions,
                interval_days=progress.interval_days,
                ease_factor=progress.ease_factor,
                quality=quality,
                lapses=progress.lapses,
                now=ts,
                last_reviewed_at=progress.last_reviewed_at,
                existing_next_review_at=progress.next_review_at,
            )
            progress.repetitions = sm2.repetitions
            progress.interval_days = sm2.interval_days
            progress.ease_factor = sm2.ease_factor
            progress.lapses = sm2.lapses
            progress.status = sm2.status
            progress.last_reviewed_at = ts
            progress.next_review_at = sm2.next_review_at
            progress.updated_at = ts
            if is_correct:
                progress.correct_count += 1
            else:
                progress.incorrect_count += 1

        log = ExerciseLog(
            progress_id=progress.id if progress else None,
            sentence_id=sentence_id,
            word_id=word_id,
            target_word=target_word,
            lemma=canonical or None,
            user_answer=user_answer,
            is_correct=is_correct,
            quality=quality,
            exercise_mode=normalized_mode,
            difficulty=difficulty,
            hints_used=safe_hints,
            response_time_ms=safe_response_ms,
            created_at=ts,
        )
        db.add(log)
        db.commit()

        if progress:
            db.refresh(progress)
            return {
                "word": progress.word_text,
                "word_id": progress.word_id,
                "status": progress.status,
                "quality": quality,
                "repetitions": progress.repetitions,
                "interval_days": progress.interval_days,
                "ease_factor": progress.ease_factor,
                "lapses": progress.lapses,
                "next_review_at": progress.next_review_at.isoformat() if progress.next_review_at else None,
                "is_new_word": is_new_word,
            }

        return {
            "word": target_word,
            "word_id": None,
            "status": "learning",
            "quality": quality,
            "repetitions": 0,
            "interval_days": 0.0,
            "ease_factor": DEFAULT_EASE_FACTOR,
            "lapses": 0,
            "next_review_at": None,
            "is_new_word": False,
        }

    def get_due_words(
        self,
        db: Session,
        limit: int = 20,
        now: Optional[datetime] = None,
    ) -> list[UserVocabularyProgress]:
        ts = now or _utcnow()
        return (
            db.query(UserVocabularyProgress)
            .filter(
                UserVocabularyProgress.next_review_at.isnot(None),
                UserVocabularyProgress.next_review_at <= ts,
            )
            .order_by(
                UserVocabularyProgress.next_review_at.asc(),
                UserVocabularyProgress.ease_factor.asc(),
            )
            .limit(limit)
            .all()
        )

    def count_due_words(self, db: Session, until: Optional[datetime] = None) -> int:
        ts = until or _utcnow()
        return (
            db.query(func.count(UserVocabularyProgress.id))
            .filter(
                UserVocabularyProgress.next_review_at.isnot(None),
                UserVocabularyProgress.next_review_at <= ts,
            )
            .scalar()
            or 0
        )

    def _get_recent_sentence_ids_for_word(self, db: Session, progress_id: int, limit: int = 10) -> list[int]:
        rows = (
            db.query(ExerciseLog.sentence_id)
            .filter(
                ExerciseLog.progress_id == progress_id,
                ExerciseLog.sentence_id.isnot(None),
            )
            .order_by(ExerciseLog.created_at.desc())
            .limit(limit)
            .all()
        )
        return [r[0] for r in rows if r[0] is not None]

    def select_next_srs_exercise(
        self,
        db: Session,
        data_provider: IDataProvider,
        spacy_model: Any,
        mode: str = "fill",
        now: Optional[datetime] = None,
    ) -> dict[str, Any]:
        """
        Selecciona el siguiente ejercicio priorizando palabras vencidas en SRS.
        Busca una oración nueva que contenga la palabra vencida mediante `IDataProvider.get_sentence_by_word`
        y la oculta usando `TargetWordMaskingStrategy`.
        Si no hay palabras vencidas (o ninguna oración válida), hace fallback limpio a una oración aleatoria nueva.
        """
        ts = now or _utcnow()
        ex_type = _resolve_exercise_type(mode)
        due_count = self.count_due_words(db, until=ts)
        due_candidates = self.get_due_words(db, limit=15, now=ts)

        for candidate in due_candidates:
            recent_ids = self._get_recent_sentence_ids_for_word(db, candidate.id, limit=10)
            # Intentar hasta 3 oraciones distintas si el Composer rechaza por longitud/PROPN
            attempted_ids = list(recent_ids)
            rejected_ids: set[int] = set()
            for _ in range(3):
                sentence_data = data_provider.get_sentence_by_word(
                    candidate.word_text,
                    exclude_sentence_ids=attempted_ids,
                )
                if not sentence_data:
                    break

                sid = sentence_data["id_sentence"]
                if sid in rejected_ids:
                    # El proveedor volvió a entregar una oración ya rechazada en esta ronda; cortar ciclo
                    break

                attempted_ids.append(sid)
                try:
                    context = StrategyContext(CriteriaType.TARGET_WORD, target_word=candidate.word_text)
                    composer = Composer(spacy_model, context)
                    exercise = composer.generate_from_text(
                        original_sentence=sentence_data["original_sentence"],
                        traduced_sentence=sentence_data["traduced_sentence"],
                        exercise_type=ex_type,
                    )
                    return {
                        "id_sentence": sid,
                        "original_sentence": sentence_data["original_sentence"],
                        "traduced_sentence": sentence_data["traduced_sentence"],
                        "exercise": exercise,
                        "srs_meta": {
                            "is_review": True,
                            "word": candidate.word_text,
                            "word_id": candidate.word_id,
                            "status": candidate.status,
                            "repetitions": candidate.repetitions,
                            "interval_days": candidate.interval_days,
                            "ease_factor": candidate.ease_factor,
                            "lapses": candidate.lapses,
                            "due_count": due_count,
                        },
                    }
                except (SentenceLengthError, NoValidWordsError):
                    rejected_ids.add(sid)
                    continue

        # Fallback: práctica de vocabulario nuevo con palabra más rara (o aleatoria si falla)
        for _ in range(5):
            sentence_data = data_provider.get_random_sentence()
            try:
                context = StrategyContext(CriteriaType.RAREST_WORD)
                composer = Composer(spacy_model, context)
                exercise = composer.generate_from_text(
                    original_sentence=sentence_data["original_sentence"],
                    traduced_sentence=sentence_data["traduced_sentence"],
                    exercise_type=ex_type,
                )
                return {
                    "id_sentence": sentence_data["id_sentence"],
                    "original_sentence": sentence_data["original_sentence"],
                    "traduced_sentence": sentence_data["traduced_sentence"],
                    "exercise": exercise,
                    "srs_meta": {
                        "is_review": False,
                        "word": exercise.get("lemma") or exercise.get("target_word"),
                        "word_id": None,
                        "status": "new",
                        "repetitions": 0,
                        "interval_days": 0.0,
                        "ease_factor": DEFAULT_EASE_FACTOR,
                        "lapses": 0,
                        "due_count": due_count,
                        "fallback_reason": "no_due_words" if due_count == 0 else "no_matching_sentence",
                    },
                }
            except (SentenceLengthError, NoValidWordsError):
                continue

        raise ValueError("No se pudo generar un ejercicio válido tras múltiples intentos.")

    def get_vocabulary_progress(
        self,
        db: Session,
        *,
        status: Optional[str] = None,
        search: Optional[str] = None,
        skip: int = 0,
        limit: int = 50,
    ) -> dict[str, Any]:
        query = db.query(UserVocabularyProgress)
        if status and status != "all":
            query = query.filter(UserVocabularyProgress.status == status)
        if search:
            cleaned = search.strip().lower()
            if cleaned:
                query = query.filter(UserVocabularyProgress.word_text.ilike(f"%{cleaned}%"))

        total = query.count()
        items = (
            query.order_by(
                UserVocabularyProgress.next_review_at.asc(),
                UserVocabularyProgress.updated_at.desc(),
            )
            .offset(skip)
            .limit(limit)
            .all()
        )
        return {
            "total": total,
            "items": [self._serialize_progress(p) for p in items],
        }

    def get_dashboard_stats(
        self,
        db: Session,
        days: int = 14,
        now: Optional[datetime] = None,
    ) -> dict[str, Any]:
        ts = now or _utcnow()
        today = ts.date()
        end_of_today = datetime(today.year, today.month, today.day, 23, 59, 59)
        window_days = max(7, min(90, int(days)))

        # 1. KPIs de vocabulario SRS
        all_progress = db.query(UserVocabularyProgress).all()
        total_tracked = len(all_progress)
        status_counts = {"learning": 0, "review": 0, "mastered": 0}
        overdue_now = 0
        due_today = 0

        for p in all_progress:
            if p.status in status_counts:
                status_counts[p.status] += 1
            else:
                status_counts["learning"] += 1

            if p.next_review_at is not None:
                if p.next_review_at <= ts:
                    overdue_now += 1
                if p.next_review_at <= end_of_today:
                    due_today += 1

        # 2. Eventos de ejercicio
        all_logs = db.query(ExerciseLog).order_by(ExerciseLog.created_at.asc()).all()
        total_exercises = len(all_logs)
        total_correct = sum(1 for log in all_logs if log.is_correct)
        overall_accuracy = round((total_correct / total_exercises) * 100, 1) if total_exercises else 0.0

        log_dates = [log.created_at.date() for log in all_logs if log.created_at]
        current_streak, longest_streak = _compute_streaks(log_dates, today)

        today_logs = [log for log in all_logs if log.created_at and log.created_at.date() == today]
        today_exercises = len(today_logs)
        today_correct = sum(1 for log in today_logs if log.is_correct)
        today_accuracy = round((today_correct / today_exercises) * 100, 1) if today_exercises else 0.0

        # 3. Actividad diaria (últimos N días)
        daily_map: dict[datetime.date, dict[str, int]] = {}
        start_day = today - timedelta(days=window_days - 1)
        for offset in range(window_days):
            d = start_day + timedelta(days=offset)
            daily_map[d] = {"total": 0, "correct": 0, "incorrect": 0}

        for log in all_logs:
            if not log.created_at:
                continue
            d = log.created_at.date()
            if d in daily_map:
                daily_map[d]["total"] += 1
                if log.is_correct:
                    daily_map[d]["correct"] += 1
                else:
                    daily_map[d]["incorrect"] += 1

        daily_activity = []
        for offset in range(window_days):
            d = start_day + timedelta(days=offset)
            bucket = daily_map[d]
            acc = round((bucket["correct"] / bucket["total"]) * 100, 1) if bucket["total"] else 0.0
            daily_activity.append(
                {
                    "date": d.isoformat(),
                    "label": d.strftime("%d/%m"),
                    "total": bucket["total"],
                    "correct": bucket["correct"],
                    "incorrect": bucket["incorrect"],
                    "accuracy": acc,
                }
            )

        # 4. Pronóstico de repasos (próximos 7 días)
        upcoming_reviews = []
        for offset in range(7):
            d = today + timedelta(days=offset)
            if offset == 0:
                # Incluye todo lo vencido hasta el fin de hoy
                count = sum(
                    1
                    for p in all_progress
                    if p.next_review_at is not None and p.next_review_at <= end_of_today
                )
                label = "Hoy"
            else:
                day_start = datetime(d.year, d.month, d.day, 0, 0, 0)
                day_end = datetime(d.year, d.month, d.day, 23, 59, 59)
                count = sum(
                    1
                    for p in all_progress
                    if p.next_review_at is not None and day_start <= p.next_review_at <= day_end
                )
                label = "Mañana" if offset == 1 else d.strftime("%d/%m")

            upcoming_reviews.append(
                {
                    "date": d.isoformat(),
                    "label": label,
                    "due_count": count,
                }
            )

        # 5. Rendimiento por modalidad
        mode_labels = {"fill": "Escribir", "choice": "Opciones", "listen": "Listening"}
        mode_stats: dict[str, dict[str, int]] = {
            "fill": {"total": 0, "correct": 0},
            "choice": {"total": 0, "correct": 0},
            "listen": {"total": 0, "correct": 0},
        }
        for log in all_logs:
            m = _normalize_mode(log.exercise_mode)
            mode_stats[m]["total"] += 1
            if log.is_correct:
                mode_stats[m]["correct"] += 1

        mode_breakdown = [
            {
                "mode": m,
                "label": mode_labels[m],
                "total": vals["total"],
                "correct": vals["correct"],
                "accuracy": round((vals["correct"] / vals["total"]) * 100, 1) if vals["total"] else 0.0,
            }
            for m, vals in mode_stats.items()
        ]

        # 6. Listas accionables
        due_sorted = sorted(
            [p for p in all_progress if p.next_review_at is not None and p.next_review_at <= end_of_today],
            key=lambda p: (p.next_review_at, p.ease_factor),
        )[:15]

        weakest_sorted = sorted(
            [p for p in all_progress if (p.incorrect_count > 0 or p.lapses > 0)],
            key=lambda p: (-p.lapses, p.ease_factor, -p.incorrect_count),
        )[:10]

        return {
            "kpis": {
                "due_today": due_today,
                "overdue_now": overdue_now,
                "total_tracked_words": total_tracked,
                "learning_words": status_counts["learning"],
                "review_words": status_counts["review"],
                "mastered_words": status_counts["mastered"],
                "total_exercises": total_exercises,
                "overall_accuracy": overall_accuracy,
                "current_streak_days": current_streak,
                "longest_streak_days": longest_streak,
                "today_exercises": today_exercises,
                "today_accuracy": today_accuracy,
            },
            "daily_activity": daily_activity,
            "mastery_distribution": [
                {"key": "learning", "label": "Aprendiendo", "value": status_counts["learning"]},
                {"key": "review", "label": "En repaso", "value": status_counts["review"]},
                {"key": "mastered", "label": "Dominadas", "value": status_counts["mastered"]},
            ],
            "upcoming_reviews": upcoming_reviews,
            "mode_breakdown": mode_breakdown,
            "due_words_list": [self._serialize_progress(p) for p in due_sorted],
            "weakest_words": [self._serialize_progress(p) for p in weakest_sorted],
        }

    @staticmethod
    def _serialize_progress(p: UserVocabularyProgress) -> dict[str, Any]:
        attempts = (p.correct_count or 0) + (p.incorrect_count or 0)
        accuracy = round(((p.correct_count or 0) / attempts) * 100, 1) if attempts else 0.0
        return {
            "id": p.id,
            "word": p.word_text,
            "word_id": p.word_id,
            "source": p.source,
            "status": p.status,
            "repetitions": p.repetitions,
            "interval_days": p.interval_days,
            "ease_factor": p.ease_factor,
            "lapses": p.lapses,
            "correct_count": p.correct_count,
            "incorrect_count": p.incorrect_count,
            "accuracy": accuracy,
            "last_reviewed_at": p.last_reviewed_at.isoformat() if p.last_reviewed_at else None,
            "next_review_at": p.next_review_at.isoformat() if p.next_review_at else None,
        }
