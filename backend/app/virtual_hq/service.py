import uuid
from typing import Any, Dict, List, Optional
from fastapi import HTTPException, status
from sqlalchemy import and_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import (
    ActorTypeEnum,
    Agent,
    AgentStatusEnum,
    Department,
    Enterprise,
    Task,
    TaskStatusEnum,
)
from app.realtime.service import EventDispatcher
from app.virtual_hq.schemas import (
    HQAgentLocation,
    HQRoom,
    HQWorkstation,
    VirtualHQStateResponse,
)


class VirtualHQService:
    ROOM_SLOTS = [
        {"grid_x": 2, "grid_y": 2, "width": 8, "height": 6, "door_x": 9, "door_y": 5},
        {"grid_x": 2, "grid_y": 9, "width": 8, "height": 6, "door_x": 9, "door_y": 11},
        {"grid_x": 20, "grid_y": 2, "width": 8, "height": 6, "door_x": 20, "door_y": 5},
        {"grid_x": 20, "grid_y": 9, "width": 8, "height": 6, "door_x": 20, "door_y": 11},
        {"grid_x": 11, "grid_y": 15, "width": 8, "height": 6, "door_x": 15, "door_y": 15},
        {"grid_x": 2, "grid_y": 16, "width": 8, "height": 6, "door_x": 9, "door_y": 18},
        {"grid_x": 20, "grid_y": 16, "width": 8, "height": 6, "door_x": 20, "door_y": 18},
    ]

    DEPARTMENT_COLORS = [
        "#2563EB",  # Blue (Engineering / Tech)
        "#7C3AED",  # Purple (Product / Design)
        "#D97706",  # Amber (Marketing / Growth)
        "#059669",  # Emerald (Finance / Operations)
        "#0891B2",  # Cyan (Data / Analytics)
        "#DC2626",  # Rose (Security / Legal)
    ]

    @staticmethod
    async def verify_enterprise_ownership(
        db: AsyncSession, enterprise_id: uuid.UUID, user_id: uuid.UUID
    ) -> Enterprise:
        stmt = select(Enterprise).where(Enterprise.id == enterprise_id)
        enterprise = (await db.execute(stmt)).scalar_one_or_none()
        if not enterprise:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Enterprise not found."
            )
        if enterprise.owner_id != user_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access forbidden: You do not own this enterprise.",
            )
        return enterprise

    @classmethod
    async def get_virtual_hq_state(
        cls, db: AsyncSession, enterprise_id: uuid.UUID, user_id: uuid.UUID
    ) -> VirtualHQStateResponse:
        """Compute the full 2D isometric Virtual HQ office layout, workstations, and live agent positions."""
        enterprise = await cls.verify_enterprise_ownership(db, enterprise_id, user_id)

        # 1. Fetch departments
        depts_stmt = select(Department).where(Department.enterprise_id == enterprise_id)
        departments = (await db.execute(depts_stmt)).scalars().all()

        # 2. Fetch agents with roles & departments
        agents_stmt = (
            select(Agent)
            .where(Agent.enterprise_id == enterprise_id)
            .options(selectinload(Agent.department), selectinload(Agent.role))
        )
        agents = (await db.execute(agents_stmt)).scalars().all()

        # 3. Fetch active tasks for agent assignment
        tasks_stmt = select(Task).where(
            and_(
                Task.enterprise_id == enterprise_id,
                Task.status.in_([TaskStatusEnum.IN_PROGRESS, TaskStatusEnum.UNDER_REVIEW]),
            )
        )
        active_tasks = (await db.execute(tasks_stmt)).scalars().all()
        task_by_agent: Dict[uuid.UUID, Task] = {
            t.assigned_agent_id: t for t in active_tasks if t.assigned_agent_id
        }

        # 4. Build Core Rooms (Central Plaza & Executive Boardroom)
        rooms: List[HQRoom] = [
            HQRoom(
                id="room_central_plaza",
                name="Central Plaza & Hallway",
                room_type="RECEPTION",
                grid_x=11,
                grid_y=9,
                width=8,
                height=5,
                color_hex="#334155",
                door_grid_x=15,
                door_grid_y=9,
            ),
            HQRoom(
                id="room_boardroom",
                name="Executive Boardroom",
                room_type="BOARDROOM",
                grid_x=11,
                grid_y=2,
                width=8,
                height=6,
                color_hex="#4F46E5",
                door_grid_x=15,
                door_grid_y=7,
            ),
        ]

        # 5. Dynamically Generate Department Rooms
        dept_room_map: Dict[uuid.UUID, HQRoom] = {}
        for idx, dept in enumerate(departments):
            slot = cls.ROOM_SLOTS[idx % len(cls.ROOM_SLOTS)]
            # If departments overflow slots, shift vertically
            y_offset = (idx // len(cls.ROOM_SLOTS)) * 14
            color = cls.DEPARTMENT_COLORS[idx % len(cls.DEPARTMENT_COLORS)]

            room = HQRoom(
                id=f"room_dept_{dept.code.lower()}",
                name=f"{dept.name} Wing",
                room_type="DEPARTMENT_OFFICE",
                department_code=dept.code,
                department_name=dept.name,
                grid_x=slot["grid_x"],
                grid_y=slot["grid_y"] + y_offset,
                width=slot["width"],
                height=slot["height"],
                color_hex=color,
                door_grid_x=slot["door_x"],
                door_grid_y=slot["door_y"] + y_offset,
            )
            rooms.append(room)
            dept_room_map[dept.id] = room

        # 6. Generate Workstations and Map Agents
        workstations: List[HQWorkstation] = []
        agent_locations: List[HQAgentLocation] = []

        # Group agents by department
        agents_by_dept: Dict[uuid.UUID, List[Agent]] = {}
        for a in agents:
            agents_by_dept.setdefault(a.department_id, []).append(a)

        boardroom_seat_index = 0

        for dept in departments:
            room = dept_room_map.get(dept.id)
            if not room:
                continue

            dept_agents = agents_by_dept.get(dept.id, [])
            desk_capacity = max(len(dept_agents), 4)

            # Arrange desks in 2 columns inside room
            for desk_idx in range(desk_capacity):
                col = desk_idx % 2
                row = desk_idx // 2
                desk_x = room.grid_x + 2 + (col * 3)
                desk_y = room.grid_y + 2 + (row * 2)

                assigned_agent: Optional[Agent] = dept_agents[desk_idx] if desk_idx < len(dept_agents) else None

                ws = HQWorkstation(
                    id=f"ws_{dept.code.lower()}_{desk_idx}",
                    room_id=room.id,
                    department_code=dept.code,
                    desk_index=desk_idx,
                    grid_x=desk_x,
                    grid_y=desk_y,
                    assigned_agent_id=assigned_agent.id if assigned_agent else None,
                    assigned_agent_name=assigned_agent.name if assigned_agent else None,
                )
                workstations.append(ws)

                if assigned_agent:
                    active_task = task_by_agent.get(assigned_agent.id)
                    current_status = str(assigned_agent.status.value if hasattr(assigned_agent.status, "value") else assigned_agent.status)

                    # Dynamic room positioning:
                    # If reasoning or awaiting approval -> meeting in Boardroom
                    in_boardroom = current_status in ("REASONING", "AWAITING_APPROVAL")
                    if in_boardroom:
                        curr_room_id = "room_boardroom"
                        curr_x = 13 + (boardroom_seat_index % 4)
                        curr_y = 4 + (boardroom_seat_index // 4)
                        boardroom_seat_index += 1
                    else:
                        curr_room_id = room.id
                        curr_x = desk_x
                        curr_y = desk_y

                    agent_locations.append(
                        HQAgentLocation(
                            agent_id=assigned_agent.id,
                            name=assigned_agent.name,
                            callsign=assigned_agent.callsign,
                            role_title=assigned_agent.role.title if assigned_agent.role else assigned_agent.callsign,
                            role_level=assigned_agent.role.level if assigned_agent.role else "OPERATIONAL",
                            status=current_status,
                            department_id=dept.id,
                            department_code=dept.code,
                            department_name=dept.name,
                            room_id=curr_room_id,
                            grid_x=curr_x,
                            grid_y=curr_y,
                            is_moving=False,
                            current_task_id=active_task.id if active_task else None,
                            current_task_title=active_task.title if active_task else None,
                            current_task_status=str(active_task.status.value) if active_task else None,
                            avatar_url=assigned_agent.avatar_url,
                            sprite_config=assigned_agent.sprite_config or {},
                        )
                    )

        return VirtualHQStateResponse(
            enterprise_id=enterprise.id,
            enterprise_name=enterprise.name,
            rooms=rooms,
            workstations=workstations,
            agents=agent_locations,
        )

    @classmethod
    async def move_agent_to_room(
        cls,
        db: AsyncSession,
        enterprise_id: uuid.UUID,
        user_id: uuid.UUID,
        agent_id: uuid.UUID,
        target_room_id: str,
    ) -> Dict[str, Any]:
        """Command an agent to transition/walk between rooms (e.g. into the Boardroom or back to their desk)."""
        await cls.verify_enterprise_ownership(db, enterprise_id, user_id)

        stmt = select(Agent).where(and_(Agent.id == agent_id, Agent.enterprise_id == enterprise_id))
        agent = (await db.execute(stmt)).scalar_one_or_none()
        if not agent:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Agent not found.")

        # Determine target grid coordinate based on room
        if target_room_id == "room_boardroom":
            target_x, target_y = 14, 4
        elif target_room_id == "room_central_plaza":
            target_x, target_y = 15, 11
        else:
            # Department room center
            target_x, target_y = 5, 5

        move_payload = {
            "agent_id": str(agent_id),
            "agent_callsign": agent.callsign,
            "target_room_id": target_room_id,
            "target_grid_x": target_x,
            "target_grid_y": target_y,
            "status": "MOVING",
        }

        # Persist real-time event and broadcast to active subscribers
        await EventDispatcher.publish_event(
            db=db,
            enterprise_id=enterprise_id,
            event_type="AGENT_MOVED",
            entity_type="AGENT",
            entity_id=agent_id,
            actor_type=ActorTypeEnum.CEO,
            actor_id=user_id,
            payload=move_payload,
        )

        return move_payload
