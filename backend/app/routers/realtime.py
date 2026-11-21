import logging
import uuid
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, WebSocket, WebSocketDisconnect, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import decode_access_token, get_current_user
from app.database import AsyncSessionLocal, get_db
from app.models import Enterprise, User
from app.realtime.connection_manager import connection_manager
from app.realtime.schemas import (
    ClientMessageType,
    RealtimeEventResponse,
    ReplayEventsResponse,
    ServerMessageType,
)
from app.realtime.service import EventDispatcher

logger = logging.getLogger(__name__)

router = APIRouter(
    tags=["Realtime Events & WebSockets"],
)


async def _verify_enterprise_access(db: AsyncSession, enterprise_id: uuid.UUID, user_id: uuid.UUID) -> Enterprise:
    stmt = select(Enterprise).where(Enterprise.id == enterprise_id)
    enterprise = (await db.execute(stmt)).scalar_one_or_none()
    if not enterprise:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Enterprise not found.")
    if enterprise.owner_id != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access forbidden: You do not own this enterprise.",
        )
    return enterprise


@router.get(
    "/api/v1/enterprises/{enterprise_id}/events",
    response_model=ReplayEventsResponse,
)
async def get_enterprise_events_reconciliation(
    enterprise_id: uuid.UUID,
    since_sequence: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=500),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ReplayEventsResponse:
    """HTTP reconciliation endpoint to fetch missed historical events after reconnection."""
    await _verify_enterprise_access(db, enterprise_id, current_user.id)

    events = await EventDispatcher.get_events_since(
        db, enterprise_id, since_sequence=since_sequence, limit=limit
    )
    latest_seq = await EventDispatcher.get_latest_sequence_number(db, enterprise_id)

    return ReplayEventsResponse(
        enterprise_id=enterprise_id,
        from_sequence=since_sequence + 1,
        to_sequence=latest_seq,
        count=len(events),
        events=[RealtimeEventResponse.model_validate(e) for e in events],
    )


