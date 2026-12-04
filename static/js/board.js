import { projectAPI, taskAPI } from "./api.js";
import { escapeHtml, ModalController } from "./modal.js";
import { ProjectSocket } from "./socket.js";

const STATUSES = ["todo", "in_progress", "in_review", "done"];
const STATUS_LABELS = {
  todo: "To Do",
  in_progress: "In Progress",
  in_review: "In Review",
  done: "Done",
};

export class BoardController {
  constructor({ getUser, onLogout, onBack }) {
    this.getUser = getUser;
    this.onLogout = onLogout;
    this.onBack = onBack;

    this.project = null;
    this.tasks = [];
    this.activities = [];
    this.typingUsers = new Map();
    this.socket = null;
    this.draggedTaskId = null;

    this.boardEl = document.getElementById("kanban-board");
    this.errorEl = document.getElementById("board-error");
    this.nameEl = document.getElementById("board-project-name");
    this.memberCountEl = document.getElementById("board-member-count");
    this.onlineCountEl = document.getElementById("online-count");
    this.onlineListEl = document.getElementById("online-users-list");
    this.typingEl = document.getElementById("typing-indicator");
    this.activityEl = document.getElementById("activity-list");

    this.modal = new ModalController({
      getProjectId: () => this.project?.id,
      getMembers: () => this.project?.members || [],
      getCurrentRole: () => {
        const u = this.getUser();
        const m = this.project?.members?.find((x) => x.user_id === u?.id);
        return m?.role || null;
      },
      onTyping: () => this.socket?.emitTyping(),
    });

    document.getElementById("back-to-dash-btn").addEventListener("click", () => {
      this.cleanup();
      this.onBack();
    });
    document.getElementById("board-logout-btn").addEventListener("click", () => {
      this.cleanup();
      this.onLogout();
    });
    document.getElementById("open-new-task-btn").addEventListener("click", () => {
      this.modal.openTaskModal(null);
    });
    document.getElementById("open-member-modal-btn").addEventListener("click", () => {
      this.modal.openMemberModal();
    });
  }

  async load(projectId) {
    this.cleanup();
    this.errorEl.classList.add("hidden");
    this.activities = [];
    this.renderActivities();

    try {
      const [projRes, tasksRes] = await Promise.all([
        projectAPI.get(projectId),
        projectAPI.tasks(projectId),
      ]);
      this.project = projRes.project;
      this.tasks = tasksRes.tasks;
      this.renderHeader();
      this.renderBoard();

      this.socket = new ProjectSocket(projectId, {
        onEvent: (msg) => this.handleSocketEvent(msg),
      });
      this.socket.connect();
    } catch (err) {
      this.errorEl.textContent = err.message;
      this.errorEl.classList.remove("hidden");
    }
  }

