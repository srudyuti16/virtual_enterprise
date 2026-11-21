import re
import uuid
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_user
from app.database import get_db
from app.models import Enterprise, User
from app.schemas import (
    EnterpriseCreateRequest,
    EnterpriseResponse,
    EnterpriseUpdateRequest,
)

router = APIRouter(prefix="/api/v1/enterprises", tags=["Enterprises & Businesses"])


def generate_unique_slug(base_name: str) -> str:
    """Generate a clean URL slug from the business name."""
    clean = re.sub(r"[^a-zA-Z0-9_-]", "-", base_name.strip().lower())
    clean = re.sub(r"-+", "-", clean).strip("-")
    if not clean:
        clean = "business"
    short_uuid = uuid.uuid4().hex[:6]
    return f"{clean}-{short_uuid}"


@router.get("", response_model=List[EnterpriseResponse])
async def list_my_enterprises(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> List[EnterpriseResponse]:
    """Retrieve all businesses owned by the authenticated founder.
    Enforces business ownership isolation.
    """
    stmt = (
        select(Enterprise)
        .where(Enterprise.owner_id == current_user.id)
        .order_by(Enterprise.created_at.desc())
    )
    result = await db.execute(stmt)
    enterprises = result.scalars().all()
    return [EnterpriseResponse.model_validate(e) for e in enterprises]


@router.post("", response_model=EnterpriseResponse, status_code=status.HTTP_201_CREATED)
async def create_enterprise(
    payload: EnterpriseCreateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> EnterpriseResponse:
    """Create a new business / enterprise via the Business Creation Wizard.
    Enforces business ownership binding to the authenticated user.
    """
    # Slug resolution
    slug = payload.slug
    if slug:
        # Check if slug is already taken
        stmt = select(Enterprise).where(Enterprise.slug == slug)
        res = await db.execute(stmt)
        if res.scalar_one_or_none():
            slug = f"{slug}-{uuid.uuid4().hex[:6]}"
    else:
        slug = generate_unique_slug(payload.name)

    new_enterprise = Enterprise(
        owner_id=current_user.id,
        name=payload.name,
        slug=slug,
        description=payload.description,
        stage=payload.stage,
        industry=payload.industry,
        goals=payload.goals,
        mission_statement=payload.mission_statement,
        primary_currency=payload.primary_currency,
        global_budget_cap=payload.global_budget_cap,
        is_active=True,
    )

    db.add(new_enterprise)
    await db.commit()
    await db.refresh(new_enterprise)

    return EnterpriseResponse.model_validate(new_enterprise)


@router.get("/{enterprise_id}", response_model=EnterpriseResponse)
async def get_enterprise(
    enterprise_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> EnterpriseResponse:
    """Retrieve details for a specific business.
    Strictly verifies ownership isolation: founders can only access their own businesses.
    """
    stmt = select(Enterprise).where(Enterprise.id == enterprise_id)
    result = await db.execute(stmt)
    enterprise = result.scalar_one_or_none()

    if not enterprise:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Business not found.",
        )

    # Ownership isolation check
    if enterprise.owner_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: You do not have permission to view or manage this business.",
        )

    return EnterpriseResponse.model_validate(enterprise)


@router.patch("/{enterprise_id}", response_model=EnterpriseResponse)
async def update_enterprise(
    enterprise_id: uuid.UUID,
    payload: EnterpriseUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> EnterpriseResponse:
    """Update business profile, stage, industry, goals, and budget.
    Strictly verifies ownership isolation.
    """
    stmt = select(Enterprise).where(Enterprise.id == enterprise_id)
    result = await db.execute(stmt)
    enterprise = result.scalar_one_or_none()

    if not enterprise:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Business not found.",
        )

    # Ownership isolation check
    if enterprise.owner_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: You do not have permission to modify this business.",
        )

    update_data = payload.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(enterprise, field, value)

    db.add(enterprise)
    await db.commit()
    await db.refresh(enterprise)

    return EnterpriseResponse.model_validate(enterprise)


@router.delete("/{enterprise_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_enterprise(
    enterprise_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Delete a business and its associated resources.
    Strictly verifies ownership isolation.
    """
    stmt = select(Enterprise).where(Enterprise.id == enterprise_id)
    result = await db.execute(stmt)
    enterprise = result.scalar_one_or_none()

    if not enterprise:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Business not found.",
        )

    # Ownership isolation check
    if enterprise.owner_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: You do not have permission to delete this business.",
        )

    await db.delete(enterprise)
    await db.commit()
