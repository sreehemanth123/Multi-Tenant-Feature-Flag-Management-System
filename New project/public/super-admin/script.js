const tokenKey = "ff_super_token";
const loginPanel = document.querySelector("#loginPanel");
const appPanel = document.querySelector("#appPanel");
const logoutBtn = document.querySelector("#logoutBtn");
const loginStatus = document.querySelector("#loginStatus");
const orgStatus = document.querySelector("#orgStatus");
const orgList = document.querySelector("#orgList");

function token() {
  return localStorage.getItem(tokenKey);
}

function setStatus(element, message, type = "") {
  element.textContent = message;
  element.className = `status ${type}`.trim();
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token() ? { Authorization: `Bearer ${token()}` } : {}),
      ...(options.headers || {})
    }
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Request failed");
  return data;
}

function showApp(loggedIn) {
  loginPanel.classList.toggle("hidden", loggedIn);
  appPanel.classList.toggle("hidden", !loggedIn);
  logoutBtn.classList.toggle("hidden", !loggedIn);
}

async function loadOrganizations() {
  try {
    const data = await api("/api/super/organizations");
    if (!data.organizations.length) {
      orgList.innerHTML = '<div class="empty">No organizations yet.</div>';
      return;
    }
    orgList.innerHTML = data.organizations.map(org => `
      <article class="card">
        <div class="row">
          <div>
            <h3>${escapeHtml(org.name)}</h3>
            <p class="muted">Slug: <strong>${escapeHtml(org.slug)}</strong></p>
          </div>
          <span class="pill">${new Date(org.createdAt).toLocaleDateString()}</span>
        </div>
      </article>
    `).join("");
  } catch (error) {
    setStatus(orgStatus, error.message, "error");
    localStorage.removeItem(tokenKey);
    showApp(false);
  }
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  }[char]));
}

document.querySelector("#loginForm").addEventListener("submit", async event => {
  event.preventDefault();
  setStatus(loginStatus, "Logging in...");
  try {
    const data = await api("/api/super/login", {
      method: "POST",
      body: JSON.stringify({
        email: document.querySelector("#email").value,
        password: document.querySelector("#password").value
      })
    });
    localStorage.setItem(tokenKey, data.token);
    setStatus(loginStatus, "");
    showApp(true);
    await loadOrganizations();
  } catch (error) {
    setStatus(loginStatus, error.message, "error");
  }
});

document.querySelector("#orgForm").addEventListener("submit", async event => {
  event.preventDefault();
  setStatus(orgStatus, "Creating organization...");
  try {
    await api("/api/super/organizations", {
      method: "POST",
      body: JSON.stringify({
        name: document.querySelector("#orgName").value,
        slug: document.querySelector("#orgSlug").value
      })
    });
    event.target.reset();
    setStatus(orgStatus, "Organization created.", "success");
    await loadOrganizations();
  } catch (error) {
    setStatus(orgStatus, error.message, "error");
  }
});

document.querySelector("#refreshBtn").addEventListener("click", loadOrganizations);
logoutBtn.addEventListener("click", () => {
  localStorage.removeItem(tokenKey);
  showApp(false);
});

if (token()) {
  showApp(true);
  loadOrganizations();
} else {
  showApp(false);
}
