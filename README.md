    q# Virtual Enterprise OS (VEOS)

**Virtual Enterprise OS (VEOS)** is an enterprise management platform where a human founder acts as the Chief Executive Officer (CEO) and autonomous AI agents operate dynamically configured departments of a virtual company.

---

## Architecture Documentation

Detailed architectural specifications and design documents are available in the [`docs/`](./docs) directory:
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — Modular monolithic system architecture, LangGraph execution lifecycle, real-time WebSocket protocol, and Phaser 2D virtual office design.
- [docs/DATABASE_DESIGN.md](./docs/DATABASE_DESIGN.md) — PostgreSQL 16+ relational schema, Entity-Relationship Diagram (ERD), table definitions, indexes, and Alembic migration strategy.
- [docs/API_DESIGN.md](./docs/API_DESIGN.md) — RESTful API specifications and bidirectional WebSocket protocol contracts.
- [docs/DEVELOPMENT_ROADMAP.md](./docs/DEVELOPMENT_ROADMAP.md) — Dependency-aware phased implementation roadmap.

---

## Capabilities Implemented (Phases 1, 2 & Business Intelligence Engine)

- **Business Intelligence Engine & Strategic Blueprinting:**
  - Decomposes unstructured business descriptions into structured blueprints identifying:
    - **Refined Industry & Business Model** (monetization architecture, pricing tiers).
    - **Target Audience** (Ideal Customer Profiles, buyer personas).
    - **Strategic Corporate Objectives** (high-level milestones).
    - **Tailor-Made Department Recommendations** with detailed rationale, suggested specialist roles, key deliverables, and priority rankings (**strictly avoiding hardcoded industry-to-department mappings**).
    - **Operational Capabilities** with priority classification (Critical, High, Medium, Low).
    - **Inter-Departmental & Capability Dependencies** detailing prerequisite chains and blockers.
    - **Critical Assumptions, Uncertainties & Risks** with impact ratings and mitigation strategies.
  - **Provider-Independent LLM Engine:** Pluggable `LLMProviderInterface` featuring native `OllamaProvider` (supporting local models like `llama3.1:latest`, `qwen2.5-coder`), timeout guards, robust JSON parsing, and test-isolated `MockLLMProvider`.
  - **Analysis Versioning & PostgreSQL Persistence:** Every analysis generates an incremental version (`v1`, `v2`, etc.) in `business_analyses`.
  - **Editable Founder Approval:** Founders can edit blueprint fields before approval. Approving a version sets it to `APPROVED`, supersedes older versions, and updates the enterprise's corporate profile.
- **Authentication & Security:** User registration, login, secure bcrypt password hashing (never storing plaintext passwords), JWT bearer token validation, protected FastAPI routes (`/api/v1/auth/*`), and founder profile management.
- **Multi-Business Ownership & Isolation:** Founders can create and own multiple businesses (`enterprises`). Strict ownership isolation ensures that founders can only access, view, update, or delete businesses they own.
- **Business Creation Wizard & Founder Dashboard UI:** React 18 + Tailwind dashboard featuring:
  - Strategic AI Blueprint Viewer with version history, editable inline controls, and approval flows.
  - Business Switcher dropdown with quick switching across multiple owned enterprises.
  - Active business overview with dynamic stage badges, industry domain, mission statement, budget burn gauges, and milestone checklists.
  - Profile and password management modal.
  - Real-time `/api/health` system telemetry monitor.
- **Backend Architecture:** Python 3.11+ / FastAPI 0.115+, Async SQLAlchemy 2.0, PostgreSQL 16 (`asyncpg`) with SQLite fallback for local development, Alembic migrations, Pydantic Settings v2.
- **Automated Verification:** 100% passing test suites across both backend (`pytest`, 15/15 tests) and frontend (`vitest`, 5/5 tests).

---

## Project Structure

