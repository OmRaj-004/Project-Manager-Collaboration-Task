import { authAPI, projectAPI } from "./api.js";
import { AdminController } from "./admin.js";
import { BoardController } from "./board.js";
import { escapeHtml } from "./modal.js";

const state = {
  user: null,
  authMode: "login",
};

const authView = document.getElementById("auth-view");
const dashboardView = document.getElementById("dashboard-view");
const adminView = document.getElementById("admin-view");
const projectView = document.getElementById("project-view");

const authTitle = document.getElementById("auth-title");
const authForm = document.getElementById("auth-form");
const authError = document.getElementById("auth-error");
const nameGroup = document.getElementById("name-group");
const authName = document.getElementById("auth-name");
const authEmail = document.getElementById("auth-email");
const authPassword = document.getElementById("auth-password");
const authSubmit = document.getElementById("auth-submit");
const authSwitchText = document.getElementById("auth-switch-text");
const authSwitchBtn = document.getElementById("auth-switch-btn");

const welcomeText = document.getElementById("welcome-text");
const openAdminBtn = document.getElementById("open-admin-btn");
const dashError = document.getElementById("dash-error");
const projectsGrid = document.getElementById("projects-grid");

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
  authError.classList.add("hidden");
}

function logout() {
  localStorage.removeItem("token");
  state.user = null;
  board.cleanup();
  resetAuthForm();
  navigate("#/login");
}

function navigate(hash) {
  window.location.hash = hash;
}

// Auth toggle
authSwitchBtn.addEventListener("click", () => {
  state.authMode = state.authMode === "login" ? "register" : "login";
  const isReg = state.authMode === "register";
  authTitle.textContent = isReg ? "Create Account" : "Sign In";
  authSubmit.textContent = isReg ? "Create account" : "Sign in";
  authSwitchText.textContent = isReg ? "Already have an account?" : "Don't have an account?";
  authSwitchBtn.textContent = isReg ? "Sign in" : "Sign up";
  nameGroup.classList.toggle("hidden", !isReg);
  authName.required = isReg;
  authError.classList.add("hidden");
});

document.getElementById("auth-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  authError.classList.add("hidden");
  authSubmit.disabled = true;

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
  }
});

// Dashboard
document.getElementById("dash-logout-btn").addEventListener("click", logout);

document.getElementById("create-project-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  dashError.classList.add("hidden");
  const nameInput = document.getElementById("project-name-input");
  const descInput = document.getElementById("project-desc-input");

  try {
    await projectAPI.create({
      name: nameInput.value.trim(),
      description: descInput.value.trim(),
    });
    nameInput.value = "";
    descInput.value = "";
    await loadDashboard();
  } catch (err) {
    dashError.textContent = err.message;
    dashError.classList.remove("hidden");
  }
});

async function loadDashboard() {
  showView(dashboardView);
  welcomeText.textContent = `Welcome back, ${state.user?.name || "User"}`;
  openAdminBtn.classList.toggle("hidden", !state.user?.is_admin);
  dashError.classList.add("hidden");

  try {
    const res = await projectAPI.list();
    if (!res.projects.length) {
      projectsGrid.innerHTML = `<p class="muted">No projects yet. Create one above!</p>`;
      return;
    }
    projectsGrid.innerHTML = res.projects
      .map(
        (p) => `
      <div class="project-card">
        <div>
          <h2>${escapeHtml(p.name)}</h2>
          ${p.description ? `<p>${escapeHtml(p.description)}</p>` : ""}
        </div>
        <div>
          <div class="project-meta">${p.members?.length || 1} member(s)</div>
          <button class="btn btn-primary btn-full open-project-btn" data-id="${p.id}" style="margin-top: 10px;">
            Open Board
          </button>
        </div>
      </div>`
      )
      .join("");

    projectsGrid.querySelectorAll(".open-project-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        navigate(`#/projects/${btn.dataset.id}`);
      });
    });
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
