import asyncio
import logging
import uuid
from typing import Any, Dict, Optional, Set
from fastapi import WebSocket

logger = logging.getLogger(__name__)


class ConnectionManager:
    """Manages active business-scoped WebSocket connections, broadcasting, and connection lifecycles."""

    def __init__(self):
        # Mapping from enterprise_id -> Set of active WebSocket instances
        self._enterprise_connections: Dict[uuid.UUID, Set[WebSocket]] = {}
        # Mapping from WebSocket instance -> connection metadata (user_id, enterprise_id)
        self._connection_meta: Dict[WebSocket, Dict[str, Any]] = {}
        self._lock = asyncio.Lock()

    async def connect(self, websocket: WebSocket, enterprise_id: uuid.UUID, user_id: uuid.UUID) -> None:
        """Register an authorized WebSocket client under a specific enterprise scope."""
        async with self._lock:
            if enterprise_id not in self._enterprise_connections:
                self._enterprise_connections[enterprise_id] = set()
            self._enterprise_connections[enterprise_id].add(websocket)
            self._connection_meta[websocket] = {
                "enterprise_id": enterprise_id,
                "user_id": user_id,
            }
            logger.info(f"WebSocket client connected: user={user_id} enterprise={enterprise_id}")

    async def disconnect(self, websocket: WebSocket) -> None:
        """Deregister a WebSocket client and clean up empty enterprise channels."""
        async with self._lock:
            meta = self._connection_meta.pop(websocket, None)
            if meta:
                enterprise_id = meta["enterprise_id"]
                if enterprise_id in self._enterprise_connections:
                    self._enterprise_connections[enterprise_id].discard(websocket)
                    if not self._enterprise_connections[enterprise_id]:
                        del self._enterprise_connections[enterprise_id]
                logger.info(f"WebSocket client disconnected: user={meta.get('user_id')} enterprise={enterprise_id}")

    async def send_personal(self, websocket: WebSocket, message: Dict[str, Any]) -> bool:
        """Send a JSON frame directly to a single WebSocket client."""
        try:
            await websocket.send_json(message)
            return True
        except Exception as e:
            logger.warning(f"Failed to send personal WebSocket message: {e}")
            await self.disconnect(websocket)
            return False

    async def broadcast(self, enterprise_id: uuid.UUID, message: Dict[str, Any]) -> int:
        """Broadcast a message to all active WebSocket clients subscribed to the enterprise."""
        subscribers = list(self._enterprise_connections.get(enterprise_id, []))
        if not subscribers:
            return 0

        deliveries = 0
        dead_sockets = []

        for ws in subscribers:
            try:
                await ws.send_json(message)
                deliveries += 1
            except Exception as e:
                logger.warning(f"Error broadcasting to socket in enterprise {enterprise_id}: {e}")
                dead_sockets.append(ws)

        for ws in dead_sockets:
            await self.disconnect(ws)

        return deliveries

    def get_subscriber_count(self, enterprise_id: uuid.UUID) -> int:
        """Get the count of active WebSocket subscribers for an enterprise."""
        return len(self._enterprise_connections.get(enterprise_id, set()))


# Global Singleton Manager
connection_manager = ConnectionManager()
