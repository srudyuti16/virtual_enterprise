# Virtual Enterprise OS (VEOS) — System Architecture

**Document Version:** 1.0.0  
**Status:** Approved Architectural Specification  
**Classification:** Core System Architecture  

---

## 1. Executive Summary & Vision

**Virtual Enterprise OS (VEOS)** is an enterprise management platform designed to simulate and execute the operations of an entire corporation. In VEOS:
- A **human founder** operates as the **Chief Executive Officer (CEO)**, setting high-level strategic objectives, defining company culture, approving capital allocation and high-stakes operations, and supervising executive agents.
- **Autonomous AI Agents** staff and lead dynamically configured departments (e.g., Engineering, Product, Marketing, Sales, Legal, Operations, Finance).
- Every agent and task possesses a **persistent, immutable identity** and executes within a deterministic, stateful runtime powered by **LangGraph**.
- Agent states strictly mirror **genuine computational execution**, eliminating fabricated or mocked statuses.
- All actions, decisions, LLM calls, and state transitions are immutably logged to an **append-only audit ledger**.

VEOS is architected as a **Modular Monolith** to maximize developer velocity, guarantee ACID transactional integrity across domain boundaries, eliminate unnecessary distributed systems overhead, and maintain strict loose coupling through in-process domain interfaces and an asynchronous event broker.

---

## 2. Architectural Principles & Invariants

```
+---------------------------------------------------------------------------------------+
|                                    CORE INVARIANTS                                    |
+---------------------------------------------------------------------------------------+
|  1. Modular Monolith: Zero premature microservices. Single codebase, clear modules.   |
|  2. Dynamic Organization: Zero hardcoded departments or agent roles. Data-driven.    |
|  3. Real Execution Integrity: No mock states. State changes require execution proofs.|
|  4. Persistent Identity: UUID-based identity, lineage, and lifecycle tracking.        |
|  5. Sovereign CEO Governance: Human-in-the-loop approval gates for critical actions.  |
|  6. Provider-Agnostic LLM Engine: Clean abstraction layer starting with Ollama.       |
|  7. Append-Only Auditability: Every significant state transition is tamper-evident.   |
+---------------------------------------------------------------------------------------+
```

### 2.1 Modular Monolithic Core
The system runs as a single deployable backend service (FastAPI) and a single deployable frontend application (React + Vite). Cross-domain interactions within the backend occur via explicit domain service interfaces and an in-process asynchronous domain event bus (`asyncio`-driven). No microservices, service meshes, or distributed RPCs are introduced.

### 2.2 Schema-Driven Dynamic Departments
Departments, roles, skillsets, and organizational hierarchies are not hardcoded in Python classes or TypeScript enums. They are first-class relational entities stored in PostgreSQL, defined via dynamic configuration schemas, and modifiable by the CEO at runtime.

### 2.3 Genuine Agent State Execution
Agent states (`IDLE`, `PLANNING`, `EXECUTING_TOOL`, `AWAITING_APPROVAL`, `PAUSED`, `ERROR`) are strict reflections of running LangGraph state machines. If an agent is displayed as "Executing Code", an active asynchronous task runner is actively processing a graph node and checkpointing state to PostgreSQL.

### 2.4 Persistent Identity & DAG Task Lineage
Every agent, department, task, and execution run has a persistent UUID. Tasks support arbitrary Directed Acyclic Graph (DAG) dependencies, subtask delegation, and full ancestor tracking. An agent cannot "forget" its identity, department alignment, or assigned tasks across server reboots.

### 2.5 Sovereign CEO Governance & Human-in-the-Loop (HITL)
High-risk tools (e.g., executing code, modifying production systems, dispatching external communications, spending budget over configured thresholds) yield execution to an `AWAITING_APPROVAL` gate. LangGraph checkpoints the execution graph state; execution resumes only upon explicit cryptographically signed or session-validated CEO approval.

