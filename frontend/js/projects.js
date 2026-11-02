// frontend/js/projects.js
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
