(() => {
  const STORAGE_KEY = "mes-films-v1";
  const $ = (id) => document.getElementById(id);
  const rows = $("filmRows"), dialog = $("filmDialog"), form = $("filmForm");
  let films = loadFilms(), stars = 3, sortKey = "date", sortDirection = -1;
  let deferredInstallPrompt = null;

  function loadFilms() {
    try { const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"); return Array.isArray(data) ? data : []; }
    catch { return []; }
  }
  function save() { localStorage.setItem(STORAGE_KEY, JSON.stringify(films)); }
  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  }
  function formatDate(value) {
    if (!value) return "";
    const [y,m,d] = value.split("-");
    return `${d}/${m}/${y}`;
  }
  function render() {
    const sorted = [...films].sort((a,b) => {
      const av = a[sortKey], bv = b[sortKey];
      return (typeof av === "string" ? av.localeCompare(bv) : av - bv) * sortDirection;
    });
    rows.innerHTML = sorted.map(f => `
      <tr>
        <td>${formatDate(escapeHTML(f.date))}</td>
        <td><span class="film-title">${escapeHTML(f.title)}</span></td>
        <td><span class="stars" aria-label="${f.stars} sur 5">${"★".repeat(f.stars)}<span class="off">${"★".repeat(5-f.stars)}</span></span></td>
        <td><span class="score-pill">${Number(f.score).toLocaleString("fr-FR")} / 10</span></td>
        <td class="comment-cell">${escapeHTML(f.comment)}</td>
        <td><button class="delete-btn" data-delete="${escapeHTML(f.id)}" aria-label="Supprimer ${escapeHTML(f.title)}" title="Supprimer">×</button></td>
      </tr>`).join("");
    $("emptyState").hidden = films.length > 0;
    $("filmCount").textContent = films.length;
    $("resultCount").textContent = films.length ? `${films.length} film${films.length > 1 ? "s" : ""} enregistré${films.length > 1 ? "s" : ""}` : "Aucun film pour le moment";
    const avg = films.length ? films.reduce((sum,f) => sum + Number(f.score),0) / films.length : null;
    $("averageScore").textContent = avg === null ? "—" : `${avg.toLocaleString("fr-FR",{maximumFractionDigits:1})}/10`;
    document.querySelectorAll(".sort-btn").forEach(btn => {
      const active = btn.dataset.sort === sortKey;
      btn.querySelector(".sort-indicator").textContent = active ? (sortDirection === 1 ? "↑" : "↓") : "";
      btn.setAttribute("aria-label", `Trier par ${btn.dataset.sort}${active ? (sortDirection === 1 ? ", croissant" : ", décroissant") : ""}`);
    });
  }
  function setStars(value) {
    stars = value;
    document.querySelectorAll("#starPicker button").forEach(btn => {
      const active = Number(btn.dataset.star) <= stars;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(Number(btn.dataset.star) === stars));
    });
    $("starValue").textContent = `${stars} / 5`;
  }
  function openDialog() {
    form.reset(); stars = 3; setStars(stars);
    $("filmDate").value = new Date().toLocaleDateString("en-CA");
    $("filmScore").value = 7;
    dialog.showModal();
    $("filmTitle").focus();
  }
  $("addBtn").addEventListener("click", openDialog);
  $("emptyAddBtn").addEventListener("click", openDialog);
  $("closeDialog").addEventListener("click", () => dialog.close());
  $("cancelBtn").addEventListener("click", () => dialog.close());
  document.querySelectorAll("#starPicker button").forEach(btn => btn.addEventListener("click", () => setStars(Number(btn.dataset.star))));
  document.querySelectorAll(".sort-btn").forEach(btn => btn.addEventListener("click", () => {
    if (sortKey === btn.dataset.sort) sortDirection *= -1;
    else { sortKey = btn.dataset.sort; sortDirection = sortKey === "date" ? -1 : -1; }
    render();
  }));
  rows.addEventListener("click", event => {
    const btn = event.target.closest("[data-delete]");
    if (!btn) return;
    const film = films.find(f => f.id === btn.dataset.delete);
    if (!film || !confirm(`Supprimer « ${film.title} » de votre liste ?`)) return;
    films = films.filter(f => f.id !== film.id); save(); render();
  });
  form.addEventListener("submit", event => {
    event.preventDefault();
    const date = $("filmDate").value, title = $("filmTitle").value.trim();
    const score = Number($("filmScore").value);
    if (!date || !title || !Number.isFinite(score) || score < 0 || score > 10) return;
    films.push({id: (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`), date, title, stars, score, comment: $("filmComment").value.trim()});
    save(); render(); dialog.close();
  });
  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault(); deferredInstallPrompt = event; $("installBtn").hidden = false;
  });
  $("installBtn").addEventListener("click", async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null; $("installBtn").hidden = true;
  });
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(err => console.warn("Service worker non disponible", err)));
  }
  render();
})();