### 2.6 LLM Abstraction & Local-First Execution
The LLM engine is decoupled behind an abstract driver interface (`LLMProviderInterface`). The initial implementation provides complete, production-grade local inference via **Ollama** (e.g., `llama3.1`, `qwen2.5-coder`, `mistral`), while permitting drop-in additions of OpenAI-compatible endpoints, Anthropic, or custom hosted models without touching business logic.

---

## 3. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Frontend["Frontend Tier (React + Vite SPA)"]
        direction TB
        UI["React 18 Dashboard & Controls (Tailwind CSS)"]
        Zustand["Zustand State Stores (Agents, Tasks, Org, Events)"]
        ReactFlow["React Flow (Org Hierarchy & Task DAGs)"]
        PhaserCanvas["Phaser 2D Canvas (Virtual Office Simulation)"]
        WSClient["WebSocket Client Manager (Reconnection, Channels)"]
        
        UI --> Zustand
        ReactFlow --> Zustand
        PhaserCanvas --> Zustand
        Zustand <--> WSClient
    end

    subgraph API_Gateway["FastAPI Gateway & Real-Time Transport"]
        direction TB
        REST_Router["REST API Routers (/api/v1/*)"]
        WS_Server["WebSocket Multiplexer (/ws/v1/events)"]
        Auth_MW["Auth & CEO Session Middleware"]
    end

    subgraph Modular_Monolith["Backend Modular Monolith (Python 3.11+)"]
        direction TB
        EventBus["In-Process Domain Event Bus (Asyncio Pub/Sub)"]

        subgraph Core_Domains["Domain Modules"]
            EnterpriseDomain["Enterprise & Org Domain\n(Enterprises, Departments, Roles)"]
            AgentDomain["Agent Runtime Domain\n(Registry, LangGraph Engine, Tools)"]
            TaskDomain["Task & Workflow Domain\n(DAG Planner, Scheduler, Lineage)"]
            GovernanceDomain["Governance & HITL Domain\n(Approval Gates, Policies, Limits)"]
            CommunicationDomain["Communication Domain\n(Agent-Agent, CEO Chat, Channels)"]
            AuditDomain["Audit & Observability Domain\n(Append-Only Ledger, Metrics)"]
            LLMDomain["LLM Provider Domain\n(Ollama Adapter, Unified Interface)"]
        end

        EventBus <--> Core_Domains
    end

    subgraph Infrastructure["Persistence & Inference Infrastructure"]
        Postgres[(PostgreSQL 16+\nRelational Tables, Checkpoints, JSONB)]
        OllamaEngine["Ollama Inference Engine\n(Local LLMs: Llama 3, Qwen 2.5)"]
    end

    Frontend -- "HTTPS / REST (CRUD & Control)" --> REST_Router
    Frontend <== "WSS / Binary/JSON Events" ==> WS_Server
    
    REST_Router --> Auth_MW --> Core_Domains
    WS_Server <--> EventBus
    
    AgentDomain --> LLMDomain
    LLMDomain -- "HTTP / REST API" --> OllamaEngine
    Core_Domains <--> Postgres
    AgentDomain -- "LangGraph AsyncPostgresSaver" --> Postgres
