"""
Motor matemático puro de Repetición Espaciada (SuperMemo SM-2 con protecciones pedagógicas).
Sin dependencias de SQLAlchemy, FastAPI ni I/O para máxima testabilidad y reutilización.

Mejoras sobre SM-2 ingenuo:
  1. Prevención de "ease hell": fallar palabras nuevas no desploma EF; un olvido en palabras
     aprendidas penaliza suavemente (-0.20, piso 1.3).
  2. Paso corto de reaprendizaje (10 min) en fallos para diferenciarlos de aciertos (1 día).
  3. Protección anti-inflado por repasos prematuros en la misma sesión (modo aleatorio).
  4. Bonus acotado de memoria cuando se recuerda correctamente una palabra muy vencida.
  5. Cotas superiores seguras para EF (3.5) e intervalo (365 días).
"""

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import math
import re
from typing import Optional

MIN_EASE_FACTOR = 1.3
MAX_EASE_FACTOR = 3.5
DEFAULT_EASE_FACTOR = 2.5
MAX_INTERVAL_DAYS = 365.0
RELEARNING_MINUTES = 10
LAPSE_EF_PENALTY = 0.20
MASTERY_INTERVAL_DAYS = 21.0
MASTERY_MIN_REPETITIONS = 4


@dataclass(frozen=True)
class SM2Result:
    repetitions: int
    interval_days: float
    ease_factor: float
    lapses: int
    status: str
    next_review_at: datetime


def normalize_word(raw_word: str) -> str:
    """
    Normaliza una palabra o lema a su forma canónica en minúsculas,
    conservando apóstrofos internos (ej. don't) y guiones (ej. well-known).
    """
    if not raw_word:
        return ""
    stripped = raw_word.strip().lower()
    cleaned = re.sub(r"^[^a-z0-9]+|[^a-z0-9]+$", "", stripped)
    return cleaned


def compute_quality(
    is_correct: bool,
    hints_used: int = 0,
    response_time_ms: Optional[int] = None,
    mode: str = "fill",
) -> int:
    """
    Deriva automáticamente la calificación SM-2 (0..5) sin fricción para el usuario:
      - Incorrecto:
          0 -> fallo tras pedir 2 o más pistas (olvido total)
          1 -> fallo estándar
      - Correcto:
          3 -> acierto con esfuerzo (usó pistas o respuesta muy lenta)
          4 -> acierto bueno (sin pistas, tiempo moderado o sin medición)
          5 -> acierto instantáneo y seguro (sin pistas y respuesta ágil según modalidad)
    """
    if not is_correct:
        return 0 if hints_used >= 2 else 1

    if hints_used >= 1:
        return 3

    if response_time_ms is None or response_time_ms <= 0:
        return 4

    if mode == "choice":
        fast_threshold_ms, slow_threshold_ms = 5500, 18000
    elif mode in ("listen", "audio"):
        # En listening la reproducción del audio consume varios segundos antes de escribir
        fast_threshold_ms, slow_threshold_ms = 11000, 25000
    else:
        fast_threshold_ms, slow_threshold_ms = 8500, 20000

    if response_time_ms <= fast_threshold_ms:
        return 5
    if response_time_ms > slow_threshold_ms:
        return 3
    return 4


def _derive_status(repetitions: int, interval_days: float) -> str:
    if interval_days >= MASTERY_INTERVAL_DAYS and repetitions >= MASTERY_MIN_REPETITIONS:
        return "mastered"
    if repetitions >= 2:
        return "review"
    return "learning"


def _to_naive_utc(dt: Optional[datetime]) -> Optional[datetime]:
    """Convierte cualquier datetime (aware o naive) a UTC naive para comparaciones seguras."""
    if dt is None:
        return None
    if dt.tzinfo is not None:
        return dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt


def _sanitize_finite(value: Optional[float], default: float) -> float:
    if value is None:
        return default
    try:
        numeric = float(value)
    except (TypeError, ValueError):
        return default
    return numeric if math.isfinite(numeric) else default


