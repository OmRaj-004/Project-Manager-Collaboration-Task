const API_BASE = "/api";

async function request(path, options = {}) {
  const token = localStorage.getItem("token");
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || data.error || "Request failed");
  }
  return data;
}

export const authAPI = {
  register: (payload) =>
    request("/auth/register", { method: "POST", body: JSON.stringify(payload) }),
  login: (payload) =>
    request("/auth/login", { method: "POST", body: JSON.stringify(payload) }),
  me: () => request("/auth/me"),
};

export const projectAPI = {
  list: () => request("/projects"),
  create: (payload) =>
    request("/projects", { method: "POST", body: JSON.stringify(payload) }),
  get: (id) => request(`/projects/${id}`),
  addMember: (id, payload) =>
    request(`/projects/${id}/members`, { method: "POST", body: JSON.stringify(payload) }),
  tasks: (id) => request(`/projects/${id}/tasks`),
};

export const taskAPI = {
  create: (payload) =>
    request("/tasks", { method: "POST", body: JSON.stringify(payload) }),
  update: (id, payload) =>
    request(`/tasks/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  delete: (id) => request(`/tasks/${id}`, { method: "DELETE" }),
  move: (id, payload) =>
    request(`/tasks/${id}/move`, { method: "PATCH", body: JSON.stringify(payload) }),
};

export const commentAPI = {
  list: (taskId) => request(`/comments/${taskId}`),
  create: (taskId, payload) =>
    request(`/comments/${taskId}`, { method: "POST", body: JSON.stringify(payload) }),
};

export const adminAPI = {
  overview: () => request("/admin/overview"),
  setUserAdmin: (userId, isAdmin) =>
    request(`/admin/users/${userId}/admin`, {
      method: "PATCH",
      body: JSON.stringify({ is_admin: isAdmin }),
    }),
  deleteUser: (userId) => request(`/admin/users/${userId}`, { method: "DELETE" }),
  deleteProject: (projectId) => request(`/admin/projects/${projectId}`, { method: "DELETE" }),
};