@router.websocket("/ws/enterprises/{enterprise_id}")
async def enterprise_websocket(
    websocket: WebSocket,
    enterprise_id: uuid.UUID,
    token: Optional[str] = Query(None),
    last_sequence_number: Optional[int] = Query(None),
    db: AsyncSession = Depends(get_db),
):
    """Enterprise-scoped real-time WebSocket connection.

    Enforces business subscription authorization, provides replay of missed events
    after reconnection, and streams live agent, task, and approval updates.
    """
    await websocket.accept()

    # 1. Authenticate JWT token from query parameter
    auth_token = token
    auth_last_seq = last_sequence_number

    if not auth_token:
        await websocket.send_json({
            "type": ServerMessageType.ERROR.value,
            "code": "UNAUTHORIZED",
            "message": "Missing authentication token.",
        })
        await websocket.close(code=4401, reason="Unauthorized: Missing token")
        return

    try:
        payload = decode_access_token(auth_token)
        user_id_str = payload.get("sub")
        if not user_id_str:
            raise ValueError("Token missing user subject")
        user_id = uuid.UUID(user_id_str)
    except Exception as e:
        logger.warning(f"WebSocket auth failed: {e}")
        await websocket.send_json({
            "type": ServerMessageType.ERROR.value,
            "code": "INVALID_TOKEN",
            "message": "Invalid or expired token.",
        })
        await websocket.close(code=4401, reason="Unauthorized: Invalid token")
        return

    # 2. Enforce Business Subscription Authorization
    try:
        await _verify_enterprise_access(db, enterprise_id, user_id)
    except HTTPException as he:
        logger.warning(f"WebSocket authorization denied for user {user_id} on enterprise {enterprise_id}: {he.detail}")
        await websocket.send_json({
            "type": ServerMessageType.ERROR.value,
            "code": "FORBIDDEN",
            "message": he.detail,
        })
        await websocket.close(code=4403, reason="Forbidden: Unauthorized enterprise subscription")
        return

    latest_seq = await EventDispatcher.get_latest_sequence_number(db, enterprise_id)

    # 3. Register client connection
    await connection_manager.connect(websocket, enterprise_id, user_id)

    try:
        # 4. Handle Replay Reconciliation if last_sequence_number provided
        if auth_last_seq is not None and auth_last_seq < latest_seq:
            missed_events = await EventDispatcher.get_events_since(
                db, enterprise_id, since_sequence=auth_last_seq, limit=200
            )
            await websocket.send_json({
                "type": ServerMessageType.REPLAY_START.value,
                "from_sequence": auth_last_seq + 1,
                "to_sequence": latest_seq,
                "count": len(missed_events),
            })
            for me in missed_events:
                await websocket.send_json({
                    "type": ServerMessageType.EVENT.value,
                    "event": {
                        "id": str(me.id),
                        "enterprise_id": str(me.enterprise_id),
                        "sequence_number": me.sequence_number,
                        "event_type": me.event_type,
                        "entity_type": me.entity_type,
                        "entity_id": str(me.entity_id) if me.entity_id else None,
                        "actor_type": str(me.actor_type.value if hasattr(me.actor_type, "value") else me.actor_type),
                        "actor_id": str(me.actor_id) if me.actor_id else None,
                        "payload": me.payload,
                        "correlation_id": me.correlation_id,
                        "created_at": me.created_at.isoformat() if me.created_at else None,
                    },
                })
            await websocket.send_json({
                "type": ServerMessageType.REPLAY_COMPLETE.value,
                "replayed_count": len(missed_events),
            })

        # 5. Confirm Active Subscription
        await websocket.send_json({
            "type": ServerMessageType.SUBSCRIBED.value,
            "enterprise_id": str(enterprise_id),
            "current_sequence": latest_seq,
        })

        # 6. Keepalive & Inbound Frame Handling Loop
        while True:
            data = await websocket.receive_json()
            msg_type = data.get("type")

            if msg_type == ClientMessageType.PING.value:
                await websocket.send_json({"type": ServerMessageType.PONG.value})
            elif msg_type == ClientMessageType.SUBSCRIBE.value:
                # Client requesting replay since a sequence
                requested_seq = data.get("last_sequence_number", 0)
                replays = await EventDispatcher.get_events_since(
                    db, enterprise_id, since_sequence=requested_seq, limit=200
                )
                await websocket.send_json({
                    "type": ServerMessageType.REPLAY_START.value,
                    "from_sequence": requested_seq + 1,
                    "count": len(replays),
                })
                for me in replays:
                    await websocket.send_json({
                        "type": ServerMessageType.EVENT.value,
                        "event": {
                            "id": str(me.id),
                            "enterprise_id": str(me.enterprise_id),
                            "sequence_number": me.sequence_number,
                            "event_type": me.event_type,
                            "entity_type": me.entity_type,
                            "entity_id": str(me.entity_id) if me.entity_id else None,
                            "actor_type": str(me.actor_type.value if hasattr(me.actor_type, "value") else me.actor_type),
                            "actor_id": str(me.actor_id) if me.actor_id else None,
                            "payload": me.payload,
                            "correlation_id": me.correlation_id,
                            "created_at": me.created_at.isoformat() if me.created_at else None,
                        },
                    })
                await websocket.send_json({
                    "type": ServerMessageType.REPLAY_COMPLETE.value,
                    "replayed_count": len(replays),
                })
            elif msg_type == ClientMessageType.ACK.value:
                # Client acknowledged receiving sequence
                pass

    except WebSocketDisconnect:
        logger.info(f"WebSocket client disconnected cleanly for enterprise {enterprise_id}")
    except Exception as e:
        logger.warning(f"WebSocket session error for enterprise {enterprise_id}: {e}")
    finally:
        await connection_manager.disconnect(websocket)
