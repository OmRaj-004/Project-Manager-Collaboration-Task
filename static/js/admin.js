import { adminAPI } from "./api.js";
import { confirmDialog, escapeHtml, showToast } from "./ui.js";

const STATUS_LABELS = {
  todo: "To Do",
  in_progress: "In Progress",
  in_review: "In Review",
  done: "Done",
};

export class AdminController {
  constructor({ getUser, onLogout, onBack, onOpenProject }) {
    this.getUser = getUser;
    this.onLogout = onLogout;
    this.onBack = onBack;
    this.onOpenProject = onOpenProject;

    this.users = [];
    this.projects = [];
    this.filterText = "";
    this.activeTab = "all";

    this.errorEl = document.getElementById("admin-error");
    this.searchInput = document.getElementById("admin-search-input");
    this.breakdownEl = document.getElementById("admin-status-breakdown");
    this.usersSection = document.getElementById("admin-users-section");
    this.projectsSection = document.getElementById("admin-projects-section");
    this.usersTbody = document.getElementById("admin-users-tbody");
    this.projectsTbody = document.getElementById("admin-projects-tbody");

    this.tabButtons = {
      all: document.getElementById("tab-all-btn"),
      users: document.getElementById("tab-users-btn"),
      projects: document.getElementById("tab-projects-btn"),
    };

    document.getElementById("admin-back-btn").addEventListener("click", () => this.onBack());
    document.getElementById("admin-logout-btn").addEventListener("click", () => this.onLogout());
    document.getElementById("admin-refresh-btn").addEventListener("click", () => this.load());

    this.searchInput.addEventListener("input", (e) => {
      this.filterText = e.target.value.trim().toLowerCase();
      this.renderTables();
    });

    Object.entries(this.tabButtons).forEach(([tab, btn]) => {
      btn.addEventListener("click", () => this.setTab(tab));
    });
  }

  setTab(tab) {
    this.activeTab = tab;
    Object.entries(this.tabButtons).forEach(([key, btn]) => {
      btn.className = key === tab ? "btn btn-primary btn-sm" : "btn btn-secondary btn-sm";
    });
    this.usersSection.classList.toggle("hidden", tab === "projects");
    this.projectsSection.classList.toggle("hidden", tab === "users");
  }

  async load() {
    this.errorEl.classList.add("hidden");
    try {
      const data = await adminAPI.overview();
      this.users = data.users || [];
      this.projects = data.projects || [];

      document.getElementById("stat-users").textContent = String(data.stats.total_users);
      document.getElementById("stat-projects").textContent = String(data.stats.total_projects);
      document.getElementById("stat-tasks").textContent = String(data.stats.total_tasks);
      document.getElementById("stat-comments").textContent = String(data.stats.total_comments);

      const byStatus = data.stats.tasks_by_status || {};
      this.breakdownEl.innerHTML = Object.entries(STATUS_LABELS)
        .map(
          ([key, label]) => `
          <span class="badge role-viewer">${escapeHtml(label)}: <strong>${byStatus[key] ?? 0}</strong></span>`
        )
        .join("");

      this.renderTables();
    } catch (err) {
      this.errorEl.textContent = err.message;
      this.errorEl.classList.remove("hidden");
    }
  }

