# Virtual Enterprise OS (VEOS) — Database Architecture & Schema Specification

**Document Version:** 1.0.0  
**Status:** Approved Architectural Specification  
**Classification:** Database Architecture & Data Modeling  
**Primary Engine:** PostgreSQL 16+ (Async via `asyncpg` and SQLAlchemy 2.0)  
**Migration Framework:** Alembic  

---

## 1. Database Philosophy & Design Principles

The VEOS database architecture adheres to strict enterprise principles:

1. **Relational Core with Semi-Structured Flexibility:** Relational integrity (Foreign Keys, unique constraints, check constraints) is enforced for all structural entities (Enterprises, Departments, Roles, Agents, Tasks, Executions, Approvals). Semi-structured data (LLM prompt parameters, tool schemas, checkpoint blobs, execution diffs) utilizes PostgreSQL's native `JSONB` with GIN indexing.
2. **UUID Primary Keys Everywhere:** All primary keys utilize UUIDv7 (or UUIDv4) to prevent enumeration attacks, facilitate deterministic client-side ID generation, and guarantee global uniqueness across distributed checkpoints.
3. **Strict Dynamic Organization:** No department names or agent roles exist as hardcoded SQL enums or backend code constants. All departments and roles are stored as relational records with custom configuration payloads.
4. **Append-Only Immutability:** Audit records (`audit_logs`) and token ledgers (`llm_usage_ledgers`) cannot be updated or deleted. Database-level triggers or application-layer constraints enforce write-once, read-many (WORM) semantics.
5. **Stateful Graph Checkpointing:** LangGraph execution states and memory are persisted using a schema compatible with LangGraph's state checkpointer, guaranteeing full recovery of interrupted agent runs across server restarts.

---

## 2. Entity-Relationship Diagram (ERD)

```mermaid
erDiagram
    ENTERPRISE ||--o{ DEPARTMENT : "contains"
    ENTERPRISE ||--o{ AGENT : "employs"
    ENTERPRISE ||--o{ TASK : "owns"
    ENTERPRISE ||--o{ AUDIT_LOG : "audits"
    ENTERPRISE ||--o{ LLM_USAGE_LEDGER : "accrues"

    DEPARTMENT ||--o{ DEPARTMENT_ROLE : "defines"
    DEPARTMENT ||--o{ AGENT : "assigns"
    DEPARTMENT ||--o{ TASK : "manages"

    DEPARTMENT_ROLE ||--o{ AGENT : "designates"

    AGENT ||--o{ AGENT : "supervises"
    AGENT ||--o{ AGENT_CHECKPOINT : "persists"
    AGENT ||--o{ TASK : "assigned_to"
    AGENT ||--o{ TASK_EXECUTION : "executes"
    AGENT ||--o{ GOVERNANCE_APPROVAL : "requests"
    AGENT ||--o{ AGENT_MESSAGE : "sends_or_receives"

    TASK ||--o{ TASK : "subtasks"
    TASK ||--o{ TASK_DEPENDENCY : "depends_on"
    TASK ||--o{ TASK_EXECUTION : "runs"
    TASK ||--o{ AGENT_MESSAGE : "context_for"

    TASK_EXECUTION ||--o{ GOVERNANCE_APPROVAL : "triggers"
    TASK_EXECUTION ||--o{ LLM_USAGE_LEDGER : "generates"
```

---

## 3. Enumerated Types (Database Enums)

The following PostgreSQL enums are registered to enforce strict domain transitions:

