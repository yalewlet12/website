
// frontend/admin.js
(function () {
  const $ = (id) => document.getElementById(id);

  const portfolioJson = $("portfolio-json");
  const saveDraftBtn = $("save-draft-btn");
  const publishBtn = $("publish-btn");
  const portfolioStatus = $("portfolio-status");
  const logoutBtn = $("logout-btn");

  const projectForm = $("project-form");
  const projectIdInput = $("project-id");
  const titleInput = $("project-title");
  const descriptionInput = $("project-description");
  const imageInput = $("project-image");
  const techInput = $("project-technologies");
  const urlInput = $("project-url");
  const positionInput = $("project-position");
  const publishedInput = $("project-published");
  const submitBtn = $("project-submit-btn");
  const cancelBtn = $("project-cancel-btn");
  const projectList = $("project-list");
  const messagesList = $("messages-list");

  function setStatus(el, msg, isError) {
    if (!el) return;
    el.textContent = msg;
    el.style.color = isError ? "#fca5a5" : "#86efac";
  }

  async function api(url, options = {}) {
    const settings = {
      credentials: "include",
      ...options,
      headers: {
        ...(options.headers || {})
      }
    };

    if (settings.body && !(settings.body instanceof FormData)) {
      settings.headers["Content-Type"] = "application/json";
    }

    const res = await fetch(url, settings);

    if (res.status === 401) {
      window.location.href = "/login.html";
      throw new Error("Unauthorized");
    }

    return res;
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  async function loadDashboard() {
    const res = await api("/api/admin/dashboard");
    if (!res.ok) throw new Error("Could not load dashboard.");

    const data = await res.json();

    portfolioJson.value = JSON.stringify(
      data.content || {},
      null,
      2
    );

    renderProjects(data.projects || []);
  }

  async function loadMessages() {
    const res = await api("/api/admin/messages");
    if (!res.ok) throw new Error("Could not load messages.");

    const data = await res.json();
    renderMessages(data.messages || []);
  }

  function renderProjects(projects) {
    if (!projectList) return;

    projectList.innerHTML = "";

    if (!projects.length) {
      projectList.innerHTML =
        '<li class="empty">No projects yet.</li>';
      return;
    }

    for (const p of projects) {
      const li = document.createElement("li");
      li.className = "project-item";

      const techs = Array.isArray(p.technologies)
        ? p.technologies.join(", ")
        : "";

      li.innerHTML =
        '<div class="project-info">' +
          "<strong>" + escapeHtml(p.title) + "</strong> " +
          '<span class="badge ' +
            (p.published ? "published" : "draft") +
          '">' +
            (p.published ? "Published" : "Draft") +
          "</span>" +
          "<p>" + escapeHtml(p.description || "") + "</p>" +
          "<small>" + escapeHtml(techs) + "</small>" +
        "</div>" +
        '<div class="project-actions">' +
          '<button type="button" data-action="edit" data-id="' +
            escapeHtml(p.id) + '">Edit</button>' +
          '<button type="button" data-action="delete" data-id="' +
            escapeHtml(p.id) + '">Delete</button>' +
        "</div>";

      projectList.appendChild(li);
    }
  }

  function renderMessages(messages) {
    if (!messagesList) return;

    messagesList.innerHTML = "";

    if (!messages.length) {
      messagesList.innerHTML =
        '<li class="empty">No messages yet.</li>';
      return;
    }

    for (const m of messages) {
      const li = document.createElement("li");
      li.className = "message-item";

      li.innerHTML =
        '<div class="message-head">' +
          "<strong>" + escapeHtml(m.name) + "</strong> " +
          '<a href="mailto:' + escapeHtml(m.email) + '">' +
            escapeHtml(m.email) +
          "</a>" +
          "<small>" + escapeHtml(m.created_at) + "</small>" +
        "</div>" +
        "<p>" + escapeHtml(m.message) + "</p>" +
        '<button type="button" data-action="delete" data-id="' +
          escapeHtml(m.id) + '">Delete</button>';

      messagesList.appendChild(li);
    }
  }

  // Save portfolio draft
  if (saveDraftBtn) {
    saveDraftBtn.addEventListener("click", async () => {
      let content;

      try {
        content = JSON.parse(portfolioJson.value || "{}");
      } catch {
        setStatus(portfolioStatus, "Invalid JSON.", true);
        return;
      }

      try {
        const res = await api("/api/admin/portfolio", {
          method: "PUT",
          body: JSON.stringify(content)
        });

        setStatus(
          portfolioStatus,
          res.ok ? "Draft saved." : "Failed to save draft.",
          !res.ok
        );
      } catch (err) {
        setStatus(portfolioStatus, err.message, true);
      }
    });
  }

  // Publish portfolio
  if (publishBtn) {
    publishBtn.addEventListener("click", async () => {
      let content;

      try {
        content = JSON.parse(portfolioJson.value || "{}");
      } catch {
        setStatus(portfolioStatus, "Invalid JSON.", true);
        return;
      }

      try {
        const save = await api("/api/admin/portfolio", {
          method: "PUT",
          body: JSON.stringify(content)
        });

        if (!save.ok) {
          setStatus(portfolioStatus, "Save failed.", true);
          return;
        }

        const publish = await api(
          "/api/admin/portfolio/publish",
          { method: "POST" }
        );

        setStatus(
          portfolioStatus,
          publish.ok ? "Portfolio published!" : "Publishing failed.",
          !publish.ok
        );
      } catch (err) {
        setStatus(portfolioStatus, err.message, true);
      }
    });
  }

  // Reset project form
  function resetForm() {
    if (!projectForm) return;

    projectIdInput.value = "";
    projectForm.reset();
    positionInput.value = 0;
    publishedInput.checked = false;
    submitBtn.textContent = "Create project";
    cancelBtn.hidden = true;
  }

  // Create or update project
  if (projectForm) {
    projectForm.addEventListener("submit", async (e) => {
      e.preventDefault();

      const payload = {
        title: titleInput.value.trim(),
        description: descriptionInput.value.trim(),
        image: imageInput.value.trim(),
        technologies: techInput.value
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        project_url: urlInput.value.trim(),
        position: Number(positionInput.value) || 0,
        published: publishedInput.checked ? 1 : 0
      };

      if (!payload.title) return;

      const id = projectIdInput.value;

      try {
        const res = await api(
          id
            ? "/api/admin/projects/" + id
            : "/api/admin/projects",
          {
            method: id ? "PUT" : "POST",
            body: JSON.stringify(payload)
          }
        );

        if (res.ok) {
          resetForm();
          await loadDashboard();
        }
      } catch (err) {
        console.error("Project error:", err);
      }
    });
  }

  if (cancelBtn) {
    cancelBtn.addEventListener("click", resetForm);
  }

  // Project edit and delete
  if (projectList) {
    projectList.addEventListener("click", async (e) => {
      const btn = e.target.closest("button");
      if (!btn) return;

      const id = btn.dataset.id;
      const action = btn.dataset.action;

      try {
        if (action === "delete") {
          if (!confirm("Delete this project?")) return;

          const res = await api("/api/admin/projects/" + id, {
            method: "DELETE"
          });

          if (res.ok) await loadDashboard();
          return;
        }

        if (action === "edit") {
          const res = await api("/api/admin/dashboard");
          if (!res.ok) return;

          const data = await res.json();

          const project = (data.projects || []).find(
            (p) => String(p.id) === String(id)
          );

          if (!project) return;

          projectIdInput.value = project.id;
          titleInput.value = project.title || "";
          descriptionInput.value = project.description || "";
          imageInput.value = project.image || "";

          techInput.value = Array.isArray(project.technologies)
            ? project.technologies.join(", ")
            : "";

          urlInput.value = project.project_url || "";
          positionInput.value = project.position || 0;
          publishedInput.checked = !!project.published;

          submitBtn.textContent = "Update project";
          cancelBtn.hidden = false;

          window.scrollTo({
            top: 0,
            behavior: "smooth"
          });
        }
      } catch (err) {
        console.error("Project action error:", err);
      }
    });
  }

  // Delete messages
  if (messagesList) {
    messagesList.addEventListener("click", async (e) => {
      const btn = e.target.closest("button");
      if (!btn || btn.dataset.action !== "delete") return;

      if (!confirm("Delete this message?")) return;

      try {
        const res = await api(
          "/api/admin/messages/" + btn.dataset.id,
          { method: "DELETE" }
        );

        if (res.ok) await loadMessages();
      } catch (err) {
        console.error("Message delete error:", err);
      }
    });
  }

  // Logout
  if (logoutBtn) {
    logoutBtn.addEventListener("click", async () => {
      try {
        await api("/api/admin/logout", {
          method: "POST"
        });
      } catch (err) {
        console.error("Logout error:", err);
      }

      window.location.href = "/login.html";
    });
  }

  // PROFILE IMAGE UPLOAD
  const avatarUpload = $("avatar-upload");
  const uploadStatus = $("upload-status");

  if (avatarUpload) {
    avatarUpload.addEventListener("change", async (e) => {
      const file = e.target.files[0];

      if (!file) return;

      if (!file.type.startsWith("image/")) {
        setStatus(uploadStatus, "Please select an image file.", true);
        avatarUpload.value = "";
        return;
      }

      setStatus(uploadStatus, "Uploading image...", false);

      const formData = new FormData();
      formData.append("image", file);

      try {
        // Correct backend upload endpoint
        const res = await fetch("/api/upload", {
          method: "POST",
          credentials: "include",
          body: formData
        });

        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          throw new Error(
            data.error || "Upload failed. Server returned " + res.status
          );
        }

        if (!data.url) {
          throw new Error("The server did not return an image URL.");
        }

        const currentContent = JSON.parse(
          portfolioJson.value || "{}"
        );

        currentContent.avatar = data.url;

        portfolioJson.value = JSON.stringify(
          currentContent,
          null,
          2
        );

        setStatus(
          uploadStatus,
          "Image uploaded! Now click Save draft, then Publish.",
          false
        );

      } catch (err) {
        console.error("Image upload error:", err);

        setStatus(
          uploadStatus,
          "Upload error: " + err.message,
          true
        );
      }
    });
  }

  // Initial loading
  loadDashboard().catch((err) => {
    console.error("Dashboard loading error:", err);
  });

  loadMessages().catch((err) => {
    console.error("Messages loading error:", err);
  });

})();
