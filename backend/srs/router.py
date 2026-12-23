"""
Rutas FastAPI para el módulo de Repetición Espaciada (SRS) y Estadísticas.
"""

from typing import Annotated, Callable, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from database import get_db
from srs.service import SRSService


def create_srs_router(
    get_data_provider: Callable,
    get_spacy_model: Callable,
    srs_service: Optional[SRSService] = None,
) -> APIRouter:
    """
    Crea un APIRouter desacoplado recibiendo proveedores de dependencias por inyección.
    """
    service = srs_service or SRSService()
    router = APIRouter(prefix="/srs", tags=["srs"])

    DbSession = Annotated[Session, Depends(get_db)]

    @router.get("/next")
    def get_next_srs_exercise(
        db: DbSession,
        mode: Annotated[str, Query(pattern="^(fill|choice|listen|audio)$")] = "fill",
    ):
        provider = get_data_provider()
        if provider is None:
            raise HTTPException(status_code=500, detail="Data provider no está inicializado.")

        spacy_model = get_spacy_model()
        try:
            return service.select_next_srs_exercise(
                db=db,
                data_provider=provider,
                spacy_model=spacy_model,
                mode=mode,
            )
        except Exception as e:
            raise HTTPException(status_code=500, detail=str(e))

    @router.get("/due")
    def get_due_reviews(
        db: DbSession,
        limit: Annotated[int, Query(ge=1, le=100)] = 20,
    ):
        due_items = service.get_due_words(db=db, limit=limit)
        due_count = service.count_due_words(db=db)
        return {
            "due_count": due_count,
            "items": [SRSService._serialize_progress(item) for item in due_items],
        }

    @router.get("/stats")
    def get_srs_stats(
        db: DbSession,
        days: Annotated[int, Query(ge=7, le=90)] = 14,
    ):
        return service.get_dashboard_stats(db=db, days=days)

    @router.get("/vocabulary")
    def get_srs_vocabulary(
        db: DbSession,
        status: Annotated[Optional[str], Query()] = None,
        search: Annotated[Optional[str], Query()] = None,
        skip: Annotated[int, Query(ge=0)] = 0,
        limit: Annotated[int, Query(ge=1, le=100)] = 50,
    ):
        return service.get_vocabulary_progress(
            db=db,
            status=status,
            search=search,
            skip=skip,
            limit=limit,
        )

    return router
