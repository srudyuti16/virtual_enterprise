# Virtual Enterprise OS (VEOS) — API & Protocol Specification

**Document Version:** 1.0.0  
**Status:** Approved Architectural Specification  
**Classification:** API Specifications (RESTful & WebSocket Protocol)  
**Base URL:** `/api/v1`  
**WebSocket URL:** `/ws/v1/events`  

---

## 1. Architectural Standards & Conventions

1. **RESTful Architecture:** Standard HTTP verbs (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`) with semantically correct status codes (`200 OK`, `201 Created`, `204 No Content`, `400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, `404 Not Found`, `409 Conflict`, `422 Unprocessable Entity`).
2. **Unified JSON Envelope:** All responses follow a consistent envelope format. Success payloads wrap the payload in `data`, while error payloads provide an `error` object with actionable codes.
3. **Identification:** All entities are referenced via canonical UUIDv7/UUIDv4 strings.
4. **Dates & Timestamps:** All timestamps are formatted as ISO 8601 strings in UTC (`YYYY-MM-DDTHH:MM:SS.sssZ`).
5. **Real-Time Multiplexing:** High-frequency updates (agent thoughts, task progression, Phaser 2D spatial movements) stream over a single, bidirectional, topic-based WebSocket connection.

### 1.1 Standard Response Envelopes

#### Success Envelope (`200 OK`, `201 Created`)
```json
{
  "success": true,
  "data": { ... },
  "meta": {
    "timestamp": "2026-11-15T14:30:00.000Z",
    "trace_id": "01918a28-984b-7f12-a1b2-123456789abc"
  }
}
```

#### Paginated List Envelope
```json
{
  "success": true,
  "data": [ ... ],
  "pagination": {
    "total_count": 142,
    "limit": 20,
    "offset": 0,
    "has_next": true
  },
  "meta": {
    "timestamp": "2026-11-15T14:30:00.000Z",
    "trace_id": "01918a28-984b-7f12-a1b2-123456789abc"
  }
}
```

#### Error Envelope (`4xx`, `5xx`)
```json
{
  "success": false,
  "error": {
    "code": "INVALID_STATE_TRANSITION",
    "message": "Cannot transition agent from 'AWAITING_APPROVAL' to 'COMPLETED' without CEO approval.",
    "details": {
      "agent_id": "01918a24-783a-7a81-9b1b-7158a27d2c1e",
      "current_status": "AWAITING_APPROVAL"
    }
  },
  "meta": {
    "timestamp": "2026-11-15T14:30:00.000Z",
    "trace_id": "01918a28-984b-7f12-a1b2-123456789abc"
  }
}
```

---

## 2. Authentication & Authorization

All requests to `/api/v1/*` and `/ws/v1/events` require authentication via Bearer token:
```
Authorization: Bearer <jwt_token>
```
The token payload encodes actor metadata:
```json
{
  "sub": "01918a20-0000-7000-8000-000000000001",
  "enterprise_id": "01918a10-0000-7000-8000-000000000001",
  "actor_type": "CEO",
  "role": "FOUNDER_CEO",
  "exp": 1794750000
}
```

---

## 3. REST API Endpoints

### 3.1 Enterprise & Organization Domain

