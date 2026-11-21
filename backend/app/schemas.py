from datetime import datetime
from typing import Any, Dict, List, Optional
import uuid
import re
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


# Base Schema
class BaseSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# Authentication & User Schemas
class UserRegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, description="Password must be at least 8 characters long")
    full_name: str = Field(min_length=2, max_length=255, description="Full name of the founder")

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v: str) -> str:
        return v.strip().lower()

    @field_validator("password")
    @classmethod
    def validate_password_strength(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("Password must be at least 8 characters long")
        return v


class UserLoginRequest(BaseModel):
    email: EmailStr
    password: str

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v: str) -> str:
        return v.strip().lower()


class UserResponse(BaseSchema):
    id: uuid.UUID
    email: str
    full_name: str
    avatar_url: Optional[str] = None
    is_active: bool
    created_at: datetime
    updated_at: datetime


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class UserProfileUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(None, min_length=2, max_length=255)
    avatar_url: Optional[str] = Field(None, max_length=512)


class PasswordChangeRequest(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, description="New password must be at least 8 characters long")


# Enterprise / Business Schemas
class EnterpriseStageEnum(str):
    IDEATION = "IDEATION"
    MVP = "MVP"
    EARLY_STAGE = "EARLY_STAGE"
    GROWTH = "GROWTH"
    SCALE = "SCALE"


class EnterpriseCreateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=255, description="Business or Company Name")
    slug: Optional[str] = Field(None, max_length=100, description="Unique URL slug (auto-generated if omitted)")
    description: Optional[str] = Field(None, description="Comprehensive overview of what the business does")
    stage: str = Field(default="MVP", description="IDEATION, MVP, EARLY_STAGE, GROWTH, SCALE")
    industry: str = Field(default="Technology / SaaS", description="Industry or Market Domain")
    goals: List[str] = Field(default_factory=list, description="Strategic milestones and founder targets")
    mission_statement: Optional[str] = Field(None, description="Mission statement or vision")
    primary_currency: str = Field(default="USD", min_length=3, max_length=3)
    global_budget_cap: float = Field(default=5000.00, ge=0.0)

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 2:
            raise ValueError("Business name must be at least 2 characters long")
        return cleaned

    @field_validator("slug")
    @classmethod
    def clean_slug(cls, v: Optional[str]) -> Optional[str]:
        if v:
            clean = re.sub(r"[^a-zA-Z0-9_-]", "-", v.strip().lower())
            return re.sub(r"-+", "-", clean).strip("-")
        return None


class EnterpriseUpdateRequest(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=255)
    description: Optional[str] = None
    stage: Optional[str] = None
    industry: Optional[str] = None
    goals: Optional[List[str]] = None
    mission_statement: Optional[str] = None
    primary_currency: Optional[str] = Field(None, min_length=3, max_length=3)
    global_budget_cap: Optional[float] = Field(None, ge=0.0)
    is_active: Optional[bool] = None


class EnterpriseResponse(BaseSchema):
    id: uuid.UUID
    owner_id: Optional[uuid.UUID]
    name: str
    slug: str
    description: Optional[str]
    stage: str
    industry: str
    goals: List[str]
    mission_statement: Optional[str]
    primary_currency: str
    global_budget_cap: float
    current_burn: float
    is_active: bool
    settings: Dict[str, Any]
    created_at: datetime
    updated_at: datetime
