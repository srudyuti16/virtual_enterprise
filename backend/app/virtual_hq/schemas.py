from typing import Any, Dict, List, Optional
from uuid import UUID
from pydantic import BaseModel, ConfigDict, Field


class HQRoom(BaseModel):
    id: str
    name: str
    room_type: str  # RECEPTION, BOARDROOM, DEPARTMENT_OFFICE
    department_code: Optional[str] = None
    department_name: Optional[str] = None
    grid_x: int
    grid_y: int
    width: int
    height: int
    color_hex: str
    door_grid_x: int
    door_grid_y: int


class HQWorkstation(BaseModel):
    id: str
    room_id: str
    department_code: str
    desk_index: int
    grid_x: int
    grid_y: int
    assigned_agent_id: Optional[UUID] = None
    assigned_agent_name: Optional[str] = None


class HQAgentLocation(BaseModel):
    agent_id: UUID
    name: str
    callsign: str
    role_title: str
    role_level: str
    status: str
    department_id: UUID
    department_code: str
    department_name: str
    room_id: str
    grid_x: int
    grid_y: int
    target_grid_x: Optional[int] = None
    target_grid_y: Optional[int] = None
    is_moving: bool = False
    current_task_id: Optional[UUID] = None
    current_task_title: Optional[str] = None
    current_task_status: Optional[str] = None
    avatar_url: Optional[str] = None
    sprite_config: Dict[str, Any] = Field(default_factory=dict)


class VirtualHQStateResponse(BaseModel):
    enterprise_id: UUID
    enterprise_name: str
    rooms: List[HQRoom]
    workstations: List[HQWorkstation]
    agents: List[HQAgentLocation]
    grid_size: Dict[str, int] = Field(
        default_factory=lambda: {"width": 32, "height": 32, "tile_width": 64, "tile_height": 32}
    )

    model_config = ConfigDict(from_attributes=True)


class AgentMoveRequest(BaseModel):
    target_room_id: str
