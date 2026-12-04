from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload
from app.auth import get_current_user
from app.database import get_db
from app.models import Task, User
from app.routes.projects import get_authorized_project, serialize_task
from app.schemas import TaskCreate, TaskMove, TaskUpdate
from app.websocket_manager import manager

router = APIRouter(prefix="/api/tasks", tags=["tasks"])


def move_task_in_db(db: Session, task: Task, new_status: str, new_position: int) -> Task:
    old_status = task.status
    old_position = task.position

    if old_status == new_status:
        if new_position > old_position:
            db.query(Task).filter(
                Task.project_id == task.project_id,
                Task.status == old_status,
                Task.position > old_position,
                Task.position <= new_position,
            ).update({Task.position: Task.position - 1}, synchronize_session=False)
        elif new_position < old_position:
            db.query(Task).filter(
                Task.project_id == task.project_id,
                Task.status == old_status,
                Task.position >= new_position,
                Task.position < old_position,
            ).update({Task.position: Task.position + 1}, synchronize_session=False)
    else:
        db.query(Task).filter(
            Task.project_id == task.project_id,
            Task.status == old_status,
            Task.position > old_position,
        ).update({Task.position: Task.position - 1}, synchronize_session=False)

        db.query(Task).filter(
            Task.project_id == task.project_id,
            Task.status == new_status,
            Task.position >= new_position,
        ).update({Task.position: Task.position + 1}, synchronize_session=False)

    task.status = new_status
    task.position = new_position
    db.commit()
    return db.query(Task).options(joinedload(Task.assignee)).filter(Task.id == task.id).first()


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_task(
    payload: TaskCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = get_authorized_project(payload.project_id, current_user.id, db)
    if project.member_role(current_user.id) == "viewer":
        raise HTTPException(status_code=403, detail="Viewers cannot create tasks")

    max_pos = (
        db.query(func.max(Task.position))
        .filter(Task.project_id == payload.project_id, Task.status == payload.status)
        .scalar()
    )
    position = (max_pos if max_pos is not None else -1) + 1

    task = Task(
        project_id=payload.project_id,
        title=payload.title.strip(),
        description=payload.description.strip(),
        status=payload.status,
        priority=payload.priority,
        assignee_id=payload.assignee_id,
        due_date=payload.due_date,
        position=position,
        created_by=current_user.id,
    )
    db.add(task)
    db.commit()

    task = db.query(Task).options(joinedload(Task.assignee)).filter(Task.id == task.id).first()
    serialized = serialize_task(task)
    await manager.broadcast(
        payload.project_id,
        {"event": "task:created", "task": serialized, "actor": current_user.name},
    )
    return {"task": serialized}


@router.patch("/{task_id}")
async def update_task(
    task_id: int,
    payload: TaskUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    task = db.query(Task).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    project = get_authorized_project(task.project_id, current_user.id, db)
    if project.member_role(current_user.id) == "viewer":
        raise HTTPException(status_code=403, detail="Viewers cannot edit tasks")

    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        if field == "title" and value is not None:
            value = value.strip()
        elif field == "description" and value is not None:
            value = value.strip()
        setattr(task, field, value)

    db.commit()
    task = db.query(Task).options(joinedload(Task.assignee)).filter(Task.id == task.id).first()
    serialized = serialize_task(task)
    await manager.broadcast(
        task.project_id,
        {"event": "task:updated", "task": serialized, "actor": current_user.name},
    )
    return {"task": serialized}


@router.delete("/{task_id}")
async def delete_task(
    task_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    task = db.query(Task).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    project = get_authorized_project(task.project_id, current_user.id, db)
    if project.member_role(current_user.id) not in ("owner", "admin"):
        raise HTTPException(status_code=403, detail="Only owner or admin can delete tasks")

    project_id = task.project_id
    title = task.title
    db.delete(task)
    db.commit()

    await manager.broadcast(
        project_id,
        {"event": "task:deleted", "task_id": task_id, "title": title, "actor": current_user.name},
    )
    return {"success": True}


@router.patch("/{task_id}/move")
async def move_task(
    task_id: int,
    payload: TaskMove,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    task = db.query(Task).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    project = get_authorized_project(task.project_id, current_user.id, db)
    if project.member_role(current_user.id) == "viewer":
        raise HTTPException(status_code=403, detail="Viewers cannot move tasks")

    task = move_task_in_db(db, task, payload.status, payload.position)
    serialized = serialize_task(task)
    await manager.broadcast(
        task.project_id,
        {"event": "task:updated", "task": serialized, "actor": current_user.name},
    )
    return {"task": serialized}
