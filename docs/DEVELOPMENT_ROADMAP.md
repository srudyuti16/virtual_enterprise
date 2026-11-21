# Virtual Enterprise OS (VEOS) — Engineering Implementation Roadmap

**Document Version:** 1.0.0  
**Status:** Approved Architectural Specification  
**Classification:** Phased Development & Dependency-Aware Delivery Plan  

---

## 1. Engineering Philosophy & Delivery Guidelines

To guarantee software reliability, maintainability, and architectural integrity throughout the lifecycle of the Virtual Enterprise OS project, all engineering phases adhere to the following principles:

1. **Dependency-First Progression:** No layer or frontend visualizer is constructed on unverified mocks or synthetic stubs. Backend domain services and persistence models must be verified before UI integration.
2. **Modular Monolith Discipline:** Code is partitioned strictly into backend modules (`app/modules/*`) and frontend domain features (`src/views/*`, `src/components/*`). Cross-domain dependencies are decoupled through domain service interfaces and in-process event channels.
3. **Continuous End-to-End Verifiability:** Each phase terminates with a deterministic verification gate (Automated Pytest suite, TypeScript typecheck, or integration sanity script).
4. **Dynamic Data Integrity:** Zero hardcoded department names, roles, or agent personas. All dynamic structures are created through API operations or automated database seed scripts.

---

## 2. Dependency Graph & Critical Path

```mermaid
flowchart TD
    P0["Phase 0: Workspace & Infrastructure Toolchain\n(Docker, Postgres, Ollama, Toolchains)"]
    P1["Phase 1: Database Persistence & Core Schemas\n(SQLAlchemy 2.0 Async, Alembic, Base Models)"]
    P2["Phase 2: LLM Abstraction & Org/Agent Registry\n(Ollama Adapter, Dynamic Org & Agent CRUD)"]
    P3["Phase 3: LangGraph Engine & Task DAG Pipeline\n(StateGraph, Checkpointing, Tool Sandboxing)"]
    P4["Phase 4: Async Event Bus, WebSockets & Governance\n(HITL Gate, Real-time WS Multiplexer)"]
    P5["Phase 5: Frontend Core & Zustand Reactive Stores\n(React 18, Tailwind, WS Hook, Base UI)"]
    P6["Phase 6: React Flow Interactive Workflows\n(Org Hierarchy & Dynamic Task DAG Viewers)"]
    P7["Phase 7: Phaser 2D Virtual Office Canvas\n(Tilemap Scene, Sprite Manager, Spatial Sync)"]
    P8["Phase 8: Audit Ledger, Observability & Hardening\n(Immutable Audit Trail, E2E Verification)"]

    P0 --> P1
    P1 --> P2
    P2 --> P3
    P3 --> P4
    P4 --> P5
    P5 --> P6
    P5 --> P7
    P6 & P7 --> P8
```

---

## 3. Phased Execution Plan

---

### Phase 0: Workspace, Infrastructure & Toolchain Setup
* **Objective:** Establish reproducible containerized local infrastructure, environment configurations, linting, formatting, and test runners for both backend and frontend.
* **Prerequisites:** None.
* **Deliverables:**
  - `docker-compose.yml`: Local multi-container setup containing:
    - PostgreSQL 16 (with persistent volume and health check).
    - Ollama container (with CPU/GPU support and pre-pulled model target: `llama3.1:latest` or `qwen2.5-coder`).
  - `backend/pyproject.toml` & `backend/requirements.txt`: Python 3.11+ toolchain (`fastapi`, `uvicorn`, `sqlalchemy>=2.0`, `asyncpg`, `alembic`, `pydantic-settings`, `langgraph`, `httpx`, `pytest`, `ruff`).
  - `frontend/package.json` & `frontend/vite.config.ts`: Vite + React 18 + TypeScript + Tailwind CSS setup (`zustand`, `reactflow`, `phaser`, `lucide-react`, `axios`).
  - `.env.example`: Standardized environment variables for database URLs, Ollama host, and JWT secrets.
* **Acceptance Criteria:**
  - `docker compose up -d` boots PostgreSQL 16 and Ollama with passing health checks.
  - `ruff check .` passes without errors on backend.
  - `npm run build` succeeds cleanly in frontend with zero TypeScript errors.

---

