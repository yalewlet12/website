// frontend/js/main.js
(function () {
  function esc(s) {
    return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")
      .replace(/"/g,"&quot;").replace(/'/g,"&#039;");
  }
  function renderSocial(links) {
    const box = document.getElementById("social-links");
    if (!box) return;
    box.innerHTML = "";
    if (!Array.isArray(links)) return;
    links.forEach(l => {
      if (!l || !l.url) return;
      const a = document.createElement("a");
      a.href = l.url; a.target = "_blank"; a.rel = "noopener noreferrer";
      a.className = "social-link"; a.textContent = l.label || "Link";
      box.appendChild(a);
    });
  }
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
      const range = [it.start, it.end].filter(Boolean).join(" \u2013 ");
      d.innerHTML =
        '<div class="timeline-header"><strong>' + esc(it.title || "") + '</strong>' +
        (range ? '<span class="timeline-range">' + esc(range) + '</span>' : '') + '</div>' +
        (it.org ? '<div class="timeline-org">' + esc(it.org) + '</div>' : '') +
        (it.description ? '<p>' + esc(it.description) + '</p>' : '');
      box.appendChild(d);
    });
  }
  function render(c) {
    c = c || {};
    const t = document.getElementById("hero-title");
    const s = document.getElementById("hero-subtitle");
    if (t) t.textContent = c.heroTitle || c.title || "My Portfolio";
    if (s) s.textContent = c.heroSubtitle || c.subtitle || "Full-Stack Developer";
    const av = document.getElementById("hero-avatar");
    if (av) { if (c.avatar) { av.src = c.avatar; av.alt = c.heroTitle || "Profile photo"; av.hidden = false; } else av.hidden = true; }
    renderSocial(c.links);
    const ab = document.getElementById("about-text"); if (ab) ab.textContent = c.about || "";
    const sl = document.getElementById("skills-list");
    if (sl) {
      sl.innerHTML = "";
      (Array.isArray(c.skills) ? c.skills : []).forEach(sk => {
        const li = document.createElement("li"); li.textContent = sk; sl.appendChild(li);
      });
    }
    renderTimeline("experience-list", c.experience, "No experience listed yet.");
    renderTimeline("education-list",  c.education,  "No education listed yet.");
    const ct = document.getElementById("contact-text");
    if (ct) {
      ct.innerHTML = c.email
        ? '<a href="mailto:' + encodeURIComponent(c.email) + '">' + esc(c.email) + '</a>'
        : "";
    }
  }
  async function load() {
    try {
      const r = await fetch("/api/portfolio", { credentials: "include", cache: "no-store" });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const data = await r.json();
      console.log("[portfolio] loaded", data);
      render(data.content);
      if (window.renderProjects) window.renderProjects(data.projects || []);
    } catch (e) {
      console.error("[portfolio] load error", e);
      const t = document.getElementById("hero-title");
      if (t) t.textContent = "My Portfolio";
    }
  }
  const form = document.getElementById("contact-form");
  if (form) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const st = document.getElementById("contact-status");
      const btn = document.getElementById("contact-submit");
      const name = document.getElementById("c-name").value.trim();
      const email = document.getElementById("c-email").value.trim();
      const message = document.getElementById("c-message").value.trim();
      if (!name || !email || !message) { st.textContent = "Please fill in every field."; st.style.color = "#fca5a5"; return; }
      btn.disabled = true; btn.textContent = "Sending...";
      try {
        const r = await fetch("/api/messages", {
          method: "POST", headers: { "Content-Type": "application/json" },
          credentials: "include", body: JSON.stringify({ name, email, message })
        });
        if (r.ok) { st.textContent = "Thanks! Your message was sent."; st.style.color = "#86efac"; form.reset(); }
        else { const d = await r.json().catch(() => ({})); st.textContent = d.error || "Failed."; st.style.color = "#fca5a5"; }
      } catch { st.textContent = "Network error."; st.style.color = "#fca5a5"; }
      finally { btn.disabled = false; btn.textContent = "Send message"; }
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", load);
  else load();
})();
