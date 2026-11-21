from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
import uuid
from fastapi import HTTPException, status
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.infrastructure.llm.base import LLMError, LLMParsingError
from app.infrastructure.llm.factory import get_llm_provider
from app.intelligence.prompts import SYSTEM_PROMPT, build_analysis_prompt
from app.intelligence.schemas import (
    AnalysisGenerateRequest,
    StructuredBusinessBlueprint,
)
from app.models import AnalysisStatusEnum, BusinessAnalysis, Enterprise, User


class BusinessIntelligenceService:
    """Service orchestrating business analysis, LLM inference, Pydantic validation,
    versioning, and founder approval workflows.
    """

    def __init__(self, db: AsyncSession):
        self.db = db

    async def _verify_enterprise_ownership(self, enterprise_id: uuid.UUID, user_id: uuid.UUID) -> Enterprise:
        """Verify that the enterprise exists and is owned by the authenticated founder."""
        stmt = select(Enterprise).where(Enterprise.id == enterprise_id)
        result = await self.db.execute(stmt)
        enterprise = result.scalar_one_or_none()

        if not enterprise:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Enterprise not found.",
            )

        if enterprise.owner_id != user_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied: You do not have permission to manage this enterprise.",
            )

        return enterprise

    async def generate_blueprint(
        self,
        enterprise_id: uuid.UUID,
        user: User,
        payload: AnalysisGenerateRequest,
    ) -> BusinessAnalysis:
        """Generate a new structured business blueprint version using the LLM engine."""
        enterprise = await self._verify_enterprise_ownership(enterprise_id, user.id)

        # Determine effective business description
        description = payload.business_description or enterprise.description
        if not description or len(description.strip()) < 10:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="A meaningful business description (minimum 10 characters) is required to generate a blueprint.",
            )

        # Build prompt
        prompt = build_analysis_prompt(
            name=enterprise.name,
            stage=enterprise.stage,
            industry=enterprise.industry,
            description=description,
            goals=enterprise.goals,
            mission=enterprise.mission_statement,
        )

        llm = get_llm_provider()
        target_model = payload.model or settings.OLLAMA_MODEL
        temp = payload.temperature if payload.temperature is not None else 0.2

        try:
            raw_json = await llm.generate_json(
                prompt=prompt,
                system_prompt=SYSTEM_PROMPT,
                model=target_model,
                temperature=temp,
            )
        except LLMError as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"LLM Intelligence Engine error: {exc}",
            )
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Unexpected error communicating with LLM provider: {exc}",
            )

        # Validate structured output with Pydantic
        try:
            blueprint = StructuredBusinessBlueprint.model_validate(raw_json)
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"LLM output failed Pydantic schema validation: {exc}",
            )

        # Determine next version number for this enterprise
        version_stmt = select(func.coalesce(func.max(BusinessAnalysis.version), 0)).where(
            BusinessAnalysis.enterprise_id == enterprise.id
        )
        max_ver = (await self.db.execute(version_stmt)).scalar_one()
        next_version = max_ver + 1

        # Persist new version in database
        analysis = BusinessAnalysis(
            enterprise_id=enterprise.id,
            version=next_version,
            status=AnalysisStatusEnum.GENERATED,
            blueprint_data=blueprint.model_dump(),
            founder_modifications={},
            llm_provider=settings.LLM_PROVIDER,
            model_name=target_model,
        )

        self.db.add(analysis)
        await self.db.commit()
        await self.db.refresh(analysis)

        return analysis

    async def list_analyses(self, enterprise_id: uuid.UUID, user_id: uuid.UUID) -> List[BusinessAnalysis]:
        """List all analysis versions for an enterprise ordered by version descending."""
        await self._verify_enterprise_ownership(enterprise_id, user_id)

        stmt = (
            select(BusinessAnalysis)
            .where(BusinessAnalysis.enterprise_id == enterprise_id)
            .order_by(BusinessAnalysis.version.desc())
        )
        result = await self.db.execute(stmt)
        return list(result.scalars().all())

    async def get_analysis(
        self,
        enterprise_id: uuid.UUID,
        analysis_id: uuid.UUID,
        user_id: uuid.UUID,
    ) -> BusinessAnalysis:
        """Fetch a specific analysis record with ownership isolation."""
        await self._verify_enterprise_ownership(enterprise_id, user_id)

        stmt = select(BusinessAnalysis).where(
            BusinessAnalysis.id == analysis_id,
            BusinessAnalysis.enterprise_id == enterprise_id,
        )
        result = await self.db.execute(stmt)
        analysis = result.scalar_one_or_none()

        if not analysis:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Business analysis version not found.",
            )

        return analysis

    async def update_blueprint(
        self,
        enterprise_id: uuid.UUID,
        analysis_id: uuid.UUID,
        user_id: uuid.UUID,
        modified_blueprint: StructuredBusinessBlueprint,
    ) -> BusinessAnalysis:
        """Enable the founder to edit blueprint fields prior to approval."""
        analysis = await self.get_analysis(enterprise_id, analysis_id, user_id)

        # Track changes as founder modifications
        modifications = {
            "edited_at": datetime.now(timezone.utc).isoformat(),
            "previous_blueprint_summary": analysis.blueprint_data.get("executive_summary"),
        }

        analysis.blueprint_data = modified_blueprint.model_dump()
        analysis.founder_modifications = modifications
        analysis.status = AnalysisStatusEnum.MODIFIED

        self.db.add(analysis)
        await self.db.commit()
        await self.db.refresh(analysis)

        return analysis

    async def approve_blueprint(
        self,
        enterprise_id: uuid.UUID,
        analysis_id: uuid.UUID,
        user_id: uuid.UUID,
        apply_to_enterprise: bool = True,
    ) -> BusinessAnalysis:
        """Founder officially approves a blueprint version, superseding older versions."""
        enterprise = await self._verify_enterprise_ownership(enterprise_id, user_id)
        analysis = await self.get_analysis(enterprise_id, analysis_id, user_id)

        now = datetime.now(timezone.utc)

        # Supersede any currently approved analyses for this enterprise
        supersede_stmt = (
            update(BusinessAnalysis)
            .where(
                BusinessAnalysis.enterprise_id == enterprise_id,
                BusinessAnalysis.status == AnalysisStatusEnum.APPROVED,
                BusinessAnalysis.id != analysis_id,
            )
            .values(status=AnalysisStatusEnum.SUPERSEDED, updated_at=now)
        )
        await self.db.execute(supersede_stmt)

        # Mark this analysis as APPROVED
        analysis.status = AnalysisStatusEnum.APPROVED
        analysis.approved_at = now
        analysis.updated_at = now
        self.db.add(analysis)

        # Optionally update enterprise profile with approved intelligence
        if apply_to_enterprise:
            blueprint = analysis.blueprint_data
            if blueprint.get("industry"):
                enterprise.industry = blueprint["industry"]
            if blueprint.get("strategic_objectives"):
                enterprise.goals = blueprint["strategic_objectives"]
            self.db.add(enterprise)

        await self.db.commit()
        await self.db.refresh(analysis)

        return analysis