```
virtual-enterprise-os/
├── docker-compose.yml          # PostgreSQL 16 service definition with healthcheck
├── .env.example                # Global environment template (never commit .env)
├── .gitignore                  # Git ignore rules for Python, Node, and secrets
├── README.md                   # This documentation
├── docs/                       # Architectural blueprints and specifications
│   ├── ARCHITECTURE.md
│   ├── DATABASE_DESIGN.md
│   ├── API_DESIGN.md
│   └── DEVELOPMENT_ROADMAP.md
├── backend/                    # FastAPI Modular Monolith Backend
│   ├── alembic/                # Async Alembic migrations
│   │   ├── env.py
│   │   ├── script.py.mako
│   │   └── versions/
│   │       └── 0001_initial_core_schema.py
│   ├── alembic.ini             # Alembic configuration
│   ├── pyproject.toml          # Python project & test configuration
│   ├── requirements.txt        # Backend dependencies
│   ├── .env.example            # Backend-specific environment template
│   ├── app/                    # Application source code
│   │   ├── __init__.py
│   │   ├── config.py           # Pydantic Settings configuration
│   │   ├── database.py         # Async SQLAlchemy engine & session factory
│   │   ├── models.py           # Core relational models (Enterprises, Departments, etc.)
│   │   └── main.py             # FastAPI entry point & /api/health endpoint
│   └── tests/                  # Automated Pytest test suite
│       ├── __init__.py
│       ├── conftest.py         # Async SQLite test engine & fixtures
│       ├── test_health.py      # Health check endpoint tests
│       └── test_database.py    # Database model & constraint tests
└── frontend/                   # React + TypeScript + Vite Frontend
    ├── index.html
    ├── package.json            # Node dependencies and scripts
    ├── tsconfig.json           # TypeScript configuration
    ├── tailwind.config.js      # Tailwind CSS styling configuration
    ├── vite.config.ts          # Vite build config with /api proxy
    ├── .env.example            # Frontend environment template
    └── src/
        ├── index.css           # Tailwind base styles
        ├── main.tsx            # React DOM mounting
        ├── App.tsx             # CEO Executive Dashboard
        ├── api/
        │   ├── client.ts       # Axios HTTP client
        │   └── health.ts       # Health probe API client
        └── components/
            └── HealthStatus.tsx# Real-time backend connectivity monitor
```

---

## Quickstart Guide

### 1. Start PostgreSQL with Docker Compose

Ensure Docker Desktop or Docker engine is running, then execute:

```bash
docker compose up -d
```

This launches a PostgreSQL 16 container on port `5432` with automated health checks and persistent volume `veos_postgres_data`.

### 2. Backend Setup & Run

1. Navigate to the `backend/` directory:
   ```bash
   cd backend
   ```

2. Create and activate a Python virtual environment:
   ```bash
   python3 -m venv venv
   source venv/bin/activate  # On Windows: venv\Scripts\activate
   ```

3. Install backend dependencies:
   ```bash
   pip install -r requirements.txt
   ```

4. Configure environment variables:
   ```bash
   cp .env.example .env
   ```

5. Run Alembic database migrations:
   ```bash
   alembic upgrade head
   ```

6. Run automated tests (using isolated in-memory SQLite):
   ```bash
   pytest -v
   ```

7. Start the FastAPI development server:
   ```bash
   uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
   ```

   The backend will be accessible at:
   - Root endpoint: [http://localhost:8000/](http://localhost:8000/)
   - Health probe: [http://localhost:8000/api/health](http://localhost:8000/api/health)
   - Interactive OpenAPI documentation: [http://localhost:8000/api/docs](http://localhost:8000/api/docs)

### 3. Frontend Setup & Run

1. Open a new terminal and navigate to the `frontend/` directory:
   ```bash
   cd frontend
   ```

2. Configure environment variables:
   ```bash
   cp .env.example .env
   ```

3. Install frontend dependencies:
   ```bash
   npm install
   ```

4. Start the Vite development server:
   ```bash
   npm run dev
   ```

   Open your browser at [http://localhost:5173/](http://localhost:5173/). The dashboard will automatically probe `/api/health` and display real-time connection status.

---

## Verification & Automated Testing

The backend includes a comprehensive automated test suite testing:
- **`tests/test_health.py`:**
  - Health check endpoint under normal conditions (`200 OK`, `status: "healthy"`, `database: "connected"`).
  - Health check endpoint under degraded conditions (`503 Service Unavailable`, `status: "degraded"`, `database: "disconnected"`).
- **`tests/test_database.py`:**
  - Dynamic `Enterprise` and `Department` creation without hardcoding.
  - Cascading deletes and unique constraint validations (`uq_enterprise_department_code`).

Run the tests at any time with:
```bash
cd backend && pytest -v
```