### Phase 1: Database Persistence Layer & Core Models
* **Objective:** Implement the relational database persistence models using Async SQLAlchemy 2.0 and establish Alembic migration tracking.
* **Prerequisites:** Phase 0.
* **Deliverables:**
  - `backend/app/infrastructure/database.py`: Async engine configuration, sessionmaker pool (`async_sessionmaker`), and declarative `Base`.
  - SQLAlchemy Models across domain packages:
    - `enterprises`, `departments`, `department_roles`
    - `agents`, `agent_checkpoints`
    - `tasks`, `task_dependencies`, `task_executions`
    - `governance_approvals`, `agent_messages`
    - `audit_logs`, `llm_usage_ledgers`
  - `backend/alembic/`: Configured async `env.py` and initial baseline migration (`0001_initial_core_schema.py`).
  - `backend/scripts/seed_enterprise.py`: Idempotent database seeder creating the founding enterprise ("Synthetix Labs Corp") without hardcoded departments.
* **Acceptance Criteria:**
  - `alembic upgrade head` runs cleanly against the PostgreSQL instance.
  - Seeder script executes idempotently and populates the enterprise root record.
  - Automated tests verify table constraints, foreign key cascades, and check constraints (`chk_no_self_dependency`).

---

### Phase 2: LLM Abstraction Layer & Dynamic Org Registry
* **Objective:** Construct the provider-independent LLM driver interface with a native Ollama client, and build REST CRUD endpoints for dynamic departments, roles, and agents.
* **Prerequisites:** Phase 1.
* **Deliverables:**
  - `backend/app/infrastructure/llm/base.py`: `LLMProviderInterface` abstract base class defining `generate_completion()`, `stream_completion()`, `embed()`, and `count_tokens()`.
  - `backend/app/infrastructure/llm/ollama_provider.py`: Production-grade Ollama client handling streaming, connection retries, and structured JSON output.
  - `backend/app/modules/enterprise/`: Repositories, service layer, and FastAPI routers for dynamic Department and Role creation (`/api/v1/departments`, `/api/v1/departments/{id}/roles`).
  - `backend/app/modules/agent/`: Persistent Agent registration, persona management, and role binding (`/api/v1/agents`).
* **Acceptance Criteria:**
  - Unit tests verify `OllamaProvider` generates responses and streams tokens.
  - CEO can dynamically create a new department (e.g., "Research & Development") via REST API and assign custom operational roles.
  - Persistent agents can be spawned with distinct system prompts and temperature settings.

---

### Phase 3: LangGraph Execution Engine & Task DAG Pipeline
* **Objective:** Implement the autonomous agent reasoning runtime powered by LangGraph, with persistent checkpointing to PostgreSQL and a Directed Acyclic Graph (DAG) task engine.
* **Prerequisites:** Phase 2.
* **Deliverables:**
  - `backend/app/modules/agent/runtime/`:
    - `graph.py`: LangGraph `StateGraph` definition with `think`, `act`, and `gate` nodes.
    - `checkpointer.py`: Persistent checkpointing implementation storing graph state into `agent_checkpoints`.
    - `tools/sandbox.py`: Sandboxed tool execution environment with timeout guards and filesystem isolation.
  - `backend/app/modules/task/`:
    - Hierarchical task creation, subtask decomposition, and dependency resolution.
    - Cycle detection algorithm preventing recursive deadlocks in task dependencies.
    - `/api/v1/tasks` and `/api/v1/tasks/dag` endpoints.
* **Acceptance Criteria:**
  - LangGraph executes a multi-step agent reasoning cycle and successfully checkpoints intermediate state to PostgreSQL.
  - A task with dependencies remains in `PENDING_DEPENDENCIES` until prerequisite tasks transition to `COMPLETED`.
  - Agent state transitions strictly match real execution (`IDLE` -> `QUEUED` -> `REASONING` -> `EXECUTING_TOOL` -> `COMPLETED`).

---

### Phase 4: Async Event Bus, WebSockets & Governance Interceptor
* **Objective:** Build the in-process domain event bus, real-time WebSocket multiplexer, and the Sovereign CEO Human-in-the-Loop approval gate.
* **Prerequisites:** Phase 3.
* **Deliverables:**
  - `backend/app/infrastructure/event_bus.py`: In-process asynchronous Pub/Sub broker using Python `asyncio.Queue` and typed event dispatching.
  - `backend/app/infrastructure/websocket_manager.py`: Topic-based WebSocket connection registry (`enterprise:*`, `department:*`, `agent:*`, `task:*`, `office:simulation`).
  - `backend/app/modules/governance/`:
    - Interceptor logic halting LangGraph execution on sensitive tools (`interrupt()` condition).
    - Database persistence in `governance_approvals` with status `PENDING`.
    - `/api/v1/governance/approvals/{id}/decision` endpoint to approve, modify, or reject actions and resume the graph thread.
