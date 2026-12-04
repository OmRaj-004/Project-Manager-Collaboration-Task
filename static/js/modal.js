import { commentAPI, projectAPI, taskAPI } from "./api.js";
import { confirmDialog, escapeHtml, getInitials, showToast } from "./ui.js";

export class ModalController {
  constructor({ getProjectId, getMembers, getCurrentRole, onTyping }) {
    this.getProjectId = getProjectId;
    this.getMembers = getMembers;
    this.getCurrentRole = getCurrentRole;
    this.onTyping = onTyping;
    this.editingTask = null;
    this.previousFocus = null;

    this.taskBackdrop = document.getElementById("task-modal-backdrop");
    this.taskForm = document.getElementById("task-form");
    this.taskTitle = document.getElementById("task-modal-title");
    this.taskError = document.getElementById("task-modal-error");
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
    this.commentSubmitBtn = document.getElementById("comment-submit-btn");

    this.memberBackdrop = document.getElementById("member-modal-backdrop");
    this.membersListEl = document.getElementById("project-members-list");
    this.inviteSection = document.getElementById("invite-member-section");
    this.memberForm = document.getElementById("member-form");
    this.memberEmail = document.getElementById("member-email-input");
    this.memberRole = document.getElementById("member-role-select");
    this.memberSubmitBtn = document.getElementById("member-submit-btn");
    this.memberError = document.getElementById("member-error");

    this.bindEvents();
  }