```sql
-- Agent operational status (reflects true runtime state)
CREATE TYPE agent_status_enum AS ENUM (
    'CREATED',
    'IDLE',
    'QUEUED',
    'REASONING',
    'EXECUTING_TOOL',
    'AWAITING_APPROVAL',
    'PAUSED',
    'FAILED',
    'TERMINATED'
);

-- Task workflow status
CREATE TYPE task_status_enum AS ENUM (
    'BACKLOG',
    'PENDING_DEPENDENCIES',
    'READY',
    'IN_PROGRESS',
    'UNDER_REVIEW',
    'COMPLETED',
    'FAILED',
    'CANCELLED'
);

-- Task priority ranking
CREATE TYPE task_priority_enum AS ENUM (
    'LOW',
    'MEDIUM',
    'HIGH',
    'CRITICAL',
    'URGENT_CEO'
);

-- Task dependency relationship type
CREATE TYPE task_dependency_type_enum AS ENUM (
    'BLOCKING',      -- Dependent task cannot start until prerequisite succeeds
    'INFORMATIONAL'  -- Dependent task uses output of prerequisite but does not block
);

-- Governance human-in-the-loop decision state
CREATE TYPE approval_status_enum AS ENUM (
    'PENDING',
    'APPROVED',
    'REJECTED',
    'MODIFIED',
    'TIMED_OUT'
);

-- Actor classification for audit trails
CREATE TYPE actor_type_enum AS ENUM (
    'CEO',
    'AGENT',
    'SYSTEM'
);

-- Message target scopes
CREATE TYPE message_scope_enum AS ENUM (
    'DIRECT',
    'DEPARTMENT',
    'TASK_THREAD',
    'ENTERPRISE_BROADCAST'
);
```

---

## 4. Comprehensive Schema & Table Definitions

### 4.1 Tenancy & Enterprise Organization

#### `enterprises`
The primary aggregate representing the virtual company.
```sql
CREATE TABLE enterprises (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(100) NOT NULL UNIQUE,
    mission_statement TEXT,
    founding_charter TEXT,
    primary_currency VARCHAR(3) DEFAULT 'USD',
    global_budget_cap NUMERIC(14, 2) DEFAULT 0.00,
    current_burn NUMERIC(14, 2) DEFAULT 0.00,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    settings JSONB NOT NULL DEFAULT '{
        "require_ceo_approval_default": true,
        "max_concurrent_agents": 25,
        "default_llm_provider": "ollama",
        "default_model": "llama3.1:latest"
    }',
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX idx_enterprises_slug ON enterprises(slug);
```

#### `departments`
Dynamic departments created and managed by the CEO. **No departments are hardcoded.**
```sql
CREATE TABLE departments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    enterprise_id UUID NOT NULL REFERENCES enterprises(id) ON DELETE CASCADE,
    code VARCHAR(50) NOT NULL, -- e.g., 'ENG', 'MKT', 'SALES', 'LEGAL', 'OPS'
    name VARCHAR(255) NOT NULL,
    description TEXT,
    budget_allocated NUMERIC(12, 2) DEFAULT 0.00,
    budget_spent NUMERIC(12, 2) DEFAULT 0.00,
    color_hex VARCHAR(7) DEFAULT '#3B82F6', -- UI theme color for cards & nodes
    office_zone JSONB NOT NULL DEFAULT '{
        "x": 0, "y": 0, "width": 8, "height": 6, "tile_set": "modern_office"
    }', -- Spatial placement within Phaser 2D office
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    metadata JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT uq_enterprise_department_code UNIQUE (enterprise_id, code)
);

CREATE INDEX idx_departments_enterprise_id ON departments(enterprise_id);
```

#### `department_roles`
Configurable operational roles within a department.
```sql
CREATE TABLE department_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    department_id UUID NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL, -- e.g., 'Lead Systems Architect', 'Content Strategist'
    level VARCHAR(50) DEFAULT 'INDIVIDUAL_CONTRIBUTOR', -- 'EXECUTIVE', 'LEAD', 'STAFF'
    responsibilities TEXT,
    allowed_tools JSONB NOT NULL DEFAULT '["file_reader", "web_search"]',
    denied_tools JSONB NOT NULL DEFAULT '["shell_exec", "db_drop"]',
    approval_threshold_usd NUMERIC(8, 2) DEFAULT 50.00, -- Actions above this cost require CEO approval
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX idx_department_roles_dept ON department_roles(department_id);
```

---

### 4.2 Autonomous Agents & Persistent Identity

