import { authAPI, projectAPI } from "./api.js";
import { AdminController } from "./admin.js";
import { BoardController } from "./board.js";
import { escapeHtml, showToast } from "./ui.js";

const state = {
  user: null,
  authMode: "login",
  projects: [],
  projectFilter: "",
};

const authView = document.getElementById("auth-view");
const dashboardView = document.getElementById("dashboard-view");
const adminView = document.getElementById("admin-view");
const projectView = document.getElementById("project-view");

const authTitle = document.getElementById("auth-title");
const authSubtitle = document.getElementById("auth-subtitle");
const authForm = document.getElementById("auth-form");
const authError = document.getElementById("auth-error");
const nameGroup = document.getElementById("name-group");
const authName = document.getElementById("auth-name");
const authEmail = document.getElementById("auth-email");
const authPassword = document.getElementById("auth-password");
const togglePasswordBtn = document.getElementById("toggle-password-btn");
const passwordHint = document.getElementById("password-hint");
const authSubmit = document.getElementById("auth-submit");
const authSwitchText = document.getElementById("auth-switch-text");
const authSwitchBtn = document.getElementById("auth-switch-btn");

const welcomeText = document.getElementById("welcome-text");
const openAdminBtn = document.getElementById("open-admin-btn");
const dashError = document.getElementById("dash-error");
const projectsGrid = document.getElementById("projects-grid");
const projectSearchInput = document.getElementById("project-search-input");
const createProjectBtn = document.getElementById("create-project-btn");

const board = new BoardController({
  getUser: () => state.user,
  onLogout: logout,
  onBack: () => navigate("#/"),
});

const admin = new AdminController({
  getUser: () => state.user,
  onLogout: logout,
  onBack: () => navigate("#/"),
  onOpenProject: (id) => navigate(`#/projects/${id}`),
});

openAdminBtn.addEventListener("click", () => navigate("#/admin"));

function showView(view) {
  authView.classList.add("hidden");
  dashboardView.classList.add("hidden");
  adminView.classList.add("hidden");
  projectView.classList.add("hidden");
  view.classList.remove("hidden");
}

function resetAuthForm() {
  authForm.reset();
  authName.value = "";
  authEmail.value = "";
  authPassword.value = "";
  authPassword.type = "password";
  togglePasswordBtn.textContent = "Show";
  authError.classList.add("hidden");
}

function logout() {
  localStorage.removeItem("token");
  state.user = null;
  state.projects = [];
  board.cleanup();
  resetAuthForm();
  navigate("#/login");
}

function navigate(hash) {
  window.location.hash = hash;
}

togglePasswordBtn.addEventListener("click", () => {
  const isHidden = authPassword.type === "password";
  authPassword.type = isHidden ? "text" : "password";
  togglePasswordBtn.textContent = isHidden ? "Hide" : "Show";
  togglePasswordBtn.setAttribute("aria-label", isHidden ? "Hide password" : "Show password");
});

authSwitchBtn.addEventListener("click", () => {
  state.authMode = state.authMode === "login" ? "register" : "login";
  const isReg = state.authMode === "register";
  authTitle.textContent = isReg ? "Create Account" : "Sign In";
  authSubtitle.textContent = isReg
    ? "Start collaborating with your team"
    : "Access your team's Kanban workspaces";
  authSubmit.textContent = isReg ? "Create account" : "Sign in";
  authSwitchText.textContent = isReg ? "Already have an account?" : "Don't have an account?";
  authSwitchBtn.textContent = isReg ? "Sign in" : "Sign up";
  nameGroup.classList.toggle("hidden", !isReg);
  passwordHint.classList.toggle("hidden", !isReg);
  authName.required = isReg;
  authError.classList.add("hidden");
});

authForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  authError.classList.add("hidden");
  authSubmit.disabled = true;
  authSubmit.textContent = "Please wait...";

  try {
    const email = authEmail.value.trim();
    const password = authPassword.value;
    let res;
    if (state.authMode === "register") {
      res = await authAPI.register({ name: authName.value.trim(), email, password });
    } else {
      res = await authAPI.login({ email, password });
    }
    localStorage.setItem("token", res.token);
    state.user = res.user;
    resetAuthForm();
    navigate("#/");
  } catch (err) {
    authError.textContent = err.message;
    authError.classList.remove("hidden");
  } finally {
    authSubmit.disabled = false;
    authSubmit.textContent = state.authMode === "register" ? "Create account" : "Sign in";
  }
});