  bindEvents() {
    document.getElementById("task-modal-close").addEventListener("click", () => this.closeTaskModal());
    this.taskBackdrop.addEventListener("click", (e) => {
      if (e.target === this.taskBackdrop) this.closeTaskModal();
    });

    document.getElementById("member-modal-close").addEventListener("click", () => this.closeMemberModal());
    this.memberBackdrop.addEventListener("click", (e) => {
      if (e.target === this.memberBackdrop) this.closeMemberModal();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (!this.taskBackdrop.classList.contains("hidden")) {
        this.closeTaskModal();
      } else if (!this.memberBackdrop.classList.contains("hidden")) {
        this.closeMemberModal();
      }
    });

    this.taskForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      this.taskError.classList.add("hidden");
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

      this.saveBtn.disabled = true;
      try {
        if (this.editingTask) {
          await taskAPI.update(this.editingTask.id, payload);
          showToast("Task updated", "success");
        } else {
          await taskAPI.create({ project_id: this.getProjectId(), ...payload });
          showToast("Task created", "success");
        }
        this.closeTaskModal();
      } catch (err) {
        this.taskError.textContent = err.message;
        this.taskError.classList.remove("hidden");
      } finally {
        this.saveBtn.disabled = false;
      }
    });

    this.deleteBtn.addEventListener("click", async () => {
      if (!this.editingTask) return;
      const confirmed = await confirmDialog({
        title: "Delete Task",
        message: `Delete "${this.editingTask.title}"? This action cannot be undone.`,
        confirmText: "Delete Task",
      });
      if (!confirmed) return;

      this.deleteBtn.disabled = true;
      try {
        await taskAPI.delete(this.editingTask.id);
        showToast("Task deleted");
        this.closeTaskModal();
      } catch (err) {
        this.taskError.textContent = err.message;
        this.taskError.classList.remove("hidden");
      } finally {
        this.deleteBtn.disabled = false;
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

      this.commentSubmitBtn.disabled = true;
      try {
        await commentAPI.create(this.editingTask.id, { message });
        this.commentInput.value = "";
      } catch (err) {
        showToast(err.message, "error");
      } finally {
        this.commentSubmitBtn.disabled = false;
      }
    });

    this.memberForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      this.memberError.classList.add("hidden");
      this.memberSubmitBtn.disabled = true;
      try {
        await projectAPI.addMember(this.getProjectId(), {
          email: this.memberEmail.value.trim(),
          role: this.memberRole.value,
        });
        this.memberEmail.value = "";
        showToast("Member added to project", "success");
        this.closeMemberModal();
      } catch (err) {
        this.memberError.textContent = err.message;
        this.memberError.classList.remove("hidden");
      } finally {
        this.memberSubmitBtn.disabled = false;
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

  setTaskFormReadOnly(readOnly) {
    this.titleInput.disabled = readOnly;
    this.descInput.disabled = readOnly;
    this.statusSelect.disabled = readOnly;
    this.prioritySelect.disabled = readOnly;
    this.assigneeSelect.disabled = readOnly;
    this.dueInput.disabled = readOnly;
    this.saveBtn.classList.toggle("hidden", readOnly);
    this.commentForm.classList.toggle("hidden", readOnly);
  }

  async openTaskModal(task = null) {
    this.previousFocus = document.activeElement;
    this.editingTask = task;
    this.taskError.classList.add("hidden");
    this.populateAssignees(task?.assignee_id);

    const role = this.getCurrentRole();
    const isViewer = role === "viewer";

    if (task) {
      this.taskTitle.textContent = isViewer ? "Task Details" : "Edit Task";
      this.saveBtn.textContent = "Save Changes";
      this.titleInput.value = task.title;
      this.descInput.value = task.description || "";
      this.statusSelect.value = task.status;
      this.prioritySelect.value = task.priority;
      this.dueInput.value = task.due_date || "";

      this.setTaskFormReadOnly(isViewer);
      this.deleteBtn.classList.toggle("hidden", !(role === "owner" || role === "admin"));

      this.commentsSection.classList.remove("hidden");
      this.commentsList.innerHTML = `<p class="muted">Loading comments...</p>`;
      this.taskBackdrop.classList.remove("hidden");
      this.titleInput.focus();
      await this.loadComments(task.id);
    } else {
      this.taskTitle.textContent = "New Task";
      this.saveBtn.textContent = "Create Task";
      this.titleInput.value = "";
      this.descInput.value = "";
      this.statusSelect.value = "todo";
      this.prioritySelect.value = "medium";
      this.dueInput.value = "";
      this.setTaskFormReadOnly(false);
      this.deleteBtn.classList.add("hidden");
      this.commentsSection.classList.add("hidden");
      this.taskBackdrop.classList.remove("hidden");
      this.titleInput.focus();
    }
  }

  closeTaskModal() {
    this.editingTask = null;
    this.taskBackdrop.classList.add("hidden");
    if (this.previousFocus && typeof this.previousFocus.focus === "function") {
      this.previousFocus.focus();
    }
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
      <div class="comment-item" data-comment-id="${c.id}">
        <div class="comment-meta">
          <strong>${escapeHtml(c.author?.name || "User")}</strong>
          <span>${new Date(c.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
        </div>
        <div>${escapeHtml(c.message)}</div>
      </div>`
      )
      .join("");
    this.commentsList.scrollTop = this.commentsList.scrollHeight;
  }

  appendLiveComment(comment) {
    if (!this.editingTask || this.editingTask.id !== comment.task_id) return;
    if (this.commentsList.querySelector(`[data-comment-id="${comment.id}"]`)) return;

    const emptyMsg = this.commentsList.querySelector(".muted");
    if (emptyMsg) emptyMsg.remove();

    const item = document.createElement("div");
    item.className = "comment-item";
    item.dataset.commentId = String(comment.id);
    item.innerHTML = `
      <div class="comment-meta">
        <strong>${escapeHtml(comment.author?.name || "User")}</strong>
        <span>${new Date(comment.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
      </div>
      <div>${escapeHtml(comment.message)}</div>`;
    this.commentsList.appendChild(item);
    this.commentsList.scrollTop = this.commentsList.scrollHeight;
  }

  openMemberModal() {
    this.previousFocus = document.activeElement;
    this.memberError.classList.add("hidden");
    const members = this.getMembers();
    const role = this.getCurrentRole();
    const canInvite = role === "owner" || role === "admin";

    this.membersListEl.innerHTML = members
      .map(
        (m) => `
      <div class="member-row">
        <div class="member-info">
          <span class="avatar">${escapeHtml(getInitials(m.name))}</span>
          <div>
            <div><strong>${escapeHtml(m.name)}</strong></div>
            <div class="member-email">${escapeHtml(m.email)}</div>
          </div>
        </div>
        <span class="badge role-${escapeHtml(m.role)}">${escapeHtml(m.role)}</span>
      </div>`
      )
      .join("");

    this.inviteSection.classList.toggle("hidden", !canInvite);
    this.memberBackdrop.classList.remove("hidden");
    if (canInvite) {
      this.memberEmail.focus();
    }
  }

  closeMemberModal() {
    this.memberBackdrop.classList.add("hidden");
    if (this.previousFocus && typeof this.previousFocus.focus === "function") {
      this.previousFocus.focus();
    }
  }
}