def calculate_sm2(
    repetitions: int,
    interval_days: float,
    ease_factor: float,
    quality: int,
    lapses: int,
    now: datetime,
    last_reviewed_at: Optional[datetime] = None,
    existing_next_review_at: Optional[datetime] = None,
) -> SM2Result:
    """
    Aplica SuperMemo SM-2 mejorado con paso de reaprendizaje, control anti-inflado
    para repasos prematuros y bonus acotado para repasos tardíos.
    """
    now_utc = _to_naive_utc(now)
    last_rev_utc = _to_naive_utc(last_reviewed_at)
    existing_due_utc = _to_naive_utc(existing_next_review_at)

    q = max(0, min(5, int(quality)))
    ef = _sanitize_finite(ease_factor, DEFAULT_EASE_FACTOR)
    ef = max(MIN_EASE_FACTOR, min(MAX_EASE_FACTOR, ef))
    reps = max(0, int(repetitions))
    safe_lapses = max(0, int(lapses))
    current_interval = _sanitize_finite(interval_days, 0.0)
    current_interval = max(0.0, min(MAX_INTERVAL_DAYS, current_interval))

    # --- 1. FALLO (q < 3): Siempre reinicia a reaprendizaje corto ---
    if q < 3:
        if reps > 0:
            # Penalización suave tipo Anki solo en olvido de tarjeta ya aprendida
            new_ef = round(max(MIN_EASE_FACTOR, ef - LAPSE_EF_PENALTY), 2)
        else:
            # Palabra nueva fallando inicialmente: evitar "ease hell"
            new_ef = round(max(MIN_EASE_FACTOR, ef - (0.05 if q == 0 else 0.0)), 2)

        return SM2Result(
            repetitions=0,
            interval_days=0.0,
            ease_factor=new_ef,
            lapses=safe_lapses + 1,
            status="learning",
            next_review_at=now_utc + timedelta(minutes=RELEARNING_MINUTES),
        )

    # --- 2. ACIERTO (q >= 3): Verificar si el repaso fue prematuro ---
    elapsed_days: Optional[float] = None
    if last_rev_utc is not None:
        elapsed_days = max(0.0, (now_utc - last_rev_utc).total_seconds() / 86400.0)

    if reps > 0 and current_interval > 0.0 and elapsed_days is not None and elapsed_days < (current_interval * 0.5):
        # Repaso demasiado temprano (<50% del intervalo): no inflar repeticiones ni acortar vencimiento
        preserved_due = existing_due_utc or (now_utc + timedelta(days=current_interval))
        if preserved_due < now_utc + timedelta(days=current_interval):
            preserved_due = now_utc + timedelta(days=current_interval)

        return SM2Result(
            repetitions=reps,
            interval_days=current_interval,
            ease_factor=round(ef, 2),
            lapses=safe_lapses,
            status=_derive_status(reps, current_interval),
            next_review_at=preserved_due,
        )

    # --- 3. Actualización estándar SM-2 de Ease Factor para q in {3, 4, 5} ---
    new_ef = ef + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))
    new_ef = round(max(MIN_EASE_FACTOR, min(MAX_EASE_FACTOR, new_ef)), 2)

    # --- 4. Cálculo del nuevo intervalo ---
    if reps == 0:
        new_interval = 1.0
    elif reps == 1:
        new_interval = 6.0
    else:
        base_interval = current_interval if current_interval > 0.0 else 6.0
        if elapsed_days is not None and elapsed_days > base_interval:
            # Bonus acotado por recordar correctamente tras un retraso (overdue)
            overdue_days = elapsed_days - base_interval
            bonus_weight = 0.5 if q == 5 else (0.25 if q == 4 else 0.0)
            effective_base = base_interval + (overdue_days * bonus_weight)
            new_interval = round(effective_base * new_ef, 2)
        elif elapsed_days is not None and elapsed_days < base_interval:
            # Repaso ligeramente anticipado (50%..100%): crédito proporcional sin inflación artificial
            ratio = elapsed_days / base_interval
            full_next = base_interval * new_ef
            new_interval = round(base_interval + (full_next - base_interval) * ratio, 2)
        else:
            new_interval = round(base_interval * new_ef, 2)

    new_interval = round(min(MAX_INTERVAL_DAYS, max(1.0, new_interval)), 2)
    new_repetitions = reps + 1
    new_status = _derive_status(new_repetitions, new_interval)
    next_review = now_utc + timedelta(days=new_interval)

    if existing_due_utc is not None and next_review < existing_due_utc:
        next_review = existing_due_utc

    return SM2Result(
        repetitions=new_repetitions,
        interval_days=new_interval,
        ease_factor=new_ef,
        lapses=safe_lapses,
        status=new_status,
        next_review_at=next_review,
    )