#### `agents`
Persistent autonomous entities staffing the enterprise.
```sql
CREATE TABLE agents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    enterprise_id UUID NOT NULL REFERENCES enterprises(id) ON DELETE CASCADE,
    department_id UUID NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
    role_id UUID NOT NULL REFERENCES department_roles(id) ON DELETE RESTRICT,
    supervisor_agent_id UUID REFERENCES agents(id) ON DELETE SET NULL, -- Self-referential hierarchy
    name VARCHAR(255) NOT NULL,
    avatar_url VARCHAR(512),
    sprite_config JSONB NOT NULL DEFAULT '{
        "spritesheet": "agent_male_01",
        "idle_frame": 0,
        "walk_anim": "walk_cycle",
        "work_anim": "type_desk"
    }', -- Phaser 2D animation configuration
    system_prompt TEXT NOT NULL,
    status agent_status_enum NOT NULL DEFAULT 'CREATED',
    llm_provider VARCHAR(50) NOT NULL DEFAULT 'ollama',
    model_name VARCHAR(100) NOT NULL DEFAULT 'llama3.1:latest',
    temperature NUMERIC(3, 2) NOT NULL DEFAULT 0.70,
    max_tokens INTEGER DEFAULT 4096,
    capabilities JSONB NOT NULL DEFAULT '[]', -- Assigned tools and capabilities
    current_task_id UUID, -- Denormalized pointer to active task
    total_tokens_consumed BIGINT NOT NULL DEFAULT 0,
    total_cost_accrued NUMERIC(10, 4) NOT NULL DEFAULT 0.0000,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX idx_agents_enterprise ON agents(enterprise_id);
CREATE INDEX idx_agents_dept ON agents(department_id);
CREATE INDEX idx_agents_status ON agents(status);
CREATE INDEX idx_agents_supervisor ON agents(supervisor_agent_id);
```

#### `agent_checkpoints`
LangGraph persistent state checkpoints for resuming graphs and auditing intermediate reasoning steps.
```sql
CREATE TABLE agent_checkpoints (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    agent_id UUID NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
    task_id UUID, -- Optional foreign key to active task
    thread_id VARCHAR(255) NOT NULL, -- LangGraph thread identifier
    checkpoint_id VARCHAR(255) NOT NULL, -- LangGraph internal checkpoint sequence ID
    parent_checkpoint_id VARCHAR(255), -- Preceding checkpoint for branching / time travel
    node_name VARCHAR(100) NOT NULL, -- Active LangGraph node (e.g., 'think', 'act', 'gate')
    state_blob JSONB NOT NULL, -- Serialized LangGraph State (memory, scratchpad, messages)
    metadata JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT uq_agent_thread_checkpoint UNIQUE (agent_id, thread_id, checkpoint_id)
);

CREATE INDEX idx_agent_checkpoints_lookup ON agent_checkpoints(agent_id, thread_id);
CREATE INDEX idx_agent_checkpoints_created ON agent_checkpoints(created_at DESC);
```

---

### 4.3 Hierarchical Tasks & Execution Engine

#### `tasks`
Persistent, hierarchical work units assigned to departments and agents.
```sql
CREATE TABLE tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    enterprise_id UUID NOT NULL REFERENCES enterprises(id) ON DELETE CASCADE,
    department_id UUID NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
    parent_task_id UUID REFERENCES tasks(id) ON DELETE CASCADE, -- Self-referential subtasks
    assigned_agent_id UUID REFERENCES agents(id) ON DELETE SET NULL,
    created_by_actor_type actor_type_enum NOT NULL DEFAULT 'CEO',
    created_by_actor_id UUID NOT NULL, -- ID of CEO or delegating Agent
    title VARCHAR(512) NOT NULL,
    description TEXT NOT NULL,
    status task_status_enum NOT NULL DEFAULT 'BACKLOG',
    priority task_priority_enum NOT NULL DEFAULT 'MEDIUM',
    depth INTEGER NOT NULL DEFAULT 0, -- Tree hierarchy depth (0 = Root Epic)
    input_artifacts JSONB NOT NULL DEFAULT '{}', -- Context, prompt inputs, reference docs
    output_artifacts JSONB NOT NULL DEFAULT '{}', -- Generated code, reports, deliverables
    error_details JSONB,
    deadline TIMESTAMPTZ,
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX idx_tasks_enterprise ON tasks(enterprise_id);
CREATE INDEX idx_tasks_dept ON tasks(department_id);
CREATE INDEX idx_tasks_assigned_agent ON tasks(assigned_agent_id);
CREATE INDEX idx_tasks_parent ON tasks(parent_task_id);
CREATE INDEX idx_tasks_status ON tasks(status);
```

