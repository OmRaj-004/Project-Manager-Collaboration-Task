from collections import defaultdict
from fastapi import WebSocket


class ConnectionManager:
    """Manages per-project WebSocket rooms and online user presence."""

    def __init__(self):
        # project_id -> list of (WebSocket, user_dict)
        self.rooms: dict[int, list[tuple[WebSocket, dict]]] = defaultdict(list)

    async def connect(self, project_id: int, websocket: WebSocket, user: dict):
        await websocket.accept()
        self.rooms[project_id].append((websocket, user))
        await self.broadcast_presence(project_id)

    async def disconnect(self, project_id: int, websocket: WebSocket):
        if project_id in self.rooms:
            self.rooms[project_id] = [
                (ws, u) for ws, u in self.rooms[project_id] if ws is not websocket
            ]
            if not self.rooms[project_id]:
                del self.rooms[project_id]
            else:
                await self.broadcast_presence(project_id)

    def get_online_users(self, project_id: int) -> list[dict]:
        seen = {}
        for _, user in self.rooms.get(project_id, []):
            seen[user["id"]] = user
        return list(seen.values())

    async def broadcast_presence(self, project_id: int):
        await self.broadcast(
            project_id,
            {"event": "presence:update", "users": self.get_online_users(project_id)},
        )

    async def broadcast(self, project_id: int, message: dict, exclude: WebSocket | None = None):
        dead: list[WebSocket] = []
        for ws, _ in list(self.rooms.get(project_id, [])):
            if ws is exclude:
                continue
            try:
                await ws.send_json(message)
            except Exception:
                dead.append(ws)
        for ws in dead:
            await self.disconnect(project_id, ws)


manager = ConnectionManager()
