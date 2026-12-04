import { commentAPI, projectAPI, taskAPI } from "./api.js";

export function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export class ModalController {
  constructor({ getProjectId, getMembers, getCurrentRole, onTyping }) {
    this.getProjectId = getProjectId;
    this.getMembers = getMembers;
    this.getCurrentRole = getCurrentRole;
    this.onTyping = onTyping;
    this.editingTask = null;

    this.taskBackdrop = document.getElementById("task-modal-backdrop");
    this.taskForm = document.getElementById("task-form");
    this.taskTitle = document.getElementById("task-modal-title");
    this.titleInput = document.getElementById("task-title-input");
    this.descInput = document.getElementById("task-desc-input");
    this.statusSelect = document.getElementById("task-status-select");
    this.prioritySelect = document.getElementById("task-priority-select");
    this.assigneeSelect = document.getElementById("task-assignee-select");
    this.dueInput = document.getElementById("task-due-input");
    this.saveBtn = document.getElementById("task-save-btn");
    this.deleteBtn = document.getElementById("task-delete-btn");

    this.commentsSection = document.getElementById("task-comments-section");
    this.commentsList = document.getElementById("comments-list");
    this.commentForm = document.getElementById("comment-form");
    this.commentInput = document.getElementById("comment-input");

    this.memberBackdrop = document.getElementById("member-modal-backdrop");
    this.memberForm = document.getElementById("member-form");
    this.memberEmail = document.getElementById("member-email-input");
    this.memberRole = document.getElementById("member-role-select");
    this.memberError = document.getElementById("member-error");

    this.bindEvents();
  }

  bindEvents() {
    document.getElementById("task-modal-close").addEventListener("click", () => this.closeTaskModal());
    this.taskBackdrop.addEventListener("click", (e) => {
      if (e.target === this.taskBackdrop) this.closeTaskModal();
    });

    this.taskForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const title = this.titleInput.value.trim();
      if (!title) return;

      const payload = {
        title,
        description: this.descInput.value.trim(),
        status: this.statusSelect.value,
        priority: this.prioritySelect.value,
        assignee_id: this.assigneeSelect.value ? Number(this.assigneeSelect.value) : null,
        due_date: this.dueInput.value || null,
      };

      try {
        if (this.editingTask) {
          await taskAPI.update(this.editingTask.id, payload);
        } else {
          await taskAPI.create({ project_id: this.getProjectId(), ...payload });
        }
        this.closeTaskModal();
      } catch (err) {
        alert(err.message);
      }
    });

    this.deleteBtn.addEventListener("click", async () => {
      if (!this.editingTask) return;
      if (!confirm("Delete this task?")) return;
      try {
        await taskAPI.delete(this.editingTask.id);
        this.closeTaskModal();
      } catch (err) {
        alert(err.message);
      }
    });

    this.commentInput.addEventListener("input", () => {
      this.onTyping?.();
    });

    this.commentForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!this.editingTask) return;
      const message = this.commentInput.value.trim();
      if (!message) return;
      try {
        await commentAPI.create(this.editingTask.id, { message });
        this.commentInput.value = "";
      } catch (err) {
        alert(err.message);
      }
    });

    document.getElementById("member-modal-close").addEventListener("click", () => this.closeMemberModal());
    this.memberBackdrop.addEventListener("click", (e) => {
      if (e.target === this.memberBackdrop) this.closeMemberModal();
    });

    this.memberForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      this.memberError.classList.add("hidden");
      try {
        await projectAPI.addMember(this.getProjectId(), {
          email: this.memberEmail.value.trim(),
          role: this.memberRole.value,
        });
        this.memberEmail.value = "";
        this.closeMemberModal();
      } catch (err) {
        this.memberError.textContent = err.message;
        this.memberError.classList.remove("hidden");
      }
    });
  }

  populateAssignees(selectedId) {
    const members = this.getMembers();
    this.assigneeSelect.innerHTML = `<option value="">Unassigned</option>`;
    for (const m of members) {
      const opt = document.createElement("option");
      opt.value = String(m.user_id);
      opt.textContent = `${m.name} (${m.role})`;
      if (selectedId && Number(selectedId) === m.user_id) {
        opt.selected = true;
      }
      this.assigneeSelect.appendChild(opt);
    }
  }

  async openTaskModal(task = null) {
    this.editingTask = task;
    this.populateAssignees(task?.assignee_id);

    if (task) {
      this.taskTitle.textContent = "Edit Task";
      this.saveBtn.textContent = "Save Changes";
      this.titleInput.value = task.title;
      this.descInput.value = task.description || "";
      this.statusSelect.value = task.status;
      this.prioritySelect.value = task.priority;
      this.dueInput.value = task.due_date || "";

      const role = this.getCurrentRole();
      if (role === "owner" || role === "admin") {
        this.deleteBtn.classList.remove("hidden");
      } else {
        this.deleteBtn.classList.add("hidden");
      }

      this.commentsSection.classList.remove("hidden");
      this.commentsList.innerHTML = `<p class="muted">Loading comments...</p>`;
      this.taskBackdrop.classList.remove("hidden");
      await this.loadComments(task.id);
    } else {
      this.taskTitle.textContent = "New Task";
      this.saveBtn.textContent = "Create Task";
      this.titleInput.value = "";
      this.descInput.value = "";
      this.statusSelect.value = "todo";
      this.prioritySelect.value = "medium";
      this.dueInput.value = "";
      this.deleteBtn.classList.add("hidden");
      this.commentsSection.classList.add("hidden");
      this.taskBackdrop.classList.remove("hidden");
    }
  }

  closeTaskModal() {
    this.editingTask = null;
    this.taskBackdrop.classList.add("hidden");
  }

  async loadComments(taskId) {
    try {
      const data = await commentAPI.list(taskId);
      this.renderComments(data.comments);
    } catch {
      this.commentsList.innerHTML = `<p class="muted">Failed to load comments</p>`;
    }
  }

  renderComments(comments) {
    if (!comments.length) {
      this.commentsList.innerHTML = `<p class="muted">No comments yet</p>`;
      return;
    }
    this.commentsList.innerHTML = comments
      .map(
        (c) => `
      <div class="comment-item">
        <div class="comment-meta">
          <strong>${escapeHtml(c.author?.name || "User")}</strong>
          <span>${new Date(c.created_at).toLocaleTimeString()}</span>
        </div>
        <div>${escapeHtml(c.message)}</div>
      </div>`
      )
      .join("");
    this.commentsList.scrollTop = this.commentsList.scrollHeight;
  }

  appendLiveComment(comment) {
    if (!this.editingTask || this.editingTask.id !== comment.task_id) return;
    const emptyMsg = this.commentsList.querySelector(".muted");
    if (emptyMsg) emptyMsg.remove();

    const item = document.createElement("div");
    item.className = "comment-item";
    item.innerHTML = `
      <div class="comment-meta">
        <strong>${escapeHtml(comment.author?.name || "User")}</strong>
        <span>${new Date(comment.created_at).toLocaleTimeString()}</span>
      </div>
      <div>${escapeHtml(comment.message)}</div>`;
    this.commentsList.appendChild(item);
    this.commentsList.scrollTop = this.commentsList.scrollHeight;
  }

  openMemberModal() {
    this.memberError.classList.add("hidden");
    this.memberBackdrop.classList.remove("hidden");
  }

  closeMemberModal() {
    this.memberBackdrop.classList.add("hidden");
  }
}