#### `task_dependencies`
Enforces Directed Acyclic Graph (DAG) dependencies between tasks.
```sql
CREATE TABLE task_dependencies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    depends_on_task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    dependency_type task_dependency_type_enum NOT NULL DEFAULT 'BLOCKING',
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT uq_task_dependency UNIQUE (task_id, depends_on_task_id),
    CONSTRAINT chk_no_self_dependency CHECK (task_id <> depends_on_task_id)
);

CREATE INDEX idx_task_deps_task ON task_dependencies(task_id);
CREATE INDEX idx_task_deps_prereq ON task_dependencies(depends_on_task_id);
```

#### `task_executions`
Execution runs of a task by an agent. A task may have multiple executions if retried or revised.
```sql
CREATE TABLE task_executions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    agent_id UUID NOT NULL REFERENCES agents(id) ON DELETE RESTRICT,
    run_number INTEGER NOT NULL DEFAULT 1,
    status task_status_enum NOT NULL DEFAULT 'IN_PROGRESS',
    langgraph_thread_id VARCHAR(255) NOT NULL,
    prompt_tokens BIGINT NOT NULL DEFAULT 0,
    completion_tokens BIGINT NOT NULL DEFAULT 0,
    execution_duration_ms BIGINT,
    error_message TEXT,
    started_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    finished_at TIMESTAMPTZ,
    CONSTRAINT uq_task_run UNIQUE (task_id, run_number)
);

CREATE INDEX idx_task_executions_task ON task_executions(task_id);
CREATE INDEX idx_task_executions_agent ON task_executions(agent_id);
```

---

### 4.4 Governance & Human-in-the-Loop (HITL)

#### `governance_approvals`
Holds actions intercepted by the sovereign CEO approval gate.
```sql
CREATE TABLE governance_approvals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    enterprise_id UUID NOT NULL REFERENCES enterprises(id) ON DELETE CASCADE,
    task_execution_id UUID NOT NULL REFERENCES task_executions(id) ON DELETE CASCADE,
    agent_id UUID NOT NULL REFERENCES agents(id) ON DELETE RESTRICT,
    action_type VARCHAR(100) NOT NULL, -- e.g., 'EXECUTE_CODE', 'MODIFY_DATABASE', 'TRANSFER_FUNDS'
    action_description TEXT NOT NULL,
    proposed_payload JSONB NOT NULL, -- The tool arguments or payload the agent wants to execute
    status approval_status_enum NOT NULL DEFAULT 'PENDING',
    ceo_comment TEXT,
    modified_payload JSONB, -- If CEO modified the parameters before approving
    decided_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX idx_gov_approvals_enterprise ON governance_approvals(enterprise_id);
CREATE INDEX idx_gov_approvals_status ON governance_approvals(status);
CREATE INDEX idx_gov_approvals_agent ON governance_approvals(agent_id);
```

---

### 4.5 Communications & Channels

#### `agent_messages`
Contextual messaging log for agent-to-agent, CEO-to-agent, and departmental chat.
```sql
CREATE TABLE agent_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    enterprise_id UUID NOT NULL REFERENCES enterprises(id) ON DELETE CASCADE,
    task_id UUID REFERENCES tasks(id) ON DELETE SET NULL, -- Threaded context
    department_id UUID REFERENCES departments(id) ON DELETE SET NULL,
    scope message_scope_enum NOT NULL DEFAULT 'DIRECT',
    sender_type actor_type_enum NOT NULL,
    sender_id UUID NOT NULL, -- Agent ID, CEO User ID, or System
    recipient_type actor_type_enum,
    recipient_id UUID, -- Target Agent ID or NULL if broadcast/department
    content TEXT NOT NULL,
    structured_data JSONB NOT NULL DEFAULT '{}', -- Structured tool output, code snippets
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX idx_agent_messages_task ON agent_messages(task_id);
CREATE INDEX idx_agent_messages_dept ON agent_messages(department_id);
CREATE INDEX idx_agent_messages_created ON agent_messages(created_at DESC);
```