```

---

## 4. Repository & Directory Structure

To enforce modular monolithic isolation without leaking domain internals, the codebase is structured into clear boundaries.

### 4.1 Backend Directory Structure (`backend/`)

```
backend/
├── alembic/                      # Database migration scripts
│   ├── env.py
│   ├── script.py.mako
│   └── versions/                 # Versioned migration files
├── alembic.ini                   # Alembic configuration
├── app/
│   ├── __init__.py
│   ├── main.py                   # FastAPI application factory & lifespan
│   ├── config.py                 # Pydantic BaseSettings (env vars, DB, Ollama)
│   ├── common/                   # Shared cross-domain primitives
│   │   ├── exceptions.py         # Standard domain exception hierarchy
│   │   ├── pagination.py         # Cursor and offset pagination models
│   │   ├── security.py           # Password hashing, JWT token handling
│   │   ├── types.py              # Custom UUID, DateTime, JSON aliases
│   │   └── utils.py              # Time, string, hashing helpers
│   ├── infrastructure/           # Low-level system plumbing
│   │   ├── database.py           # Async SQLAlchemy engine and sessionmaker
│   │   ├── event_bus.py          # In-process asynchronous Pub/Sub broker
│   │   ├── websocket_manager.py  # WebSocket client connection registry & rooms
│   │   └── llm/                  # Provider implementations
│   │       ├── base.py           # Abstract Base Class for LLM providers
│   │       ├── factory.py        # Provider factory (Ollama, OpenAI, Mock)
│   │       └── ollama_provider.py# Native Ollama API client implementation
│   └── modules/                  # Isolated Domain Modules
│       ├── enterprise/           # Company, Department, and Role management
│       │   ├── __init__.py
│       │   ├── models.py         # SQLAlchemy models (Enterprise, Department, Role)
│       │   ├── schemas.py        # Pydantic request/response schemas
│       │   ├── repository.py     # Database queries and mutations
│       │   ├── service.py        # Business logic and invariants
│       │   └── router.py         # FastAPI endpoints (/api/v1/departments, etc.)
│       ├── agent/                # Persistent Agents & LangGraph Runtime
│       │   ├── __init__.py
│       │   ├── models.py         # Agent model, AgentState, Checkpoint references
│       │   ├── schemas.py
│       │   ├── repository.py
│       │   ├── service.py        # Agent lifecycle orchestration
│       │   ├── router.py
│       │   ├── runtime/          # LangGraph execution engine
│       │   │   ├── graph.py      # LangGraph StateGraph definition
│       │   │   ├── state.py      # GraphState typed dictionary
│       │   │   ├── nodes.py      # Graph execution nodes (think, act, review)
│       │   │   ├── edges.py      # Conditional routing logic
│       │   │   └── checkpointer.py# Custom Postgres checkpointer hook
│       │   └── tools/            # Agent capabilities
│       │       ├── base.py       # Tool interface and registry
│       │       ├── sandbox.py    # Sandboxed execution boundaries
│       │       └── builtin/      # Standard tools (file_writer, web_search, etc.)
│       ├── task/                 # Hierarchical Task DAG & Execution
│       │   ├── __init__.py
│       │   ├── models.py         # Task, TaskDependency, TaskExecution
│       │   ├── schemas.py
│       │   ├── repository.py
│       │   ├── service.py        # DAG validation, scheduling, state machine
│       │   └── router.py
│       ├── governance/           # CEO Approvals, Policy Limits, and Budgets
│       │   ├── __init__.py
│       │   ├── models.py         # ApprovalRequest, BudgetRule, ActionAudit
│       │   ├── schemas.py
│       │   ├── service.py        # Interception logic, threshold evaluation
│       │   └── router.py
│       ├── communication/        # Message boards, channels, inter-agent chat
│       │   ├── __init__.py
│       │   ├── models.py         # Message, Channel, Thread
│       │   ├── schemas.py
│       │   ├── service.py
│       │   └── router.py
│       └── audit/                # Append-only ledger and observability
│           ├── __init__.py
│           ├── models.py         # AuditLogEntry, LLMUsageRecord
│           ├── schemas.py
│           ├── service.py        # Immutable log writer
│           └── router.py
├── tests/                        # Comprehensive test suite
│   ├── conftest.py
│   ├── unit/
│   └── integration/
├── Dockerfile
├── requirements.txt
└── pyproject.toml
```

### 4.2 Frontend Directory Structure (`frontend/`)

```
frontend/
├── public/                       # Static assets, spritesheets, audio, tilesets
│   ├── assets/
│   │   ├── characters/           # Pixel-art agent sprites (walk, sit, type)
│   │   ├── office/               # Isometric/Top-down office tilemap & furniture
│   │   └── ui/                   # Icons, badges
│   └── favicon.ico
├── src/
│   ├── main.tsx                  # React DOM entry point
│   ├── App.tsx                   # Main layout container & routing
│   ├── index.css                 # Tailwind CSS directives
│   ├── types/                    # Shared TypeScript interfaces & API contracts
│   │   ├── enterprise.ts
│   │   ├── agent.ts
│   │   ├── task.ts
│   │   ├── governance.ts
│   │   ├── events.ts
│   │   └── phaser.ts
│   ├── api/                      # Axios/Fetch HTTP clients
│   │   ├── client.ts             # Base Axios instance with auth interceptors
│   │   ├── enterpriseApi.ts
│   │   ├── agentApi.ts
│   │   ├── taskApi.ts
│   │   ├── governanceApi.ts
│   │   └── auditApi.ts
│   ├── stores/                   # Zustand global state slices
│   │   ├── useEnterpriseStore.ts # Current company, departments, roles
│   │   ├── useAgentStore.ts      # Active agents, statuses, selection
│   │   ├── useTaskStore.ts       # Task trees, DAG states, active runs
│   │   ├── useGovernanceStore.ts # Pending CEO approval requests
│   │   ├── useSocketStore.ts     # WS connection status, channel routing
│   │   └── useUIStore.ts         # Active tab, modals, theme, inspection drawer
│   ├── hooks/                    # Custom React hooks
│   │   ├── useWebSocket.ts       # Connection lifecycle, subscription helper
│   │   ├── useAgentStream.ts     # Agent output streaming listener
│   │   └── useApprovalAlert.ts   # CEO desktop/sound alerts for approvals
│   ├── components/               # Reusable UI component library
│   │   ├── common/               # Buttons, Badges, Modals, Cards, Tables
│   │   ├── layout/               # Header, Sidebar, CEO Command Bar, StatusBar
│   │   ├── agents/               # Agent roster, inspector, prompt editor
│   │   ├── departments/          # Department card grid, budget gauges
│   │   ├── tasks/                # Task Kanban, task detail modal, task creator
│   │   ├── governance/           # Approval review modal, diff viewer
│   │   └── audit/                # Audit stream viewer, token cost charts
│   ├── views/                    # Primary Application Views
│   │   ├── DashboardView.tsx     # Macro view of the entire enterprise
│   │   ├── WorkflowView.tsx      # React Flow interactive DAG visualizer
│   │   ├── OfficeView.tsx        # Phaser 2D virtual office viewport
│   │   ├── DepartmentView.tsx    # Single department deep dive
│   │   └── GovernanceView.tsx    # Pending and historical CEO approvals
│   └── visualizers/              # Specialized visualization engines
│       ├── flow/                 # React Flow graphs
│       │   ├── OrgChartGraph.tsx # Dynamic company hierarchy tree
│       │   ├── TaskDagGraph.tsx  # Dynamic Task dependency graph
│       │   ├── nodes/            # Custom React Flow node components
│       │   └── edges/            # Custom animated edge components
│       └── phaser/               # Phaser 3 2D Virtual Office Simulation
│           ├── OfficeScene.ts    # Main Phaser Scene (tiles, physics, cameras)
│           ├── SpriteManager.ts  # Agent avatar rendering, positioning, animations
│           ├── SpatialMap.ts     # Department desk clusters and meeting rooms
│           ├── PhaserBridge.tsx  # React-to-Phaser communication bridge
│           └── events.ts         # Phaser-specific internal events
├── index.html
├── package.json
├── tailwind.config.js
├── tsconfig.json
└── vite.config.ts
```

---

## 5. Domain Modules & Separation of Concerns

Each domain module within `backend/app/modules` is self-contained. Modules communicate exclusively via direct method calls on domain service interfaces (for read/write transactions within the same database session) or via the **In-Process Domain Event Bus** (for decoupled cross-module reactions and real-time broadcasts).

```
+-----------------------------------------------------------------------------------------+
|                                    MODULE COUPLING RULES                                |
+-----------------------------------------------------------------------------------------+
|  1. A module may import another module's Service interface or Schemas.                  |
|  2. A module MUST NEVER directly import another module's SQLAlchemy ORM Models.         |
|  3. Side-effects across modules MUST occur via Domain Events published to EventBus.     |
|  4. Each module owns its own database tables via Alembic migrations.                   |
+-----------------------------------------------------------------------------------------+
```

### 5.1 Enterprise Domain (`app/modules/enterprise`)
* **Responsibilities:**
  - Manages the top-level `Enterprise` aggregate (company name, mission, founding charter, global settings).
  - Maintains dynamic `Department` entities (code, title, budget, operational directives).
  - Maintains `DepartmentRole` definitions (e.g., VP of Product, Lead QA, Growth Marketer) with assigned authority levels and tool access policies.
  - Exposes query methods for the organizational hierarchy.

### 5.2 Agent Domain (`app/modules/agent`)
* **Responsibilities:**
  - Manages `Agent` identity: UUID, display name, department assignment, role assignment, system prompt, temperature, and LLM configuration.
  - Owns the **LangGraph Runtime Engine**: initializes execution graphs, manages checkpoints via `AsyncPostgresSaver`, and steps through agent reasoning cycles.
  - Houses the **Tool Registry**: manages sandboxed tool definitions (code execution, file generation, query execution, external web access).
  - Emits granular execution telemetry: `AGENT_REASONING_STARTED`, `TOOL_INVOCATION_REQUESTED`, `AGENT_STATE_UPDATED`.

### 5.3 Task Domain (`app/modules/task`)
* **Responsibilities:**
  - Manages `Task` entities: Title, specification, requirements, status, priority, deadline, inputs, and outputs.
  - Resolves Directed Acyclic Graph (DAG) dependencies (`TaskDependency`): ensures subtasks are blocked until prerequisite parent tasks successfully resolve.
  - Tracks `TaskExecution` runs: associates tasks with specific agent runs, recording execution duration, completion proofs, and output artifacts.
  - Enforces hierarchical delegation: an executive agent can decompose an epic task into departmental child tasks.

### 5.4 Governance & HITL Domain (`app/modules/governance`)
* **Responsibilities:**
  - Enforces the **Sovereign CEO Approval Gate**.
  - Intercepts tool execution requests flagged as sensitive (e.g., tool policy `REQUIRES_CEO_APPROVAL`, operations modifying production data, or expenditures exceeding dynamic thresholds).
  - Transitions the corresponding agent into `AWAITING_APPROVAL`, pausing the LangGraph execution thread.
  - Records CEO decisions (`APPROVED`, `REJECTED`, `MODIFIED`) with optional CEO feedback, unpausing or terminating the agent graph.

### 5.5 Communication Domain (`app/modules/communication`)
* **Responsibilities:**
  - Provides persistent, multi-party messaging infrastructure:
    - **CEO Direct Line:** Direct synchronous/asynchronous chat between the human CEO and any agent.
    - **Department Channels:** Broadcast channels for all agents assigned to a specific department.
    - **Task Collaboration Threads:** Contextual threads tied to a specific `task_id` where collaborating agents exchange artifacts and reasoning.
  - Ensures message persistence and delivery across client reconnections.

### 5.6 Audit & Observability Domain (`app/modules/audit`)
* **Responsibilities:**
  - Records all significant system operations into an immutable, append-only `audit_logs` ledger.
  - Tracks token usage, latency, and estimated compute costs per agent, department, and task via `llm_usage_ledgers`.
  - Guarantees non-repudiation: records the `actor_type` (`CEO`, `AGENT`, `SYSTEM`), `actor_id`, before/after state diffs, and cryptographic hash verification.

### 5.7 LLM Provider Domain (`app/infrastructure/llm`)
* **Responsibilities:**
  - Defines the provider-independent interface `LLMProviderInterface`.
  - Implements the local-first **Ollama Driver** using asynchronous HTTP/REST streaming (`/api/generate` and `/api/chat`).
  - Standardizes structured output parsing, JSON schema enforcement, token counting, and retry/fallback logic.

---

## 6. Communication Patterns

VEOS operates on three distinct communication planes:

```
+-------------------------------------------------------------------------------------+
|                                 COMMUNICATION PLANES                                |
+-----------------------+-----------------------------+-------------------------------+
| Plane                 | Protocol / Mechanism        | Use Cases                     |
+-----------------------+-----------------------------+-------------------------------+
| 1. Control & Mutation | Synchronous REST (HTTPS)    | CEO commands, CRUD on entities|
| 2. In-Process Decouple| Asyncio EventBus (InMemory) | Domain side-effects, audit log|
| 3. Client Streaming   | Multiplexed WebSockets (WSS)| Agent thoughts, 2D avatar sync|
+-----------------------+-----------------------------+-------------------------------+
```

```mermaid
sequenceDiagram
    autonumber
    actor CEO as Human Founder (CEO)
    participant UI as React Frontend (Zustand + React Flow)
    participant REST as FastAPI REST Gateway
    participant TaskSvc as Task Service
    participant EventBus as Async Domain Event Bus
    participant AgentRuntime as LangGraph Agent Runtime
    participant WSManager as WebSocket Manager
    participant DB as PostgreSQL 16+

    CEO->>UI: Create Strategic Objective ("Launch MVP")
    UI->>REST: POST /api/v1/tasks (Payload: Spec, Dept: Product)
    REST->>TaskSvc: createTask(spec, deptId)
    TaskSvc->>DB: INSERT INTO tasks (status='PENDING')
    TaskSvc->>EventBus: publish(TASK_CREATED, task_id)
    TaskSvc-->>REST: TaskCreatedResponse(201 Created)
    REST-->>UI: 201 Created (Updated Task Tree)

    par Asynchronous Execution
        EventBus->>AgentRuntime: onTaskCreated(task_id)
        AgentRuntime->>DB: Fetch Assigned Agent & Task State
        AgentRuntime->>AgentRuntime: Initialize LangGraph StateMachine
        AgentRuntime->>EventBus: publish(AGENT_STATE_CHANGED, agent_id, status='REASONING')
    and Real-Time Client Broadcast
        EventBus->>WSManager: broadcast(channel='dept:product', event)
        WSManager-->>UI: WebSocket Frame: AGENT_STATE_CHANGED
        UI->>UI: Update Agent Badge & Phaser Office Avatar to "Thinking"
    end
