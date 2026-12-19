(() => {
  const APP_VERSION = "v7"; // identique à VERSION dans sw.js
  const STORAGE_KEY = "mes-films-v2", OLD_KEY = "mes-films-v1";
  const MAX_STARS = 4, MAX_SCORE = 5, TOP_N = 10;
  const $ = (id) => document.getElementById(id);
  const rows = $("filmRows"), dialog = $("filmDialog"), form = $("filmForm"), statsDialog = $("statsDialog"), optionsDialog = $("optionsDialog"), searchInput = $("searchInput");
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const fmt = (n, digits = 2) => Number(n).toLocaleString("fr-FR", { maximumFractionDigits: digits });
  const fold = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  let films = loadFilms(), stars = 0, editingId = null, sortKey = "date", sortDirection = -1;
  let deferredInstallPrompt = null;


  /* ---------- Stockage ---------- */
  function loadFilms() {
    try {
      const current = localStorage.getItem(STORAGE_KEY);
      if (current !== null) {
        const data = JSON.parse(current);
        return Array.isArray(data) ? data : [];
      }
      // Migration unique depuis l'ancien format (étoiles 1-5, note sur 10)
      const old = JSON.parse(localStorage.getItem(OLD_KEY) || "[]");
      if (!Array.isArray(old)) return [];
      const migrated = old.map(f => ({
        ...f,
        stars: clamp(Math.round(Number(f.stars) * MAX_STARS / 5) || 0, 0, MAX_STARS),
        score: clamp(Math.round(Number(f.score)) / 2 || 0, 0, MAX_SCORE)
      }));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
      return migrated;
    } catch { return []; }
  }
  function save() { localStorage.setItem(STORAGE_KEY, JSON.stringify(films)); }
  function newId() { return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`; }
  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  }
  function formatDate(value) {
    if (!value) return "";
    const [y, m, d] = value.split("-");
    return `${d}/${m}/${y}`;
  }
  const starsHTML = (n) => n < 0
    ? `<span class="red">★</span><span class="off">${"★".repeat(MAX_STARS - 1)}</span>`
    : `${"★".repeat(n)}<span class="off">${"★".repeat(MAX_STARS - n)}</span>`;
  const starsLabel = (n) => n < 0 ? "étoile rouge" : `${n} sur ${MAX_STARS}`;

  /* ---------- Liste principale ---------- */
  function render() {
    const terms = fold(searchInput.value).split(/\s+/).filter(Boolean);
    const visible = terms.length ? films.filter(f => { const t = fold(f.title); return terms.every(w => t.includes(w)); }) : films;
    const sorted = [...visible].sort((a, b) => {
      const av = a[sortKey], bv = b[sortKey];
      return (typeof av === "string" ? av.localeCompare(bv) : av - bv) * sortDirection;
    });
    rows.innerHTML = sorted.map(f => `
      <tr>
        <td>${formatDate(escapeHTML(f.date))}</td>
        <td><span class="film-title">${escapeHTML(f.title)}</span></td>
        <td><span class="score-pill">${fmt(f.score, 1)} / ${MAX_SCORE}</span></td>
        <td><span class="stars" aria-label="${starsLabel(f.stars)}">${starsHTML(f.stars)}</span></td>
        <td class="comment-cell">${escapeHTML(f.comment)}</td>
        <td><div class="row-actions"><button class="edit-btn" data-edit="${escapeHTML(f.id)}" aria-label="Modifier ${escapeHTML(f.title)}" title="Modifier">✎</button><button class="delete-btn" data-delete="${escapeHTML(f.id)}" aria-label="Supprimer ${escapeHTML(f.title)}" title="Supprimer">×</button></div></td>
      </tr>`).join("");
    $("emptyState").hidden = films.length > 0;
    $("searchBar").hidden = films.length === 0;
    $("noResults").hidden = films.length === 0 || sorted.length > 0;
    document.querySelectorAll(".sort-btn").forEach(btn => {
      const active = btn.dataset.sort === sortKey;
      btn.querySelector(".sort-indicator").textContent = active ? (sortDirection === 1 ? "↑" : "↓") : "";
      btn.setAttribute("aria-label", `Trier par ${btn.dataset.sort}${active ? (sortDirection === 1 ? ", croissant" : ", décroissant") : ""}`);
    });
  }

  /* ---------- Formulaire ---------- */
  function setStars(value) {
    stars = value;
    document.querySelectorAll("#starPicker button").forEach(btn => {
      const n = Number(btn.dataset.star);
      const active = n === 0 ? stars === 0 : n < 0 ? stars < 0 : n <= stars;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(n === stars));
    });
    $("starValue").textContent = stars < 0 ? "Étoile rouge" : `${stars} / ${MAX_STARS}`;
  }
  function openDialog(film) {
    editingId = film ? film.id : null;
    form.reset();
    $("dialogTitle").textContent = film ? "Modifier le film" : "Ajouter un film";
    if (film) {
      setStars(film.stars);
      $("filmDate").value = film.date;
      $("filmTitle").value = film.title;
      $("filmScore").value = film.score;
      $("filmComment").value = film.comment || "";
    } else {
      setStars(0);
      $("filmDate").value = new Date().toLocaleDateString("en-CA");
      $("filmScore").value = 3.5;
    }
    dialog.showModal();
    $("filmTitle").focus();
  }
  $("addBtn").addEventListener("click", () => openDialog());
  $("emptyAddBtn").addEventListener("click", () => openDialog());
  dialog.addEventListener("close", () => { editingId = null; });
  $("closeDialog").addEventListener("click", () => dialog.close());
  $("cancelBtn").addEventListener("click", () => dialog.close());
  document.querySelectorAll("#starPicker button").forEach(btn => btn.addEventListener("click", () => setStars(Number(btn.dataset.star))));
  document.querySelectorAll(".sort-btn").forEach(btn => btn.addEventListener("click", () => {
    if (sortKey === btn.dataset.sort) sortDirection *= -1;
    else { sortKey = btn.dataset.sort; sortDirection = -1; }
    render();
  }));
  rows.addEventListener("click", event => {
    const edit = event.target.closest("[data-edit]");
    if (edit) { const f = films.find(x => x.id === edit.dataset.edit); if (f) openDialog(f); return; }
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
    if (!date || !title || !Number.isFinite(score) || score < 0 || score > MAX_SCORE || (score * 2) % 1 !== 0) {
      alert("La note doit être comprise entre 0 et 5, par pas de 0,5.");
      return;
    }
    const comment = $("filmComment").value.trim();
    const existing = editingId && films.find(f => f.id === editingId);
    if (existing) Object.assign(existing, { date, title, stars, score, comment });
    else films.push({ id: newId(), date, title, stars, score, comment });
    save(); render(); dialog.close();
  });

  /* ---------- Statistiques ---------- */
  const mean = (list) => list.reduce((s, v) => s + Number(v), 0) / list.length;
  const byBest = (a, b) => b.score - a.score || b.stars - a.stars || b.date.localeCompare(a.date);

  function renderStats() {
    const body = $("statsBody");
    if (!films.length) {
      body.innerHTML = `<p class="stats-empty">Ajoutez quelques films pour voir apparaître vos statistiques.</p>`;
      return;
    }
    const best = [...films].sort(byBest)[0];
    const counts = Array.from({ length: MAX_SCORE * 2 + 1 }, (_, i) => films.filter(f => f.score === i / 2).length);
    const maxCount = Math.max(...counts, 1);

    const years = {};
    films.forEach(f => { (years[f.date.slice(0, 4)] ||= []).push(f); });
    const yearRows = Object.keys(years).sort().reverse().map((y, i) => {
      const list = years[y], top = [...list].sort(byBest).slice(0, TOP_N);
      return `<details class="year-row"${i === 0 ? " open" : ""}>
        <summary><strong>${escapeHTML(y)}</strong>
          <span class="year-meta">${list.length} film${list.length > 1 ? "s" : ""} · moyenne ${fmt(mean(list.map(f => f.score)), 2)} / ${MAX_SCORE}</span></summary>
        <ol class="top-list" aria-label="Top ${top.length} ${escapeHTML(y)}">${top.map((f, k) => `
          <li><span class="rk">${k + 1}</span>
            <span class="tt"><span class="film-title">${escapeHTML(f.title)}</span><span class="stars" aria-label="${starsLabel(f.stars)}">${starsHTML(f.stars)}</span></span>
            <span class="score-pill">${fmt(f.score, 1)} / ${MAX_SCORE}</span></li>`).join("")}
        </ol>
      </details>`;
    }).join("");

    body.innerHTML = `
      <div class="stats-grid">
        <div class="summary-card"><span class="summary-label">Films vus</span><strong>${films.length}</strong></div>
        <div class="summary-card"><span class="summary-label">Note moyenne</span><strong>${fmt(mean(films.map(f => f.score)), 2)}/${MAX_SCORE}</strong></div>
        <div class="summary-card"><span class="summary-label">Étoiles rouges</span><strong>${films.filter(f => f.stars < 0).length}</strong></div>
      </div>
      <div class="year-row best-row">
        <span class="year-label">Meilleur film, toutes années</span>
        <div class="year-top"><span class="film-title">${escapeHTML(best.title)}</span>
          <span class="score-pill">${fmt(best.score, 1)} / ${MAX_SCORE}</span>
          <span class="year-meta">${formatDate(escapeHTML(best.date))}</span></div>
      </div>
      <h3 class="stats-title">Répartition des notes</h3>
      <div class="dist" role="img" aria-label="Nombre de films par note">
        ${counts.map((c, i) => `<div class="dist-col"><span class="dist-count">${c || ""}</span><div class="dist-bar" style="height:${Math.round(c / maxCount * 80)}px"></div><span class="dist-label">${fmt(i / 2, 1)}</span></div>`).join("")}
      </div>
      <h3 class="stats-title">Top ${TOP_N} par année</h3>
      ${yearRows}`;
  }
  $("statsBtn").addEventListener("click", () => { renderStats(); statsDialog.showModal(); });
  $("closeStats").addEventListener("click", () => statsDialog.close());
  statsDialog.addEventListener("click", e => { if (e.target === statsDialog) statsDialog.close(); });
  $("optionsBtn").addEventListener("click", () => optionsDialog.showModal());
  $("closeOptions").addEventListener("click", () => optionsDialog.close());
  optionsDialog.addEventListener("click", e => { if (e.target === optionsDialog) optionsDialog.close(); });
  searchInput.addEventListener("input", render);

  /* ---------- Export / import CSV ---------- */
  function toCSV() {
    const quote = v => { v = String(v ?? ""); return /[";\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
    const lines = [["date", "titre", "etoiles", "note", "commentaire"]]
      .concat([...films].sort((a, b) => a.date.localeCompare(b.date))
        .map(f => [f.date, f.title, f.stars < 0 ? "rouge" : f.stars, String(f.score).replace(".", ","), f.comment]))
      .map(r => r.map(quote).join(";"));
    return "\ufeff" + lines.join("\r\n") + "\r\n";
  }
  function exportCSV() {
    const blob = new Blob([toCSV()], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `mes-films-${new Date().toLocaleDateString("en-CA")}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function detectDelimiter(text) {
    const first = text.split(/\r?\n/, 1)[0];
    const counts = { ";": 0, ",": 0, "\t": 0 };
    let inQ = false;
    for (const c of first) { if (c === '"') inQ = !inQ; else if (!inQ && c in counts) counts[c]++; }
    return Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0] || ";";
  }
  function parseCSV(text, d) {
    const out = []; let row = [], cell = "", inQ = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (inQ) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else inQ = false; }
        else cell += c;
      } else if (c === '"' && cell === "") inQ = true;
      else if (c === d) { row.push(cell); cell = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(cell); cell = ""; out.push(row); row = [];
      } else cell += c;
    }
    if (cell !== "" || row.length) { row.push(cell); out.push(row); }
    return out.filter(r => r.some(x => x.trim() !== ""));
  }
  function parseDate(s) {
    let y, m, d, r;
    if ((r = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s))) [, y, m, d] = r;
    else if ((r = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s))) [, d, m, y] = r;
    else return null;
    y = +y; m = +m; d = +d;
    const t = new Date(y, m - 1, d);
    if (t.getFullYear() !== y || t.getMonth() !== m - 1 || t.getDate() !== d) return null;
    return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }
  function importCSV(text) {
    text = text.replace(/^\ufeff/, "");
    const data = parseCSV(text, detectDelimiter(text));
    const norm = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
    const names = { date: ["date"], title: ["titre", "title", "film"], stars: ["etoiles", "etoile", "stars"], score: ["note", "score"], comment: ["commentaire", "comment", "avis"] };
    let idx = { date: 0, title: 1, stars: 2, score: 3, comment: 4 };
    if (data.length) {
      const head = data[0].map(norm);
      if (head.includes("date") || head.some(h => names.title.includes(h))) {
        idx = {};
        for (const k in names) idx[k] = head.findIndex(h => names[k].includes(h));
        data.shift();
      }
    }
    if (idx.date < 0 || idx.title < 0 || idx.score < 0) throw new Error("Colonnes « date », « titre » et « note » introuvables.");
    const key = f => [f.date, f.title.toLowerCase(), f.stars, f.score, f.comment].join("|");
    const known = new Set(films.map(key));
    let added = 0, duplicates = 0, skipped = 0;
    for (const r of data) {
      const g = k => idx[k] >= 0 ? (r[idx[k]] ?? "").trim() : "";
      const date = parseDate(g("date")), title = g("title").slice(0, 120);
      const score = Number(g("score").replace(",", "."));
      const sv = norm(g("stars"));
      const rawStars = ["rouge", "red", "r"].includes(sv) ? -1 : sv === "" ? 0 : Number(sv.replace(",", "."));
      if (!date || !title || g("score") === "" || !Number.isFinite(score) || score < 0 || score > MAX_SCORE || !Number.isFinite(rawStars)) { skipped++; continue; }
      const film = { id: newId(), date, title, stars: clamp(Math.round(rawStars), -1, MAX_STARS), score: Math.round(score * 2) / 2, comment: g("comment").slice(0, 1000) };
      if (known.has(key(film))) { duplicates++; continue; }
      known.add(key(film)); films.push(film); added++;
    }
    if (added) { save(); render(); }
    return { added, duplicates, skipped };
  }
  $("exportBtn").addEventListener("click", () => {
    if (!films.length) { alert("Aucun film à exporter pour le moment."); return; }
    exportCSV(); optionsDialog.close();
  });
  $("importBtn").addEventListener("click", () => { optionsDialog.close(); $("importFile").click(); });
  $("importFile").addEventListener("change", async event => {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    try {
      const { added, duplicates, skipped } = importCSV(await file.text());
      const parts = [`${added} film${added > 1 ? "s" : ""} importé${added > 1 ? "s" : ""}`];
      if (duplicates) parts.push(`${duplicates} doublon${duplicates > 1 ? "s" : ""} ignoré${duplicates > 1 ? "s" : ""}`);
      if (skipped) parts.push(`${skipped} ligne${skipped > 1 ? "s" : ""} invalide${skipped > 1 ? "s" : ""} ignorée${skipped > 1 ? "s" : ""}`);
      alert(parts.join(", ") + ".");
    } catch (err) {
      alert(`Import impossible : ${err.message}`);
    }
  });

  /* ---------- Installation PWA ---------- */
  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault(); deferredInstallPrompt = event; $("installBtn").hidden = false;
  });
  $("installBtn").addEventListener("click", async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null; $("installBtn").hidden = true;
  });
  /* ---------- Version et mise à jour ---------- */
  function showVersion() {
    const el = $("versionInfo");
    el.textContent = `Version ${APP_VERSION}`;
    if (window.caches) caches.keys().then(keys => {
      const mine = keys.find(k => k.startsWith("mes-films-cache-"));
      if (mine) el.textContent = `Version ${APP_VERSION} · cache ${mine.replace("mes-films-cache-", "")}`;
    }).catch(() => {});
  }
  $("optionsBtn").addEventListener("click", showVersion);
  $("updateBtn").addEventListener("click", async () => {
    try {
      if ("serviceWorker" in navigator) (await navigator.serviceWorker.getRegistrations()).forEach(r => r.unregister());
      if (window.caches) (await caches.keys()).forEach(k => caches.delete(k));
    } catch {}
    setTimeout(() => location.reload(), 300); // vos films (stockés sur l'appareil) ne sont pas touchés
  });
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (hadController && !reloaded) { reloaded = true; location.reload(); } // nouvelle version : rechargement automatique
    });
    window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" })
      .then(reg => reg.update()).catch(err => console.warn("Service worker non disponible", err)));
  }
  setStars(stars);
  render();
})();
