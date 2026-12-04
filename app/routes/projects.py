from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload
from app.auth import get_current_user
from app.database import get_db
from app.models import Project, ProjectMember, Task, User
from app.schemas import AddMemberRequest, MemberOut, ProjectCreate, ProjectOut, TaskOut
from app.websocket_manager import manager

router = APIRouter(prefix="/api/projects", tags=["projects"])


def serialize_project(project: Project) -> dict:
    members = [
        MemberOut(
            user_id=m.user_id,
            name=m.user.name,
            email=m.user.email,
            avatar=m.user.avatar,
            role=m.role,
            joined_at=m.joined_at,
        )
        for m in project.members
    ]
    return ProjectOut(
        id=project.id,
        name=project.name,
        description=project.description,
        owner_id=project.owner_id,
        members=members,
        created_at=project.created_at,
        updated_at=project.updated_at,
    ).model_dump(mode="json")


def serialize_task(task: Task) -> dict:
    return TaskOut(
        id=task.id,
        project_id=task.project_id,
        title=task.title,
        description=task.description,
        status=task.status,
        priority=task.priority,
        assignee_id=task.assignee_id,
        assignee_name=task.assignee.name if task.assignee else None,
        due_date=task.due_date,
        position=task.position,
        created_by=task.created_by,
        created_at=task.created_at,
        updated_at=task.updated_at,
    ).model_dump(mode="json")


def get_authorized_project(
    project_id: int, user_id: int, db: Session, allow_admin: bool = False
) -> Project:
    project = (
        db.query(Project)
        .options(joinedload(Project.members).joinedload(ProjectMember.user))
        .filter(Project.id == project_id)
        .first()
    )
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    if not project.is_member(user_id):
        if allow_admin:
            user = db.query(User).filter(User.id == user_id).first()
            if user and user.is_admin:
                return project
        raise HTTPException(status_code=403, detail="Access denied")
    return project


@router.get("")
def list_projects(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    projects = (
        db.query(Project)
        .options(joinedload(Project.members).joinedload(ProjectMember.user))
        .outerjoin(ProjectMember, Project.id == ProjectMember.project_id)
        .filter(or_(Project.owner_id == current_user.id, ProjectMember.user_id == current_user.id))
        .distinct()
        .order_by(Project.updated_at.desc())
        .all()
    )
    return {"projects": [serialize_project(p) for p in projects]}


@router.post("", status_code=status.HTTP_201_CREATED)
def create_project(
    payload: ProjectCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = Project(
        name=payload.name.strip(),
        description=payload.description.strip(),
        owner_id=current_user.id,
    )
    db.add(project)
    db.flush()

    owner_member = ProjectMember(project_id=project.id, user_id=current_user.id, role="owner")
    db.add(owner_member)
    db.commit()

    project = get_authorized_project(project.id, current_user.id, db)
    return {"project": serialize_project(project)}


@router.get("/{project_id}")
def get_project(
    project_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = get_authorized_project(project_id, current_user.id, db, allow_admin=True)
    return {"project": serialize_project(project)}


@router.post("/{project_id}/members")
async def add_member(
    project_id: int,
    payload: AddMemberRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = get_authorized_project(project_id, current_user.id, db)
    if project.member_role(current_user.id) not in ("owner", "admin"):
        raise HTTPException(status_code=403, detail="Only owner or admin can add members")

    target_user = None
    if payload.email:
        target_user = db.query(User).filter(User.email == payload.email.strip().lower()).first()
    elif payload.user_id:
        target_user = db.query(User).filter(User.id == payload.user_id).first()
    else:
        raise HTTPException(status_code=400, detail="Email or user_id is required")

    if not target_user:
        raise HTTPException(status_code=404, detail="User not found")
    if project.is_member(target_user.id):
        raise HTTPException(status_code=400, detail="User is already a member")

    member = ProjectMember(project_id=project.id, user_id=target_user.id, role=payload.role)
    db.add(member)
    db.commit()

    project = get_authorized_project(project.id, current_user.id, db)
    serialized = serialize_project(project)
    await manager.broadcast(project.id, {"event": "project:updated", "project": serialized})
    return {"project": serialized}


@router.get("/{project_id}/tasks")
def get_project_tasks(
    project_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    get_authorized_project(project_id, current_user.id, db, allow_admin=True)
    tasks = (
        db.query(Task)
        .options(joinedload(Task.assignee))
        .filter(Task.project_id == project_id)
        .order_by(Task.status.asc(), Task.position.asc(), Task.created_at.asc())
        .all()
    )
    return {"tasks": [serialize_task(t) for t in tasks]}