```

---

## 7. Agent Lifecycle & LangGraph Execution Architecture

Agent states are not stored as arbitrary strings; they are the external reflection of a stateful **LangGraph StateGraph**.

### 7.1 Agent Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> CREATED: Registered in DB
    CREATED --> IDLE: Initialized & Capabilities Assigned
    
    IDLE --> QUEUED: Task Assigned by CEO or Supervisor
    QUEUED --> REASONING: LangGraph Node: "think" (Invoking LLM)
    
    REASONING --> TOOL_EXECUTING: Action Selected (Safe Tool)
    REASONING --> AWAITING_APPROVAL: Action Selected (Sensitive Tool)
    
    AWAITING_APPROVAL --> TOOL_EXECUTING: CEO Approves Action
    AWAITING_APPROVAL --> REASONING: CEO Rejects/Modifies (Feedback Loop)
    AWAITING_APPROVAL --> TERMINATED: CEO Cancels Execution
    
    TOOL_EXECUTING --> REASONING: Tool Result Yielded to Graph
    REASONING --> COMPLETED: Graph Evaluates Task Criteria Met
    REASONING --> FAILED: Max Iterations Exceeded / Unrecoverable Error
    
    COMPLETED --> IDLE: State Cleaned & Checkpointed
    FAILED --> IDLE: Failure Logged & CEO Notified
    
    IDLE --> PAUSED: CEO Pauses Agent
    PAUSED --> IDLE: CEO Resumes Agent
    PAUSED --> TERMINATED: Decommissioned
    TERMINATED --> [*]
```

