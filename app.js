// Lernapp — offline flashcards for school and university.
// Cards come from two places:
//   1. data/*.json in the repo (written by Claude, read-only in the app, refreshed on every start)
//   2. cards you create in the app (stored on this device in IndexedDB)
// Learning progress is always local and is never touched by repo updates.
"use strict";
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const uid = () => "l" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const pad = (n) => String(n).padStart(2, "0");
  const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const parseDay = (k) => { const [y, m, d] = String(k).split("-").map(Number); return new Date(y, (m || 1) - 1, d || 1); };
  const daysUntil = (k) => Math.round((parseDay(k) - parseDay(todayKey())) / 86400000);
  const MON = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
  const fmtLong = (k) => k ? parseDay(k).toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" }) : "ohne Datum";
  const countdown = (k) => {
    if (!k) return "";
    const n = daysUntil(k);
    return n < 0 ? "vorbei" : n === 0 ? "heute" : n === 1 ? "morgen" : `in ${n} Tagen`;
  };
  const opts = (list, cur) => list.map((o) => `<option value="${esc(o.v)}"${String(o.v) === String(cur) ? " selected" : ""}>${esc(o.l)}</option>`).join("");
  const COLORS = ["#f97316", "#f59e0b", "#ef4444", "#ec4899", "#a855f7", "#3b82f6", "#14b8a6", "#22c55e", "#84cc16", "#94a3b8"];
  const TYPES = { qa: "Frage → Antwort", hint: "Frage → Tipp", text: "Text / Wort" };

  // ---------- icons ----------
  const P = {
    book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21V5"/><path d="M8 7h7"/>',
    play: '<path d="M7 4v16l13-8z"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    chevron: '<path d="M9 5l7 7-7 7"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    x: '<path d="M7 7l10 10M17 7L7 17"/>',
    bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 6"/><path d="M20 4v7h-7"/>',
    download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    upload: '<path d="M12 16V5M7 10l5-5 5 5M5 20h14"/>',
    cards: '<rect x="6" y="3" width="13" height="16" rx="2"/><path d="M4 7v12a2 2 0 0 0 2 2h10"/>',
    note: '<path d="M5 4h10l4 4v12H5z"/><path d="M14 4v5h5M8 13h8M8 17h5"/>',
    star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z"/>',
    fire: '<path d="M12 3s5 4.5 5 9.5A5 5 0 0 1 7 12.5C7 10 9 9 9 9s0 3 2 3c0-4 1-9 1-9z"/>'
  };
  const ico = (n) => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || ""}</svg>`;
  document.querySelectorAll("[data-icon]").forEach((el) => (el.innerHTML = ico(el.dataset.icon)));

  // ---------- text with formulas ----------
  // Plain text, **bold**, line breaks kept; formulas with $…$, $$…$$, \(…\) or \[…\] are rendered by KaTeX.
  const fmt = (s) => esc(String(s ?? "").replace(/\$\$\s*\n/g, () => "$$").replace(/\n\s*\$\$/g, () => "$$")).replace(/\*\*([^*]+?)\*\*/g, "<b>$1</b>");
  function math(root) {
    if (!root || !window.renderMathInElement) return;
    try {
      window.renderMathInElement(root, {
        delimiters: [
          { left: "$$", right: "$$", display: true }, { left: "\\[", right: "\\]", display: true },
          { left: "$", right: "$", display: false }, { left: "\\(", right: "\\)", display: false }
        ],
        throwOnError: false, ignoredTags: ["script", "noscript", "style", "textarea", "pre", "code", "option", "select", "input"]
      });
    } catch {}
  }
  const imgSrc = (p) => !p ? "" : /^(data:|https?:|blob:)/.test(p) ? p : "data/" + p.replace(/^\.?\/?(data\/)?/, "");
  const img = (p, cls = "card-img") => p ? `<img class="${cls}" src="${esc(imgSrc(p))}" alt="" loading="lazy">` : "";

  // ---------- storage ----------
  const idb = {
    db: null,
    open() {
      return new Promise((res, rej) => {
        const r = indexedDB.open("lernapp", 1);
        r.onupgradeneeded = () => r.result.createObjectStore("kv");
        r.onsuccess = () => { this.db = r.result; res(); };
        r.onerror = () => rej(r.error);
      });
    },
    req(mode, fn) {
      return new Promise((res, rej) => {
        const t = this.db.transaction("kv", mode); const q = fn(t.objectStore("kv"));
        t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error);
      });
    },
    get(k) { return this.req("readonly", (o) => o.get(k)); },
    put(k, v) { return this.req("readwrite", (o) => o.put(v, k)); }
  };
  const fresh = () => ({ v: 1, subjects: [], exams: [], cards: [], progress: {}, hidden: [], marked: [], notes: {}, days: {}, settings: { repeat: true } });
  let S = fresh();
  let R = { subjects: [], exams: [], cards: [], errors: [], loaded: 0, ok: false };
  let saveT = null;
  function save(now) {
    clearTimeout(saveT);
    const run = () => idb.put("state", S).catch(() => toast("Speichern fehlgeschlagen"));
    if (now) run(); else saveT = setTimeout(run, 300);
  }

  // ---------- repo data ----------
  async function getJson(url) {
    const r = await fetch(url, { cache: "no-cache" });
    if (!r.ok) throw new Error(r.status);
    return r.json();
  }
  function ingest(j, out) {
    if (!j || !j.id) throw new Error("id fehlt");
    const sid = String(j.id), sk = "rs:" + sid;
    out.subjects.push({ key: sk, id: sid, name: j.name || sid, color: j.color || COLORS[out.subjects.length % COLORS.length], src: "repo" });
    for (const x of j.exams || []) out.exams.push({ key: `rx:${sid}:${x.id}`, id: x.id, subject: sk, title: x.title || "Klassenarbeit", date: x.date || "", topic: x.topic || "", src: "repo" });
    for (const c of j.cards || []) {
      const ex = Array.isArray(c.exams) ? c.exams : c.exam ? [c.exam] : [];
      out.cards.push({
        key: `rc:${sid}:${c.id}`, id: c.id, subject: sk, type: TYPES[c.type] ? c.type : c.back ? "qa" : c.hint ? "hint" : "text",
        front: c.front || "", back: c.back || "", hint: c.hint || "", image: c.image || "", backImage: c.backImage || "", explain: c.explain || "",
        exams: ex.map((e) => `rx:${sid}:${e}`), src: "repo"
      });
    }
  }
  async function loadRepo() {
    const out = { subjects: [], exams: [], cards: [], errors: [], loaded: Date.now(), ok: true };
    try {
      const idx = await getJson("data/faecher.json");
      await Promise.all((idx.files || []).map(async (f) => {
        try { const j = await getJson("data/" + f); const part = { subjects: [], exams: [], cards: [] }; ingest(j, part); out[f] = part; }
        catch { out.errors.push(f); }
      }));
      for (const f of idx.files || []) if (out[f]) { out.subjects.push(...out[f].subjects); out.exams.push(...out[f].exams); out.cards.push(...out[f].cards); delete out[f]; }
    } catch { out.ok = false; }
    R = out;
  }

  // ---------- model ----------
  const subjects = () => [...R.subjects, ...S.subjects];
  const exams = () => [...R.exams, ...S.exams];
  const cards = () => [...R.cards, ...S.cards];
  const subjBy = (k) => subjects().find((s) => s.key === k);
  const examBy = (k) => exams().find((e) => e.key === k);
  const cardBy = (k) => cards().find((c) => c.key === k);
  const visible = (c) => !S.hidden.includes(c.key);
  const isMarked = (c) => (S.marked || []).includes(c.key);
  const markedCards = () => cards().filter(isMarked);
  const noteOf = (c) => (S.notes || {})[c.key] || { q: "", a: "" };
  const hasNote = (c) => { const n = noteOf(c); return !!((n.q || "").trim() || (n.a || "").trim()); };
  const noteBox = (txt, label = "Deine Notiz") => (txt || "").trim() ? `<div class="note-box"><h4>${ico("note")} ${label}</h4><div class="rich">${fmt(txt)}</div></div>` : "";
  const noteLabels = (c) => c.type === "qa" ? ["Notiz zur Frage", "Notiz zur Antwort"] : c.type === "hint" ? ["Notiz zur Frage", "Notiz zum Tipp / Ergebnis"] : ["Notiz", "Zweite Notiz"];
  function noteDone(k) {
    const back = ui.noteBack, d = ui.noteDraft; ui.noteBack = ""; ui.noteDraft = null;
    closeSheet(); render();
    if (back === "cardView" && cardBy(k)) cardView(cardBy(k));
    else if (back === "card" && d) { ui.draft = d; cardSheet(); }
  }
  function noteSheet(key) {
    const c = cardBy(key); if (!c) return; const n = noteOf(c); const [l1, l2] = noteLabels(c);
    openSheet(`<h3>${ico("note")} Notizen zur Karte</h3>
      <div class="preview rich" style="font-weight:600">${fmt(c.front)}</div>
      <label class="field"><span>${l1}</span><textarea id="noteQ" placeholder="z. B. Eselsbrücke, worauf achten …">${esc(n.q || "")}</textarea></label>
      <label class="field"><span>${l2}</span><textarea id="noteA" placeholder="z. B. eigene Erklärung, Rechenweg …">${esc(n.a || "")}</textarea></label>
      <div class="muted small">Formeln gehen wie in Karten mit $…$, fett mit **…**.</div>
      <button class="btn primary block" data-act="saveNote" data-k="${esc(key)}">Notizen speichern</button>
      ${hasNote(c) ? `<button class="btn ghost danger block" data-act="delNote" data-k="${esc(key)}">Notizen löschen</button>` : ""}`, "note");
    setTimeout(() => $("#noteQ") && $("#noteQ").focus(), 60);
  }
  const starBtn = (c, cls = "") => `<button class="star-btn ${isMarked(c) ? "on" : ""} ${cls}" data-act="toggleMark" data-k="${esc(c.key)}" aria-pressed="${isMarked(c)}" aria-label="${isMarked(c) ? "Markierung entfernen" : "Karte markieren"}" title="Markieren (M)">${ico("star")}</button>`;
  const status = (c) => { const p = S.progress[c.key]; return !p ? "new" : p.ok ? "ok" : "bad"; };
  const examsOf = (sk) => exams().filter((e) => e.subject === sk).sort((a, b) => (a.date || "9").localeCompare(b.date || "9"));
  const cardsIn = (sk, ek) => cards().filter((c) => (!sk || c.subject === sk) && (!ek || c.exams.includes(ek)));
  function stats(list) {
    const l = list.filter(visible); const s = { n: l.length, ok: 0, bad: 0, neu: 0 };
    for (const c of l) { const t = status(c); if (t === "ok") s.ok++; else if (t === "bad") s.bad++; else s.neu++; }
    s.pct = s.n ? Math.round((s.ok / s.n) * 100) : 0;
    return s;
  }
  const statBar = (s) => `<div class="bar"><i class="ok" style="width:${s.n ? (s.ok / s.n) * 100 : 0}%"></i><i class="bd" style="width:${s.n ? (s.bad / s.n) * 100 : 0}%"></i></div>`;
  const nextExam = (sk) => examsOf(sk).find((e) => e.date && daysUntil(e.date) >= 0);
  function streak() {
    let n = 0; const d = new Date();
    if (!S.days[todayKey()]) d.setDate(d.getDate() - 1);
    for (;;) { const k = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; if (!S.days[k]) break; n++; d.setDate(d.getDate() - 1); }
    return n;
  }

  // ---------- ui shell ----------
  const ui = { tab: "faecher", subj: "", cardFilter: "", learn: { subject: "", exam: "", mode: "weak" }, session: null, draft: null, sheetKind: null };
  function setTop(title, action = "", left = "") { $("#viewTitle").textContent = title; $("#topAction").innerHTML = action; $("#topLeft").innerHTML = left; }
  function render() {
    document.querySelectorAll(".tab").forEach((b) => b.classList.toggle("active", b.dataset.tab === ui.tab));
    const inSession = ui.tab === "lernen" && !!ui.session;
    document.body.classList.toggle("in-session", inSession);
    $("#answerBar").hidden = !inSession;
    ({ faecher: vSubjects, lernen: vLearn, termine: vExams, mehr: vMore })[ui.tab]();
    math($("#view"));
  }
  function go(tab) { if (tab === ui.tab && tab === "faecher") ui.subj = ""; ui.tab = tab; render(); window.scrollTo(0, 0); }
  function openSheet(html, kind = null) {
    const wasClosed = $("#sheet").hidden;
    $("#sheetBody").innerHTML = html; $("#sheet").hidden = false; document.body.style.overflow = "hidden";
    ui.sheetKind = kind; math($("#sheetBody"));
    if (wasClosed) $(".sheet-panel").scrollTop = 0;
  }
  function closeSheet() { $("#sheet").hidden = true; $("#sheetBody").innerHTML = ""; document.body.style.overflow = ""; ui.draft = null; ui.sheetKind = null; }
  // Swipe the sheet down to close it (only when its content is scrolled to the top).
  (() => {
    const panel = $(".sheet-panel"); let y0 = null, dy = 0;
    panel.addEventListener("touchstart", (e) => {
      if (panel.scrollTop > 0 || e.target.closest("select, input, textarea")) { y0 = null; return; }
      y0 = e.touches[0].clientY; dy = 0;
    }, { passive: true });
    panel.addEventListener("touchmove", (e) => {
      if (y0 == null) return; dy = e.touches[0].clientY - y0;
      if (dy > 0) { e.preventDefault(); panel.style.transition = "none"; panel.style.transform = `translateY(${dy}px)`; }
    }, { passive: false });
    const end = () => {
      if (y0 == null) return; y0 = null;
      panel.style.transition = "transform .2s ease-out"; panel.style.transform = "";
      if (dy > 100) closeSheet();
      dy = 0;
    };
    panel.addEventListener("touchend", end); panel.addEventListener("touchcancel", end);
  })();
  let toastT = null;
  function toast(msg) { const t = $("#toast"); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 2400); }
  // Two-tap confirm for destructive buttons.
  function armed(el, label) {
    if (el.dataset.armed) return true;
    el.dataset.armed = "1"; const old = el.innerHTML; el.innerHTML = label || "Nochmal tippen zum Bestätigen";
    setTimeout(() => { if (el.isConnected) { delete el.dataset.armed; el.innerHTML = old; } }, 3500);
    return false;
  }

  // ---------- FÄCHER ----------
  function vSubjects() {
    if (ui.subj === "@marked") return vMarked();
    if (ui.subj && subjBy(ui.subj)) return vSubject(subjBy(ui.subj));
    ui.subj = "";
    setTop("Fächer", `<button class="icon-btn accent" data-act="newSubject" aria-label="Fach anlegen">${ico("plus")}</button>`);
    const list = subjects();
    const st = streak(), today = S.days[todayKey()] || 0;
    const head = `<section class="card"><div class="row">
        <div class="grow"><b style="font-size:17px">${today ? `Heute ${today} Karten gelernt` : "Heute noch nicht gelernt"}</b>
        <div class="muted small">${st ? `${st} ${st === 1 ? "Tag" : "Tage"} in Folge` : "Lerne heute, um eine Serie zu starten"}</div></div>
        <span class="chip" style="font-size:14px">${ico("fire")} ${st}</span></div>
        <button class="btn primary block" data-act="quickLearn">${ico("play")} Jetzt lernen</button></section>`;
    const soon = exams().filter((e) => e.date && daysUntil(e.date) >= 0 && daysUntil(e.date) <= 14).sort((a, b) => a.date.localeCompare(b.date));
    const soonHtml = soon.length ? `<section class="stack"><h2 class="section-title">Bald dran</h2><div class="list">${soon.map(examRow).join("")}</div></section>` : "";
    const body = list.length ? `<div class="subj-list">${list.map((s) => {
      const k = stats(cardsIn(s.key)); const nx = nextExam(s.key);
      return `<button class="subj" style="--c:${esc(s.color)}" data-act="openSubject" data-k="${esc(s.key)}">
        <div class="row"><b class="grow ellipsis">${esc(s.name)}</b>${ico("chevron")}</div>
        <div class="muted small">${k.n} Karten · ${k.pct}% gewusst${nx ? ` · ${esc(nx.title)} ${countdown(nx.date)}` : ""}</div>${statBar(k)}</button>`;
    }).join("")}</div>`
      : `<div class="empty"><b>Noch keine Fächer</b>Lege dein erstes Fach an, z. B. Mathe oder Englisch. Claude kann dir Fächer und Karten auch direkt einfügen.<button class="btn primary" data-act="newSubject">${ico("plus")} Fach anlegen</button></div>`;
    const mk = markedCards().length;
    const markHtml = `<section class="stack"><h2 class="section-title">Markiert</h2><button class="subj marked" data-act="openMarked">
        <div class="row"><span class="star-ico">${ico("star")}</span><b class="grow">Markierte Karten</b><span class="chip star">${mk}</span>${ico("chevron")}</div>
        <div class="muted small">${mk ? "Deine besonders wichtigen Karten an einem Ort, auch zum Lernen." : "Noch keine. Tippe beim Lernen oder in einer Karte auf den Stern."}</div></button></section>`;
    $("#view").innerHTML = head + soonHtml + markHtml + `<section class="stack"><h2 class="section-title">Deine Fächer</h2>${body}</section>`;
  }
  function vMarked() {
    setTop("Markiert", "", `<button class="icon-btn" data-act="back" aria-label="Zurück">${ico("back")}</button>`);
    const all = markedCards(); const k = stats(all);
    $("#view").innerHTML = all.length ? `<section class="card hero" style="--c:var(--gold)">
        <div class="kpis"><div class="kpi"><b>${k.n}</b><span>markiert</span></div><div class="kpi"><b style="color:var(--good)">${k.ok}</b><span>gewusst</span></div><div class="kpi"><b style="color:var(--bad)">${k.bad}</b><span>nicht gewusst</span></div></div>
        ${statBar(k)}
        <button class="btn primary block" data-act="learnMarked">${ico("play")} Markierte lernen</button></section>
      <section class="stack"><h2 class="section-title">Karten</h2><div class="list">${all.map(cardRow).join("")}</div></section>`
      : `<div class="empty"><b>Noch keine markierten Karten</b>Tippe beim Lernen oben auf der Karte auf den Stern (am PC Taste M) oder öffne eine Karte im Fach und tippe auf „Markieren“.</div>`;
  }
  function examRow(e) {
    const s = subjBy(e.subject) || {}; const k = stats(cardsIn(e.subject, e.key)); const past = e.date && daysUntil(e.date) < 0;
    const d = e.date ? parseDay(e.date) : null;
    return `<button class="item" data-act="openExam" data-k="${esc(e.key)}">
      <div class="exam-date ${past ? "past" : ""}">${d ? `<b>${d.getDate()}</b><small>${MON[d.getMonth()]}</small>` : "<small>offen</small>"}</div>
      <div class="txt"><b class="ellipsis">${esc(e.title)}</b>
        <div class="muted small ellipsis"><span class="dot" style="--c:${esc(s.color || "")};width:8px;height:8px"></span> ${esc(s.name || "")}${e.topic ? " · " + esc(e.topic) : ""}</div>
        <div class="row small"><span class="muted">${countdown(e.date) || "kein Datum"} · ${k.n} Karten</span>${k.n ? `<span class="chip ${k.pct >= 80 ? "good" : "plain"}">${k.pct}%</span>` : ""}</div></div>${ico("chevron")}</button>`;
  }
  function cardRow(c) {
    const t = status(c); const hid = !visible(c); const s = subjBy(c.subject) || {};
    const exs = c.exams.map(examBy).filter(Boolean);
    return `<button class="item ${hid ? "dim" : ""}" data-act="openCard" data-k="${esc(c.key)}">
      <span class="st ${t}" title="${t === "ok" ? "gewusst" : t === "bad" ? "nicht gewusst" : "neu"}"></span>
      <div class="txt"><div class="prev rich">${fmt(c.front) || '<span class="muted">(nur Bild)</span>'}</div>
        <div class="chips">${isMarked(c) ? `<span class="chip star">${ico("star")} markiert</span>` : ""}${hasNote(c) ? `<span class="chip note">${ico("note")} Notiz</span>` : ""}<span class="chip plain">${c.type === "qa" ? "Antwort" : c.type === "hint" ? "Tipp" : "Text"}</span>${c.image || c.backImage ? `<span class="chip plain">${ico("image")}</span>` : ""}${ui.subj ? "" : `<span class="chip plain">${esc(s.name || "")}</span>`}${exs.map((e) => `<span class="chip">${esc(e.title)}</span>`).join("")}${hid ? '<span class="chip plain">ausgeblendet</span>' : ""}</div></div></button>`;
  }
  function vSubject(s) {
    const isLocal = s.src === "local";
    setTop(s.name, `${isLocal ? `<button class="icon-btn" data-act="editSubject" aria-label="Fach bearbeiten">${ico("edit")}</button>` : ""}<button class="icon-btn accent" data-act="newCard" aria-label="Karte anlegen">${ico("plus")}</button>`,
      `<button class="icon-btn" data-act="back" aria-label="Zurück">${ico("back")}</button>`);
    const all = cardsIn(s.key); const k = stats(all);
    const ex = examsOf(s.key);
    if (ui.cardFilter && !ex.some((e) => e.key === ui.cardFilter) && ui.cardFilter !== "none") ui.cardFilter = "";
    const shown = all.filter((c) => !ui.cardFilter || (ui.cardFilter === "none" ? !c.exams.length : c.exams.includes(ui.cardFilter)));
    $("#view").innerHTML = `
      <section class="card hero" style="--c:${esc(s.color)}">
        <div class="kpis"><div class="kpi"><b>${k.n}</b><span>Karten</span></div><div class="kpi"><b style="color:var(--good)">${k.ok}</b><span>gewusst</span></div><div class="kpi"><b style="color:var(--bad)">${k.bad}</b><span>nicht gewusst</span></div></div>
        ${statBar(k)}
        <button class="btn primary block" data-act="learnFrom" data-s="${esc(s.key)}" ${k.n ? "" : "disabled"}>${ico("play")} ${esc(s.name)} lernen</button>
        ${isLocal ? "" : '<div class="muted small">Dieses Fach kommt von Claude. Eigene Karten und Klassenarbeiten kannst du trotzdem dazulegen.</div>'}
      </section>
      <section class="stack"><div class="card-h"><h2 class="section-title">Klassenarbeiten</h2><button class="btn small" data-act="newExam">${ico("plus")} Neu</button></div>
        ${ex.length ? `<div class="list">${ex.map(examRow).join("")}</div>` : '<div class="muted small">Noch keine Klassenarbeit. Lege eine mit Datum und Thema an und ordne ihr Karten zu.</div>'}</section>
      <section class="stack"><div class="card-h"><h2 class="section-title">Karten</h2><button class="btn small" data-act="newCard">${ico("plus")} Neu</button></div>
        ${ex.length ? `<select data-ch="cardFilter">${opts([{ v: "", l: `Alle Karten (${all.length})` }, ...ex.map((e) => ({ v: e.key, l: `${e.title} (${cardsIn(s.key, e.key).length})` })), { v: "none", l: "Ohne Klassenarbeit" }], ui.cardFilter)}</select>` : ""}
        ${shown.length ? `<div class="list">${shown.map(cardRow).join("")}</div>` : `<div class="empty"><b>Noch keine Karten</b>Lege Karten an oder lass sie dir von Claude einfügen.<button class="btn primary" data-act="newCard">${ico("plus")} Karte anlegen</button></div>`}
      </section>`;
  }

  // ---------- subject / exam / card sheets ----------
  function subjectSheet() {
    const d = ui.draft; const isNew = !S.subjects.some((x) => x.key === d.key);
    openSheet(`<h3>${isNew ? "Neues Fach" : "Fach bearbeiten"}</h3>
      <label class="field"><span>Name</span><input type="text" id="sName" value="${esc(d.name)}" placeholder="z. B. Mathe" data-in="draft" data-k="name"></label>
      <div class="field"><span>Farbe</span><div class="colors">${COLORS.map((c) => `<button style="--c:${c}" class="${c === d.color ? "on" : ""}" data-act="pickColor" data-c="${c}" aria-label="Farbe ${c}"></button>`).join("")}</div></div>
      <button class="btn primary block" data-act="saveSubject">${isNew ? "Anlegen" : "Speichern"}</button>
      ${isNew ? "" : `<button class="btn ghost danger block" data-act="delSubject">Fach löschen</button>`}`, "subject");
    if (isNew) setTimeout(() => $("#sName") && $("#sName").focus(), 50);
  }
  function examSheet() {
    const d = ui.draft; const isNew = !S.exams.some((x) => x.key === d.key);
    openSheet(`<h3>${isNew ? "Neue Klassenarbeit" : "Klassenarbeit bearbeiten"}</h3>
      <label class="field"><span>Titel</span><input type="text" id="eTitle" value="${esc(d.title)}" placeholder="z. B. 2. Klassenarbeit" data-in="draft" data-k="title"></label>
      <div class="grid2"><label class="field"><span>Datum</span><input type="date" value="${esc(d.date)}" data-in="draft" data-k="date"></label>
        <label class="field"><span>Fach</span><select data-ch="draftSel" data-k="subject">${opts(subjects().map((s) => ({ v: s.key, l: s.name })), d.subject)}</select></label></div>
      <label class="field"><span>Thema</span><textarea data-in="draft" data-k="topic" placeholder="z. B. Quadratische Funktionen, Scheitelpunktform">${esc(d.topic)}</textarea></label>
      <button class="btn primary block" data-act="saveExam">${isNew ? "Anlegen" : "Speichern"}</button>
      ${isNew ? "" : `<button class="btn ghost danger block" data-act="delExam">Klassenarbeit löschen (Karten bleiben)</button>`}`, "exam");
  }
  function examView(e) {
    const s = subjBy(e.subject) || {}; const list = cardsIn(e.subject, e.key); const k = stats(list);
    openSheet(`<div class="row"><span class="dot" style="--c:${esc(s.color || "")}"></span><span class="muted small grow">${esc(s.name || "")}</span>${e.src === "local" ? `<button class="btn small" data-act="editExam" data-k="${esc(e.key)}">${ico("edit")} Bearbeiten</button>` : ""}</div>
      <h3>${esc(e.title)}</h3>
      <div class="row wrap"><span class="chip">${ico("calendar")} ${esc(fmtLong(e.date))}</span>${e.date ? `<span class="chip plain">${countdown(e.date)}</span>` : ""}</div>
      ${e.topic ? `<div class="preview rich">${fmt(e.topic)}</div>` : ""}
      <div class="kpis"><div class="kpi"><b>${k.n}</b><span>Karten</span></div><div class="kpi"><b style="color:var(--good)">${k.ok}</b><span>gewusst</span></div><div class="kpi"><b>${k.pct}%</b><span>Stand</span></div></div>
      ${statBar(k)}
      <button class="btn primary block" data-act="learnFrom" data-s="${esc(e.subject)}" data-e="${esc(e.key)}" ${k.n ? "" : "disabled"}>${ico("play")} Für diese Arbeit lernen</button>
      <button class="btn block" data-act="newCard" data-e="${esc(e.key)}" data-s="${esc(e.subject)}">${ico("plus")} Karte für diese Arbeit</button>
      ${list.length ? `<div class="list">${list.map(cardRow).join("")}</div>` : ""}`, "examView");
  }
  function cardSheet() {
    const d = ui.draft; const isNew = !S.cards.some((x) => x.key === d.key);
    const ex = examsOf(d.subject);
    const frontL = d.type === "text" ? "Text oder Wort" : "Frage";
    openSheet(`<h3>${isNew ? "Neue Karte" : "Karte bearbeiten"}</h3>
      <label class="field"><span>Fach</span><select data-ch="draftSel" data-k="subject" data-redraw="1">${opts(subjects().map((s) => ({ v: s.key, l: s.name })), d.subject)}</select></label>
      <div class="field"><span>Art</span><div class="seg">${Object.entries(TYPES).map(([k, l]) => `<button class="${d.type === k ? "on" : ""}" data-act="cardType" data-v="${k}">${l}</button>`).join("")}</div></div>
      <label class="field"><span>${frontL}</span><textarea id="cFront" data-in="draft" data-k="front" placeholder="${d.type === "text" ? "z. B. Photosynthese" : "z. B. Wie lautet die p-q-Formel?"}">${esc(d.front)}</textarea></label>
      ${imgField("image", "Bild zur " + (d.type === "text" ? "Karte" : "Frage"))}
      ${d.type === "qa" ? `<label class="field"><span>Antwort</span><textarea data-in="draft" data-k="back" placeholder="z. B. $x = -\\frac{p}{2} \\pm \\sqrt{(\\frac{p}{2})^2 - q}$">${esc(d.back)}</textarea></label>${imgField("backImage", "Bild zur Antwort")}` : ""}
      ${d.type !== "text" ? `<label class="field"><span>${d.type === "hint" ? "Tipp" : "Tipp (optional)"}</span><textarea data-in="draft" data-k="hint" placeholder="Ein Hinweis, der nicht gleich alles verrät">${esc(d.hint)}</textarea></label>` : ""}
      ${d.type !== "text" ? `<label class="field"><span>Erklärung / Rechenweg (optional)</span><textarea data-in="draft" data-k="explain" placeholder="Wie kommt man drauf? Allgemeine Formel und Schritte">${esc(d.explain || "")}</textarea></label>` : ""}
      <div class="muted small">Formeln mit Dollarzeichen: <code>$x^2 + y^2 = r^2$</code>, abgesetzt mit <code>$$…$$</code>. Fett mit <code>**Wort**</code>.</div>
      ${ex.length ? `<div class="field"><span>Gehört zu Klassenarbeit</span><div class="chips">${ex.map((e) => `<button class="tchip ${d.exams.includes(e.key) ? "on" : ""}" data-act="toggleExam" data-k="${esc(e.key)}">${esc(e.title)}</button>`).join("")}</div></div>` : ""}
      <div class="field"><span>Vorschau</span><div class="preview rich" id="cPrev"></div></div>
      <button class="btn primary block" data-act="saveCard">${isNew ? "Karte speichern" : "Speichern"}</button>
      ${isNew ? `<button class="btn block" data-act="saveCard" data-more="1">Speichern und nächste</button>` : `${cardBy(d.key) ? `<div class="grid2"><button class="btn ${isMarked(d) ? "starred" : ""}" data-act="toggleMark" data-k="${esc(d.key)}">${ico("star")} ${isMarked(d) ? "Markiert" : "Markieren"}</button><button class="btn" data-act="editNote" data-k="${esc(d.key)}">${ico("note")} ${hasNote(d) ? "Notiz bearbeiten" : "Notiz"}</button></div>` : ""}<button class="btn ghost danger block" data-act="delCard">Karte löschen</button>`}`, "card");
    updatePreview();
  }
  function imgField(k, label) {
    const v = ui.draft[k];
    return `<div class="field"><span>${label}</span>${v ? `<div class="row"><div class="img-edit"><img src="${esc(imgSrc(v))}" alt=""></div><button class="btn small danger" data-act="dropImg" data-k="${k}">Entfernen</button></div>`
      : `<label class="btn small file-btn" style="align-self:flex-start">${ico("image")} Bild wählen<input type="file" accept="image/*" data-ch="img" data-k="${k}"></label>`}</div>`;
  }
  let prevT = null;
  function updatePreview() {
    const el = $("#cPrev"); if (!el || !ui.draft) return;
    const d = ui.draft;
    el.innerHTML = `<div style="font-weight:600">${fmt(d.front) || '<span class="muted">…</span>'}</div>${d.type === "qa" && d.back ? `<div style="border-top:1px dashed var(--line);margin-top:8px;padding-top:8px">${fmt(d.back)}</div>` : ""}${d.hint && d.type !== "text" ? `<div style="margin-top:8px;color:var(--gold)">Tipp: ${fmt(d.hint)}</div>` : ""}${d.explain && d.type !== "text" ? `<div style="border-top:1px dashed var(--line);margin-top:8px;padding-top:8px">${fmt(d.explain)}</div>` : ""}`;
    math(el);
  }
  function cardView(c) {
    const s = subjBy(c.subject) || {}; const p = S.progress[c.key]; const hid = !visible(c);
    const exs = c.exams.map(examBy).filter(Boolean);
    openSheet(`<div class="row"><span class="dot" style="--c:${esc(s.color || "")}"></span><span class="muted small grow">${esc(s.name || "")} · ${TYPES[c.type]} · von Claude</span></div>
      <div class="preview rich" style="font-weight:600;font-size:18px">${fmt(c.front)}</div>${img(c.image)}
      ${c.type === "qa" ? `<div class="field"><span>Antwort</span><div class="preview rich">${fmt(c.back)}</div>${img(c.backImage)}</div>` : ""}
      ${c.hint && c.type !== "text" ? `<div class="field"><span>Tipp</span><div class="preview rich">${fmt(c.hint)}</div></div>` : ""}
      ${c.explain && c.type !== "text" ? `<div class="field"><span>Erklärung &amp; Rechenweg</span><div class="preview rich explain">${fmt(c.explain)}</div></div>` : ""}
      ${exs.length ? `<div class="chips">${exs.map((e) => `<span class="chip">${esc(e.title)}</span>`).join("")}</div>` : ""}
      <div class="muted small">${p ? `${p.okN || 0}× gewusst, ${p.badN || 0}× nicht gewusst · zuletzt ${p.ok ? "gewusst" : "nicht gewusst"}` : "Noch nicht gelernt"}</div>
      ${noteBox(noteOf(c).q, noteLabels(c)[0])}${noteBox(noteOf(c).a, noteLabels(c)[1])}
      <div class="grid2"><button class="btn ${isMarked(c) ? "starred" : ""}" data-act="toggleMark" data-k="${esc(c.key)}">${ico("star")} ${isMarked(c) ? "Markiert" : "Markieren"}</button>
      <button class="btn" data-act="editNote" data-k="${esc(c.key)}">${ico("note")} ${hasNote(c) ? "Notiz bearbeiten" : "Notiz"}</button></div>
      <div class="grid2"><button class="btn" data-act="toggleHide" data-k="${esc(c.key)}">${ico("eye")} ${hid ? "Einblenden" : "Ausblenden"}</button>
      <button class="btn" data-act="resetCard" data-k="${esc(c.key)}" ${p ? "" : "disabled"}>${ico("refresh")} Stand löschen</button></div>
      <div class="muted small">Karten von Claude kannst du hier nicht ändern. Sag Claude einfach, was angepasst werden soll.</div>`, "cardView");
  }
  function shrinkImage(file) {
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => {
        const im = new Image();
        im.onload = () => {
          const max = 1400; const sc = Math.min(1, max / Math.max(im.width, im.height));
          const cv = document.createElement("canvas"); cv.width = Math.round(im.width * sc); cv.height = Math.round(im.height * sc);
          const g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(im, 0, 0, cv.width, cv.height);
          res(cv.toDataURL("image/jpeg", 0.85));
        };
        im.onerror = rej; im.src = r.result;
      };
      r.onerror = rej; r.readAsDataURL(file);
    });
  }

  // ---------- LERNEN ----------
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function pool(cfg) {
    let l = cardsIn(cfg.subject, cfg.exam).filter(visible);
    if (cfg.mode === "weak") l = l.filter((c) => status(c) !== "ok");
    if (cfg.mode === "bad") l = l.filter((c) => status(c) === "bad");
    if (cfg.mode === "marked") l = l.filter(isMarked);
    return l;
  }
  // Not-known cards first, then new ones, then known ones that were learned least often.
  const rank = (c) => { const p = S.progress[c.key]; return !p ? 1 : !p.ok ? 0 : 2 + (p.box || 0); };
  function startSession(cfg) {
    const l = shuffle(pool(cfg)); l.sort((a, b) => rank(a) - rank(b));
    if (!l.length) { toast(cfg.mode === "all" ? "Keine Karten in dieser Auswahl" : "Alles gewusst! Wähle „Alle“, um zu wiederholen."); return false; }
    const s = subjBy(cfg.subject), e = examBy(cfg.exam);
    const title = cfg.mode === "marked" && !s ? "Markiert" : e ? e.title : s ? s.name : "Alle Fächer";
    ui.session = { keys: l.map((c) => c.key), i: 0, rev: false, hint: false, ok: 0, bad: 0, again: {}, badKeys: [], total: l.length, title, cfg };
    ui.tab = "lernen"; render(); window.scrollTo(0, 0);
    return true;
  }
  function vLearn() {
    if (ui.session) return vSession();
    setTop("Lernen");
    const c = ui.learn;
    if (c.subject && !subjBy(c.subject)) c.subject = "";
    if (c.exam && (!examBy(c.exam) || examBy(c.exam).subject !== c.subject)) c.exam = "";
    const ex = c.subject ? examsOf(c.subject) : [];
    const base = cardsIn(c.subject, c.exam); const k = stats(base); const n = pool(c).length;
    $("#view").innerHTML = `<section class="card">
        <label class="field"><span>Fach</span><select data-ch="learnSel" data-k="subject">${opts([{ v: "", l: "Alle Fächer" }, ...subjects().map((s) => ({ v: s.key, l: s.name }))], c.subject)}</select></label>
        ${ex.length ? `<label class="field"><span>Klassenarbeit</span><select data-ch="learnSel" data-k="exam">${opts([{ v: "", l: "Alle Karten des Fachs" }, ...ex.map((e) => ({ v: e.key, l: `${e.title}${e.date ? " · " + countdown(e.date) : ""}` }))], c.exam)}</select></label>` : ""}
        <div class="field"><span>Welche Karten</span><div class="seg">
          <button class="${c.mode === "weak" ? "on" : ""}" data-act="learnMode" data-v="weak">Neu + nicht gewusst</button>
          <button class="${c.mode === "bad" ? "on" : ""}" data-act="learnMode" data-v="bad">Nur nicht gewusst</button>
          <button class="${c.mode === "marked" ? "on" : ""}" data-act="learnMode" data-v="marked">${ico("star")} Markiert</button>
          <button class="${c.mode === "all" ? "on" : ""}" data-act="learnMode" data-v="all">Alle</button></div></div>
        <div class="kpis"><div class="kpi"><b>${k.neu}</b><span>neu</span></div><div class="kpi"><b style="color:var(--bad)">${k.bad}</b><span>nicht gewusst</span></div><div class="kpi"><b style="color:var(--good)">${k.ok}</b><span>gewusst</span></div></div>
        ${statBar(k)}
        <button class="btn primary block" data-act="startLearn" ${n ? "" : "disabled"}>${ico("play")} ${n} ${n === 1 ? "Karte" : "Karten"} lernen</button>
      </section>
      <div class="muted small" style="text-align:center">Tipp: Am PC geht es mit der Tastatur: Leertaste = aufdecken, ← = nicht gewusst, → = gewusst, M = markieren, N = Notiz.</div>`;
  }
  function vSession() {
    const s = ui.session;
    setTop(s.title, `<button class="btn small" data-act="endSession">Beenden</button>`);
    const bar = $("#answerBar");
    if (s.i >= s.keys.length) {
      const pct = Math.round((s.ok / Math.max(1, s.ok + s.bad)) * 100);
      $("#view").innerHTML = `<section class="card" style="align-items:center;text-align:center;gap:14px;padding:28px 16px">
        <div class="done-big">${pct}%</div><b style="font-size:18px">Runde geschafft!</b>
        <div class="row"><span class="chip good">${ico("check")} ${s.ok} gewusst</span><span class="chip bad">${ico("x")} ${s.bad} nicht gewusst</span></div></section>`;
      bar.innerHTML = `${s.badKeys.length ? `<button class="ans show" data-act="againBad">${ico("refresh")} Falsche nochmal</button>` : ""}<button class="ans ${s.badKeys.length ? "" : "wide"} yes" data-act="endSession">${ico("check")} Fertig</button>`;
      return;
    }
    const c = cardBy(s.keys[s.i]);
    if (!c) { s.i++; return vSession(); }
    const sub = subjBy(c.subject) || {};
    const showBack = s.rev && c.type === "qa";
    const st = status(c);
    $("#view").innerHTML = `<div class="progress-top"><span class="num">${Math.min(s.i + 1, s.keys.length)} / ${s.keys.length}</span><div class="bar"><i style="width:${(s.i / s.keys.length) * 100}%"></i></div><span class="num" style="color:var(--good)">${s.ok}</span><span class="num" style="color:var(--bad)">${s.bad}</span></div>
      <div class="flash ${c.type === "text" ? "textcard" : ""}" ${c.type === "qa" && !s.rev ? 'data-act="reveal" role="button" tabindex="0"' : ""}>
        <div class="meta"><span class="chip" style="background:color-mix(in srgb, ${esc(sub.color || "#f97316")} 22%, transparent);color:${esc(sub.color || "")}">${esc(sub.name || "")}</span>${st === "bad" ? '<span class="chip bad">zuletzt nicht gewusst</span>' : st === "new" ? '<span class="chip plain">neu</span>' : ""}${starBtn(c, "push")}<button class="star-btn ${hasNote(c) ? "noted" : ""}" data-act="editNote" data-k="${esc(c.key)}" aria-label="Notiz" title="Notiz (N)">${ico("note")}</button></div>
        <div class="front rich">${fmt(c.front)}</div>${img(c.image)}
        ${noteBox(noteOf(c).q, noteLabels(c)[0])}
        ${s.hint && c.hint ? `<div class="side hint"><h4>Tipp</h4><div class="rich">${fmt(c.hint)}</div></div>` : ""}
        ${showBack ? `<div class="side"><h4>Antwort</h4><div class="rich">${fmt(c.back)}</div>${img(c.backImage)}</div>` : ""}
        ${c.explain && (showBack || (c.type === "hint" && s.hint)) ? `<div class="side explain"><h4>Erklärung &amp; Rechenweg</h4><div class="rich">${fmt(c.explain)}</div></div>` : ""}
        ${c.type === "text" || (c.type === "qa" && s.rev) || (c.type === "hint" && s.hint) ? noteBox(noteOf(c).a, noteLabels(c)[1]) : ""}
        ${c.type === "qa" && !s.rev ? '<div class="tap">Tippen zum Aufdecken</div>' : ""}
      </div>`;
    const hintBtn = c.hint && !s.hint && c.type !== "text" ? `<button class="ans hintb wide" data-act="showHint">${ico("bulb")} Tipp zeigen</button>` : "";
    if (c.type === "qa" && !s.rev) {
      bar.innerHTML = `${hintBtn}<button class="ans show wide" data-act="reveal">${ico("eye")} Antwort zeigen <kbd>Leertaste</kbd></button>`;
    } else {
      bar.innerHTML = `${c.type === "hint" ? hintBtn : ""}<button class="ans no" data-act="answer" data-v="0">${ico("x")} Nicht gewusst <kbd>←</kbd></button><button class="ans yes" data-act="answer" data-v="1">${ico("check")} Gewusst <kbd>→</kbd></button>`;
    }
  }
  function answer(ok) {
    const s = ui.session; if (!s || s.i >= s.keys.length) return;
    const key = s.keys[s.i];
    const p = S.progress[key] || { box: 0, okN: 0, badN: 0 };
    if (ok) { p.box = Math.min(5, (p.box || 0) + 1); p.okN = (p.okN || 0) + 1; s.ok++; }
    else {
      p.box = 0; p.badN = (p.badN || 0) + 1; s.bad++;
      if (!s.badKeys.includes(key)) s.badKeys.push(key);
      if (S.settings.repeat && (s.again[key] || 0) < 1) { s.again[key] = 1; s.keys.push(key); }
    }
    p.ok = ok; p.last = Date.now(); S.progress[key] = p;
    S.days[todayKey()] = (S.days[todayKey()] || 0) + 1;
    save();
    s.i++; s.rev = false; s.hint = false; render(); window.scrollTo(0, 0);
  }
  document.addEventListener("keydown", (e) => {
    if (ui.tab !== "lernen" || !ui.session || !$("#sheet").hidden || e.target.closest("input, textarea, select")) return;
    const s = ui.session; const c = s.i < s.keys.length ? cardBy(s.keys[s.i]) : null;
    if (!c) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); A.endSession(); } return; }
    const needReveal = c.type === "qa" && !s.rev;
    if (e.key === " " || e.key === "Enter") { e.preventDefault(); if (needReveal) A.reveal(); }
    else if ((e.key === "ArrowLeft" || e.key === "1") && !needReveal) answer(false);
    else if ((e.key === "ArrowRight" || e.key === "2") && !needReveal) answer(true);
    else if (e.key.toLowerCase() === "t" && c.hint) A.showHint();
    else if (e.key.toLowerCase() === "m") A.toggleMark({ dataset: { k: c.key } });
    else if (e.key.toLowerCase() === "n") { e.preventDefault(); noteSheet(c.key); }
  });

  // ---------- TERMINE ----------
  function vExams() {
    setTop("Termine", subjects().length ? `<button class="icon-btn accent" data-act="newExam" aria-label="Klassenarbeit anlegen">${ico("plus")}</button>` : "");
    const all = exams();
    const up = all.filter((e) => !e.date || daysUntil(e.date) >= 0).sort((a, b) => (a.date || "9").localeCompare(b.date || "9"));
    const past = all.filter((e) => e.date && daysUntil(e.date) < 0).sort((a, b) => b.date.localeCompare(a.date));
    $("#view").innerHTML = (up.length ? `<section class="stack"><h2 class="section-title">Kommende Klassenarbeiten</h2><div class="list">${up.map(examRow).join("")}</div></section>`
      : `<div class="empty"><b>Keine anstehenden Klassenarbeiten</b>${subjects().length ? `Trag deine nächste Arbeit mit Datum und Thema ein.<button class="btn primary" data-act="newExam">${ico("plus")} Klassenarbeit anlegen</button>` : "Lege zuerst ein Fach an."}</div>`)
      + (past.length ? `<section class="stack"><h2 class="section-title">Vergangen</h2><div class="list">${past.map(examRow).join("")}</div></section>` : "");
  }

  // ---------- MEHR ----------
  const isStandalone = () => navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
  function vMore() {
    setTop("Mehr");
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
    $("#view").innerHTML = `
      <section class="card"><div class="card-h"><h2>Karten von Claude</h2><button class="btn small" data-act="reload">${ico("refresh")} Neu laden</button></div>
        <div class="small">${R.ok ? `${R.subjects.length} Fächer, ${R.exams.length} Klassenarbeiten, ${R.cards.length} Karten${R.loaded ? ` · geladen ${new Date(R.loaded).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}` : ""}` : "Gerade nicht erreichbar (offline?). Die zuletzt geladenen Karten bleiben nutzbar."}</div>
        ${R.errors.length ? `<div class="small" style="color:var(--bad)">Fehler in: ${R.errors.map(esc).join(", ")}</div>` : ""}
        <div class="muted small">Claude legt Karten als Dateien im Ordner <code>data/</code> ab. Beim Öffnen holt sich die App automatisch den neuesten Stand. Dein Lernfortschritt bleibt dabei erhalten.</div></section>
      <section class="card"><h2 class="section-title">Eigene Karten an Claude geben</h2>
        <div class="muted small">Exportiert deine selbst angelegten Fächer, Klassenarbeiten und Karten im gleichen Format. Die Datei kannst du Claude schicken, damit sie fest ins Repo kommen.</div>
        <button class="btn block" data-act="exportOwn">${ico("download")} Eigene Karten exportieren (${S.cards.length})</button></section>
      <section class="card"><h2 class="section-title">Backup</h2>
        <div class="muted small">Sichert eigene Karten, Bilder und deinen Lernstand in einer Datei, z. B. zum Umziehen zwischen Handy und PC.</div>
        <div class="grid2"><button class="btn" data-act="backup">${ico("download")} Sichern</button>
        <label class="btn file-btn">${ico("upload")} Wiederherstellen<input type="file" accept="application/json,.json" data-ch="restore"></label></div></section>
      <section class="card"><h2 class="section-title">Lernen</h2>
        <label class="row"><input type="checkbox" data-ch="setting" data-k="repeat" ${S.settings.repeat ? "checked" : ""} style="width:22px;height:22px;accent-color:var(--accent)"><span class="grow">Nicht gewusste Karten am Ende der Runde nochmal zeigen</span></label>
        <button class="btn ghost danger block" data-act="resetAll">Gesamten Lernstand zurücksetzen</button></section>
      ${!isStandalone() ? `<section class="card"><h2 class="section-title">Als App installieren</h2><div class="small">${ios
        ? "In Safari unten auf <b>Teilen</b> tippen, dann <b>Zum Home-Bildschirm</b>. Danach die Lernapp nur noch über das Icon öffnen."
        : "Am PC in Chrome oder Edge rechts in der Adressleiste auf das Installieren-Symbol klicken. Auf Android im Menü <b>App installieren</b> wählen."}</div>
        ${installEvt ? `<button class="btn primary block" data-act="install" style="margin-top:10px">${ico("download")} Jetzt als App installieren</button>` : ""}
        <div class="muted small">Browser und installierte App speichern getrennt. Eigene Karten vorher über Backup mitnehmen.</div></section>` : ""}`;
  }
  function download(name, obj) {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  const slug = (s) => String(s).toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "fach";
  // Own cards in the repo format (images stay inline as data URLs).
  function exportOwn() {
    const out = {};
    const subjFile = (sk) => {
      if (out[sk]) return out[sk];
      const s = subjBy(sk) || { name: "Fach", color: COLORS[0] };
      return (out[sk] = { id: s.src === "repo" ? s.id : slug(s.name), name: s.name, color: s.color, exams: [], cards: [] });
    };
    const exId = (ek) => { const e = examBy(ek); return !e ? null : e.src === "repo" ? e.id : ek; };
    for (const s of S.subjects) subjFile(s.key);
    for (const e of S.exams) subjFile(e.subject).exams.push({ id: e.key, title: e.title, date: e.date, topic: e.topic });
    for (const c of S.cards) {
      const o = { id: c.key, type: c.type, front: c.front };
      if (c.type === "qa") o.back = c.back;
      if (c.hint && c.type !== "text") o.hint = c.hint;
      if (c.image) o.image = c.image;
      if (c.backImage && c.type === "qa") o.backImage = c.backImage;
      if (c.explain && c.type !== "text") o.explain = c.explain;
      const ex = c.exams.map(exId).filter(Boolean); if (ex.length) o.exams = ex;
      subjFile(c.subject).cards.push(o);
    }
    download(`lernapp-eigene-karten-${todayKey()}.json`, { exportiert: new Date().toISOString(), faecher: Object.values(out) });
  }

  // ---------- actions ----------
  const blankCard = (subject, exam) => ({ key: uid(), subject, type: "qa", front: "", back: "", hint: "", image: "", backImage: "", explain: "", exams: exam ? [exam] : [], src: "local" });
  const A = {
    back: () => { ui.subj = ""; render(); window.scrollTo(0, 0); },
    openSubject: (el) => { ui.subj = el.dataset.k; ui.cardFilter = ""; render(); window.scrollTo(0, 0); },
    newSubject: () => { ui.draft = { key: uid(), name: "", color: COLORS[S.subjects.length % COLORS.length], src: "local" }; subjectSheet(); },
    editSubject: () => { ui.draft = { ...S.subjects.find((s) => s.key === ui.subj) }; subjectSheet(); },
    pickColor: (el) => { ui.draft.color = el.dataset.c; subjectSheet(); },
    saveSubject: () => {
      const d = ui.draft; d.name = d.name.trim();
      if (!d.name) { toast("Gib dem Fach einen Namen"); return; }
      if (subjects().some((s) => s.key !== d.key && s.name.toLowerCase() === d.name.toLowerCase())) { toast("Dieses Fach gibt es schon"); return; }
      const i = S.subjects.findIndex((s) => s.key === d.key); if (i >= 0) S.subjects[i] = d; else S.subjects.push(d);
      save(true); closeSheet(); ui.tab = "faecher"; ui.subj = d.key; render(); toast(i >= 0 ? "Fach gespeichert" : "Fach angelegt");
    },
    delSubject: (el) => {
      const k = ui.draft.key; const n = S.cards.filter((c) => c.subject === k).length;
      if (!armed(el, `Nochmal tippen: Fach mit ${n} eigenen Karten löschen`)) return;
      S.subjects = S.subjects.filter((s) => s.key !== k); S.exams = S.exams.filter((e) => e.subject !== k); S.cards = S.cards.filter((c) => c.subject !== k);
      save(true); closeSheet(); ui.subj = ""; render(); toast("Fach gelöscht");
    },
    newExam: (el) => {
      const sk = (ui.tab === "faecher" && ui.subj) || (el && el.dataset.s) || (subjects()[0] || {}).key;
      if (!sk) { toast("Lege zuerst ein Fach an"); return; }
      ui.draft = { key: uid(), subject: sk, title: "", date: "", topic: "", src: "local" }; examSheet();
    },
    openExam: (el) => { const e = examBy(el.dataset.k); if (e) examView(e); },
    editExam: (el) => { ui.draft = { ...S.exams.find((e) => e.key === el.dataset.k) }; examSheet(); },
    saveExam: () => {
      const d = ui.draft; d.title = (d.title || "").trim() || "Klassenarbeit"; d.topic = (d.topic || "").trim();
      const i = S.exams.findIndex((e) => e.key === d.key); if (i >= 0) S.exams[i] = d; else S.exams.push(d);
      save(true); closeSheet(); render(); toast(i >= 0 ? "Klassenarbeit gespeichert" : "Klassenarbeit angelegt");
    },
    delExam: (el) => {
      if (!armed(el, "Nochmal tippen: Klassenarbeit löschen")) return;
      const k = ui.draft.key; S.exams = S.exams.filter((e) => e.key !== k);
      for (const c of S.cards) c.exams = c.exams.filter((x) => x !== k);
      save(true); closeSheet(); render(); toast("Klassenarbeit gelöscht");
    },
    newCard: (el) => {
      const sk = (el && el.dataset.s) || ui.subj || ui.learn.subject || (subjects()[0] || {}).key;
      if (!sk) { toast("Lege zuerst ein Fach an"); return; }
      const ex = (el && el.dataset.e) || (ui.subj && ui.cardFilter && ui.cardFilter !== "none" ? ui.cardFilter : "");
      ui.draft = blankCard(sk, ex); cardSheet(); setTimeout(() => $("#cFront") && $("#cFront").focus(), 60);
    },
    openCard: (el) => {
      const c = cardBy(el.dataset.k); if (!c) return;
      if (c.src === "local") { ui.draft = { ...c, exams: [...c.exams] }; cardSheet(); } else cardView(c);
    },
    cardType: (el) => { ui.draft.type = el.dataset.v; cardSheet(); },
    toggleExam: (el) => { const k = el.dataset.k; const d = ui.draft; d.exams = d.exams.includes(k) ? d.exams.filter((x) => x !== k) : [...d.exams, k]; el.classList.toggle("on"); },
    dropImg: (el) => { ui.draft[el.dataset.k] = ""; cardSheet(); },
    saveCard: (el) => {
      const d = ui.draft; d.front = d.front.trim(); d.back = (d.back || "").trim(); d.hint = (d.hint || "").trim(); d.explain = (d.explain || "").trim();
      if (!d.front && !d.image) { toast(d.type === "text" ? "Schreib einen Text auf die Karte" : "Schreib eine Frage auf die Karte"); return; }
      if (d.type === "qa" && !d.back && !d.backImage) { toast("Die Karte braucht eine Antwort"); return; }
      if (d.type === "hint" && !d.hint) { toast("Die Karte braucht einen Tipp"); return; }
      if (d.type !== "qa") { d.back = ""; d.backImage = ""; }
      if (d.type === "text") { d.hint = ""; d.explain = ""; }
      const valid = examsOf(d.subject).map((e) => e.key); d.exams = d.exams.filter((x) => valid.includes(x));
      const i = S.cards.findIndex((c) => c.key === d.key); if (i >= 0) S.cards[i] = d; else S.cards.push(d);
      save(true);
      if (el && el.dataset.more) { ui.draft = { ...blankCard(d.subject), type: d.type, exams: [...d.exams] }; cardSheet(); toast("Gespeichert, nächste Karte"); setTimeout(() => $("#cFront") && $("#cFront").focus(), 60); render(); return; }
      closeSheet(); render(); toast(i >= 0 ? "Karte gespeichert" : "Karte angelegt");
    },
    delCard: (el) => {
      if (!armed(el, "Nochmal tippen: Karte löschen")) return;
      const k = ui.draft.key; S.cards = S.cards.filter((c) => c.key !== k); delete S.progress[k];
      save(true); closeSheet(); render(); toast("Karte gelöscht");
    },
    toggleHide: (el) => {
      const k = el.dataset.k; S.hidden = S.hidden.includes(k) ? S.hidden.filter((x) => x !== k) : [...S.hidden, k];
      save(true); closeSheet(); render(); toast(S.hidden.includes(k) ? "Karte ausgeblendet" : "Karte wieder eingeblendet");
    },
    resetCard: (el) => { delete S.progress[el.dataset.k]; save(true); closeSheet(); render(); toast("Stand der Karte gelöscht"); },
    // learning
    quickLearn: () => { ui.tab = "lernen"; render(); window.scrollTo(0, 0); },
    learnFrom: (el) => { closeSheet(); ui.learn = { subject: el.dataset.s || "", exam: el.dataset.e || "", mode: "weak" }; if (!startSession(ui.learn)) { ui.learn.mode = "all"; startSession(ui.learn); } },
    toggleMark: (el) => {
      const k = el.dataset.k; const m = S.marked || (S.marked = []);
      const on = !m.includes(k); S.marked = on ? [...m, k] : m.filter((x) => x !== k);
      save(true); toast(on ? "Karte markiert" : "Markierung entfernt");
      if (ui.sheetKind === "cardView") { const c = cardBy(k); if (c) cardView(c); }
      else if (ui.sheetKind === "card" && ui.draft) cardSheet();
      render();
    },
    editNote: (el) => { ui.noteBack = ui.sheetKind === "cardView" ? "cardView" : ui.sheetKind === "card" ? "card" : ""; ui.noteDraft = ui.sheetKind === "card" ? ui.draft : null; noteSheet(el.dataset.k); },
    saveNote: (el) => {
      const k = el.dataset.k; const q = $("#noteQ").value, a = $("#noteA").value;
      S.notes = S.notes || {};
      if (q.trim() || a.trim()) S.notes[k] = { q, a }; else delete S.notes[k];
      save(true); noteDone(k); toast("Notiz gespeichert");
    },
    delNote: (el) => { if (!armed(el, "Nochmal tippen zum Löschen")) return; delete S.notes[el.dataset.k]; save(true); noteDone(el.dataset.k); toast("Notiz gelöscht"); },
    openMarked: () => { ui.subj = "@marked"; render(); window.scrollTo(0, 0); },
    learnMarked: () => { ui.learn = { subject: "", exam: "", mode: "marked" }; startSession(ui.learn); },
    learnMode: (el) => { ui.learn.mode = el.dataset.v; render(); },
    startLearn: () => startSession(ui.learn),
    reveal: () => { if (!ui.session) return; ui.session.rev = true; render(); },
    showHint: () => { if (!ui.session) return; ui.session.hint = true; render(); },
    answer: (el) => answer(el.dataset.v === "1"),
    againBad: () => { const s = ui.session; const keys = shuffle([...s.badKeys]); ui.session = { ...s, keys, i: 0, ok: 0, bad: 0, again: {}, badKeys: [], total: keys.length }; render(); window.scrollTo(0, 0); },
    endSession: () => { const s = ui.session; ui.session = null; render(); window.scrollTo(0, 0); if (s && s.ok + s.bad) toast(`${s.ok} gewusst, ${s.bad} nicht gewusst`); },
    // more
    reload: async () => { toast("Lade Karten …"); await loadRepo(); render(); toast(R.ok ? `${R.cards.length} Karten von Claude geladen` : "Keine Verbindung"); },
    exportOwn: () => { if (!S.cards.length && !S.exams.length && !S.subjects.length) { toast("Du hast noch keine eigenen Karten"); return; } exportOwn(); },
    install: async () => { if (!installEvt) return; installEvt.prompt(); try { await installEvt.userChoice; } catch {} installEvt = null; render(); },
    backup: () => download(`lernapp-backup-${todayKey()}.json`, { app: "lernapp", v: 1, saved: new Date().toISOString(), state: S }),
    resetAll: (el) => { if (!armed(el, "Nochmal tippen: Lernstand aller Karten löschen")) return; S.progress = {}; S.days = {}; save(true); render(); toast("Lernstand zurückgesetzt"); }
  };
  const C = {
    cardFilter: (el) => { ui.cardFilter = el.value; render(); },
    learnSel: (el) => { ui.learn[el.dataset.k] = el.value; if (el.dataset.k === "subject") ui.learn.exam = ""; render(); },
    draftSel: (el) => {
      ui.draft[el.dataset.k] = el.value;
      if (el.dataset.redraw) { ui.draft.exams = []; cardSheet(); }
    },
    img: async (el) => {
      const f = el.files && el.files[0]; if (!f) return;
      try { ui.draft[el.dataset.k] = await shrinkImage(f); cardSheet(); } catch { toast("Das Bild konnte nicht gelesen werden"); }
    },
    setting: (el) => { S.settings[el.dataset.k] = el.type === "checkbox" ? el.checked : el.value; save(true); },
    restore: async (el) => {
      const f = el.files && el.files[0]; if (!f) return;
      try {
        const j = JSON.parse(await f.text()); if (!j.state || !Array.isArray(j.state.cards)) throw new Error();
        S = { ...fresh(), ...j.state }; save(true); ui.subj = ""; ui.session = null; go("faecher"); toast("Backup wiederhergestellt");
      } catch { toast("Die Datei ist kein Lernapp-Backup"); }
    }
  };
  const IN = {
    draft: (el) => { if (!ui.draft) return; ui.draft[el.dataset.k] = el.value; clearTimeout(prevT); prevT = setTimeout(updatePreview, 150); }
  };
  document.addEventListener("click", (e) => {
    const tab = e.target.closest("[data-tab]"); if (tab) { go(tab.dataset.tab); return; }
    if (e.target.closest("[data-close]")) { closeSheet(); return; }
    const el = e.target.closest("[data-act]"); if (!el || el.disabled) return;
    const f = A[el.dataset.act]; if (f) { e.preventDefault(); f(el, e); }
  });
  document.addEventListener("change", (e) => { const el = e.target.closest("[data-ch]"); if (el && C[el.dataset.ch]) C[el.dataset.ch](el); });
  document.addEventListener("input", (e) => { const el = e.target.closest("[data-in]"); if (el && IN[el.dataset.in]) IN[el.dataset.in](el); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#sheet").hidden) closeSheet(); });

  let installEvt = null;
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvt = e; render(); });
  window.addEventListener("appinstalled", () => { installEvt = null; toast("Lernapp installiert"); render(); });

  // ---------- boot ----------
  async function boot() {
    try { await idb.open(); const st = await idb.get("state"); if (st) S = { ...fresh(), ...st, settings: { ...fresh().settings, ...(st.settings || {}) } }; }
    catch { toast("Speicher nicht verfügbar, Daten werden nicht gesichert"); }
    render();
    await loadRepo(); render();
    if ("serviceWorker" in navigator && location.protocol !== "file:") {
      // New version: the new service worker takes over, then the page reloads once so the new app code runs.
      const hadCtrl = !!navigator.serviceWorker.controller; let reloaded = false;
      navigator.serviceWorker.addEventListener("controllerchange", () => { if (hadCtrl && !reloaded && !ui.session) { reloaded = true; location.reload(); } });
      navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then((r) => {
        r.update().catch(() => {});
        document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") r.update().catch(() => {}); });
      }).catch(() => {});
    }
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  }
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") save(true); });
  boot();
})();
