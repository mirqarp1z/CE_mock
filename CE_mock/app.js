document.addEventListener("DOMContentLoaded", () => {
  console.log("app.js loaded (mock)");

  // State
  let user = null; // { name, email, role }
  let events = [];
  let registered = new Set(); // current user registrations
  let similar = [];
  const baseEvents = [
    { id: 1, title: "AI Seminarı", org: "TGT", date: "2026-02-10", room: "A101", capacity: 100, baseTaken: 50, desc: "AI əsaslarına giriş." },
    { id: 2, title: "Startup Pitch Gecəsi", org: "IKT", date: "2026-02-12", room: "B205", capacity: 120, baseTaken: 60, desc: "Fikirini təqdim et." },
    { id: 3, title: "Python Bootcamp", org: "CS", date: "2026-02-15", room: "C301", capacity: 80, baseTaken: 20, desc: "Praktiki Python." },
  ];

  const STORAGE_KEY = "campus-events-state";
  const USERS_KEY = "campus-events-users";
  const REGS_KEY = "campus-events-registrations";
  let users = [];
  let regsByUser = {};

  // Storage helpers
  function saveState() { localStorage.setItem(STORAGE_KEY, JSON.stringify({ user })); }
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.user) user = parsed.user;
      }
    } catch {}
  }
  function saveUsers() { localStorage.setItem(USERS_KEY, JSON.stringify(users)); }
  function loadUsers() {
    try {
      const raw = localStorage.getItem(USERS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) users = parsed;
      }
    } catch {}
  }
  function saveRegs() { localStorage.setItem(REGS_KEY, JSON.stringify(regsByUser)); }
  function loadRegs() {
    try {
      const raw = localStorage.getItem(REGS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") regsByUser = parsed;
      }
    } catch {}
  }

  // DOM helpers
  const $ = (id) => document.getElementById(id);
  const screens = {
    login: $("screen-login"),
    signup: $("screen-signup"),
    dashboard: $("screen-dashboard"),
    details: $("screen-event-details"),
    organizer: $("screen-organizer"),
    create: $("screen-create"),
    registeredPage: $("screen-registered-page"),
  };
  const showScreen = (key) => {
    Object.values(screens).forEach(s => s.classList.add("hidden"));
    screens[key].classList.remove("hidden");
    $("app").focus();
    if (key === "signup") clearSignupForm();
    if (key === "login") clearLoginErrors();
  };

  function clearSignupForm() {
    $("signup-name").value = "";
    $("signup-email").value = "";
    $("signup-password").value = "";
    $("signup-password2").value = "";
    $("signup-error").classList.add("hidden");
  }
  function clearLoginErrors() { $("login-error").classList.add("hidden"); }
  function clearLoginForm() { $("login-email").value = ""; $("login-password").value = ""; clearLoginErrors(); }

  // Events base & recompute
  function resetEvents() {
    events = baseEvents.map(ev => ({ ...ev, taken: ev.baseTaken }));
    similar = [events[2]];
    recomputeTakenFromRegs();
  }
  function recomputeTakenFromRegs() {
    const totalPerEvent = {};
    Object.values(regsByUser).forEach(arr => {
      if (Array.isArray(arr)) arr.forEach(id => totalPerEvent[id] = (totalPerEvent[id] || 0) + 1);
    });
    events.forEach(ev => {
      ev.taken = Math.min(ev.capacity, ev.baseTaken + (totalPerEvent[ev.id] || 0));
    });
  }

  loadUsers();
  loadRegs();
  loadState();
  resetEvents();

  // Rendering
  function renderEvents(list) {
    const grid = $("events-grid");
    if (!list.length) { grid.innerHTML = `<div class="card">Heç nə tapılmadı.</div>`; return; }
    grid.innerHTML = list.map(ev => {
      const isReg = registered.has(ev.id);
      const isFull = ev.taken >= ev.capacity;
      return `
      <div class="card event">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <strong>${ev.title}</strong>
          <div style="display:flex; gap:6px; align-items:center;">
            ${isReg ? `<span class="badge">Qoşuldun</span>` : ""}
            ${isFull && !isReg ? `<span class="badge" style="background:#fee2e2; color:#b91c1c;">Dolu</span>` : ""}
          </div>
        </div>
        <div class="muted">${ev.org} | ${ev.date} | Otaq ${ev.room}</div>
        <div class="muted">Tutum: ${ev.taken}/${ev.capacity}</div>
        <div style="display:flex; gap:8px; margin-top:6px; flex-wrap:wrap;">
          <button class="ghost" data-view="${ev.id}">Detala bax</button>
          <button class="primary" data-reg="${ev.id}" ${isReg || isFull ? "disabled" : ""}>${isReg ? "Qoşuldun" : "Qoşul"}</button>
          ${isReg ? `<button class="ghost" data-leave="${ev.id}">Ləğv et</button>` : ""}
        </div>
      </div>`;
    }).join("");
    grid.querySelectorAll("[data-view]").forEach(btn => btn.onclick = () => openDetails(Number(btn.dataset.view)));
    grid.querySelectorAll("[data-reg]").forEach(btn => btn.onclick = () => joinEvent(Number(btn.dataset.reg)));
    grid.querySelectorAll("[data-leave]").forEach(btn => btn.onclick = () => leaveEvent(Number(btn.dataset.leave)));
  }

  function renderRegistered() {
    const list = $("registered-list");
    if (!registered.size) { list.textContent = "Hələ qoşulmamısan."; return; }
    list.innerHTML = [...registered].map(id => {
      const ev = events.find(e => e.id === id);
      return ev ? `<span>${ev.title}</span>` : "";
    }).join(" • ");
  }

  function renderRegisteredModal() {
    const body = $("modal-registered-body");
    if (!registered.size) { body.innerHTML = "<p class='muted'>Hələ qoşulmamısan.</p>"; return; }
    body.innerHTML = [...registered].map(id => {
      const ev = events.find(e => e.id === id);
      return ev ? `<div class="card" style="margin-bottom:8px;">
        <strong>${ev.title}</strong>
        <div class="muted">${ev.date} • Otaq ${ev.room}</div>
        <div class="actions">
          <button class="primary" data-view="${ev.id}">Detala bax</button>
          <button class="ghost" data-leave="${ev.id}">Ləğv et</button>
        </div>
      </div>` : "";
    }).join("");
    body.querySelectorAll("[data-view]").forEach(btn => btn.onclick = () => { openDetails(Number(btn.dataset.view)); closeRegisteredModal(); });
    body.querySelectorAll("[data-leave]").forEach(btn => btn.onclick = () => leaveEvent(Number(btn.dataset.leave)));
  }

  function renderRegisteredPage() {
    const wrap = $("registered-page-list");
    if (!registered.size) { wrap.innerHTML = `<div class="card">Hələ qoşulmamısan.</div>`; return; }
    wrap.innerHTML = [...registered].map(id => {
      const ev = events.find(e => e.id === id);
      if (!ev) return "";
      return `
      <div class="card event">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <strong>${ev.title}</strong>
          <span class="badge">Qoşuldun</span>
        </div>
        <div class="muted">${ev.date} • Otaq ${ev.room}</div>
        <div class="actions">
          <button class="primary" data-view="${ev.id}">Detala bax</button>
          <button class="ghost" data-leave="${ev.id}">Ləğv et</button>
        </div>
      </div>`;
    }).join("");
    wrap.querySelectorAll("[data-view]").forEach(btn => btn.onclick = () => openDetails(Number(btn.dataset.view)));
    wrap.querySelectorAll("[data-leave]").forEach(btn => btn.onclick = () => leaveEvent(Number(btn.dataset.leave)));
  }

  // Filters
  function populateFilters() {
    const orgs = [...new Set(events.map(e => e.org))];
    $("filter-org").innerHTML = `<option value="">Təşkilat</option>` + orgs.map(o => `<option>${o}</option>`).join("");
    const dates = [...new Set(events.map(e => e.date))];
    $("filter-date").innerHTML = `<option value="">Tarix</option>` + dates.map(d => `<option>${d}</option>`).join("");
    const rooms = [...new Set(events.map(e => e.room))];
    $("filter-room").innerHTML = `<option value="">Otaq</option>` + rooms.map(r => `<option>${r}</option>`).join("");
  }
  function applyFilters() {
    const term = $("search-input").value.toLowerCase();
    const fo = $("filter-org").value;
    const fd = $("filter-date").value;
    const fr = $("filter-room").value;
    const filtered = events.filter(e =>
      (!fo || e.org === fo) &&
      (!fd || e.date === fd) &&
      (!fr || e.room === fr) &&
      (e.title.toLowerCase().includes(term) || (e.desc || "").toLowerCase().includes(term))
    );
    renderEvents(filtered);
  }

  function openDetails(id) {
    const ev = events.find(e => e.id === id);
    if (!ev) return;
    $("detail-title").textContent = ev.title;
    $("detail-meta").textContent = `${ev.date} • Otaq ${ev.room}`;
    $("detail-capacity").textContent = `Tutum: ${ev.taken}/${ev.capacity}`;
    $("detail-org").textContent = `Təşkilatçı: ${ev.org}`;
    $("detail-desc").textContent = ev.desc;
    const joined = registered.has(ev.id);
    const full = ev.taken >= ev.capacity;
    $("btn-register-event").disabled = joined || full;
    $("btn-register-event").textContent = joined ? "Qoşuldun" : full ? "Dolu" : "Qoşul";
    $("btn-register-event").onclick = () => joinEvent(ev.id);
    $("btn-leave-event").classList.toggle("hidden", !joined);
    $("btn-leave-event").onclick = () => leaveEvent(ev.id);
    const sim = $("similar-events");
    sim.innerHTML = similar.map(s => `<li>${s.title} (${s.date})</li>`).join("");
    showScreen("details");
  }

  // Auth (mock)
  function validateLogin(email, pwd) {
    if (!email || !pwd) return "Email və şifrə tələb olunur.";
    if (!email.includes("@")) return "Düzgün email daxil edin.";
    if (pwd.length < 4) return "Şifrə ən az 4 simvol olmalıdır.";
    return "";
  }
  function validateSignup({ name, email, pwd, pwd2 }) {
    if (!name || !email || !pwd || !pwd2) return "Bütün xanalar tələb olunur.";
    if (!email.includes("@")) return "Düzgün email daxil edin.";
    if (pwd.length < 4) return "Şifrə ən az 4 simvol olmalıdır.";
    if (pwd !== pwd2) return "Şifrələr eyni olmalıdır.";
    if (users.some(u => u.email.toLowerCase() === email.toLowerCase())) return "Bu email artıq qeydiyyatdadır.";
    return "";
  }

  function login() {
    const email = $("login-email").value.trim();
    const pwd = $("login-password").value.trim();
    const err = validateLogin(email, pwd);
    if (err) { $("login-error").textContent = err; $("login-error").classList.remove("hidden"); return; }
    const existing = users.find(u => u.email.toLowerCase() === email.toLowerCase());
    if (!existing) { $("login-error").textContent = "Bu email ilə hesab yoxdur. Əvvəlcə qeydiyyatdan keçin."; $("login-error").classList.remove("hidden"); return; }
    if (existing.password !== pwd) { $("login-error").textContent = "Şifrə yanlışdır."; $("login-error").classList.remove("hidden"); return; }
    $("login-error").classList.add("hidden");
    user = { name: existing.name, email, role: existing.role };
    registered = new Set(regsByUser[email] || []);
    recomputeTakenFromRegs();
    $("profile-name").textContent = user.name;
    $("profile-name").classList.remove("hidden");
    $("btn-logout").classList.remove("hidden");
    $("btn-login-nav").classList.add("hidden");
    $("welcome-text").textContent = `Xoş gəldin, ${user.name}!`;
    populateFilters();
    renderEvents(events);
    renderRegistered();
    renderRegisteredPage();
    saveState();
    showScreen(user.role === "organizer" ? "organizer" : "dashboard");
    if (user.role === "organizer") renderOrganizerEvents();
    clearLoginForm();
  }

  function signup() {
    const name = $("signup-name").value.trim();
    const email = $("signup-email").value.trim();
    const pwd = $("signup-password").value.trim();
    const pwd2 = $("signup-password2").value.trim();
    const err = validateSignup({ name, email, pwd, pwd2 });
    if (err) { $("signup-error").textContent = err; $("signup-error").classList.remove("hidden"); return; }
    $("signup-error").classList.add("hidden");
    const role = email.includes("org") ? "organizer" : "student";
    const newUser = { name, email, password: pwd, role };
    users.push(newUser); saveUsers();
    user = { name, email, role };
    registered = new Set(regsByUser[email] || []);
    recomputeTakenFromRegs();
    $("profile-name").textContent = user.name;
    $("profile-name").classList.remove("hidden");
    $("btn-logout").classList.remove("hidden");
    $("btn-login-nav").classList.add("hidden");
    $("welcome-text").textContent = `Xoş gəldin, ${user.name}!`;
    populateFilters();
    renderEvents(events);
    renderRegistered();
    renderRegisteredPage();
    saveState();
    showScreen(role === "organizer" ? "organizer" : "dashboard");
    if (role === "organizer") renderOrganizerEvents();
    clearSignupForm();
    clearLoginForm();
  }

  function logout() {
    user = null;
    registered.clear();
    saveState();
    $("profile-name").classList.add("hidden");
    $("btn-logout").classList.add("hidden");
    $("btn-login-nav").classList.remove("hidden");
    showScreen("login");
    clearLoginForm();
  }

  // Join / Leave (per-user)
  function joinEvent(id) {
    if (!user) { alert("Əvvəlcə daxil olun."); return; }
    const ev = events.find(e => e.id === id);
    if (!ev || registered.has(id)) return;
    if (ev.taken >= ev.capacity) { alert("Bu tədbir artıq doludur."); return; }
    const arr = regsByUser[user.email] || [];
    if (!arr.includes(id)) arr.push(id);
    regsByUser[user.email] = arr; saveRegs();
    registered = new Set(arr);
    recomputeTakenFromRegs();
    renderRegistered(); renderEvents(events); renderRegisteredModal(); renderRegisteredPage();
    saveState();
    alert("Qoşuldun!");
  }
  function leaveEvent(id) {
    if (!user) return;
    const arr = regsByUser[user.email] || [];
    regsByUser[user.email] = arr.filter(x => x !== id); saveRegs();
    registered = new Set(regsByUser[user.email] || []);
    recomputeTakenFromRegs();
    renderRegistered(); renderEvents(events); renderRegisteredModal(); renderRegisteredPage();
    saveState();
  }

  // Organizer view (mock)
  function renderOrganizerEvents() {
    const wrap = $("org-events");
    wrap.innerHTML = events.map(ev => `
      <div class="card event">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <strong>${ev.title}</strong>
          <span class="badge">Gələcək</span>
        </div>
        <div class="muted">Qoşulan: ${ev.taken}/${ev.capacity}</div>
        <div style="display:flex; gap:8px; margin-top:6px; flex-wrap:wrap;">
          <button class="ghost" data-view="${ev.id}">İştirakçılar</button>
        </div>
      </div>
    `).join("");
  }

  // Create event (mock)
  function validateCreateForm({ name, date, start, end, room, cap, org }) {
    if (!name || !date || !start || !end || !room || !cap || !org) return "Bütün xanalar tələb olunur.";
    if (Number(cap) <= 0) return "Tutum 0-dan böyük olmalıdır.";
    if (start && end && start >= end) return "Başlama saatı bitmə saatından əvvəl olmalıdır.";
    return "";
  }
  function createEvent() {
    const name = $("ce-name").value.trim();
    const desc = $("ce-desc").value.trim();
    const date = $("ce-date").value;
    const start = $("ce-start").value;
    const end = $("ce-end").value;
    const room = $("ce-room").value;
    const cap = Number($("ce-capacity").value);
    const org = $("ce-org").value;
    const err = validateCreateForm({ name, date, start, end, room, cap, org });
    if (err) { $("create-error").textContent = err; $("create-error").classList.remove("hidden"); return; }
    $("create-error").classList.add("hidden");
    const newEv = {
      id: Date.now(),
      title: name,
      org,
      date,
      room,
      capacity: cap,
      baseTaken: 0,
      desc,
      taken: 0,
    };
    events.unshift(newEv);
    baseEvents.unshift({ ...newEv });
    populateFilters();
    recomputeTakenFromRegs();
    renderEvents(events);
    renderOrganizerEvents();
    $("create-success").textContent = "Tədbir yaradıldı (mock).";
    $("create-success").classList.remove("hidden");
    setTimeout(() => $("create-success").classList.add("hidden"), 1500);
    saveState();
  }

  // Modal helpers
  function closeRegisteredModal() { $("modal-registered").classList.add("hidden"); }
  function openRegisteredModal() { renderRegisteredModal(); $("modal-registered").classList.remove("hidden"); }

  // Listeners
  $("login-form").addEventListener("submit", (e) => { e.preventDefault(); login(); });
  $("signup-form").addEventListener("submit", (e) => { e.preventDefault(); signup(); });
  $("btn-login-nav").onclick = () => showScreen("login");
  $("btn-logout").onclick = logout;
  $("btn-back-dashboard").onclick = () => showScreen("dashboard");
  $("btn-view-registered").onclick = () => { renderRegisteredPage(); showScreen("registeredPage"); };
  $("btn-back-from-registered").onclick = () => showScreen("dashboard");
  $("btn-close-registered").onclick = closeRegisteredModal;
  ["search-input","filter-org","filter-date","filter-room"].forEach(id => $(id).oninput = applyFilters);

  $("link-register").onclick = (e) => { e.preventDefault(); showScreen("signup"); };
  $("link-back-login").onclick = (e) => { e.preventDefault(); showScreen("login"); };

  $("btn-open-create").onclick = () => showScreen("create");
  $("btn-back-org").onclick = () => showScreen("organizer");
  $("btn-cancel-create").onclick = () => showScreen("organizer");
  $("btn-submit-create").onclick = createEvent;
  ["ce-room","ce-date"].forEach(id => $(id).onchange = () => {/* otaq əlçatanlığı mock mətn */});

  // Seed selects
  (function initCreateForm() {
    const rooms = ["A101","B205","C301","D110"];
    $("ce-room").innerHTML = rooms.map(r => `<option value="${r}">${r}</option>`).join("");
    const orgs = ["TGT","IKT","CS","Math"];
    $("ce-org").innerHTML = orgs.map(o => `<option value="${o}">${o}</option>`).join("");
  })();

  // Init session
  (function initSession() {
    if (user) {
      registered = new Set(regsByUser[user.email] || []);
      recomputeTakenFromRegs();
      $("profile-name").textContent = user.name;
      $("profile-name").classList.remove("hidden");
      $("btn-logout").classList.remove("hidden");
      $("btn-login-nav").classList.add("hidden");
      $("welcome-text").textContent = `Xoş gəldin, ${user.name}!`;
      populateFilters();
      renderEvents(events);
      renderRegistered();
      renderRegisteredPage();
      if (user.role === "organizer") { renderOrganizerEvents(); showScreen("organizer"); }
      else { showScreen("dashboard"); }
    } else {
      populateFilters();
      renderEvents(events);
      renderRegistered();
      renderRegisteredPage();
      showScreen("login");
    }
  })();
});