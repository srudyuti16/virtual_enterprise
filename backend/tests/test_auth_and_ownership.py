import pytest
from httpx import AsyncClient
from fastapi import status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
import bcrypt

from app.models import User, Enterprise


@pytest.mark.asyncio
async def test_user_registration_and_secure_password_hashing(client: AsyncClient, db_session: AsyncSession):
    """Verify that user registration hashes password securely and never stores plaintext."""
    register_payload = {
        "email": "founder@synthetix.ai",
        "password": "SecurePassword123!",
        "full_name": "Dr. Sarah Chen",
    }
    response = await client.post("/api/v1/auth/register", json=register_payload)
    assert response.status_code == status.HTTP_201_CREATED
    data = response.json()

    assert "access_token" in data
    assert data["token_type"] == "bearer"
    assert data["user"]["email"] == "founder@synthetix.ai"
    assert data["user"]["full_name"] == "Dr. Sarah Chen"
    # Ensure password is never exposed in response
    assert "password" not in data["user"]
    assert "hashed_password" not in data["user"]

    # Verify directly in the database that password is cryptographically hashed with bcrypt
    stmt = select(User).where(User.email == "founder@synthetix.ai")
    result = await db_session.execute(stmt)
    db_user = result.scalar_one()

    assert db_user.hashed_password != "SecurePassword123!"
    assert db_user.hashed_password.startswith("$2b$") or db_user.hashed_password.startswith("$2a$")
    assert bcrypt.checkpw(b"SecurePassword123!", db_user.hashed_password.encode("utf-8")) is True


@pytest.mark.asyncio
async def test_registration_validation_and_duplicate_email(client: AsyncClient):
    """Verify email uniqueness and password length validation."""
    payload = {
        "email": "ceo@acme.com",
        "password": "Pass1234Secure!",
        "full_name": "John Doe",
    }
    res1 = await client.post("/api/v1/auth/register", json=payload)
    assert res1.status_code == status.HTTP_201_CREATED

    # Duplicate email attempt
    res2 = await client.post("/api/v1/auth/register", json=payload)
    assert res2.status_code == status.HTTP_409_CONFLICT
    assert "already exists" in res2.json()["detail"]

    # Weak / short password validation
    weak_payload = {
        "email": "another@acme.com",
        "password": "short",
        "full_name": "Another User",
    }
    res3 = await client.post("/api/v1/auth/register", json=weak_payload)
    assert res3.status_code == 422


@pytest.mark.asyncio
async def test_authentication_login_flow(client: AsyncClient):
    """Verify login validation, credential verification, and invalid password rejection."""
    # Register user
    reg_payload = {
        "email": "login_test@veos.dev",
        "password": "SuperSecretPassword123!",
        "full_name": "Alex Mercer",
    }
    await client.post("/api/v1/auth/register", json=reg_payload)

    # Valid Login
    login_res = await client.post("/api/v1/auth/login", json={
        "email": "login_test@veos.dev",
        "password": "SuperSecretPassword123!",
    })
    assert login_res.status_code == status.HTTP_200_OK
    token = login_res.json()["access_token"]
    assert bool(token) is True

    # Invalid Password
    bad_login_res = await client.post("/api/v1/auth/login", json={
        "email": "login_test@veos.dev",
        "password": "WrongPassword999!",
    })
    assert bad_login_res.status_code == status.HTTP_401_UNAUTHORIZED

    # Nonexistent User
    ghost_res = await client.post("/api/v1/auth/login", json={
        "email": "ghost@veos.dev",
        "password": "SuperSecretPassword123!",
    })
    assert ghost_res.status_code == status.HTTP_401_UNAUTHORIZED


@pytest.mark.asyncio
async def test_protected_routes_and_profile_management(client: AsyncClient):
    """Verify token protection, /me endpoint, and profile/password updates."""
    # Unauthenticated request fails with 401
    me_unauth = await client.get("/api/v1/auth/me")
    assert me_unauth.status_code == status.HTTP_401_UNAUTHORIZED

    # Register and get token
    reg_res = await client.post("/api/v1/auth/register", json={
        "email": "profile_founder@veos.dev",
        "password": "InitialPassword123!",
        "full_name": "Founder One",
    })
    token = reg_res.json()["access_token"]
    auth_header = {"Authorization": f"Bearer {token}"}

    # Authenticated /me request
    me_res = await client.get("/api/v1/auth/me", headers=auth_header)
    assert me_res.status_code == status.HTTP_200_OK
    assert me_res.json()["full_name"] == "Founder One"

    # Update profile
    patch_res = await client.patch("/api/v1/auth/me", headers=auth_header, json={
        "full_name": "Founder One, CEO",
        "avatar_url": "https://veos.dev/avatars/founder.png",
    })
    assert patch_res.status_code == status.HTTP_200_OK
    assert patch_res.json()["full_name"] == "Founder One, CEO"
    assert patch_res.json()["avatar_url"] == "https://veos.dev/avatars/founder.png"

    # Change password
    pwd_res = await client.post("/api/v1/auth/change-password", headers=auth_header, json={
        "current_password": "InitialPassword123!",
        "new_password": "NewSecurePassword456!",
    })
    assert pwd_res.status_code == status.HTTP_200_OK

    # Old password no longer works
    old_login = await client.post("/api/v1/auth/login", json={
        "email": "profile_founder@veos.dev",
        "password": "InitialPassword123!",
    })
    assert old_login.status_code == status.HTTP_401_UNAUTHORIZED

    # New password works
    new_login = await client.post("/api/v1/auth/login", json={
        "email": "profile_founder@veos.dev",
        "password": "NewSecurePassword456!",
    })
    assert new_login.status_code == status.HTTP_200_OK


