"""
Motor matemático puro de Repetición Espaciada (SuperMemo SM-2).
Sin dependencias de SQLAlchemy, FastAPI ni I/O para máxima testabilidad y reutilización.
"""

from dataclasses import dataclass
from datetime import datetime, timedelta
import re
from typing import Optional

MIN_EASE_FACTOR = 1.3
DEFAULT_EASE_FACTOR = 2.5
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
          3 -> acierto con esfuerzo (usó pistas o tardó > 20s)
          4 -> acierto bueno (sin pistas, tiempo moderado o sin medición)
          5 -> acierto instantáneo y seguro (sin pistas y respuesta ágil)
    """
    if not is_correct:
        return 0 if hints_used >= 2 else 1

    if hints_used >= 1:
        return 3

    if response_time_ms is None or response_time_ms <= 0:
        return 4

    fast_threshold_ms = 5500 if mode == "choice" else 8500
    slow_threshold_ms = 20000

    if response_time_ms <= fast_threshold_ms:
        return 5
    if response_time_ms > slow_threshold_ms:
        return 3
    return 4


def calculate_sm2(
    repetitions: int,
    interval_days: float,
    ease_factor: float,
    quality: int,
    lapses: int,
    now: datetime,
) -> SM2Result:
    """
    Aplica la fórmula SuperMemo SM-2 y calcula el próximo intervalo y estado pedagógico.
    """
    q = max(0, min(5, int(quality)))
    ef = float(ease_factor) if ease_factor else DEFAULT_EASE_FACTOR

    # Actualización de Ease Factor (fórmula SM-2 estándar con piso 1.3)
    new_ef = ef + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))
    new_ef = round(max(MIN_EASE_FACTOR, new_ef), 2)

    if q < 3:
        new_repetitions = 0
        new_interval = 1.0
        new_lapses = int(lapses) + 1
        status = "learning"
    else:
        if repetitions == 0:
            new_interval = 1.0
        elif repetitions == 1:
            new_interval = 6.0
        else:
            base_interval = interval_days if interval_days > 0 else 6.0
            new_interval = round(base_interval * new_ef, 2)

        new_repetitions = int(repetitions) + 1
        new_lapses = int(lapses)

        if new_interval >= MASTERY_INTERVAL_DAYS and new_repetitions >= MASTERY_MIN_REPETITIONS:
            status = "mastered"
        elif new_repetitions >= 2:
            status = "review"
        else:
            status = "learning"

    next_review = now + timedelta(days=new_interval)

    return SM2Result(
        repetitions=new_repetitions,
        interval_days=new_interval,
        ease_factor=new_ef,
        lapses=new_lapses,
        status=status,
        next_review_at=next_review,
    )
