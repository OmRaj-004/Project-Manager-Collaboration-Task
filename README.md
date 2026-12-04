# Project Manager Collaboration

A full-stack real-time collaborative project management application with a Kanban board, built with **Python (FastAPI)**, **PostgreSQL**, and **Vanilla HTML, CSS, and JavaScript**.

## Tech Stack

- **Backend:** Python 3, FastAPI, Uvicorn, SQLAlchemy 2.0, `psycopg` (PostgreSQL driver), PyJWT, `bcrypt`, Native WebSockets
- **Database:** PostgreSQL
- **Frontend:** Vanilla HTML5, CSS3, ES6+ JavaScript (Fetch API, Native WebSocket, HTML5 Drag and Drop)

## Project Structure

```
├── app/
│   ├── main.py                # FastAPI app, static file serving, table creation
│   ├── config.py              # Environment settings (.env)
│   ├── database.py            # SQLAlchemy engine and session management
│   ├── models.py              # PostgreSQL ORM models (User, Project, ProjectMember, Task, Comment)
│   ├── schemas.py             # Pydantic validation schemas
│   ├── auth.py                # bcrypt password hashing & JWT auth
│   ├── websocket_manager.py   # Per-project WebSocket rooms & online presence
│   └── routes/
│       ├── auth.py            # /api/auth/register, /login, /me
│       ├── projects.py        # /api/projects CRUD, members, tasks
│       ├── tasks.py           # /api/tasks CRUD & column moves
│       ├── comments.py        # /api/comments/{task_id}
│       └── ws.py              # /ws/projects/{project_id}
├── static/
│   ├── index.html             # SPA shell (Auth, Dashboard, Kanban Board, Modals)
│   ├── css/styles.css         # Responsive Kanban & UI styling
│   └── js/
│       ├── api.js             # Fetch API client with JWT
│       ├── socket.js          # Native WebSocket client with auto-reconnect
│       ├── modal.js           # Task modal, live comments, add-member modal
│       ├── board.js           # Kanban board & HTML5 drag-and-drop
│       └── app.js             # Hash router & auth/dashboard views
├── tests/
│   └── test_api.py            # Pytest suite for REST endpoints & permissions
├── schema.sql                 # PostgreSQL DDL schema
├── requirements.txt           # Python dependencies
├── .env / .env.example        # Environment variables
└── run.py                     # Server entry point
```

## Getting Started

### 1. Prerequisites

- Python 3.11+
- PostgreSQL 15+ (running on `localhost:5432`)

### 2. Create the PostgreSQL Database

Create a database named `collab_project_manager`:

```sql
CREATE DATABASE collab_project_manager;
```

Tables are automatically created on startup via SQLAlchemy (`Base.metadata.create_all`), or you can run `schema.sql` directly with `psql`.

### 3. Configure Environment Variables

Update `.env` with your PostgreSQL credentials:

```env
PORT=5000
DATABASE_URL=postgresql+psycopg://postgres:YOUR_PASSWORD@localhost:5432/collab_project_manager
JWT_SECRET=change_this_secret_in_production
JWT_EXPIRES_DAYS=7
CLIENT_URL=http://localhost:5000
```

### 4. Install Dependencies & Run

```powershell
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt
.\.venv\Scripts\python.exe run.py
```

Open `http://localhost:5000` in two browser windows (logged in as different users) to collaborate in real time.

## Running Tests

```powershell
.\.venv\Scripts\pytest.exe -v
```
