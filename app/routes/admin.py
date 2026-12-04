from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload
from app.auth import get_current_admin
from app.database import get_db
from app.models import Comment, Project, ProjectMember, Task, User
from app.schemas import AdminUserRoleUpdate

router = APIRouter(prefix="/api/admin", tags=["admin"])


@router.get("/overview")
def get_admin_overview(
    _admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    users = db.query(User).order_by(User.created_at.desc()).all()
    projects = (
        db.query(Project)
        .options(joinedload(Project.members).joinedload(ProjectMember.user))
        .order_by(Project.created_at.desc())
        .all()
    )

    # Aggregate task and membership counts cleanly
    member_counts = dict(
        db.query(ProjectMember.user_id, func.count(ProjectMember.project_id))
        .group_by(ProjectMember.user_id)
        .all()
    )
    project_task_counts = dict(
        db.query(Task.project_id, func.count(Task.id))
        .group_by(Task.project_id)
        .all()
    )
    assigned_task_counts = dict(
        db.query(Task.assignee_id, func.count(Task.id))
        .filter(Task.assignee_id.isnot(None))
        .group_by(Task.assignee_id)
        .all()
    )
    status_counts_rows = (
        db.query(Task.status, func.count(Task.id)).group_by(Task.status).all()
    )
    tasks_by_status = {"todo": 0, "in_progress": 0, "in_review": 0, "done": 0}
    for st, cnt in status_counts_rows:
        tasks_by_status[st] = cnt

    total_tasks = sum(tasks_by_status.values())
    total_comments = db.query(func.count(Comment.id)).scalar() or 0

    user_map = {u.id: u for u in users}

    users_data = [
        {
            "id": u.id,
            "name": u.name,
            "email": u.email,
            "is_admin": u.is_admin,
            "project_count": member_counts.get(u.id, 0),
            "assigned_task_count": assigned_task_counts.get(u.id, 0),
            "created_at": u.created_at.isoformat(),
        }
        for u in users
    ]

    projects_data = [
        {
            "id": p.id,
            "name": p.name,
            "description": p.description,
            "owner_id": p.owner_id,
            "owner_name": user_map[p.owner_id].name if p.owner_id in user_map else "Unknown",
            "member_count": len(p.members),
            "task_count": project_task_counts.get(p.id, 0),
            "members": [
                {
                    "user_id": m.user_id,
                    "name": m.user.name,
                    "email": m.user.email,
                    "role": m.role,
                }
                for m in p.members
            ],
            "created_at": p.created_at.isoformat(),
        }
        for p in projects
    ]

    return {
        "stats": {
            "total_users": len(users),
            "total_projects": len(projects),
            "total_tasks": total_tasks,
            "total_comments": total_comments,
            "tasks_by_status": tasks_by_status,
        },
        "users": users_data,
        "projects": projects_data,
    }


@router.patch("/users/{user_id}/admin")
def toggle_user_admin(
    user_id: int,
    payload: AdminUserRoleUpdate,
    admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    if user_id == admin.id and not payload.is_admin:
        raise HTTPException(status_code=400, detail="Cannot revoke your own admin access")

    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found")

    target.is_admin = payload.is_admin
    db.commit()
    return {"user": {"id": target.id, "is_admin": target.is_admin}}


@router.delete("/users/{user_id}")
def delete_user(
    user_id: int,
    admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    if user_id == admin.id:
        raise HTTPException(status_code=400, detail="Cannot delete your own account")

    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found")

    db.delete(target)
    db.commit()
    return {"success": True}


@router.delete("/projects/{project_id}")
def delete_project(
    project_id: int,
    _admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    db.delete(project)
    db.commit()
    return {"success": True}