### 7.2 LangGraph Graph Architecture
The agent runtime creates an asynchronous `StateGraph` backed by a persistent PostgreSQL checkpointer (`AsyncPostgresSaver`).

```
                    +---------------------------+
                    |       Start / Input       |
                    +---------------------------+
                                  |
                                  v
                    +---------------------------+
                    |        Think Node         |
                    |  (Prompt + LLM Inference) |
                    +---------------------------+
                                  |
                        [Conditional Router]
                       /          |         \
                      /           |          \
                     v            |           v
     +---------------------+      |     +--------------------+
     | Action: Call Tool   |      |     | Action: Finished   |
     +---------------------+      |     +--------------------+
             |                    |               |
             |                    |               v
      [Sensitive?]                |     +--------------------+
       /        \                 |     |     End Node       |
     Yes         No               |     +--------------------+
     /            \               |
    v              v              |
+-------------+  +--------------+ |
| Gate Node   |  | Execute Tool | |
| (Interrupt) |  |   Sandbox    | |
+-------------+  +--------------+ |
       |                |         |
[CEO Approval]          |         |
       |                |         |
       v                v         |
     +--------------------+       |
     | Append Tool Result |-------+
     +--------------------+
```

1. **State Definition (`AgentGraphState`):**
   - `messages`: List of conversation messages (System, Human, AI, Tool).
   - `current_task_id`: UUID of the active task.
   - `agent_id`: UUID of the executing agent.
   - `iteration_count`: Integer guard against infinite loops.
   - `proposed_action`: Tool call payload pending approval.
   - `approval_status`: (`PENDING`, `APPROVED`, `REJECTED`, `NONE`).