@pytest.mark.asyncio
async def test_multiple_businesses_and_ownership_isolation(client: AsyncClient):
    """Verify that users can own multiple businesses, and that business ownership isolation is strictly enforced."""
    # 1. Register Founder A
    res_a = await client.post("/api/v1/auth/register", json={
        "email": "founder_a@veos.dev",
        "password": "Password123!A",
        "full_name": "Alice Founder",
    })
    token_a = res_a.json()["access_token"]
    headers_a = {"Authorization": f"Bearer {token_a}"}

    # 2. Register Founder B
    res_b = await client.post("/api/v1/auth/register", json={
        "email": "founder_b@veos.dev",
        "password": "Password123!B",
        "full_name": "Bob Competitor",
    })
    token_b = res_b.json()["access_token"]
    headers_b = {"Authorization": f"Bearer {token_b}"}

    # 3. Founder A creates Business 1 via wizard
    biz1_payload = {
        "name": "Alpha Cloud AI",
        "industry": "Artificial Intelligence / Enterprise",
        "stage": "MVP",
        "description": "Autonomous cloud optimization platform for enterprise workloads.",
        "goals": ["Build prototype", "Secure seed funding", "Sign 3 LOIs"],
        "global_budget_cap": 8000.00,
    }
    biz1_res = await client.post("/api/v1/enterprises", headers=headers_a, json=biz1_payload)
    assert biz1_res.status_code == status.HTTP_201_CREATED
    biz1_data = biz1_res.json()
    biz1_id = biz1_data["id"]
    assert biz1_data["name"] == "Alpha Cloud AI"
    assert biz1_data["stage"] == "MVP"
    assert biz1_data["industry"] == "Artificial Intelligence / Enterprise"
    assert len(biz1_data["goals"]) == 3

    # 4. Founder A creates a SECOND business (Multiple business ownership)
    biz2_payload = {
        "name": "Beta Quantum Systems",
        "industry": "Deep Tech / Quantum",
        "stage": "IDEATION",
        "description": "Next-gen quantum simulator algorithms.",
        "goals": ["Publish research whitepaper"],
        "global_budget_cap": 15000.00,
    }
    biz2_res = await client.post("/api/v1/enterprises", headers=headers_a, json=biz2_payload)
    assert biz2_res.status_code == status.HTTP_201_CREATED
    biz2_id = biz2_res.json()["id"]

    # 5. Founder A lists their businesses -> Sees both Business 1 and Business 2
    list_a_res = await client.get("/api/v1/enterprises", headers=headers_a)
    assert list_a_res.status_code == status.HTTP_200_OK
    list_a = list_a_res.json()
    assert len(list_a) == 2
    biz_ids_a = {b["id"] for b in list_a}
    assert biz1_id in biz_ids_a
    assert biz2_id in biz_ids_a

    # 6. Founder B creates Business 3
    biz3_payload = {
        "name": "Gamma Logistics",
        "industry": "Supply Chain & Logistics",
        "stage": "GROWTH",
        "description": "Automated drone delivery dispatch network.",
        "goals": ["Expand to 5 major metros"],
        "global_budget_cap": 25000.00,
    }
    biz3_res = await client.post("/api/v1/enterprises", headers=headers_b, json=biz3_payload)
    assert biz3_res.status_code == status.HTTP_201_CREATED
    biz3_id = biz3_res.json()["id"]

    # 7. Founder B lists their businesses -> Sees ONLY Business 3 (Zero leak of Founder A's businesses)
    list_b_res = await client.get("/api/v1/enterprises", headers=headers_b)
    assert list_b_res.status_code == status.HTTP_200_OK
    list_b = list_b_res.json()
    assert len(list_b) == 1
    assert list_b[0]["id"] == biz3_id

    # 8. ENFORCE OWNERSHIP ISOLATION:
    # Founder B maliciously attempts to inspect Business 1 owned by Founder A -> 403 Forbidden
    hack_get = await client.get(f"/api/v1/enterprises/{biz1_id}", headers=headers_b)
    assert hack_get.status_code == status.HTTP_403_FORBIDDEN
    assert "Access denied" in hack_get.json()["detail"]

    # Founder B maliciously attempts to update Business 1 owned by Founder A -> 403 Forbidden
    hack_patch = await client.patch(f"/api/v1/enterprises/{biz1_id}", headers=headers_b, json={
        "name": "Hacked Business Name",
    })
    assert hack_patch.status_code == status.HTTP_403_FORBIDDEN

    # Founder B maliciously attempts to delete Business 1 owned by Founder A -> 403 Forbidden
    hack_delete = await client.delete(f"/api/v1/enterprises/{biz1_id}", headers=headers_b)
    assert hack_delete.status_code == status.HTTP_403_FORBIDDEN

    # 9. Founder A CAN update and delete their own business
    legit_patch = await client.patch(f"/api/v1/enterprises/{biz1_id}", headers=headers_a, json={
        "stage": "EARLY_STAGE",
        "global_budget_cap": 12000.00,
    })
    assert legit_patch.status_code == status.HTTP_200_OK
    assert legit_patch.json()["stage"] == "EARLY_STAGE"
    assert legit_patch.json()["global_budget_cap"] == 12000.00

    legit_delete = await client.delete(f"/api/v1/enterprises/{biz2_id}", headers=headers_a)
    assert legit_delete.status_code == status.HTTP_204_NO_CONTENT

    # Verify Business 2 was deleted
    list_a_after = await client.get("/api/v1/enterprises", headers=headers_a)
    assert len(list_a_after.json()) == 1
    assert list_a_after.json()[0]["id"] == biz1_id
