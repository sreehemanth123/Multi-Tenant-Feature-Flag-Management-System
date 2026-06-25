const tokenKey = "ff_admin_token";
const authPanel = document.querySelector("#authPanel");
const appPanel = document.querySelector("#appPanel");
const logoutBtn = document.querySelector("#logoutBtn");
const orgContext = document.querySelector("#orgContext");
const flagList = document.querySelector("#flagList");
const flagStatus = document.querySelector("#flagStatus");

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
  authPanel.classList.toggle("hidden", loggedIn);
  appPanel.classList.toggle("hidden", !loggedIn);
  logoutBtn.classList.toggle("hidden", !loggedIn);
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

async function loadMe() {
  const data = await api("/api/admin/me");
  orgContext.textContent = `Organization: ${data.organization.name} (${data.organization.slug})`;
}

async function loadFlags() {
  try {
    const data = await api("/api/admin/flags");
    if (!data.featureFlags.length) {
      flagList.innerHTML = '<div class="empty">No feature flags yet.</div>';
      return;
    }
    flagList.innerHTML = data.featureFlags.map(flag => `
      <article class="card" data-id="${escapeHtml(flag.id)}">
        <div class="stack">
          <div class="row">
            <div>
              <h3>${escapeHtml(flag.key)}</h3>
              <p class="muted">${escapeHtml(flag.description || "No description")}</p>
            </div>
            <span class="pill ${flag.enabled ? "on" : "off"}">${flag.enabled ? "Enabled" : "Disabled"}</span>
          </div>
          <div class="actions">
            <button class="secondary" data-action="toggle">${flag.enabled ? "Disable" : "Enable"}</button>
            <button class="danger" data-action="delete">Delete</button>
          </div>
        </div>
      </article>
    `).join("");
  } catch (error) {
    setStatus(flagStatus, error.message, "error");
    localStorage.removeItem(tokenKey);
    showApp(false);
  }
}

async function enterApp(data) {
  if (data && data.token) localStorage.setItem(tokenKey, data.token);
  showApp(true);
  await loadMe();
  await loadFlags();
}

document.querySelector("#signupForm").addEventListener("submit", async event => {
  event.preventDefault();
  const status = document.querySelector("#signupStatus");
  setStatus(status, "Creating account...");
  try {
    const data = await api("/api/admin/signup", {
      method: "POST",
      body: JSON.stringify({
        name: document.querySelector("#signupName").value,
        email: document.querySelector("#signupEmail").value,
        password: document.querySelector("#signupPassword").value,
        organizationSlug: document.querySelector("#signupOrgSlug").value
      })
    });
    setStatus(status, "");
    await enterApp(data);
  } catch (error) {
    setStatus(status, error.message, "error");
  }
});

document.querySelector("#loginForm").addEventListener("submit", async event => {
  event.preventDefault();
  const status = document.querySelector("#loginStatus");
  setStatus(status, "Logging in...");
  try {
    const data = await api("/api/admin/login", {
      method: "POST",
      body: JSON.stringify({
        email: document.querySelector("#loginEmail").value,
        password: document.querySelector("#loginPassword").value
      })
    });
    setStatus(status, "");
    await enterApp(data);
  } catch (error) {
    setStatus(status, error.message, "error");
  }
});

document.querySelector("#flagForm").addEventListener("submit", async event => {
  event.preventDefault();
  setStatus(flagStatus, "Creating feature flag...");
  try {
    await api("/api/admin/flags", {
      method: "POST",
      body: JSON.stringify({
        key: document.querySelector("#flagKey").value,
        description: document.querySelector("#flagDescription").value,
        enabled: document.querySelector("#flagEnabled").checked
      })
    });
    event.target.reset();
    setStatus(flagStatus, "Feature flag created.", "success");
    await loadFlags();
  } catch (error) {
    setStatus(flagStatus, error.message, "error");
  }
});

flagList.addEventListener("click", async event => {
  const button = event.target.closest("button");
  const card = event.target.closest("[data-id]");
  if (!button || !card) return;

  const id = card.dataset.id;
  const action = button.dataset.action;
  try {
    if (action === "delete") {
      await api(`/api/admin/flags/${id}`, { method: "DELETE" });
      setStatus(flagStatus, "Feature flag deleted.", "success");
    }
    if (action === "toggle") {
      const currentlyEnabled = card.querySelector(".pill").textContent === "Enabled";
      await api(`/api/admin/flags/${id}`, {
        method: "PUT",
        body: JSON.stringify({ enabled: !currentlyEnabled })
      });
      setStatus(flagStatus, "Feature flag updated.", "success");
    }
    await loadFlags();
  } catch (error) {
    setStatus(flagStatus, error.message, "error");
  }
});

document.querySelector("#refreshBtn").addEventListener("click", loadFlags);
logoutBtn.addEventListener("click", () => {
  localStorage.removeItem(tokenKey);
  showApp(false);
});

if (token()) {
  enterApp().catch(() => {
    localStorage.removeItem(tokenKey);
    showApp(false);
  });
} else {
  showApp(false);
}
