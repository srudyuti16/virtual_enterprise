import uuid
import pytest
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Enterprise, Department, DepartmentRole


@pytest.mark.asyncio
async def test_create_and_query_enterprise(db_session: AsyncSession):
    """Verify that an Enterprise record can be created and queried."""
    enterprise = Enterprise(
        name="Synthetix Labs Corp",
        slug="synthetix-labs",
        mission_statement="Autonomous multi-agent enterprise operating at zero marginal cost.",
        founding_charter="Operate with complete auditability and sovereign human-in-the-loop oversight.",
        global_budget_cap=10000.00,
    )
    db_session.add(enterprise)
    await db_session.commit()
    await db_session.refresh(enterprise)

    assert enterprise.id is not None
    assert enterprise.slug == "synthetix-labs"
    assert enterprise.is_active is True

    # Query back
    stmt = select(Enterprise).where(Enterprise.slug == "synthetix-labs")
    result = await db_session.execute(stmt)
    retrieved = result.scalar_one()
    assert retrieved.name == "Synthetix Labs Corp"
    assert retrieved.settings["default_llm_provider"] == "ollama"


@pytest.mark.asyncio
async def test_dynamic_department_creation_and_cascade(db_session: AsyncSession):
    """Verify dynamic department creation and cascading deletion."""
    enterprise = Enterprise(
        name="Apex Systems Inc",
        slug="apex-systems",
    )
    db_session.add(enterprise)
    await db_session.commit()
    await db_session.refresh(enterprise)

    dept_eng = Department(
        enterprise_id=enterprise.id,
        code="ENG",
        name="Engineering & Systems Architecture",
        budget_allocated=5000.00,
        color_hex="#3B82F6",
    )
    dept_growth = Department(
        enterprise_id=enterprise.id,
        code="GROWTH",
        name="Growth & Marketing",
        budget_allocated=2500.00,
        color_hex="#10B981",
    )
    db_session.add_all([dept_eng, dept_growth])
    await db_session.commit()

    # Query departments for enterprise
    stmt = select(Department).where(Department.enterprise_id == enterprise.id)
    result = await db_session.execute(stmt)
    departments = result.scalars().all()
    assert len(departments) == 2
    codes = {d.code for d in departments}
    assert "ENG" in codes
    assert "GROWTH" in codes

    # Test duplicate department code under same enterprise fails unique constraint
    dup_dept = Department(
        enterprise_id=enterprise.id,
        code="ENG",
        name="Engineering Duplicate",
    )
    db_session.add(dup_dept)
    with pytest.raises(IntegrityError):
        await db_session.commit()
    await db_session.rollback()

    # Test cascade delete: deleting enterprise removes departments
    await db_session.delete(enterprise)
    await db_session.commit()

    stmt = select(Department).where(Department.enterprise_id == enterprise.id)
    result = await db_session.execute(stmt)
    assert len(result.scalars().all()) == 0
