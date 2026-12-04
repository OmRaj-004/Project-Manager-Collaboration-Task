from datetime import date, datetime
from typing import Literal, Optional
from pydantic import BaseModel, ConfigDict, Field


# --- Auth & User ---
class RegisterRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=6)


class LoginRequest(BaseModel):
    email: str
    password: str


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: str
    avatar: str = ""
    is_admin: bool = False
    created_at: Optional[datetime] = None


class AdminUserRoleUpdate(BaseModel):
    is_admin: bool


# --- Project ---
class ProjectCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    description: str = ""


class AddMemberRequest(BaseModel):
    email: Optional[str] = None
    user_id: Optional[int] = None
    role: Literal["admin", "member", "viewer"] = "member"


class MemberOut(BaseModel):
    user_id: int
    name: str
    email: str
    avatar: str = ""
    role: str
    joined_at: datetime


class ProjectOut(BaseModel):
    id: int
    name: str
    description: str
    owner_id: int
    members: list[MemberOut] = []
    created_at: datetime
    updated_at: datetime


# --- Task ---
TaskStatus = Literal["todo", "in_progress", "in_review", "done"]
TaskPriority = Literal["low", "medium", "high"]


class TaskCreate(BaseModel):
    project_id: int
    title: str = Field(min_length=1, max_length=255)
    description: str = ""
    status: TaskStatus = "todo"
    priority: TaskPriority = "medium"
    assignee_id: Optional[int] = None
    due_date: Optional[date] = None


class TaskUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=255)
    description: Optional[str] = None
    status: Optional[TaskStatus] = None
    priority: Optional[TaskPriority] = None
    assignee_id: Optional[int] = None
    due_date: Optional[date] = None
    position: Optional[int] = None


class TaskMove(BaseModel):
    status: TaskStatus
    position: int = Field(ge=0)


class TaskOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    project_id: int
    title: str
    description: str
    status: str
    priority: str
    assignee_id: Optional[int] = None
    assignee_name: Optional[str] = None
    due_date: Optional[date] = None
    position: int
    created_by: int
    created_at: datetime
    updated_at: datetime


# --- Comment ---
class CommentCreate(BaseModel):
    message: str = Field(min_length=1)


class CommentAuthor(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    avatar: str = ""


class CommentOut(BaseModel):
    id: int
    task_id: int
    project_id: int
    author_id: int
    author: CommentAuthor
    message: str
    created_at: datetime