#### `GET /api/v1/enterprises/current`
Retrieves the enterprise overview, operational charter, and financial metrics.
- **Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "id": "01918a10-0000-7000-8000-000000000001",
    "name": "Synthetix Labs Corp",
    "slug": "synthetix-labs",
    "mission_statement": "Autonomous multi-agent enterprise delivering software products at zero marginal cost.",
    "global_budget_cap": 5000.00,
    "current_burn": 142.85,
    "settings": {
      "require_ceo_approval_default": true,
      "max_concurrent_agents": 25,
      "default_llm_provider": "ollama",
      "default_model": "llama3.1:latest"
    },
    "created_at": "2026-11-01T00:00:00.000Z"
  }
}
```

#### `PATCH /api/v1/enterprises/current`
Updates enterprise charter, budget limits, or default policies.
- **Request Body:**
```json
{
  "global_budget_cap": 7500.00,
  "settings": {
    "require_ceo_approval_default": true
  }
}
```
- **Response (200 OK):** Updated Enterprise object.

---

### 3.2 Dynamic Departments Domain

#### `GET /api/v1/departments`
Lists all departments configured within the enterprise.
- **Response (200 OK):**
```json
{
  "success": true,
  "data": [
    {
      "id": "01918a15-0000-7000-8000-000000000001",
      "code": "ENG",
      "name": "Engineering & Architecture",
      "description": "Responsible for codebase implementation, CI/CD, and system architecture.",
      "budget_allocated": 2000.00,
      "budget_spent": 84.50,
      "color_hex": "#3B82F6",
      "office_zone": { "x": 2, "y": 2, "width": 10, "height": 8 },
      "agent_count": 4,
      "active_task_count": 6
    }
  ]
}
```

#### `POST /api/v1/departments`
CEO creates a brand new dynamic department.
- **Request Body:**
```json
{
  "code": "GROWTH",
  "name": "Growth & Performance Marketing",
  "description": "Customer acquisition, SEO optimization, and viral loops.",
  "budget_allocated": 1500.00,
  "color_hex": "#10B981",
  "office_zone": { "x": 14, "y": 2, "width": 8, "height": 8 }
}
```
- **Response (201 Created):** Newly created Department object.

#### `GET /api/v1/departments/{department_id}/roles`
Lists roles registered under a given department.

#### `POST /api/v1/departments/{department_id}/roles`
Registers a new role under a department with tool permissions.
- **Request Body:**
```json
{
  "title": "Senior SEO Strategist",
  "level": "LEAD",
  "responsibilities": "Generate keyword maps and publish targeted blog content.",
  "allowed_tools": ["web_search", "content_generator", "analytics_reader"],
  "denied_tools": ["shell_exec", "db_write"],
  "approval_threshold_usd": 25.00
}
```
- **Response (201 Created):** Created Role object.

---

### 3.3 Autonomous Agents Domain

#### `GET /api/v1/agents`
Lists all active agents across departments with query filters (`department_id`, `status`).
- **Query Parameters:** `department_id` (UUID), `status` (`agent_status_enum`)
- **Response (200 OK):**
```json
{
  "success": true,
  "data": [
    {
      "id": "01918a20-1111-7000-8000-000000000001",
      "department_id": "01918a15-0000-7000-8000-000000000001",
      "role_id": "01918a18-2222-7000-8000-000000000001",
      "supervisor_agent_id": null,
      "name": "Devin C.",
      "avatar_url": "/assets/characters/agent_01.png",
      "sprite_config": {
        "spritesheet": "agent_male_01",
        "idle_frame": 0
      },
      "system_prompt": "You are a Principal Software Engineer...",
      "status": "REASONING",
      "llm_provider": "ollama",
      "model_name": "qwen2.5-coder:14b",
      "current_task_id": "01918a30-3333-7000-8000-000000000001",
      "total_tokens_consumed": 184500,
      "total_cost_accrued": 0.00
    }
  ]
}
```

#### `POST /api/v1/agents`
Spawns a new persistent agent in a department.
- **Request Body:**
```json
{
  "department_id": "01918a15-0000-7000-8000-000000000001",
  "role_id": "01918a18-2222-7000-8000-000000000001",
  "supervisor_agent_id": null,
  "name": "Ada L.",
  "system_prompt": "You are a Lead QA Engineer specialized in writing integration tests.",
  "llm_provider": "ollama",
  "model_name": "llama3.1:latest",
  "temperature": 0.20,
  "capabilities": ["code_reader", "test_runner"]
}
```
- **Response (201 Created):** Created Agent object.

#### `POST /api/v1/agents/{agent_id}/pause`
Pauses the agent's LangGraph execution loop.
- **Response (200 OK):** `{"status": "PAUSED"}`

#### `POST /api/v1/agents/{agent_id}/resume`
Resumes a paused agent's execution loop from the last checkpoint.
- **Response (200 OK):** `{"status": "QUEUED"}`

#### `GET /api/v1/agents/{agent_id}/checkpoints`
Returns the execution history and state graph steps for debugging and audit.

---

### 3.4 Tasks & DAG Workflows Domain

#### `GET /api/v1/tasks`
Lists tasks with filters for department, assignee, status, and parent task.
- **Query Parameters:** `department_id`, `assigned_agent_id`, `status`, `parent_task_id`

#### `POST /api/v1/tasks`
Creates a new task or DAG of tasks.
- **Request Body:**
```json
{
  "department_id": "01918a15-0000-7000-8000-000000000001",
  "assigned_agent_id": "01918a20-1111-7000-8000-000000000001",
  "parent_task_id": null,
  "title": "Implement PostgreSQL Audit Log Schema",
  "description": "Design and write SQLAlchemy models and Alembic migration for the audit_logs table.",
  "priority": "HIGH",
  "input_artifacts": {
    "spec_url": "docs/DATABASE_DESIGN.md"
  },
  "dependency_task_ids": [
    "01918a2f-0000-7000-8000-000000000001"
  ]
}
```
- **Response (201 Created):** Created Task object with status `PENDING_DEPENDENCIES` or `READY`.

#### `GET /api/v1/tasks/dag`
Returns the entire enterprise task hierarchy formatted specifically for **React Flow** consumption.
- **Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "nodes": [
      {
        "id": "task-01",
        "type": "taskNode",
        "data": {
          "title": "Database Schema",
          "status": "COMPLETED",
          "assignedAgent": "Devin C.",
          "department": "ENG"
        },
        "position": { "x": 100, "y": 100 }
      },
      {
        "id": "task-02",
        "type": "taskNode",
        "data": {
          "title": "FastAPI Routers",
          "status": "IN_PROGRESS",
          "assignedAgent": "Ada L.",
          "department": "ENG"
        },
        "position": { "x": 350, "y": 100 }
      }
    ],
    "edges": [
      {
        "id": "e-task01-task02",
        "source": "task-01",
        "target": "task-02",
        "animated": true,
        "style": { "stroke": "#3B82F6" }
      }
    ]
  }
}
```