2. **Interrupt Mechanics:**
   - When a tool requires approval, the graph hits an `interrupt()` condition before the tool execution node.
   - The graph state is automatically checkpointed to the `agent_checkpoints` table in PostgreSQL.
   - The agent enters `AWAITING_APPROVAL`.
   - When the CEO sends `POST /api/v1/governance/approvals/{id}/decision`, the backend resumes the LangGraph thread from the exact checkpoint.

---

## 8. Real-Time Event Delivery & WebSocket Architecture

Real-time reactivity is required to power the React Flow DAG animations and the Phaser 2D virtual office.

### 8.1 WebSocket Connection & Channel Multiplexing
Clients open a single persistent WebSocket connection to `/ws/v1/events?token={jwt_or_ticket}`. The connection is multiplexed using a topic-based publish/subscribe protocol.

```
Client Frame:
{
  "action": "subscribe",
  "channel": "department:01918a24-783a-7a81-9b1b-7158a27d2c1e"
}

Server Event Frame:
{
  "event_id": "01918a28-984b-7f12-a1b2-123456789abc",
  "event_type": "AGENT_STEP_EMITTED",
  "channel": "agent:01918a24-783a-7a81-9b1b-7158a27d2c1e",
  "timestamp": "2026-11-15T14:25:30.123Z",
  "trace_id": "01918a28-984b-7f12-a1b2-abcdef012345",
  "payload": {
    "agent_id": "01918a24-783a-7a81-9b1b-7158a27d2c1e",
    "task_id": "01918a25-b412-7011-8912-334455667788",
    "step_type": "TOOL_INVOCATION",
    "tool_name": "code_interpreter",
    "tool_args": {"script": "calc_roi.py"}
  }
}
```

