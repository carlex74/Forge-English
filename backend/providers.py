import re
import pandas as pd
from typing import Dict, Any, Optional, Callable
from sqlalchemy import text
from sqlalchemy.exc import OperationalError
from sqlalchemy.sql import func
from composer.interfaces import IDataProvider
from database import SessionLocal
from models import Sentence


def _sanitize_fts_token(word: str) -> str:
    """Limpia la palabra para construir una consulta FTS5 segura sin operadores sintácticos."""
    cleaned = re.sub(r"[^a-zA-Z0-9'\-]", "", (word or "").strip()).lower()
    if not re.search(r"[a-z0-9]", cleaned):
        return ""
    return cleaned


class ExcelDataProvider(IDataProvider):
    """
    Proveedor de datos que lee oraciones desde un archivo Excel.
    Implementa el patrón Strategy (IDataProvider) para inyectarlo en el Composer.
    """
    def __init__(self, file_path: str):
        self.file_path = file_path
        self._df = None
        self._load_data()
        
    def _load_data(self):
        try:
            self._df = pd.read_excel(self.file_path)
            required_columns = {"id_sentence", "original_sentence", "traduced_sentence"}
            if not required_columns.issubset(self._df.columns):
                missing = required_columns - set(self._df.columns)
                raise ValueError(f"El archivo Excel no tiene las columnas requeridas. Faltan: {missing}")
        except Exception as e:
            raise RuntimeError(f"Error al cargar el archivo Excel {self.file_path}: {e}")

    def get_random_sentence(self, tag: str = None) -> Dict[str, Any]:
        """
        Retorna una oración aleatoria del dataset cargado en memoria.
        """
        if self._df is None or self._df.empty:
            raise ValueError("No hay datos disponibles en el archivo Excel.")
            
        row = self._df.sample(n=1).iloc[0]
        
        return {
            "id_sentence": int(row["id_sentence"]),
            "original_sentence": str(row["original_sentence"]),
            "traduced_sentence": str(row["traduced_sentence"])
        }

    def get_sentence_by_word(
        self,
        word: str,
        exclude_sentence_ids: Optional[list[int]] = None,
    ) -> Optional[Dict[str, Any]]:
        """
        Busca una oración del dataset Excel que contenga la palabra exacta (límites de palabra).
        """
        if self._df is None or self._df.empty:
            return None

        cleaned = _sanitize_fts_token(word)
        if not cleaned:
            return None

        pattern = rf"\b{re.escape(cleaned)}\b"
        matches = self._df[self._df["original_sentence"].astype(str).str.contains(pattern, case=False, regex=True)]
        if matches.empty:
            return None

        if exclude_sentence_ids:
            filtered = matches[~matches["id_sentence"].isin(exclude_sentence_ids)]
            if not filtered.empty:
                matches = filtered

        row = matches.sample(n=1).iloc[0]
        return {
            "id_sentence": int(row["id_sentence"]),
            "original_sentence": str(row["original_sentence"]),
            "traduced_sentence": str(row["traduced_sentence"]),
        }


class SQLiteDataProvider(IDataProvider):
    """
    Proveedor de datos que lee oraciones desde la base de datos SQLite usando SQLAlchemy.
    Soporta inyección de session_factory para facilitar pruebas unitarias y desacoplamiento.
    """
    def __init__(self, session_factory: Callable = SessionLocal):
        self._session_factory = session_factory

    def get_random_sentence(self, tag: str = None) -> Dict[str, Any]:
        session = self._session_factory()
        try:
            sentence = session.query(Sentence).order_by(func.random()).first()
            
            if not sentence:
                raise ValueError("La tabla 'sentences' de la base de datos está vacía.")
            
            return {
                "id_sentence": sentence.id_sentence,
                "original_sentence": sentence.original_sentence,
                "traduced_sentence": sentence.traduced_sentence
            }
        finally:
            session.close()

    def get_sentence_by_word(
        self,
        word: str,
        exclude_sentence_ids: Optional[list[int]] = None,
    ) -> Optional[Dict[str, Any]]:
        """
        Obtiene una oración que contenga la palabra buscada utilizando el índice FTS5
        (`sentences_fts`) para búsquedas de milisegundos sobre 227k+ registros.
        Si FTS5 no está disponible (p.ej. DB de prueba), usa un fallback con LIKE + límites.
        """
        cleaned = _sanitize_fts_token(word)
        if not cleaned:
            return None

        exclude_ids = [int(i) for i in (exclude_sentence_ids or []) if i is not None]
        fts_query = f'"{cleaned}"'

        session = self._session_factory()
        try:
            row = self._query_fts(session, fts_query, exclude_ids)
            if row is None and exclude_ids:
                # Si todas las oraciones coincidentes estaban excluidas, permitir reutilizar alguna
                row = self._query_fts(session, fts_query, [])

            if row is not None:
                return {
                    "id_sentence": row[0],
                    "original_sentence": row[1],
                    "traduced_sentence": row[2],
                }
            return None
        except OperationalError:
            # Fallback seguro si la tabla virtual FTS5 aún no existe
            return self._query_like_fallback(session, cleaned, exclude_ids)
        finally:
            session.close()

    def _query_fts(self, session, fts_query: str, exclude_ids: list[int]):
        params: Dict[str, Any] = {"q": fts_query}
        exclude_clause = ""
        if exclude_ids:
            placeholders = ", ".join(f":ex_{idx}" for idx in range(len(exclude_ids)))
            exclude_clause = f"AND s.id_sentence NOT IN ({placeholders})"
            for idx, sid in enumerate(exclude_ids):
                params[f"ex_{idx}"] = sid

        # Primero priorizamos oraciones en el rango óptimo del Composer (longitud 12..180 chars)
        sql_preferred = text(
            f"""
            SELECT s.id_sentence, s.original_sentence, s.traduced_sentence
            FROM sentences_fts f
            JOIN sentences s ON s.id_sentence = f.rowid
            WHERE sentences_fts MATCH :q
              AND length(s.original_sentence) BETWEEN 12 AND 180
              {exclude_clause}
            ORDER BY RANDOM()
            LIMIT 1
            """
        )
        row = session.execute(sql_preferred, params).fetchone()
        if row is not None:
            return row

        # Fallback sin restricción de longitud de caracteres
        sql_any = text(
            f"""
            SELECT s.id_sentence, s.original_sentence, s.traduced_sentence
            FROM sentences_fts f
            JOIN sentences s ON s.id_sentence = f.rowid
            WHERE sentences_fts MATCH :q
              {exclude_clause}
            ORDER BY RANDOM()
            LIMIT 1
            """
        )
        return session.execute(sql_any, params).fetchone()

    def _query_like_fallback(self, session, cleaned_word: str, exclude_ids: list[int]) -> Optional[Dict[str, Any]]:
        pattern = re.compile(rf"\b{re.escape(cleaned_word)}\b", re.IGNORECASE)
        query = session.query(Sentence).filter(Sentence.original_sentence.ilike(f"%{cleaned_word}%"))
        candidates = query.order_by(func.random()).limit(50).all()

        matching = [s for s in candidates if pattern.search(s.original_sentence)]
        if not matching:
            return None

        if exclude_ids:
            filtered = [s for s in matching if s.id_sentence not in exclude_ids]
            if filtered:
                matching = filtered

        chosen = matching[0]
        return {
            "id_sentence": chosen.id_sentence,
            "original_sentence": chosen.original_sentence,
            "traduced_sentence": chosen.traduced_sentence,
        }
