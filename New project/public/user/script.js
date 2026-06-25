const status = document.querySelector("#status");
const result = document.querySelector("#result");

function setStatus(message, type = "") {
  status.textContent = message;
  status.className = `status ${type}`.trim();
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

document.querySelector("#checkForm").addEventListener("submit", async event => {
  event.preventDefault();
  setStatus("Checking...");
  result.innerHTML = '<p class="muted">Checking feature state...</p>';

  try {
    const response = await fetch("/api/public/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        organizationSlug: document.querySelector("#organizationSlug").value,
        featureKey: document.querySelector("#featureKey").value
      })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Request failed");

    setStatus("Check complete.", "success");
    result.innerHTML = `
      <div class="row">
        <div>
          <h3>${escapeHtml(data.featureKey)}</h3>
          <p class="muted">Organization: ${escapeHtml(data.organization.name)} (${escapeHtml(data.organization.slug)})</p>
          <p class="muted">${data.found ? "Feature flag exists." : "Feature flag was not found, so it is treated as disabled."}</p>
        </div>
        <span class="pill ${data.enabled ? "on" : "off"}">${data.enabled ? "Enabled" : "Disabled"}</span>
      </div>
    `;
  } catch (error) {
    setStatus(error.message, "error");
    result.innerHTML = '<p class="muted">No result available.</p>';
  }
});