### 8.2 Standard Channels
- `enterprise:{enterprise_id}`: High-level company announcements, macro budget warnings, CEO action requests.
- `department:{department_id}`: Department task dispatches, agent assignments, departmental status.
- `agent:{agent_id}`: Fine-grained token streaming, inner-monologue steps, and tool outputs.
- `task:{task_id}`: Execution run status, subtask completions, DAG node updates.
- `office:presence`: Spatial presence events for Phaser (agent x,y coordinates, room transitions, interaction states like sitting, standing, walking, typing).

### 8.3 Reconnection & Backpressure Handling
- **Heartbeats:** The server emits a `PING` frame every 25 seconds; clients must acknowledge with `PONG` within 5 seconds.
- **Resync on Reconnection:** If a WebSocket connection drops, the client reconnects with a `last_event_id` query parameter. The server checks the event ledger and streams missed state updates or instructs the client to trigger a full store refetch.

---

## 9. Security, Boundaries, and Sandboxing

### 9.1 Authentication & Actor Context
All requests require authenticated session identity. The system identifies three distinct execution actors:
1. **`CEO` (Human Founder):** Holds supreme authority. Can modify budgets, override agent decisions, edit prompts, approve/reject gated actions, and create/terminate agents and departments.
2. **`AGENT` (Autonomous Runtime):** Authenticated via internal runtime context tokens. Permissions are strictly scoped to the agent's assigned `DepartmentRole` and capability list.
3. **`SYSTEM` (Scheduled Jobs & Daemons):** Internal tasks (e.g., metric aggregations, audit ledger hashing).

