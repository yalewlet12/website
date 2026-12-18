
// ==========================================
// PORTFOLIO DATA AND PREMIUM UI
// ==========================================

(function () {
  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  // SOCIAL LINKS
  function renderSocial(links) {
    const box = document.getElementById("social-links");
    if (!box) return;
    box.innerHTML = "";

    if (!Array.isArray(links)) return;

    links.forEach(l => {
      if (!l || !l.url) return;
      const a = document.createElement("a");
      a.href = l.url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.className = "social-link";
      a.textContent = l.label || "Link";
      box.appendChild(a);
    });
  }

  // EXPERIENCE AND EDUCATION
  function renderTimeline(id, items, empty) {
    const box = document.getElementById(id);
    if (!box) return;
    box.innerHTML = "";

    if (!Array.isArray(items) || !items.length) {
      box.innerHTML = '<p class="empty">' + esc(empty) + '</p>';
      return;
    }

    items.forEach(it => {
      const d = document.createElement("div");
      d.className = "timeline-item";
      const range = [it.start, it.end].filter(Boolean).join(" – ");

      d.innerHTML =
        '<div class="timeline-header"><strong>' +
        esc(it.title || "") + '</strong>' +
        (range ? '<span class="timeline-range">' +
        esc(range) + '</span>' : '') + '</div>' +
        (it.org ? '<div class="timeline-org">' +
        esc(it.org) + '</div>' : '') +
        (it.description ? '<p>' +
        esc(it.description) + '</p>' : '');

      box.appendChild(d);
    });
  }

  // DISPLAY PORTFOLIO CONTENT
  function render(c) {
    c = c || {};

    const title = document.getElementById("hero-title");
    const subtitle = document.getElementById("hero-subtitle");

    if (title) title.textContent =
      c.heroTitle || c.title || "My Portfolio";

    if (subtitle) subtitle.textContent =
      c.heroSubtitle || c.subtitle || "Full-Stack Developer";

    const avatar = document.getElementById("hero-avatar");

    if (avatar) {
      if (c.avatar) {
        avatar.src = c.avatar;
        avatar.alt = "Profile photo";
        avatar.hidden = false;
      } else {
        avatar.hidden = true;
      }
    }

    renderSocial(c.links);

    const about = document.getElementById("about-text");
    if (about) about.textContent = c.about || "";

    const skills = document.getElementById("skills-list");

    if (skills) {
      skills.innerHTML = "";

      (Array.isArray(c.skills) ? c.skills : []).forEach(skill => {
        const li = document.createElement("li");
        li.textContent = skill;
        skills.appendChild(li);
      });
    }

    renderTimeline(
      "experience-list",
      c.experience,
      "No experience listed yet."
    );

    renderTimeline(
      "education-list",
      c.education,
      "No education listed yet."
    );

    const contact = document.getElementById("contact-text");

    if (contact) {
      contact.innerHTML = c.email
        ? '<a href="mailto:' + encodeURIComponent(c.email) +
          '">' + esc(c.email) + '</a>'
        : "";
    }
  }

  // LOAD DATA FROM BACKEND
  async function load() {
    try {
      const response = await fetch("/api/portfolio", {
        credentials: "include",
        cache: "no-store"
      });

      if (!response.ok) {
        throw new Error("HTTP " + response.status);
      }

      const data = await response.json();

      console.log("[portfolio] loaded successfully");

      render(data.content || {});

      if (window.renderProjects) {
        window.renderProjects(data.projects || []);
      }

    } catch (error) {
      console.error("[portfolio] load error:", error);

      const title = document.getElementById("hero-title");

      if (title) title.textContent = "My Portfolio";
    }
  }

  // CONTACT FORM
  const form = document.getElementById("contact-form");

  if (form) {
    form.addEventListener("submit", async (event) => {
      event.preventDefault();

      const status = document.getElementById("contact-status");
      const button = document.getElementById("contact-submit");

      const name = document.getElementById("c-name").value.trim();
      const email = document.getElementById("c-email").value.trim();
      const message = document.getElementById("c-message").value.trim();

      if (!name || !email || !message) {
        if (status) status.textContent = "Please fill in every field.";
        return;
      }

      button.disabled = true;
      button.textContent = "Sending...";

      try {
        const response = await fetch("/api/messages", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ name, email, message })
        });

        if (response.ok) {
          if (status) status.textContent =
            "Thanks! Your message was sent.";
          form.reset();
        } else {
          const data = await response.json().catch(() => ({}));
          if (status) status.textContent = data.error || "Failed.";
        }

      } catch (error) {
        if (status) status.textContent = "Network error.";
      } finally {
        button.disabled = false;
        button.textContent = "Send message";
      }
    });
  }

  // ==========================================
  // PREMIUM UI: DARK/LIGHT MODE
  // ==========================================

  function initializePremiumUI() {
    const themeButton = document.getElementById("theme-toggle");
    const menuButton = document.getElementById("menu-toggle");
    const navigation = document.getElementById("main-nav");

    const savedTheme = localStorage.getItem("portfolio-theme") || "dark";
    document.body.dataset.theme = savedTheme;

    function updateThemeButton() {
      if (!themeButton) return;

      themeButton.textContent =
        document.body.dataset.theme === "light" ? "☀️" : "🌙";

      themeButton.setAttribute(
        "aria-label",
        document.body.dataset.theme === "light"
          ? "Switch to dark mode"
          : "Switch to light mode"
      );
    }

    updateThemeButton();

    if (themeButton) {
      themeButton.addEventListener("click", () => {
        const newTheme =
          document.body.dataset.theme === "dark" ? "light" : "dark";

        document.body.dataset.theme = newTheme;
        localStorage.setItem("portfolio-theme", newTheme);
        updateThemeButton();
      });
    }

    if (menuButton && navigation) {
      menuButton.addEventListener("click", () => {
        const isOpen = navigation.classList.toggle("open");

        menuButton.textContent = isOpen ? "✕" : "☰";
        menuButton.setAttribute("aria-expanded", String(isOpen));
      });

      navigation.querySelectorAll("a").forEach(link => {
        link.addEventListener("click", () => {
          navigation.classList.remove("open");
          menuButton.textContent = "☰";
          menuButton.setAttribute("aria-expanded", "false");
        });
      });
    }
  }

  // INITIALIZE
  function initialize() {
    initializePremiumUI();
    load();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize);
  } else {
    initialize();
  }

})();
