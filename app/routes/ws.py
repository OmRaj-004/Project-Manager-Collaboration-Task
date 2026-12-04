from fastapi import APIRouter, Query, WebSocket, WebSocketDisconnect
from sqlalchemy.orm import joinedload
from app.auth import decode_token
from app.database import SessionLocal
from app.models import Project, ProjectMember, Task, User
from app.routes.projects import serialize_task
from app.routes.tasks import move_task_in_db
from app.websocket_manager import manager

router = APIRouter()


@router.websocket("/ws/projects/{project_id}")
async def project_websocket(
    websocket: WebSocket,
    project_id: int,
    token: str = Query(...),
):
    db = SessionLocal()
    try:
        try:
            user_id = decode_token(token)
        except Exception:
            await websocket.close(code=4001)
            return

        user = db.query(User).filter(User.id == user_id).first()
        project = (
            db.query(Project)
            .options(joinedload(Project.members))
            .filter(Project.id == project_id)
            .first()
        )
        if not user or not project or not project.is_member(user.id):
            await websocket.close(code=4003)
            return

        user_info = {"id": user.id, "name": user.name, "email": user.email}
    finally:
        db.close()

    await manager.connect(project_id, websocket, user_info)
    try:
        while True:
            data = await websocket.receive_json()
            event = data.get("event")

            if event == "user:typing":
                await manager.broadcast(
                    project_id,
                    {"event": "user:typing", "user": user_info},
                    exclude=websocket,
                )
            elif event == "task:move":
                task_id = data.get("task_id")
                status = data.get("status")
                position = int(data.get("position", 0))
                db = SessionLocal()
                try:
                    proj = (
                        db.query(Project)
                        .options(joinedload(Project.members))
                        .filter(Project.id == project_id)
                        .first()
                    )
                    if not proj or proj.member_role(user_info["id"]) == "viewer":
                        continue
                    task = db.query(Task).filter(Task.id == task_id, Task.project_id == project_id).first()
                    if task:
                        moved = move_task_in_db(db, task, status, position)
                        await manager.broadcast(
                            project_id,
                            {
                                "event": "task:updated",
                                "task": serialize_task(moved),
                                "actor": user_info["name"],
                            },
                        )
                finally:
                    db.close()
    except WebSocketDisconnect:
        await manager.disconnect(project_id, websocket)
    except Exception:
        await manager.disconnect(project_id, websocket)
