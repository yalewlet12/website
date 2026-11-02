// backend/write-frontend-final.js — rewrite frontend to match the confirmed API.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'frontend');

const files = {

'index.html': `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>My Portfolio</title>
  <link rel="stylesheet" href="/css/style.css" />
</head>
<body>
  <header class="nav">
    <a class="logo" href="/">My Portfolio</a>
    <nav>
      <a href="#hero">Home</a>
      <a href="#about">About</a>
      <a href="#skills">Skills</a>
      <a href="#experience">Experience</a>
      <a href="#education">Education</a>
      <a href="#projects">Projects</a>
      <a href="#contact">Contact</a>
    </nav>
  </header>

  <section id="hero" class="hero">
    <img id="hero-avatar" class="hero-avatar" src="" alt="" hidden />
    <h1 id="hero-title">Loading&hellip;</h1>
    <p id="hero-subtitle"></p>
    <div id="social-links" class="social-links"></div>
  </section>

  <section id="about" class="section"><h2>About</h2><p id="about-text"></p></section>
  <section id="skills" class="section"><h2>Skills</h2><ul id="skills-list" class="skills-list"></ul></section>
  <section id="experience" class="section"><h2>Experience</h2><div id="experience-list" class="timeline"></div></section>
  <section id="education" class="section"><h2>Education</h2><div id="education-list" class="timeline"></div></section>
  <section id="projects" class="section"><h2>Projects</h2><div id="projects-list" class="project-grid"><p class="empty">Loading&hellip;</p></div></section>

  <section id="contact" class="section">
    <h2>Contact</h2>
    <p id="contact-text"></p>
    <form id="contact-form" class="contact-form" novalidate>
      <label for="c-name">Your name</label>
      <input id="c-name" type="text" required />
      <label for="c-email">Your email</label>
      <input id="c-email" type="email" required />
      <label for="c-message">Message</label>
      <textarea id="c-message" rows="4" required></textarea>
      <button type="submit" id="contact-submit">Send message</button>
      <p id="contact-status" class="status" role="status"></p>
    </form>
  </section>

  <footer class="footer"><p>&copy; 2026 My Portfolio.</p></footer>

  <script src="/js/projects.js"></script>
  <script src="/js/main.js"></script>
</body>
</html>
`,

'js/main.js': `// frontend/js/main.js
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
      const range = [it.start, it.end].filter(Boolean).join(" \\u2013 ");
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
`,

'js/projects.js': `// frontend/js/projects.js
(function () {
  function esc(s) {
    return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")
      .replace(/"/g,"&quot;").replace(/'/g,"&#039;");
  }
  window.renderProjects = function (projects) {
    const c = document.getElementById("projects-list");
    if (!c) return;
    c.innerHTML = "";
    if (!projects || !projects.length) { c.innerHTML = '<p class="empty">No projects published yet.</p>'; return; }
    projects.forEach(p => {
      const card = document.createElement("article");
      card.className = "project-card";
      const img = p.image ? '<img src="' + esc(p.image) + '" alt="' + esc(p.title) + '" />' : "";
      const techs = Array.isArray(p.technologies) ? p.technologies : [];
      const techHtml = techs.map(t => '<span class="tech">' + esc(t) + '</span>').join("");
      const link = p.project_url ? '<a class="project-link" href="' + esc(p.project_url) + '" target="_blank" rel="noopener noreferrer">View project &rarr;</a>' : "";
      card.innerHTML = img + '<div class="project-body"><h3>' + esc(p.title) + '</h3><p>' + esc(p.description || "") + '</p><div class="techs">' + techHtml + '</div>' + link + '</div>';
      c.appendChild(card);
    });
  };
})();
`,

'css/style.css': `*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;background:#0f172a;color:#e2e8f0;line-height:1.6}
a{color:#38bdf8;text-decoration:none}a:hover{text-decoration:underline}
.nav{display:flex;align-items:center;justify-content:space-between;padding:1rem 2rem;background:#1e293b;border-bottom:1px solid #334155;position:sticky;top:0;z-index:10;flex-wrap:wrap}
.nav .logo{font-weight:700;color:#f1f5f9;font-size:1.1rem}
.nav nav a{margin-left:1.25rem;color:#cbd3e1;font-weight:500;font-size:.95rem}
.hero{padding:5rem 2rem 4rem;text-align:center;background:radial-gradient(circle at top,#1e293b 0%,#0f172a 70%)}
.hero-avatar{width:140px;height:140px;border-radius:50%;object-fit:cover;border:3px solid #38bdf8;margin:0 auto 1rem;display:block}
.hero h1{font-size:2.5rem;margin:0 0 .5rem;color:#f1f5f9}.hero p{font-size:1.15rem;color:#94a3b8;margin-bottom:1.25rem}
.social-links{display:flex;flex-wrap:wrap;gap:.5rem;justify-content:center}
.social-link{display:inline-block;padding:.4rem .85rem;background:#1e293b;border:1px solid #334155;border-radius:999px;font-size:.875rem;color:#38bdf8}
.social-link:hover{background:#334155;text-decoration:none}
.section{padding:3rem 2rem;max-width:1000px;margin:0 auto}
.section h2{font-size:1.6rem;margin-bottom:1rem;color:#f1f5f9}
.skills-list{display:flex;flex-wrap:wrap;gap:.5rem;list-style:none;padding:0;margin:0}
.skills-list li{padding:.4rem .8rem;background:#1e293b;border:1px solid #334155;border-radius:999px;font-size:.875rem}
.timeline{display:flex;flex-direction:column;gap:1rem}
.timeline-item{background:#1e293b;border:1px solid #334155;border-left:3px solid #38bdf8;border-radius:8px;padding:1rem 1.25rem}
.timeline-header{display:flex;justify-content:space-between;gap:1rem;align-items:baseline;flex-wrap:wrap}
.timeline-header strong{color:#f1f5f9;font-size:1.05rem}
.timeline-range{color:#94a3b8;font-size:.85rem}
.timeline-org{color:#38bdf8;font-size:.9rem;margin-top:.15rem}
.timeline-item p{margin:.5rem 0 0;color:#cbd3e1;font-size:.95rem}
.project-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:1.5rem}
.project-card{background:#1e293b;border:1px solid #334155;border-radius:12px;overflow:hidden;display:flex;flex-direction:column}
.project-card img{width:100%;height:160px;object-fit:cover;display:block}
.project-body{padding:1rem;flex:1;display:flex;flex-direction:column}
.project-body h3{margin:0 0 .5rem;color:#f1f5f9;font-size:1.1rem}
.project-body p{margin:0 0 .75rem;color:#cbd3e1;font-size:.95rem}
.techs{display:flex;flex-wrap:wrap;gap:.35rem;margin-top:auto}
.tech{padding:.25rem .6rem;background:#0f172a;border:1px solid #334155;border-radius:999px;font-size:.75rem;color:#38bdf8}
.project-link{display:inline-block;margin-top:.75rem;font-size:.875rem}
.empty{color:#94a3b8;font-style:italic}
.contact-form{margin-top:1.5rem;max-width:480px;display:flex;flex-direction:column;gap:.75rem}
.contact-form label{font-size:.9rem;color:#cbd3e1}
.contact-form input,.contact-form textarea{width:100%;padding:.7rem .85rem;font-size:1rem;color:#f1f5f9;background:#0f172a;border:1px solid #334155;border-radius:8px;outline:none}
.contact-form input:focus,.contact-form textarea:focus{border-color:#38bdf8}
.contact-form button{padding:.8rem;font-size:1rem;font-weight:600;color:#0f172a;background:#38bdf8;border:none;border-radius:8px;cursor:pointer}
.contact-form button:hover{background:#0ea5e9}.contact-form button:disabled{opacity:.6;cursor:not-allowed}
.status{font-size:.9rem;min-height:1.2em}
.footer{text-align:center;padding:2rem;color:#94a3b8;border-top:1px solid #334155;font-size:.875rem}
@media(max-width:700px){.nav{padding:.75rem 1rem;flex-direction:column;gap:.5rem;align-items:flex-start}.nav nav a{margin-left:0;margin-right:.9rem}.hero{padding:3rem 1rem 2rem}.hero h1{font-size:1.9rem}.section{padding:2rem 1rem}}
`
};

for (const [rel, content] of Object.entries(files)) {
  const full = path.join(root, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, 'utf8');
  console.log('[written]', rel, '(' + content.length + ' bytes)');
}
console.log('Done. Restart server, then Ctrl+Shift+R on http://localhost:5000/');