---

### 3.5 Governance & Human-in-the-Loop Approvals

#### `GET /api/v1/governance/approvals`
Lists all pending and resolved CEO approval requests.
- **Query Parameters:** `status` (default: `PENDING`)
- **Response (200 OK):**
```json
{
  "success": true,
  "data": [
    {
      "id": "01918a40-5555-7000-8000-000000000001",
      "task_execution_id": "01918a38-4444-7000-8000-000000000001",
      "agent": {
        "id": "01918a20-1111-7000-8000-000000000001",
        "name": "Devin C.",
        "department": "Engineering"
      },
      "action_type": "EXECUTE_MIGRATION",
      "action_description": "Execute destructive database migration script `0002_drop_legacy_tables.sql`",
      "proposed_payload": {
        "script": "0002_drop_legacy_tables.sql",
        "database": "veos_prod"
      },
      "status": "PENDING",
      "created_at": "2026-11-15T14:40:00.000Z"
    }
  ]
}
```

#### `POST /api/v1/governance/approvals/{approval_id}/decision`
CEO renders a sovereign decision on a pending action.
- **Request Body:**
```json
{
  "decision": "APPROVED", // 'APPROVED' | 'REJECTED' | 'MODIFIED'
  "ceo_comment": "Approved. Proceed with safety backup taken first.",
  "modified_payload": null
}
```
- **Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "approval_id": "01918a40-5555-7000-8000-000000000001",
    "status": "APPROVED",
    "decided_at": "2026-11-15T14:42:15.000Z",
    "agent_resumed": true
  }
}
```

---

### 3.6 LLM Providers & Inference Engine

#### `GET /api/v1/llm-providers`
Returns registered LLM providers and their operational health status.
- **Response (200 OK):**
```json
{
  "success": true,
  "data": [
    {
      "provider": "ollama",
      "status": "ONLINE",
      "endpoint": "http://localhost:11434",
      "models_available": [
        "llama3.1:latest",
        "qwen2.5-coder:14b",
        "mistral:7b"
      ],
      "active_requests": 2
    }
  ]
}
```

---

## 4. Real-Time WebSocket Protocol

WebSocket endpoint: `/ws/v1/events`

### 4.1 Handshake & Authentication
Clients connect via:
```
wss://veos.local/ws/v1/events?token=<jwt_token>
```
On connection, the server validates the JWT and sends a connection acknowledgement:
```json
{
  "event_type": "CONNECTION_ESTABLISHED",
  "channel": "system",
  "timestamp": "2026-11-15T14:45:00.000Z",
  "payload": {
    "client_id": "ws-client-781",
    "authenticated_actor": "CEO",
    "server_version": "1.0.0"
  }
}
```

### 4.2 Message Framing & Schema

All messages sent over the WebSocket follow the canonical envelope:
```json
{
  "event_id": "01918a28-984b-7f12-a1b2-123456789abc",
  "event_type": "string",
  "channel": "string",
  "timestamp": "2026-11-15T14:45:00.000Z",
  "trace_id": "01918a28-984b-7f12-a1b2-abcdef012345",
  "payload": {}
}
```

### 4.3 Client Commands (Client-to-Server)

#### 1. Subscribe to Channels
```json
{
  "action": "subscribe",
  "channels": [
    "enterprise:01918a10-0000-7000-8000-000000000001",
    "department:01918a15-0000-7000-8000-000000000001",
    "office:simulation"
  ]
}
```

#### 2. Unsubscribe from Channels
```json
{
  "action": "unsubscribe",
  "channels": [
    "department:01918a15-0000-7000-8000-000000000001"
  ]
}
```

#### 3. Client Ping (Heartbeat)
```json
{
  "action": "ping"
}
```
Server responds with: `{"action": "pong", "timestamp": "..."}`

---

### 4.4 Server Broadcast Events (Server-to-Client)

#### 1. `AGENT_STATE_CHANGED`
Emitted when an agent transitions between lifecycle states.
- **Channel:** `agent:{agent_id}` and `department:{department_id}`
```json
{
  "event_type": "AGENT_STATE_CHANGED",
  "channel": "agent:01918a20-1111-7000-8000-000000000001",
  "payload": {
    "agent_id": "01918a20-1111-7000-8000-000000000001",
    "previous_status": "QUEUED",
    "current_status": "REASONING",
    "active_task_id": "01918a30-3333-7000-8000-000000000001"
  }
}
```

#### 2. `AGENT_STREAM_TOKEN`
Fine-grained token streaming for real-time visualization of agent thinking.
- **Channel:** `agent:{agent_id}`
```json
{
  "event_type": "AGENT_STREAM_TOKEN",
  "channel": "agent:01918a20-1111-7000-8000-000000000001",
  "payload": {
    "agent_id": "01918a20-1111-7000-8000-000000000001",
    "task_id": "01918a30-3333-7000-8000-000000000001",
    "node": "think",
    "token": " SELECT"
  }
}
```

#### 3. `APPROVAL_REQUESTED`
High-priority alert triggering modal / badge in the CEO interface.
- **Channel:** `enterprise:{enterprise_id}`
```json
{
  "event_type": "APPROVAL_REQUESTED",
  "channel": "enterprise:01918a10-0000-7000-8000-000000000001",
  "payload": {
    "approval_id": "01918a40-5555-7000-8000-000000000001",
    "agent_id": "01918a20-1111-7000-8000-000000000001",
    "agent_name": "Devin C.",
    "action_type": "EXECUTE_MIGRATION",
    "action_description": "Execute destructive database migration script",
    "timeout_seconds": 3600
  }
}
```

#### 4. `TASK_TRANSITION`
Notifies React Flow to animate task node edges and completion indicators.
- **Channel:** `task:{task_id}` and `department:{department_id}`
```json
{
  "event_type": "TASK_TRANSITION",
  "channel": "task:01918a30-3333-7000-8000-000000000001",
  "payload": {
    "task_id": "01918a30-3333-7000-8000-000000000001",
    "previous_status": "IN_PROGRESS",
    "current_status": "COMPLETED",
    "output_summary": "Created migration file 0001_initial_core_schema.py."
  }
}
```

#### 5. `OFFICE_AGENT_ACTION` (Phaser 2D Virtual Office Simulation)
Drives the spatial positioning, movement, and avatar animation of agents in the 2D canvas.
- **Channel:** `office:simulation`
```json
{
  "event_type": "OFFICE_AGENT_ACTION",
  "channel": "office:simulation",
  "payload": {
    "agent_id": "01918a20-1111-7000-8000-000000000001",
    "action": "MOVE_TO_ZONE", // 'MOVE_TO_ZONE' | 'SIT_DESK' | 'TYPE_ANIM' | 'THINK_BUBBLE'
    "target_zone": "ENG_DESK_01",
    "target_coords": { "x": 420, "y": 310 },
    "duration_ms": 1200,
    "animation_key": "walk_cycle"
  }
}
```
