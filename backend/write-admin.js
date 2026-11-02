// backend/write-admin.js — rewrites admin.html and admin.js with Messages panel.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'frontend');

const adminHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Admin Dashboard</title>
  <link rel="stylesheet" href="/admin.css" />
</head>
<body>
  <header class="topbar">
    <h1>Admin Dashboard</h1>
    <button id="logout-btn" type="button">Logout</button>
  </header>

  <main class="layout">
    <section class="panel">
      <h2>Portfolio content (draft)</h2>
      <textarea id="portfolio-json" spellcheck="false"></textarea>
      <div class="actions">
        <button id="save-draft-btn" type="button">Save draft</button>
        <button id="publish-btn" type="button">Publish</button>
      </div>
      <p id="portfolio-status" class="status" role="status"></p>
    </section>

    <section class="panel">
      <h2>Projects</h2>
      <form id="project-form" class="project-form">
        <input type="hidden" id="project-id" />
        <label>Title<input id="project-title" type="text" required /></label>
        <label>Description<textarea id="project-description" rows="2"></textarea></label>
        <label>Image URL<input id="project-image" type="url" /></label>
        <label>Technologies (comma-separated)<input id="project-technologies" type="text" /></label>
        <label>Project URL<input id="project-url" type="url" /></label>
        <label>Position<input id="project-position" type="number" value="0" /></label>
        <label class="checkbox"><input id="project-published" type="checkbox" /> Published</label>
        <div class="actions">
          <button type="submit" id="project-submit-btn">Create project</button>
          <button type="button" id="project-cancel-btn" hidden>Cancel edit</button>
        </div>
      </form>
      <h3>Existing projects</h3>
      <ul id="project-list" class="project-list"></ul>
    </section>

    <section class="panel">
      <h2>Contact messages</h2>
      <p class="hint">Messages sent from the public contact form.</p>
      <ul id="messages-list" class="messages-list"></ul>
    </section>
  </main>

  <script src="/admin.js"></script>
