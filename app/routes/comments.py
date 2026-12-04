from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload
from app.auth import get_current_user
from app.database import get_db
from app.models import Comment, Task, User
from app.routes.projects import get_authorized_project
from app.schemas import CommentAuthor, CommentCreate, CommentOut
from app.websocket_manager import manager

router = APIRouter(prefix="/api/comments", tags=["comments"])


def serialize_comment(comment: Comment) -> dict:
    return CommentOut(
        id=comment.id,
        task_id=comment.task_id,
        project_id=comment.project_id,
        author_id=comment.author_id,
        author=CommentAuthor(
            id=comment.author.id,
            name=comment.author.name,
            avatar=comment.author.avatar,
        ),
        message=comment.message,
        created_at=comment.created_at,
    ).model_dump(mode="json")


@router.get("/{task_id}")
def list_comments(
    task_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    task = db.query(Task).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    get_authorized_project(task.project_id, current_user.id, db)

    comments = (
        db.query(Comment)
        .options(joinedload(Comment.author))
        .filter(Comment.task_id == task_id)
        .order_by(Comment.created_at.asc())
        .all()
    )
    return {"comments": [serialize_comment(c) for c in comments]}


@router.post("/{task_id}", status_code=status.HTTP_201_CREATED)
async def create_comment(
    task_id: int,
    payload: CommentCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    task = db.query(Task).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    project = get_authorized_project(task.project_id, current_user.id, db)
    if project.member_role(current_user.id) == "viewer":
        raise HTTPException(status_code=403, detail="Viewers cannot comment")

    comment = Comment(
        task_id=task.id,
        project_id=task.project_id,
        author_id=current_user.id,
        message=payload.message.strip(),
    )
    db.add(comment)
    db.commit()

    comment = (
        db.query(Comment)
        .options(joinedload(Comment.author))
        .filter(Comment.id == comment.id)
        .first()
    )
    serialized = serialize_comment(comment)
    await manager.broadcast(
        task.project_id,
        {"event": "comment:created", "comment": serialized, "task_title": task.title},
    )
    return {"comment": serialized}