### 9.2 Tool Execution Sandboxing
Agent tools execute within strict containment:
- **No Unrestricted Arbitrary Code:** Code execution tools do not run directly on the host OS shell. Code runs in an isolated container/subprocess with memory limits, execution timeouts (e.g., max 15 seconds), zero root permissions, and restricted network egress.
- **Filesystem Isolation:** Agents can only read and write to designated workspace directories scoped to their `enterprise_id` and `task_id` (`/data/workspaces/{enterprise_id}/{task_id}/`).
- **Read-Only System Configuration:** Agents cannot modify database credentials, environment variables, or other agents' core system prompts.

---

## 10. Phaser 2D Simulation Integration

The virtual office simulates agents physically working in an office environment to provide the CEO with an intuitive, spatial overview of the company.

```
+-----------------------------------------------------------------------------------+
|                        PHASER 2D - REACT INTEGRATION                              |
+-----------------------------------------------------------------------------------+
|  1. Phaser runs in an HTML5 Canvas inside `OfficeView.tsx`.                       |
|  2. `PhaserBridge.tsx` subscribes to Zustand `useAgentStore` and `useSocketStore`.|
|  3. When an agent state changes:                                                  |
|     - `IDLE`: Avatar sits at designated departmental desk.                        |
|     - `REASONING`: Animated "thinking" bubble appears above sprite.               |
|     - `EXECUTING_TOOL`: Avatar executes typing animation at workstation.         |
|     - `AWAITING_APPROVAL`: Avatar displays amber alert icon above sprite.        |
|     - `COLLABORATING`: Avatar walks to colleague's desk or meeting room.          |
|  4. Clicking on an agent sprite in Phaser dispatches React state selection to     |
|     open the Agent Inspection Drawer in the UI.                                   |
+-----------------------------------------------------------------------------------+
```

---

## 11. Architectural Decision Records (ADRs) Summary

- **ADR-001: Modular Monolith vs. Microservices**
  - *Decision:* Build as a Modular Monolith inside FastAPI.
  - *Rationale:* Eliminates network latency, distributed transactions, and deployment complexity while maintaining strict domain modularity.
- **ADR-002: Dynamic Departments via Relational Schema**
  - *Decision:* Departments and roles are database records, not hardcoded enums.
  - *Rationale:* The CEO must be able to spin up, restructure, or dissolve departments dynamically at runtime.
- **ADR-003: LangGraph as Core Agent Framework**
  - *Decision:* Adopt LangGraph with persistent PostgreSQL checkpointing.
  - *Rationale:* Provides cyclical graph execution, built-in interrupts for CEO approval, and checkpoint-level recovery across restarts.
- **ADR-004: Local-First LLM Architecture with Ollama**
  - *Decision:* Implement `LLMProviderInterface` with an initial high-performance Ollama adapter.
  - *Rationale:* Enables private, cost-free, offline development and execution, while preserving the ability to plug in cloud LLMs via configuration.