</body>
</html>
`;

const adminJs = `// frontend/admin.js
(function () {
  const $ = (id) => document.getElementById(id);
  const portfolioJson = $("portfolio-json"), saveDraftBtn = $("save-draft-btn"),
        publishBtn = $("publish-btn"), portfolioStatus = $("portfolio-status"),
        logoutBtn = $("logout-btn"),
        projectForm = $("project-form"), projectIdInput = $("project-id"),
        titleInput = $("project-title"), descriptionInput = $("project-description"),
        imageInput = $("project-image"), techInput = $("project-technologies"),
        urlInput = $("project-url"), positionInput = $("project-position"),
        publishedInput = $("project-published"), submitBtn = $("project-submit-btn"),
        cancelBtn = $("project-cancel-btn"), projectList = $("project-list"),
        messagesList = $("messages-list");

  function setStatus(el, msg, isError) {
    el.textContent = msg;
    el.style.color = isError ? "#fca5a5" : "#86efac";
  }
  async function api(p, opt) {
    opt = opt || {};
    const res = await fetch(p, Object.assign({
      credentials: "include",
      headers: { "Content-Type": "application/json" }
    }, opt));
    if (res.status === 401) { window.location.href = "/login.html"; throw new Error("Unauthorized"); }
    return res;
  }
  function escapeHtml(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
  }

  async function loadDashboard() {
    const res = await api("/api/admin/dashboard");
    if (!res.ok) return;
    const data = await res.json();
    portfolioJson.value = JSON.stringify(data.content || {}, null, 2);
    renderProjects(data.projects || []);
  }

  async function loadMessages() {
    const res = await api("/api/admin/messages");
    if (!res.ok) return;
    const data = await res.json();
    renderMessages(data.messages || []);
  }

  function renderProjects(projects) {
    projectList.innerHTML = "";
    if (!projects.length) { projectList.innerHTML = '<li class="empty">No projects yet.</li>'; return; }
    for (const p of projects) {
      const li = document.createElement("li");
      li.className = "project-item";
      const techs = Array.isArray(p.technologies) ? p.technologies.join(", ") : "";
      li.innerHTML = '<div class="project-info">' +
        '<strong>' + escapeHtml(p.title) + '</strong> ' +
        '<span class="badge ' + (p.published ? "published" : "draft") + '">' +
          (p.published ? "Published" : "Draft") + '</span>' +
        '<p>' + escapeHtml(p.description || "") + '</p>' +
        '<small>' + escapeHtml(techs) + '</small></div>' +
        '<div class="project-actions">' +
          '<button type="button" data-action="edit" data-id="' + p.id + '">Edit</button>' +
          '<button type="button" data-action="delete" data-id="' + p.id + '">Delete</button>' +
        '</div>';
      projectList.appendChild(li);
    }
  }

  function renderMessages(messages) {
    messagesList.innerHTML = "";
    if (!messages.length) { messagesList.innerHTML = '<li class="empty">No messages yet.</li>'; return; }
    for (const m of messages) {
      const li = document.createElement("li");
      li.className = "message-item";
      li.innerHTML = '<div class="message-head">' +
        '<strong>' + escapeHtml(m.name) + '</strong> ' +
        '<a href="mailto:' + escapeHtml(m.email) + '">' + escapeHtml(m.email) + '</a>' +
        '<small>' + escapeHtml(m.created_at) + '</small></div>' +
        '<p>' + escapeHtml(m.message) + '</p>' +
        '<button type="button" data-action="delete" data-id="' + m.id + '">Delete</button>';
      messagesList.appendChild(li);
    }
  }

  saveDraftBtn.addEventListener("click", async () => {
    let c;
    try { c = JSON.parse(portfolioJson.value || "{}"); }
    catch { setStatus(portfolioStatus, "Invalid JSON.", true); return; }
    const r = await api("/api/admin/portfolio", { method: "PUT", body: JSON.stringify(c) });
    setStatus(portfolioStatus, r.ok ? "Draft saved." : "Failed.", !r.ok);
  });

  publishBtn.addEventListener("click", async () => {
    let c;
    try { c = JSON.parse(portfolioJson.value || "{}"); }
    catch { setStatus(portfolioStatus, "Invalid JSON.", true); return; }
    const s = await api("/api/admin/portfolio", { method: "PUT", body: JSON.stringify(c) });
    if (!s.ok) { setStatus(portfolioStatus, "Save failed.", true); return; }
    const r = await api("/api/admin/portfolio/publish", { method: "POST" });
    setStatus(portfolioStatus, r.ok ? "Published." : "Failed.", !r.ok);
  });

  function resetForm() {
    projectIdInput.value = "";
    projectForm.reset();
    positionInput.value = 0;
    publishedInput.checked = false;
    submitBtn.textContent = "Create project";
    cancelBtn.hidden = true;
  }

  projectForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      title: titleInput.value.trim(),
      description: descriptionInput.value.trim(),
      image: imageInput.value.trim(),
      technologies: techInput.value.split(",").map(t => t.trim()).filter(Boolean),
      project_url: urlInput.value.trim(),
      position: Number(positionInput.value) || 0,
      published: publishedInput.checked ? 1 : 0
    };
    if (!payload.title) return;
    const id = projectIdInput.value;
    const r = await api(id ? "/api/admin/projects/" + id : "/api/admin/projects",
      { method: id ? "PUT" : "POST", body: JSON.stringify(payload) });
    if (r.ok) { resetForm(); loadDashboard(); }
  });

  cancelBtn.addEventListener("click", resetForm);

  projectList.addEventListener("click", async (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;
    const id = btn.dataset.id, action = btn.dataset.action;

    if (action === "delete") {
      if (!confirm("Delete this project?")) return;
      const r = await api("/api/admin/projects/" + id, { method: "DELETE" });
      if (r.ok) loadDashboard();
      return;
    }

    if (action === "edit") {
      const res = await api("/api/admin/dashboard");
      if (!res.ok) return;
      const data = await res.json();
      const p = (data.projects || []).find(x => String(x.id) === String(id));
      if (!p) return;
      projectIdInput.value = p.id;
      titleInput.value = p.title || "";
      descriptionInput.value = p.description || "";
      imageInput.value = p.image || "";
      techInput.value = Array.isArray(p.technologies) ? p.technologies.join(", ") : "";
      urlInput.value = p.project_url || "";
      positionInput.value = p.position || 0;
      publishedInput.checked = !!p.published;
      submitBtn.textContent = "Update project";
      cancelBtn.hidden = false;
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  });

  messagesList.addEventListener("click", async (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;
    if (btn.dataset.action !== "delete") return;
    if (!confirm("Delete this message?")) return;
    const r = await api("/api/admin/messages/" + btn.dataset.id, { method: "DELETE" });
    if (r.ok) loadMessages();
  });

  logoutBtn.addEventListener("click", async () => {
    try { await api("/api/admin/logout", { method: "POST" }); } catch (e) {}
    window.location.href = "/login.html";
  });

  loadDashboard().catch(err => console.error(err));
  loadMessages().catch(err => console.error(err));
})();
`;

fs.mkdirSync(root, { recursive: true });
fs.writeFileSync(path.join(root, 'admin.html'), adminHtml, 'utf8');
fs.writeFileSync(path.join(root, 'admin.js'), adminJs, 'utf8');
console.log('[written] admin.html (' + adminHtml.length + ' bytes)');
console.log('[written] admin.js (' + adminJs.length + ' bytes)');
console.log('Done. Restart server if needed, then open http://localhost:5000/admin');