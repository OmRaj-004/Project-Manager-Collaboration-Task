import os
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

# Point app config to in-memory SQLite for automated test isolation
os.environ["DATABASE_URL"] = "sqlite:///:memory:"

from app.database import Base, get_db  # noqa: E402
from app.main import app  # noqa: E402

test_engine = create_engine(
    "sqlite:///:memory:",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db


@pytest.fixture(autouse=True)
def reset_db():
    Base.metadata.drop_all(bind=test_engine)
    Base.metadata.create_all(bind=test_engine)
    yield


client = TestClient(app)


def register_and_login(name: str, email: str, password: str = "secret123"):
    res = client.post("/api/auth/register", json={"name": name, "email": email, "password": password})
    assert res.status_code == 201, res.text
    return res.json()


def test_full_collaboration_flow():
    # 1. Register two users
    alice = register_and_login("Alice", "alice@example.com")
    bob = register_and_login("Bob", "bob@example.com")
    charlie = register_and_login("Charlie", "charlie@example.com")

    alice_hdr = {"Authorization": f"Bearer {alice['token']}"}
    bob_hdr = {"Authorization": f"Bearer {bob['token']}"}
    charlie_hdr = {"Authorization": f"Bearer {charlie['token']}"}

    # 2. Verify /api/auth/me
    me = client.get("/api/auth/me", headers=alice_hdr)
    assert me.status_code == 200
    assert me.json()["user"]["email"] == "alice@example.com"

    # 3. Create project as Alice
    proj_res = client.post(
        "/api/projects",
        json={"name": "Final Year App", "description": "Python + PostgreSQL"},
        headers=alice_hdr,
    )
    assert proj_res.status_code == 201
    project = proj_res.json()["project"]
    pid = project["id"]

    # 4. Unauthorized user cannot access project
    denied = client.get(f"/api/projects/{pid}", headers=charlie_hdr)
    assert denied.status_code == 403

    # 5. Add Bob as member by email
    add_res = client.post(
        f"/api/projects/{pid}/members",
        json={"email": "bob@example.com", "role": "member"},
        headers=alice_hdr,
    )
    assert add_res.status_code == 200
    assert len(add_res.json()["project"]["members"]) == 2

    # 6. Create tasks
    t1 = client.post(
        "/api/tasks",
        json={"project_id": pid, "title": "Setup PostgreSQL", "priority": "high"},
        headers=alice_hdr,
    ).json()["task"]
    t2 = client.post(
        "/api/tasks",
        json={"project_id": pid, "title": "Build Vanilla JS UI", "assignee_id": bob["user"]["id"]},
        headers=bob_hdr,
    ).json()["task"]
    assert t1["position"] == 0
    assert t2["position"] == 1
    assert t2["assignee_name"] == "Bob"

    # 7. Move task across columns
    move_res = client.patch(
        f"/api/tasks/{t1['id']}/move",
        json={"status": "in_progress", "position": 0},
        headers=bob_hdr,
    )
    assert move_res.status_code == 200
    assert move_res.json()["task"]["status"] == "in_progress"

    # 8. Add and list comments
    c_res = client.post(
        f"/api/comments/{t1['id']}",
        json={"message": "Schema is ready!"},
        headers=bob_hdr,
    )
    assert c_res.status_code == 201
    assert c_res.json()["comment"]["author"]["name"] == "Bob"

    comments = client.get(f"/api/comments/{t1['id']}", headers=alice_hdr).json()["comments"]
    assert len(comments) == 1

    # 9. Only owner/admin can delete tasks
    bob_del = client.delete(f"/api/tasks/{t2['id']}", headers=bob_hdr)
    assert bob_del.status_code == 403
    alice_del = client.delete(f"/api/tasks/{t2['id']}", headers=alice_hdr)
    assert alice_del.status_code == 200

    # 10. Admin Dashboard overview & permissions (first user Alice is admin)
    assert alice["user"]["is_admin"] is True
    assert bob["user"]["is_admin"] is False

    bob_admin = client.get("/api/admin/overview", headers=bob_hdr)
    assert bob_admin.status_code == 403

    overview = client.get("/api/admin/overview", headers=alice_hdr)
    assert overview.status_code == 200
    data = overview.json()
    assert data["stats"]["total_users"] == 3
    assert data["stats"]["total_projects"] == 1
    assert data["stats"]["total_tasks"] == 1
    assert data["stats"]["total_comments"] == 1

    # Promote Bob to admin, then delete Charlie
    promo = client.patch(
        f"/api/admin/users/{bob['user']['id']}/admin",
        json={"is_admin": True},
        headers=alice_hdr,
    )
    assert promo.status_code == 200
    assert promo.json()["user"]["is_admin"] is True

    del_charlie = client.delete(f"/api/admin/users/{charlie['user']['id']}", headers=alice_hdr)
    assert del_charlie.status_code == 200


def test_static_assets_served():
    for path in ["/", "/static/css/styles.css", "/static/js/app.js", "/static/js/ui.js", "/static/js/board.js"]:
        res = client.get(path)
        assert res.status_code == 200, f"Failed to serve {path}"
