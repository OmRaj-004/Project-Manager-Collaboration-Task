# Graph Report - Project Manager Collaboration Task  (2026-12-25)

## Corpus Check
- 28 files · ~38,762 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 1 file(s) not represented in the graph (top: .example 1)

## Summary
- 244 nodes · 618 edges · 10 communities (7 shown, 3 thin omitted)
- Extraction: 88% EXTRACTED · 12% INFERRED · 0% AMBIGUOUS · INFERRED: 72 edges (avg confidence: 0.93)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `a7ee22bc`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- User
- main.py
- board.js
- app.js
- schemas.py
- BoardController
- test_api.py
- Getting Started
- ConnectionManager

## God Nodes (most connected - your core abstractions)
1. `User` - 33 edges
2. `Task` - 18 edges
3. `BoardController` - 17 edges
4. `get_authorized_project()` - 17 edges
5. `Project` - 14 edges
6. `ModalController` - 14 edges
7. `escapeHtml()` - 14 edges
8. `ProjectMember` - 10 edges
9. `serialize_task()` - 10 edges
10. `confirmDialog()` - 10 edges

## Surprising Connections (you probably didn't know these)
- `create_comment()` --uses--> `Task`  [INFERRED]
  app/routes/comments.py → app/models.py
- `list_comments()` --uses--> `Task`  [INFERRED]
  app/routes/comments.py → app/models.py
- `get_current_admin()` --uses--> `User`  [INFERRED]
  app/auth.py → app/models.py
- `get_current_user()` --uses--> `User`  [INFERRED]
  app/auth.py → app/models.py
- `login()` --uses--> `User`  [INFERRED]
  app/routes/auth.py → app/models.py

## Import Cycles
- None detected.

## Communities (10 total, 3 thin omitted)

### Community 0 - "User"
Cohesion: 0.14
Nodes (22): Project, ProjectMember, Task, User, delete_project(), delete_user(), get_admin_overview(), toggle_user_admin() (+14 more)

### Community 1 - "main.py"
Cohesion: 0.08
Nodes (15): create_access_token(), decode_token(), get_current_admin(), get_current_user(), hash_password(), verify_password(), Settings, get_db() (+7 more)

### Community 2 - "board.js"
Cohesion: 0.11
Nodes (19): AdminController, STATUS_LABELS, adminAPI, commentAPI, projectAPI, taskAPI, STATUS_LABELS, STATUSES (+11 more)

### Community 3 - "app.js"
Cohesion: 0.07
Nodes (34): authAPI, admin, adminView, authEmail, authError, authForm, authName, authPassword (+26 more)

### Community 4 - "schemas.py"
Cohesion: 0.15
Nodes (18): Comment, create_comment(), list_comments(), serialize_comment(), AddMemberRequest, AdminUserRoleUpdate, CommentAuthor, CommentCreate (+10 more)

### Community 6 - "test_api.py"
Cohesion: 0.20
Nodes (3): register_and_login(), reset_db(), test_full_collaboration_flow()

### Community 7 - "Getting Started"
Cohesion: 0.20
Nodes (9): 1. Prerequisites, 2. Create the PostgreSQL Database, 3. Configure Environment Variables, 4. Install Dependencies & Run, Getting Started, Project Manager Collaboration, Project Structure, Running Tests (+1 more)

## Knowledge Gaps
- **3 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `User` connect `User` to `main.py`, `schemas.py`?**
  _High betweenness centrality (0.059) - this node is a cross-community bridge._
- **Are the 21 inferred relationships involving `User` (e.g. with `get_current_admin()` and `get_current_user()`) actually correct?**
  _`User` has 21 INFERRED edges - model-reasoned connections that need verification._
- **Should `User` be split into smaller, more focused modules?**
  _Cohesion score 0.13860544217687074 - nodes in this community are weakly interconnected._
- **Why does `ConnectionManager` connect `ConnectionManager` to `User`?**
  _High betweenness centrality (0.035) - this node is a cross-community bridge._
- **Are the 10 inferred relationships involving `Task` (e.g. with `get_admin_overview()` and `create_comment()`) actually correct?**
  _`Task` has 10 INFERRED edges - model-reasoned connections that need verification._
- **Should `main.py` be split into smaller, more focused modules?**
  _Cohesion score 0.08205128205128205 - nodes in this community are weakly interconnected._
- **Why does `BoardController` connect `BoardController` to `board.js`, `app.js`?**
  _High betweenness centrality (0.027) - this node is a cross-community bridge._