---

### 4.6 Audit Ledger & Cost Tracking

#### `audit_logs`
Immutable, append-only log of every significant system mutation and CEO action.
```sql
CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    enterprise_id UUID NOT NULL REFERENCES enterprises(id) ON DELETE RESTRICT,
    actor_type actor_type_enum NOT NULL,
    actor_id UUID NOT NULL,
    entity_type VARCHAR(100) NOT NULL, -- e.g., 'AGENT', 'TASK', 'DEPARTMENT', 'APPROVAL'
    entity_id UUID NOT NULL,
    action VARCHAR(100) NOT NULL, -- e.g., 'CREATE', 'UPDATE_STATE', 'APPROVE', 'TERMINATE'
    before_state JSONB,
    after_state JSONB,
    trace_id VARCHAR(128),
    ip_address VARCHAR(45),
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

-- Note: No foreign keys to entities that might be deleted to preserve the audit trail forever.
CREATE INDEX idx_audit_logs_enterprise ON audit_logs(enterprise_id);
CREATE INDEX idx_audit_logs_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX idx_audit_logs_created ON audit_logs(created_at DESC);
```

#### `llm_usage_ledgers`
Token expenditure and financial burn tracking.
```sql
CREATE TABLE llm_usage_ledgers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    enterprise_id UUID NOT NULL REFERENCES enterprises(id) ON DELETE CASCADE,
    agent_id UUID NOT NULL REFERENCES agents(id) ON DELETE RESTRICT,
    task_execution_id UUID REFERENCES task_executions(id) ON DELETE SET NULL,
    provider VARCHAR(50) NOT NULL, -- 'ollama', 'openai', etc.
    model_name VARCHAR(100) NOT NULL,
    prompt_tokens INTEGER NOT NULL DEFAULT 0,
    completion_tokens INTEGER NOT NULL DEFAULT 0,
    total_tokens INTEGER NOT NULL DEFAULT 0,
    cost_usd NUMERIC(10, 6) NOT NULL DEFAULT 0.000000,
    latency_ms INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX idx_llm_usage_agent ON llm_usage_ledgers(agent_id);
CREATE INDEX idx_llm_usage_enterprise ON llm_usage_ledgers(enterprise_id);
CREATE INDEX idx_llm_usage_created ON llm_usage_ledgers(created_at DESC);
```

---

## 5. Migration Strategy & Alembic Conventions

1. **Async Engine Support:** `alembic/env.py` is configured with `asyncio` using `asyncpg` via `run_sync` on the connection pool.
2. **Deterministic Migration File Naming:** Format: `<revision_id>_<descriptive_snake_case_title>.py` (e.g., `0001_initial_core_schema.py`).
3. **Reversible Operations:** All `upgrade()` functions must have a matching, fully tested `downgrade()` function.
4. **Seed Execution:** Initial migration creates the root default `Enterprise` entity ("Acme Autonomous Corp") with zero hardcoded departments; departments are created via a separate idempotent seed script (`scripts/seed_enterprise.py`).

---

## 6. Partitioning & Archival Considerations

- **Partitioning Strategy for `audit_logs` & `llm_usage_ledgers`:** In production with continuous autonomous execution, these tables will accumulate millions of records. They are partitioned by range on `created_at` (monthly partitions):
  ```sql
  -- Example production partition configuration:
  -- CREATE TABLE audit_logs (...) PARTITION BY RANGE (created_at);
  -- CREATE TABLE audit_logs_y2026m11 PARTITION OF audit_logs
  --     FOR VALUES FROM ('2026-11-01') TO ('2026-12-01');
  ```
- **GIN Indexing for JSONB:** Specific JSONB fields (`agents.capabilities`, `tasks.input_artifacts`, `governance_approvals.proposed_payload`) utilize GIN indexes with `jsonb_path_ops` for high-speed containment searches (`@>`).
