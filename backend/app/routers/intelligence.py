import uuid
from typing import List
from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_user
from app.database import get_db
from app.intelligence.schemas import (
    AnalysisApproveRequest,
    AnalysisGenerateRequest,
    AnalysisUpdateRequest,
    BusinessAnalysisResponse,
)
from app.intelligence.service import BusinessIntelligenceService
from app.models import User

router = APIRouter(
    prefix="/api/v1/enterprises/{enterprise_id}/analyses",
    tags=["Business Intelligence Engine"],
)


@router.post("/generate", response_model=BusinessAnalysisResponse, status_code=status.HTTP_201_CREATED)
async def generate_business_blueprint(
    enterprise_id: uuid.UUID,
    payload: AnalysisGenerateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> BusinessAnalysisResponse:
    """Generate a structured business blueprint using the LLM intelligence engine.
    Persists a new version in PostgreSQL.
    """
    service = BusinessIntelligenceService(db)
    analysis = await service.generate_blueprint(enterprise_id, current_user, payload)
    return BusinessAnalysisResponse.model_validate(analysis)


@router.get("", response_model=List[BusinessAnalysisResponse])
async def list_enterprise_analyses(
    enterprise_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> List[BusinessAnalysisResponse]:
    """List all generated analysis versions for this enterprise."""
    service = BusinessIntelligenceService(db)
    analyses = await service.list_analyses(enterprise_id, current_user.id)
    return [BusinessAnalysisResponse.model_validate(a) for a in analyses]


@router.get("/{analysis_id}", response_model=BusinessAnalysisResponse)
async def get_enterprise_analysis(
    enterprise_id: uuid.UUID,
    analysis_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> BusinessAnalysisResponse:
    """Retrieve a specific business analysis version."""
    service = BusinessIntelligenceService(db)
    analysis = await service.get_analysis(enterprise_id, analysis_id, current_user.id)
    return BusinessAnalysisResponse.model_validate(analysis)


@router.patch("/{analysis_id}", response_model=BusinessAnalysisResponse)
async def update_enterprise_blueprint(
    enterprise_id: uuid.UUID,
    analysis_id: uuid.UUID,
    payload: AnalysisUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> BusinessAnalysisResponse:
    """Allow founder to modify blueprint fields before final approval."""
    service = BusinessIntelligenceService(db)
    updated = await service.update_blueprint(enterprise_id, analysis_id, current_user.id, payload.blueprint)
    return BusinessAnalysisResponse.model_validate(updated)


@router.post("/{analysis_id}/approve", response_model=BusinessAnalysisResponse)
async def approve_enterprise_blueprint(
    enterprise_id: uuid.UUID,
    analysis_id: uuid.UUID,
    payload: AnalysisApproveRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> BusinessAnalysisResponse:
    """Founder officially approves a blueprint version, superseding older versions."""
    service = BusinessIntelligenceService(db)
    approved = await service.approve_blueprint(
        enterprise_id,
        analysis_id,
        current_user.id,
        apply_to_enterprise=payload.apply_to_enterprise,
    )
    return BusinessAnalysisResponse.model_validate(approved)