  cleanup() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
    this.typingUsers.clear();
    this.renderTyping();
  }

  renderHeader() {
    this.nameEl.textContent = this.project.name;
    const count = this.project.members?.length || 0;
    this.memberCountEl.textContent = `${count} member${count === 1 ? "" : "s"}`;
  }

  renderBoard() {
    this.boardEl.innerHTML = "";
    for (const status of STATUSES) {
      const colTasks = this.tasks
        .filter((t) => t.status === status)
        .sort((a, b) => a.position - b.position);

      const col = document.createElement("div");
      col.className = `kanban-column col-${status}`;
      col.dataset.status = status;

      col.innerHTML = `
        <div class="column-header">
          <div class="column-accent accent-${status}"></div>
          <h3>${STATUS_LABELS[status]}</h3>
          <span class="column-count">${colTasks.length}</span>
        </div>
        <div class="column-tasks"></div>
      `;

      const listEl = col.querySelector(".column-tasks");
      colTasks.forEach((task) => {
        listEl.appendChild(this.createTaskCard(task));
      });

      col.addEventListener("dragover", (e) => {
        e.preventDefault();
        col.classList.add("drag-over");
      });
      col.addEventListener("dragleave", () => {
        col.classList.remove("drag-over");
      });
      col.addEventListener("drop", async (e) => {
        e.preventDefault();
        col.classList.remove("drag-over");
        if (!this.draggedTaskId) return;
        const targetPos = colTasks.length;
        await this.moveTask(this.draggedTaskId, status, targetPos);
        this.draggedTaskId = null;
      });

      this.boardEl.appendChild(col);
    }
  }

  createTaskCard(task) {
    const card = document.createElement("div");
    card.className = "task-card";
    card.draggable = true;
    card.dataset.taskId = String(task.id);

    card.innerHTML = `
      <div class="task-card-top">
        <h4>${escapeHtml(task.title)}</h4>
      </div>
      ${task.description ? `<p class="task-card-desc">${escapeHtml(task.description)}</p>` : ""}
      <div class="task-badges">
        <span class="badge priority-${escapeHtml(task.priority)}">${escapeHtml(task.priority)}</span>
      </div>
      <div class="task-footer">
        <span>${task.assignee_name ? escapeHtml(task.assignee_name) : "Unassigned"}</span>
        <span>${task.due_date ? escapeHtml(task.due_date) : ""}</span>
      </div>
    `;

    card.addEventListener("dragstart", () => {
      this.draggedTaskId = task.id;
      card.classList.add("dragging");
    });

    card.addEventListener("dragend", () => {
      card.classList.remove("dragging");
    });

    card.addEventListener("dragover", (e) => {
      e.preventDefault();
    });

    card.addEventListener("drop", async (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!this.draggedTaskId || this.draggedTaskId === task.id) return;
      await this.moveTask(this.draggedTaskId, task.status, task.position);
      this.draggedTaskId = null;
    });

    card.addEventListener("click", () => {
      this.modal.openTaskModal(task);
    });

    return card;
  }

  async moveTask(taskId, status, position) {
    try {
      await taskAPI.move(taskId, { status, position });
    } catch (err) {
      this.errorEl.textContent = err.message;
      this.errorEl.classList.remove("hidden");
    }
  }

  handleSocketEvent(msg) {
    switch (msg.event) {
      case "presence:update":
        this.renderOnlineUsers(msg.users || []);
        break;
      case "user:typing":
        if (msg.user) {
          this.typingUsers.set(msg.user.id, msg.user.name);
          this.renderTyping();
          setTimeout(() => {
            this.typingUsers.delete(msg.user.id);
            this.renderTyping();
          }, 2500);
        }
        break;
      case "task:created":
        if (!this.tasks.some((t) => t.id === msg.task.id)) {
          this.tasks.push(msg.task);
        }
        this.renderBoard();
        this.pushActivity(`${msg.actor || "Someone"} created "${msg.task.title}"`);
        break;
      case "task:updated": {
        const idx = this.tasks.findIndex((t) => t.id === msg.task.id);
        if (idx !== -1) {
          this.tasks[idx] = msg.task;
        } else {
          this.tasks.push(msg.task);
        }
        // Refresh full order from server when moving across columns
        projectAPI.tasks(this.project.id).then((res) => {
          this.tasks = res.tasks;
          this.renderBoard();
        });
        this.pushActivity(`${msg.actor || "Someone"} updated "${msg.task.title}"`);
        break;
      }
      case "task:deleted":
        this.tasks = this.tasks.filter((t) => t.id !== msg.task_id);
        this.renderBoard();
        this.pushActivity(`${msg.actor || "Someone"} deleted "${msg.title}"`);
        break;
      case "comment:created":
        this.modal.appendLiveComment(msg.comment);
        this.pushActivity(
          `${msg.comment.author?.name || "Someone"} commented on "${msg.task_title || "a task"}"`
        );
        break;
      case "project:updated":
        this.project = msg.project;
        this.renderHeader();
        this.pushActivity("Project members updated");
        break;
    }
  }

  renderOnlineUsers(users) {
    this.onlineCountEl.textContent = String(users.length);
    if (!users.length) {
      this.onlineListEl.innerHTML = `<p class="muted">No one else online</p>`;
      return;
    }
    this.onlineListEl.innerHTML = users
      .map(
        (u) => `
      <div class="online-user">
        <span class="status-dot"></span>
        <span>${escapeHtml(u.name)}</span>
      </div>`
      )
      .join("");
  }

  renderTyping() {
    const names = Array.from(this.typingUsers.values());
    if (!names.length) {
      this.typingEl.classList.add("hidden");
      this.typingEl.textContent = "";
      return;
    }
    this.typingEl.textContent = `${names.join(", ")} ${names.length === 1 ? "is" : "are"} typing...`;
    this.typingEl.classList.remove("hidden");
  }

  pushActivity(text) {
    this.activities.unshift({
      text,
      time: new Date().toLocaleTimeString(),
    });
    if (this.activities.length > 30) this.activities.pop();
    this.renderActivities();
  }

  renderActivities() {
    if (!this.activities.length) {
      this.activityEl.innerHTML = `<p class="muted">No activity yet</p>`;
      return;
    }
    this.activityEl.innerHTML = this.activities
      .map(
        (a) => `
      <div class="activity-item">
        <div>${escapeHtml(a.text)}</div>
        <div class="activity-time">${escapeHtml(a.time)}</div>
      </div>`
      )
      .join("");
  }
}
