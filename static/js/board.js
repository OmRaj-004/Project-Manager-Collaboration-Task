import { projectAPI, taskAPI } from "./api.js";
import { ModalController } from "./modal.js";
import { ProjectSocket } from "./socket.js";
import { escapeHtml, getInitials, isOverdue, showToast } from "./ui.js";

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
    this.searchQuery = "";
    this.priorityFilter = "";

    this.boardEl = document.getElementById("kanban-board");
    this.errorEl = document.getElementById("board-error");
    this.nameEl = document.getElementById("board-project-name");
    this.roleBadgeEl = document.getElementById("board-role-badge");
    this.memberCountEl = document.getElementById("board-member-count");
    this.taskSummaryEl = document.getElementById("board-task-summary");
    this.addTaskBtn = document.getElementById("open-new-task-btn");
    this.addMemberBtn = document.getElementById("open-member-modal-btn");
    this.wsPillEl = document.getElementById("ws-status-pill");
    this.wsTextEl = document.getElementById("ws-status-text");

    this.onlineCountEl = document.getElementById("online-count");
    this.onlineListEl = document.getElementById("online-users-list");
    this.typingEl = document.getElementById("typing-indicator");
    this.activityEl = document.getElementById("activity-list");

    this.searchInput = document.getElementById("board-search-input");
    this.prioritySelect = document.getElementById("board-priority-filter");

    this.modal = new ModalController({
      getProjectId: () => this.project?.id,
      getMembers: () => this.project?.members || [],
      getCurrentRole: () => this.getCurrentRole(),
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
    this.addTaskBtn.addEventListener("click", () => this.modal.openTaskModal(null));
    this.addMemberBtn.addEventListener("click", () => this.modal.openMemberModal());
    document.getElementById("board-members-btn").addEventListener("click", () => {
      this.modal.openMemberModal();
    });

    this.searchInput.addEventListener("input", (e) => {
      this.searchQuery = e.target.value.trim().toLowerCase();
      this.renderBoard();
    });

    this.prioritySelect.addEventListener("change", (e) => {
      this.priorityFilter = e.target.value;
      this.renderBoard();
    });
  }

  getCurrentRole() {
    const u = this.getUser();
    const m = this.project?.members?.find((x) => x.user_id === u?.id);
    if (m) return m.role;
    return u?.is_admin ? "admin" : "viewer";
  }

  async load(projectId) {
    this.cleanup();
    this.errorEl.classList.add("hidden");
    this.activities = [];
    this.searchQuery = "";
    this.priorityFilter = "";
    this.searchInput.value = "";
    this.prioritySelect.value = "";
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
        onStatusChange: (status) => this.updateSocketStatus(status),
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

  updateSocketStatus(status) {
    this.wsPillEl.className = `ws-status ${status}`;
    const labels = {
      connected: "Live",
      reconnecting: "Reconnecting...",
      disconnected: "Offline",
    };
    this.wsTextEl.textContent = labels[status] || "Connecting...";
  }

  renderHeader() {
    const role = this.getCurrentRole();
    this.nameEl.textContent = this.project.name;
    this.roleBadgeEl.textContent = role;
    this.roleBadgeEl.className = `badge role-${role}`;

    const count = this.project.members?.length || 0;
    this.memberCountEl.textContent = `${count} member${count === 1 ? "" : "s"}`;

    this.addTaskBtn.classList.toggle("hidden", role === "viewer");
    this.addMemberBtn.classList.toggle("hidden", !(role === "owner" || role === "admin"));
  }

  getFilteredTasks() {
    return this.tasks.filter((t) => {
      if (this.priorityFilter && t.priority !== this.priorityFilter) return false;
      if (this.searchQuery) {
        const hay = `${t.title} ${t.description || ""} ${t.assignee_name || ""}`.toLowerCase();
        if (!hay.includes(this.searchQuery)) return false;
      }
      return true;
    });
  }

  renderBoard() {
    const role = this.getCurrentRole();
    const canEdit = role !== "viewer";
    const visibleTasks = this.getFilteredTasks();
    this.taskSummaryEl.textContent = `${visibleTasks.length} of ${this.tasks.length} task${this.tasks.length === 1 ? "" : "s"}`;

    this.boardEl.innerHTML = "";
    for (const status of STATUSES) {
      const colTasks = visibleTasks
        .filter((t) => t.status === status)
        .sort((a, b) => a.position - b.position);

      const col = document.createElement("section");
      col.className = `kanban-column col-${status}`;
      col.dataset.status = status;
      col.setAttribute("aria-label", `${STATUS_LABELS[status]} column`);

      col.innerHTML = `
        <div class="column-header">
          <div class="column-accent accent-${status}"></div>
          <h3>${STATUS_LABELS[status]}</h3>
          <span class="column-count">${colTasks.length}</span>
        </div>
        <div class="column-tasks"></div>
      `;

      const listEl = col.querySelector(".column-tasks");
      if (!colTasks.length) {
        const empty = document.createElement("div");
        empty.className = "column-empty";
        empty.textContent = this.searchQuery || this.priorityFilter ? "No matching tasks" : "No tasks";
        listEl.appendChild(empty);
      } else {
        colTasks.forEach((task) => {
          listEl.appendChild(this.createTaskCard(task, canEdit));
        });
      }

      if (canEdit) {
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
          const dragged = this.tasks.find((t) => t.id === this.draggedTaskId);
          const allInCol = this.tasks.filter((t) => t.status === status);
          const targetPos =
            dragged && dragged.status === status
              ? Math.max(0, allInCol.length - 1)
              : allInCol.length;
          const idToMove = this.draggedTaskId;
          this.draggedTaskId = null;
          await this.moveTask(idToMove, status, targetPos);
        });
      }

      this.boardEl.appendChild(col);
    }
  }

  createTaskCard(task, canEdit) {
    const card = document.createElement("article");
    card.className = "task-card";
    card.draggable = canEdit;
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.setAttribute("aria-label", `Task: ${task.title}, priority ${task.priority}`);
    card.dataset.taskId = String(task.id);

    const overdue = isOverdue(task.due_date, task.status);

    card.innerHTML = `
      <div class="task-card-top">
        <h4>${escapeHtml(task.title)}</h4>
        ${canEdit ? `<span class="drag-grip" title="Drag to reorder" aria-hidden="true">&#8942;&#8942;</span>` : ""}
      </div>
      ${task.description ? `<p class="task-card-desc">${escapeHtml(task.description)}</p>` : ""}
      <div class="task-badges">
        <span class="badge priority-${escapeHtml(task.priority)}">${escapeHtml(task.priority)}</span>
      </div>
      <div class="task-card-meta">
        <span class="task-assignee">
          <span class="avatar avatar-sm">${escapeHtml(task.assignee_name ? getInitials(task.assignee_name) : "?")}</span>
          <span class="task-assignee-name">${task.assignee_name ? escapeHtml(task.assignee_name) : "Unassigned"}</span>
        </span>
        ${
          task.due_date
            ? `<span class="task-due ${overdue ? "overdue" : ""}">${overdue ? "Overdue " : ""}${escapeHtml(task.due_date)}</span>`
            : ""
        }
      </div>
      ${
        canEdit
          ? `<div class="task-quick-move">
               <span class="muted">Move to</span>
               <select aria-label="Move task ${escapeHtml(task.title)} to column">
                 ${STATUSES.map(
                   (s) =>
                     `<option value="${s}" ${s === task.status ? "selected" : ""}>${STATUS_LABELS[s]}</option>`
                 ).join("")}
               </select>
             </div>`
          : ""
      }
    `;

    if (canEdit) {
      card.addEventListener("dragstart", () => {
        this.draggedTaskId = task.id;
        card.classList.add("dragging");
      });

      card.addEventListener("dragend", () => {
        this.draggedTaskId = null;
        card.classList.remove("dragging");
      });

      card.addEventListener("dragover", (e) => {
        e.preventDefault();
      });

      card.addEventListener("drop", async (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!this.draggedTaskId || this.draggedTaskId === task.id) return;
        const idToMove = this.draggedTaskId;
        this.draggedTaskId = null;
        await this.moveTask(idToMove, task.status, task.position);
      });

      const moveSelect = card.querySelector("select");
      moveSelect.addEventListener("click", (e) => e.stopPropagation());
      moveSelect.addEventListener("keydown", (e) => e.stopPropagation());
      moveSelect.addEventListener("change", async (e) => {
        const newStatus = e.target.value;
        const targetPos = this.tasks.filter((t) => t.status === newStatus).length;
        await this.moveTask(task.id, newStatus, targetPos);
      });
    }

    card.addEventListener("click", () => this.modal.openTaskModal(task));
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        this.modal.openTaskModal(task);
      }
    });

    return card;
  }

  async moveTask(taskId, status, position) {
    try {
      await taskAPI.move(taskId, { status, position });
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  handleSocketEvent(msg) {
    const me = this.getUser();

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
        this.pushActivity(`${msg.actor || "Someone"} created "${msg.task.title}"`, msg.actor === me?.name);
        break;
      case "task:updated": {
        const idx = this.tasks.findIndex((t) => t.id === msg.task.id);
        if (idx !== -1) {
          this.tasks[idx] = msg.task;
        } else {
          this.tasks.push(msg.task);
        }
        projectAPI.tasks(this.project.id).then((res) => {
          this.tasks = res.tasks;
          this.renderBoard();
        });
        this.pushActivity(`${msg.actor || "Someone"} updated "${msg.task.title}"`, msg.actor === me?.name);
        break;
      }
      case "task:deleted":
        this.tasks = this.tasks.filter((t) => t.id !== msg.task_id);
        this.renderBoard();
        this.pushActivity(`${msg.actor || "Someone"} deleted "${msg.title}"`, msg.actor === me?.name);
        break;
      case "comment:created":
        this.modal.appendLiveComment(msg.comment);
        this.pushActivity(
          `${msg.comment.author?.name || "Someone"} commented on "${msg.task_title || "a task"}"`,
          msg.comment.author_id === me?.id
        );
        break;
      case "project:updated":
        this.project = msg.project;
        this.renderHeader();
        this.pushActivity("Project members updated", false);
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
        <span class="avatar avatar-sm">${escapeHtml(getInitials(u.name))}</span>
        <span>${escapeHtml(u.name)}</span>
        <span class="online-dot" aria-label="Online"></span>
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

  pushActivity(text, isLocal = false) {
    this.activities.unshift({
      text,
      isLocal,
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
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
      <div class="activity-item ${a.isLocal ? "is-local" : ""}">
        <div>${escapeHtml(a.text)}</div>
        <div class="activity-time">${escapeHtml(a.time)}${a.isLocal ? " · You" : ""}</div>
      </div>`
      )
      .join("");
  }
}