// Dashboard
document.getElementById("dash-logout-btn").addEventListener("click", logout);

projectSearchInput.addEventListener("input", (e) => {
  state.projectFilter = e.target.value.trim().toLowerCase();
  renderProjectsGrid();
});

document.getElementById("create-project-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  dashError.classList.add("hidden");
  const nameInput = document.getElementById("project-name-input");
  const descInput = document.getElementById("project-desc-input");

  createProjectBtn.disabled = true;
  try {
    await projectAPI.create({
      name: nameInput.value.trim(),
      description: descInput.value.trim(),
    });
    nameInput.value = "";
    descInput.value = "";
    showToast("Project created", "success");
    await loadDashboard();
  } catch (err) {
    dashError.textContent = err.message;
    dashError.classList.remove("hidden");
  } finally {
    createProjectBtn.disabled = false;
  }
});

function renderProjectsGrid() {
  const q = state.projectFilter;
  const filtered = state.projects.filter(
    (p) =>
      !q ||
      p.name.toLowerCase().includes(q) ||
      (p.description || "").toLowerCase().includes(q)
  );

  if (!filtered.length) {
    projectsGrid.innerHTML = `
      <div class="empty-state">
        <h3>${q ? "No matching projects" : "No projects yet"}</h3>
        <p>${q ? "Try a different search term." : "Create your first project above to open a Kanban workspace."}</p>
      </div>`;
    return;
  }

  projectsGrid.innerHTML = filtered
    .map((p) => {
      const myMember = p.members?.find((m) => m.user_id === state.user?.id);
      const role = myMember?.role || (p.owner_id === state.user?.id ? "owner" : "member");
      return `
        <article class="project-card">
          <div>
            <div class="project-card-top">
              <h2>${escapeHtml(p.name)}</h2>
              <span class="badge role-${escapeHtml(role)}">${escapeHtml(role)}</span>
            </div>
            ${p.description ? `<p>${escapeHtml(p.description)}</p>` : `<p class="muted">No description</p>`}
          </div>
          <div class="project-card-footer">
            <span class="project-meta">${p.members?.length || 1} member${(p.members?.length || 1) === 1 ? "" : "s"}</span>
            <button class="btn btn-primary btn-sm open-project-btn" data-id="${p.id}" type="button">
              Open Board
            </button>
          </div>
        </article>`;
    })
    .join("");

  projectsGrid.querySelectorAll(".open-project-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      navigate(`#/projects/${btn.dataset.id}`);
    });
  });
}

async function loadDashboard() {
  showView(dashboardView);
  welcomeText.textContent = `Signed in as ${state.user?.name || "User"}`;
  openAdminBtn.classList.toggle("hidden", !state.user?.is_admin);
  dashError.classList.add("hidden");

  try {
    const res = await projectAPI.list();
    state.projects = res.projects || [];
    renderProjectsGrid();
  } catch (err) {
    dashError.textContent = err.message;
    dashError.classList.remove("hidden");
  }
}

async function handleRoute() {
  const token = localStorage.getItem("token");
  const hash = window.location.hash || "#/";

  if (!token) {
    showView(authView);
    return;
  }

  if (!state.user) {
    try {
      const res = await authAPI.me();
      state.user = res.user;
    } catch {
      localStorage.removeItem("token");
      showView(authView);
      return;
    }
  }

  const projectMatch = hash.match(/^#\/projects\/(\d+)$/);
  if (hash === "#/admin") {
    if (!state.user?.is_admin) {
      navigate("#/");
      return;
    }
    showView(adminView);
    await admin.load();
  } else if (projectMatch) {
    showView(projectView);
    await board.load(Number(projectMatch[1]));
  } else if (hash === "#/login") {
    navigate("#/");
  } else {
    await loadDashboard();
  }
}

window.addEventListener("hashchange", handleRoute);
handleRoute();
