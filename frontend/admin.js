// frontend/admin.js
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

  
  // --- Image Upload Logic ---
  const avatarUpload = document.getElementById("avatar-upload");
  const uploadStatus = document.getElementById("upload-status");
  
  if (avatarUpload) {
    avatarUpload.addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;

      uploadStatus.textContent = "Uploading...";
      uploadStatus.style.color = "#38bdf8";

      const formData = new FormData();
      formData.append("image", file);

      try {
        const res = await fetch("/api/admin/upload", {
          method: "POST",
          credentials: "include",
          body: formData // Note: don't set Content-Type header, browser does it
        });
        
        if (!res.ok) throw new Error("Upload failed");
        const data = await res.json();
        
        // Insert the new URL into the JSON textarea
        let currentJson = JSON.parse(portfolioJson.value || "{}");
        currentJson.avatar = data.url;
        portfolioJson.value = JSON.stringify(currentJson, null, 2);
        
        uploadStatus.textContent = "Uploaded! Click 'Save draft' then 'Publish'.";
        uploadStatus.style.color = "#86efac";
      } catch (err) {
        console.error(err);
        uploadStatus.textContent = "Error uploading image.";
        uploadStatus.style.color = "#fca5a5";
      }
    });
  }

  loadDashboard().catch(err => console.error(err));
  loadMessages().catch(err => console.error(err));
})();