  renderTables() {
    const q = this.filterText;
    const currentUser = this.getUser();

    const filteredUsers = this.users.filter(
      (u) => !q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
    );
    document.getElementById("admin-users-count").textContent = String(filteredUsers.length);

    if (!filteredUsers.length) {
      this.usersTbody.innerHTML = `<tr><td colspan="8" class="muted">No users found</td></tr>`;
    } else {
      this.usersTbody.innerHTML = filteredUsers
        .map((u) => {
          const isSelf = currentUser && currentUser.id === u.id;
          return `
            <tr>
              <td>#${u.id}</td>
              <td><strong>${escapeHtml(u.name)}</strong>${isSelf ? ' <span class="muted">(You)</span>' : ""}</td>
              <td>${escapeHtml(u.email)}</td>
              <td><span class="badge ${u.is_admin ? "badge-admin" : "badge-user"}">${u.is_admin ? "Admin" : "User"}</span></td>
              <td>${u.project_count}</td>
              <td>${u.assigned_task_count}</td>
              <td>${new Date(u.created_at).toLocaleDateString()}</td>
              <td class="table-actions">
                ${
                  isSelf
                    ? `<span class="muted">&mdash;</span>`
                    : `<button class="btn btn-secondary btn-sm toggle-admin-btn" data-id="${u.id}" data-admin="${u.is_admin}" type="button">
                         ${u.is_admin ? "Revoke Admin" : "Make Admin"}
                       </button>
                       <button class="btn btn-danger btn-sm delete-user-btn" data-id="${u.id}" data-name="${escapeHtml(u.name)}" type="button">
                         Delete
                       </button>`
                }
              </td>
            </tr>`;
        })
        .join("");
    }

    const filteredProjects = this.projects.filter(
      (p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.owner_name.toLowerCase().includes(q) ||
        (p.description || "").toLowerCase().includes(q)
    );
    document.getElementById("admin-projects-count").textContent = String(filteredProjects.length);

    if (!filteredProjects.length) {
      this.projectsTbody.innerHTML = `<tr><td colspan="7" class="muted">No projects found</td></tr>`;
    } else {
      this.projectsTbody.innerHTML = filteredProjects
        .map(
          (p) => `
          <tr>
            <td>#${p.id}</td>
            <td>
              <strong>${escapeHtml(p.name)}</strong>
              ${p.description ? `<div class="muted">${escapeHtml(p.description)}</div>` : ""}
            </td>
            <td>${escapeHtml(p.owner_name)}</td>
            <td>${p.member_count}</td>
            <td>${p.task_count}</td>
            <td>${new Date(p.created_at).toLocaleDateString()}</td>
            <td class="table-actions">
              <button class="btn btn-primary btn-sm admin-open-proj-btn" data-id="${p.id}" type="button">Open</button>
              <button class="btn btn-danger btn-sm admin-del-proj-btn" data-id="${p.id}" data-name="${escapeHtml(p.name)}" type="button">Delete</button>
            </td>
          </tr>`
        )
        .join("");
    }

    this.usersTbody.querySelectorAll(".toggle-admin-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = Number(btn.dataset.id);
        const currentlyAdmin = btn.dataset.admin === "true";
        btn.disabled = true;
        try {
          await adminAPI.setUserAdmin(id, !currentlyAdmin);
          showToast(currentlyAdmin ? "Admin access revoked" : "Admin access granted", "success");
          await this.load();
        } catch (err) {
          showToast(err.message, "error");
        } finally {
          btn.disabled = false;
        }
      });
    });

    this.usersTbody.querySelectorAll(".delete-user-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const confirmed = await confirmDialog({
          title: "Delete User",
          message: `Delete user "${btn.dataset.name}"? This also removes their owned projects.`,
          confirmText: "Delete User",
        });
        if (!confirmed) return;
        try {
          await adminAPI.deleteUser(Number(btn.dataset.id));
          showToast("User deleted");
          await this.load();
        } catch (err) {
          showToast(err.message, "error");
        }
      });
    });

    this.projectsTbody.querySelectorAll(".admin-open-proj-btn").forEach((btn) => {
      btn.addEventListener("click", () => this.onOpenProject(Number(btn.dataset.id)));
    });

    this.projectsTbody.querySelectorAll(".admin-del-proj-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const confirmed = await confirmDialog({
          title: "Delete Project",
          message: `Delete project "${btn.dataset.name}" and all its tasks?`,
          confirmText: "Delete Project",
        });
        if (!confirmed) return;
        try {
          await adminAPI.deleteProject(Number(btn.dataset.id));
          showToast("Project deleted");
          await this.load();
        } catch (err) {
          showToast(err.message, "error");
        }
      });
    });
  }
}