* **Acceptance Criteria:**
  - When an agent invokes a sensitive action, it immediately pauses in `AWAITING_APPROVAL`, emits an `APPROVAL_REQUESTED` WebSocket event, and persists graph state.
  - Upon CEO approval, the agent seamlessly resumes tool execution and completes its task.
  - Rejection terminates or redirects the agent with CEO feedback incorporated into its reasoning loop.

---

### Phase 5: Frontend Core & Reactive State Management
* **Objective:** Build the foundational React 18 + Vite application with Tailwind CSS, Zustand stores, and the resilient WebSocket client manager.
* **Prerequisites:** Phase 4.
* **Deliverables:**
  - `frontend/src/stores/`: Zustand stores for Enterprise, Departments, Agents, Tasks, Governance, and WebSocket routing.
  - `frontend/src/hooks/useWebSocket.ts`: Auto-reconnecting WebSocket client with channel subscription management, ping/pong heartbeats, and message routing.
  - `frontend/src/components/layout/`:
    - Header with Enterprise status, financial burn gauge, and live connection status.
    - CEO Command Bar (global action palette).
    - Sidebar navigation (Dashboard, Workflows, Virtual Office, Approvals, Audit).
  - `frontend/src/views/DashboardView.tsx`: Overview of departments, active agent cards, and real-time activity stream.
* **Acceptance Criteria:**
  - Frontend establishes a single persistent WebSocket connection to `/ws/v1/events` and updates Zustand stores in real-time.
  - Agent state transitions and task updates reflect dynamically in the UI without browser page reloads.

---

### Phase 6: React Flow Workflow & Org Chart Visualizers
* **Objective:** Build interactive, dynamic graph visualizations for organizational hierarchy and task DAG execution pipelines using React Flow.
* **Prerequisites:** Phase 5.
* **Deliverables:**
  - `frontend/src/visualizers/flow/OrgChartGraph.tsx`:
    - Visual tree rendering departments, department leads, and reporting structures.
    - Drag-and-drop support for organizational restructuring.
  - `frontend/src/visualizers/flow/TaskDagGraph.tsx`:
    - Dynamic DAG pipeline visualizer rendering tasks as custom nodes (`TaskNode`).
    - Animated edges depicting data flow and execution dependencies.
    - Live node color/status changes as tasks transition from `PENDING` to `IN_PROGRESS` and `COMPLETED`.
* **Acceptance Criteria:**
  - Task dependencies submitted via the backend render as a valid Directed Acyclic Graph.
  - Clicking on a task node opens the Task Inspection drawer showing execution logs, agent thoughts, and output artifacts.

---

### Phase 7: Phaser 2D Virtual Office Simulation
* **Objective:** Implement the 2D spatial virtual office using Phaser 3 embedded inside React, visually mapping autonomous agents to physical workstations.
* **Prerequisites:** Phase 5.
* **Deliverables:**
  - `frontend/src/visualizers/phaser/`:
    - `OfficeScene.ts`: Isometric or top-down 2D office tilemap with designated departmental zones, desks, conference rooms, and watercoolers.
    - `SpriteManager.ts`: Pixel-art agent avatars with animated state behaviors (walking, typing, thinking bubble, alert badge).
    - `PhaserBridge.tsx`: Bidirectional communication bridge linking Zustand state and WebSocket `OFFICE_AGENT_ACTION` events to Phaser sprite positions.
* **Acceptance Criteria:**
  - When an agent transitions to `REASONING`, their avatar renders a thought bubble in the 2D office.
  - When an agent transitions to `EXECUTING_TOOL`, the avatar plays a typing animation at their departmental desk.
  - Clicking an agent avatar in the Phaser canvas selects the agent in the React UI and opens the Agent Inspector.

---

### Phase 8: Immutable Audit Ledger, Observability & Hardening
* **Objective:** Finalize the append-only audit trail, LLM token and cost accounting, system hardening, and comprehensive end-to-end verification.
* **Prerequisites:** Phases 6 and 7.
* **Deliverables:**
  - `backend/app/modules/audit/`:
    - Automated event listener logging every state mutation, tool call, and CEO decision to `audit_logs`.
    - Token usage and cost aggregation service (`llm_usage_ledgers`).
  - `frontend/src/views/GovernanceView.tsx` & `AuditView.tsx`:
    - Immutable audit stream viewer with search, filtering, and state diff visualization.
    - Token spend and budget burn rate analytics.
  - Automated End-to-End (E2E) verification test suite simulating a full corporate workflow (CEO assigns high-level task -> Agents decompose task -> Execution -> CEO approval -> Successful delivery).
* **Acceptance Criteria:**
  - Zero state transitions occur without a corresponding immutable record in `audit_logs`.
  - Token consumption by local Ollama models is accurately tracked and displayed in departmental budgets.
  - Complete end-to-end test suite passes cleanly.
