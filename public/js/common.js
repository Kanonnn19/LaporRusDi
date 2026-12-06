// =====================================================
// common.js - Klien API Back-End + Utilitas Umum UI
// Otomatis terhubung ke Express + PostgreSQL (/api/*),
// dengan fallback ke LocalStorage bila dibuka tanpa server.
// =====================================================

// Jika Front-End & Back-End di-hosting di domain berbeda, isi URL server di bawah ini (tanpa garis miring akhir)
var API_BASE_URL = window.LAPORRUSDI_API_URL || "";
var TOKEN_KEY = "laporrusdi_token";
var FLASH_TOAST_KEY = "laporrusdi_flash_toast";

var IS_API_MODE = false;
var APP_READY = false;
var readyCallbacks = [];
var APP_STATE = {
  user: null,
  users: [],
  categories: [],
  locations: [],
  reports: [],
  history: [],
  comments: [],
  supports: [],
  notifications: []
};

var idCounter = 0;
var REPORT_STATUSES = ["Menunggu", "Diverifikasi", "Diproses", "Selesai", "Ditolak"];
var REPORT_PRIORITIES = ["Rendah", "Sedang", "Tinggi", "Darurat"];
var DEFAULT_LOCATIONS = [
  "Gedung A, Lantai 2",
  "Gedung B, Lantai 2",
  "Toilet Lantai 1",
  "Perpustakaan",
  "Kantin Kampus",
  "Laboratorium Terpadu"
];

function getAuthToken() {
  try { return localStorage.getItem(TOKEN_KEY); } catch (e) { return null; }
}

function setAuthToken(token) {
  try {
    if (token) { localStorage.setItem(TOKEN_KEY, token); }
    else { localStorage.removeItem(TOKEN_KEY); }
  } catch (e) {}
}

async function apiRequest(endpoint, options) {
  var opts = options || {};
  var headers = Object.assign({ "Content-Type": "application/json" }, opts.headers || {});
  var token = getAuthToken();
  if (token) {
    headers.Authorization = "Bearer " + token;
  }
  var config = {
    method: opts.method || "GET",
    headers: headers
  };
  if (opts.body !== undefined) {
    config.body = typeof opts.body === "string" ? opts.body : JSON.stringify(opts.body);
  }
  var response = await fetch(API_BASE_URL + "/api" + endpoint, config);
  var payload = {};
  try { payload = await response.json(); } catch (e) {}
  if (!response.ok) {
    var err = new Error(payload.error || ("Permintaan gagal (HTTP " + response.status + ")"));
    err.status = response.status;
    throw err;
  }
  return payload;
}

async function refreshBootstrap() {
  var data = await apiRequest("/bootstrap");
  IS_API_MODE = true;
  APP_STATE.user = data.user || null;
  APP_STATE.users = Array.isArray(data.users) ? data.users : [];
  APP_STATE.categories = Array.isArray(data.categories) ? data.categories : [];
  APP_STATE.locations = Array.isArray(data.locations) ? data.locations : [];
  APP_STATE.reports = Array.isArray(data.reports) ? data.reports : [];
  APP_STATE.history = Array.isArray(data.history) ? data.history : [];
  APP_STATE.comments = Array.isArray(data.comments) ? data.comments : [];
  APP_STATE.supports = Array.isArray(data.supports) ? data.supports : [];
  APP_STATE.notifications = Array.isArray(data.notifications) ? data.notifications : [];
  if (!APP_STATE.user && getAuthToken()) {
    setAuthToken(null);
  }
  return APP_STATE;
}

function onAppReady(fn) {
  if (APP_READY) {
    fn();
  } else {
    readyCallbacks.push(fn);
  }
}

function storageKey(name) {
  if (typeof KEYS !== "undefined" && KEYS[name]) { return KEYS[name]; }
  return "laporrusdi_" + name;
}

function stateBucketForKey(key) {
  if (typeof KEYS !== "undefined") {
    if (key === KEYS.users) { return "users"; }
    if (key === KEYS.reports) { return "reports"; }
    if (key === KEYS.categories) { return "categories"; }
    if (key === KEYS.locations || key === "laporrusdi_locations") { return "locations"; }
    if (key === KEYS.history) { return "history"; }
    if (key === KEYS.notifications) { return "notifications"; }
    if (key === KEYS.comments) { return "comments"; }
    if (key === KEYS.supports) { return "supports"; }
  }
  return null;
}

function getData(key) {
  if (IS_API_MODE) {
    var bucket = stateBucketForKey(key);
    if (bucket && Array.isArray(APP_STATE[bucket])) {
      return APP_STATE[bucket].slice();
    }
  }
  var text = localStorage.getItem(key);
  if (text === null) { return []; }
  try {
    var parsed = JSON.parse(text);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

function saveData(key, data) {
  if (IS_API_MODE) {
    var bucket = stateBucketForKey(key);
    if (bucket) { APP_STATE[bucket] = data; }
    return true;
  }
  try {
    localStorage.setItem(key, JSON.stringify(data));
    return true;
  } catch (e) {
    showToast("Penyimpanan browser penuh. Gunakan foto berukuran lebih kecil atau reset data.", "error");
    return false;
  }
}

function setFlashToast(message, type) {
  try {
    sessionStorage.setItem(FLASH_TOAST_KEY, JSON.stringify({ message: message, type: type || "info" }));
  } catch (e) {}
}

function consumeFlashToast() {
  try {
    var raw = sessionStorage.getItem(FLASH_TOAST_KEY);
    if (!raw) { return; }
    sessionStorage.removeItem(FLASH_TOAST_KEY);
    var data = JSON.parse(raw);
    if (data && data.message) {
      showToast(data.message, data.type || "info");
    }
  } catch (e) {}
}

function getCurrentUser() {
  if (IS_API_MODE) {
    return APP_STATE.user;
  }
  if (typeof KEYS === "undefined") { return null; }
  var id = localStorage.getItem(KEYS.session);
  if (id === null) { return null; }
  var users = getData(KEYS.users);
  for (var i = 0; i < users.length; i++) {
    if (String(users[i].id) === String(id)) { return users[i]; }
  }
  return null;
}

function requireLogin() {
  var user = getCurrentUser();
  if (user === null) {
    setFlashToast("Silakan masuk terlebih dahulu untuk mengakses halaman tersebut.", "info");
    window.location.href = "login.html";
    return null;
  }
  return user;
}

function requireRole(role) {
  var user = getCurrentUser();
  if (user === null) {
    setFlashToast("Silakan masuk terlebih dahulu.", "info");
    window.location.href = "login.html";
    return null;
  }
  if (user.role !== role) {
    var namaPeran = role === "admin" ? "Admin Sarpras" : (role === "teknisi" ? "Teknisi" : "Pelapor");
    setFlashToast("Halaman tersebut khusus untuk akun " + namaPeran + ".", "info");
    window.location.href = getDashboardPage(user.role);
    return null;
  }
  return user;
}

function getDashboardPage(role) {
  if (role === "admin") { return "admin-dashboard.html"; }
  if (role === "teknisi") { return "technician-dashboard.html"; }
  return "user-dashboard.html";
}

function logout() {
  setAuthToken(null);
  APP_STATE.user = null;
  if (typeof KEYS !== "undefined") { localStorage.removeItem(KEYS.session); }
  setFlashToast("Kamu berhasil keluar dari akun.", "info");
  window.location.href = "login.html";
}

function generateId(prefix) {
  idCounter++;
  return prefix + Date.now() + "-" + idCounter;
}

function padTwo(n) {
  var s = String(n);
  return s.length < 2 ? "0" + s : s;
}

function getToday() {
  var d = new Date();
  return d.getFullYear() + "-" + padTwo(d.getMonth() + 1) + "-" + padTwo(d.getDate());
}

function getNowTimestamp() {
  var d = new Date();
  return getToday() + " " + padTwo(d.getHours()) + ":" + padTwo(d.getMinutes()) + ":" + padTwo(d.getSeconds());
}

function parseLocalDate(text) {
  if (!text) { return null; }
  var str = String(text).trim();
  var m = str.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) {
    var thn = parseInt(m[1], 10);
    var bln = parseInt(m[2], 10) - 1;
    var hri = parseInt(m[3], 10);
    var jam = m[4] ? parseInt(m[4], 10) : 0;
    var mnt = m[5] ? parseInt(m[5], 10) : 0;
    var dtk = m[6] ? parseInt(m[6], 10) : 0;
    return new Date(thn, bln, hri, jam, mnt, dtk);
  }
  var fallback = new Date(str);
  return isNaN(fallback.getTime()) ? null : fallback;
}

function getTimestamp(text) {
  var d = parseLocalDate(text);
  return d ? d.getTime() : 0;
}

function formatDate(text) {
  var bulan = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  var d = parseLocalDate(text);
  if (!d) { return "-"; }
  return d.getDate() + " " + bulan[d.getMonth()] + " " + d.getFullYear();
}

function formatDateTime(text) {
  if (!text) { return "-"; }
  var str = String(text).trim();
  var tanggal = formatDate(str);
  if (tanggal === "-") { return "-"; }
  var m = str.match(/[T\s](\d{2}):(\d{2})/);
  if (m) {
    return tanggal + ", " + m[1] + ":" + m[2];
  }
  return tanggal;
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "").trim());
}

function isValidPhone(phone) {
  var s = String(phone || "").trim();
  if (s === "") { return true; }
  var digits = s.replace(/\D/g, "");
  return /^[0-9+\-\s()]+$/.test(s) && digits.length >= 8 && digits.length <= 15;
}

function escapeHtml(text) {
  var div = document.createElement("div");
  div.textContent = text === null || text === undefined ? "" : String(text);
  return div.innerHTML.replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function getQueryParam(name) {
  return new URLSearchParams(window.location.search).get(name);
}

function statusBadge(status) {
  var s = status || "Menunggu";
  return '<span class="badge badge-' + escapeHtml(s.toLowerCase()) + '">' + escapeHtml(s) + '</span>';
}

function priorityBadge(priority) {
  if (!priority) { return '<span class="muted">-</span>'; }
  return '<span class="badge badge-' + escapeHtml(priority.toLowerCase()) + '">' + escapeHtml(priority) + '</span>';
}

function getReportLocation(report) {
  if (!report) { return "-"; }
  if (report.location && String(report.location).trim() !== "") {
    return String(report.location).trim();
  }
  return "-";
}

function reportNumber(id) {
  var angka = parseInt(String(id || "").replace(/\D/g, ""), 10);
  return isNaN(angka) ? 0 : angka;
}

function compareReportNewest(a, b) {
  var diff = getTimestamp(b.date) - getTimestamp(a.date);
  if (diff !== 0) { return diff; }
  return reportNumber(b.id) - reportNumber(a.id);
}

function generateReportId() {
  var reports = getData(KEYS.reports);
  var terbesar = 0;
  for (var i = 0; i < reports.length; i++) {
    var angka = reportNumber(reports[i].id);
    if (angka > terbesar) { terbesar = angka; }
  }
  var baru = String(terbesar + 1);
  while (baru.length < 4) { baru = "0" + baru; }
  return "LRD-" + baru;
}

function getReportById(id) {
  if (id === null || id === undefined) { return null; }
  var reports = getData(KEYS.reports);
  for (var i = 0; i < reports.length; i++) {
    if (String(reports[i].id) === String(id)) { return reports[i]; }
  }
  return null;
}

function updateReport(id, changes) {
  var reports = getData(KEYS.reports);
  for (var i = 0; i < reports.length; i++) {
    if (String(reports[i].id) === String(id)) {
      for (var key in changes) {
        if (Object.prototype.hasOwnProperty.call(changes, key)) {
          reports[i][key] = changes[key];
        }
      }
      if (!saveData(KEYS.reports, reports)) { return null; }
      return reports[i];
    }
  }
  return null;
}

async function deleteReportAction(reportId) {
  if (IS_API_MODE) {
    await apiRequest("/reports/" + encodeURIComponent(reportId), { method: "DELETE" });
    await refreshBootstrap();
    return true;
  }
  return deleteReportCascade(reportId);
}

function deleteReportCascade(reportId) {
  var idStr = String(reportId);
  var reports = getData(KEYS.reports).filter(function (r) { return String(r.id) !== idStr; });
  if (!saveData(KEYS.reports, reports)) { return false; }

  saveData(KEYS.history, getData(KEYS.history).filter(function (h) { return String(h.reportId) !== idStr; }));
  saveData(KEYS.comments, getData(KEYS.comments).filter(function (c) { return String(c.reportId) !== idStr; }));
  saveData(KEYS.supports, getData(KEYS.supports).filter(function (s) { return String(s.reportId) !== idStr; }));
  saveData(KEYS.notifications, getData(KEYS.notifications).filter(function (n) { return String(n.reportId) !== idStr; }));
  return true;
}

function getUserById(id) {
  if (id === null || id === undefined) { return null; }
  var users = getData(KEYS.users);
  for (var i = 0; i < users.length; i++) {
    if (String(users[i].id) === String(id)) { return users[i]; }
  }
  return null;
}

function syncUserDisplayName(userId, newName) {
  if (!userId || !newName) { return; }
  var reports = getData(KEYS.reports);
  var repChanged = false;
  for (var i = 0; i < reports.length; i++) {
    if (String(reports[i].userId) === String(userId) && reports[i].reporterName !== newName) {
      reports[i].reporterName = newName;
      repChanged = true;
    }
  }
  if (repChanged) { saveData(KEYS.reports, reports); }

  var comments = getData(KEYS.comments);
  var comChanged = false;
  for (var j = 0; j < comments.length; j++) {
    if (String(comments[j].userId) === String(userId) && comments[j].author !== newName) {
      comments[j].author = newName;
      comChanged = true;
    }
  }
  if (comChanged) { saveData(KEYS.comments, comments); }
}

function getTechnicians() {
  var users = getData(KEYS.users);
  var hasil = [];
  for (var i = 0; i < users.length; i++) {
    if (users[i].role === "teknisi") { hasil.push(users[i]); }
  }
  return hasil;
}

function addStatusHistory(reportId, status, note, actorId) {
  var history = getData(KEYS.history);
  history.push({ reportId: reportId, status: status, note: note, date: getNowTimestamp(), actorId: actorId });
  saveData(KEYS.history, history);
}

function addNotification(userId, title, message, reportId) {
  if (userId === null || userId === undefined) { return; }
  var list = getData(KEYS.notifications);
  list.push({
    id: generateId("n"),
    userId: userId,
    title: title,
    message: message,
    date: getNowTimestamp(),
    isRead: false,
    reportId: reportId || null
  });
  saveData(KEYS.notifications, list);
}

function notifyRole(role, title, message, reportId) {
  var users = getData(KEYS.users);
  for (var i = 0; i < users.length; i++) {
    if (users[i].role === role) { addNotification(users[i].id, title, message, reportId); }
  }
}

function assignTechnician(reportId, techId, note, actorId, options) {
  var report = getReportById(reportId);
  var tech = getUserById(techId);
  if (report === null || tech === null || tech.role !== "teknisi") { return false; }

  var opts = options || {};
  var oldTechId = report.technicianId;
  var changes = { technicianId: tech.id };

  var targetStatus = opts.targetStatus || report.status;
  if (targetStatus === "Menunggu") {
    targetStatus = "Diverifikasi";
  } else if (!opts.targetStatus && oldTechId && oldTechId !== tech.id && report.status === "Diproses") {
    targetStatus = "Diverifikasi";
  }
  changes.status = targetStatus;

  if (opts.priority !== undefined && opts.priority !== "") {
    changes.priority = opts.priority;
  }
  if (opts.scheduledDate !== undefined) {
    changes.scheduledDate = opts.scheduledDate || null;
  }
  if (note !== undefined && note !== "") {
    changes.adminNote = note;
  }
  if (targetStatus === "Selesai" && !report.completedDate) {
    changes.completedDate = getNowTimestamp();
  } else if (targetStatus !== "Selesai") {
    changes.completedDate = null;
  }

  if (!updateReport(reportId, changes)) { return false; }

  if (oldTechId && oldTechId !== tech.id) {
    addNotification(oldTechId, "Penugasan dialihkan", "Tiket " + reportId + " telah dialihkan ke teknisi lain.", reportId);
  }

  var infoJadwal = changes.scheduledDate ? " (Jadwal: " + formatDate(changes.scheduledDate) + ")" : "";
  var teksHistory = "Ditugaskan kepada " + tech.name + infoJadwal + (note ? ". " + note : ".");
  addStatusHistory(reportId, targetStatus, teksHistory, actorId);

  addNotification(tech.id, "Tugas perbaikan baru", "Kamu ditugaskan menangani " + reportId + ": " + report.title + infoJadwal + ".", reportId);
  addNotification(report.userId, "Laporan ditugaskan", reportId + " ditangani oleh " + tech.name + " (Status: " + targetStatus + ").", reportId);
  return true;
}

function compressImageFile(file, callback) {
  if (!file) { callback(null, "Tidak ada file yang dipilih."); return; }
  if (!file.type || file.type.indexOf("image/") !== 0) {
    callback(null, "File harus berupa gambar (JPG, PNG, atau WEBP).");
    return;
  }
  if (file.size > 10 * 1024 * 1024) {
    callback(null, "Ukuran gambar maksimal 10 MB.");
    return;
  }
  var reader = new FileReader();
  reader.onerror = function () { callback(null, "Gagal membaca file gambar."); };
  reader.onload = function (ev) {
    var img = new Image();
    img.onerror = function () { callback(null, "Format gambar tidak didukung."); };
    img.onload = function () {
      var maxDim = 800;
      var w = img.width;
      var h = img.height;
      if (w > maxDim || h > maxDim) {
        if (w >= h) {
          h = Math.round((h * maxDim) / w);
          w = maxDim;
        } else {
          w = Math.round((w * maxDim) / h);
          h = maxDim;
        }
      }
      var canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      var ctx = canvas.getContext("2d");
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      var dataUrl = canvas.toDataURL("image/jpeg", 0.72);
      callback(dataUrl, null);
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}

function ensureTechnicians() {
  if (typeof KEYS === "undefined" || IS_API_MODE) { return; }
  var users = getData(KEYS.users);
  if (users.length === 0) { return; }
  for (var i = 0; i < users.length; i++) {
    if (users[i].role === "teknisi") { return; }
  }
  users.push({ id: "u-teknisi1", name: "Agus Septio", email: "agus@rusdi.ac.id", password: "teknisi123", phone: "0812-3456-7890", role: "teknisi", specialization: "Kelistrikan & AC" });
  users.push({ id: "u-teknisi2", name: "Budi Santoso", email: "budi.teknisi@rusdi.ac.id", password: "teknisi123", phone: "0821-9876-5432", role: "teknisi", specialization: "Plumbing & Sanitasi" });
  saveData(KEYS.users, users);
}

function ensureLocations() {
  if (IS_API_MODE) { return; }
  var key = storageKey("locations");
  var current = getData(key);
  if (current.length === 0) { saveData(key, DEFAULT_LOCATIONS); }
}

function showToast(message, type) {
  var box = document.querySelector("#toast-box");
  if (box === null) {
    box = document.createElement("div");
    box.id = "toast-box";
    document.body.appendChild(box);
  }
  var toast = document.createElement("div");
  toast.className = "toast toast-" + (type || "info");
  toast.textContent = message;
  box.appendChild(toast);
  setTimeout(function () { toast.remove(); }, 3200);
}

function showConfirm(message, onYes) {
  var bg = document.createElement("div");
  bg.className = "modal-bg";
  bg.innerHTML = '<div class="modal-box"><p>' + escapeHtml(message) + '</p>' +
    '<div class="modal-actions"><button type="button" class="btn btn-light" id="confirm-no">Batal</button>' +
    '<button type="button" class="btn btn-danger" id="confirm-yes">Ya, lanjutkan</button></div></div>';
  document.body.appendChild(bg);
  bg.querySelector("#confirm-no").addEventListener("click", function () { bg.remove(); });
  bg.querySelector("#confirm-yes").addEventListener("click", function () { bg.remove(); onYes(); });
}

function renderNavbar() {
  var box = document.querySelector("#navbar");
  if (box === null) { return; }
  var active = box.getAttribute("data-active");
  var user = getCurrentUser();
  var menu = [
    ["home", "index.html", "Home"],
    ["tentang", "index.html#tentang", "Tentang"],
    ["cara", "index.html#cara-kerja", "Cara Kerja"],
    ["laporan", "reports.html", "Laporan"]
  ];
  if (user === null || user.role === "pelapor") {
    menu.push(["buat", "create-report.html", "Buat Laporan"]);
  }
  menu.push(["bantuan", "help.html", "Bantuan"]);

  var links = "";
  for (var i = 0; i < menu.length; i++) {
    var cls = menu[i][0] === active ? "nav-link active" : "nav-link";
    links += '<a href="' + menu[i][1] + '" class="' + cls + '">' + menu[i][2] + '</a>';
  }

  var tombolDesktop = '<a href="login.html" class="nav-login">Masuk</a>' +
                      '<a href="register.html" class="btn btn-primary btn-sm">Daftar</a>';
  var tombolMobile = '<a href="login.html" class="btn btn-outline">Masuk</a>' +
                     '<a href="register.html" class="btn btn-primary">Daftar</a>';
  if (user !== null) {
    tombolDesktop = '<a href="' + getDashboardPage(user.role) + '" class="nav-login">Dashboard</a>' +
                    '<button type="button" class="btn-logout btn btn-primary btn-sm">Keluar</button>';
    tombolMobile = '<a href="' + getDashboardPage(user.role) + '" class="btn btn-outline">Dashboard</a>' +
                   '<button type="button" class="btn-logout btn btn-primary">Keluar</button>';
  }

  box.innerHTML = '<nav class="navbar"><div class="navbar-inner max-w-6xl mx-auto px-6">' +
    '<a href="index.html" class="nav-logo">Lapor<span>RusDi</span></a>' +
    '<div class="nav-menu">' + links + '</div>' +
    '<div class="nav-right">' + tombolDesktop + '</div>' +
    '<button type="button" id="btn-menu" class="nav-burger" aria-label="Buka menu">' +
    '<svg width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" viewBox="0 0 24 24">' +
    '<path d="M4 6h16M4 12h16M4 18h16"/></svg></button></div>' +
    '<div id="menu-mobile" class="menu-mobile">' + links +
    '<div class="menu-mobile-actions">' + tombolMobile + '</div></div></nav>';

  document.querySelector("#btn-menu").addEventListener("click", function () {
    document.querySelector("#menu-mobile").classList.toggle("open");
  });
  var tombolKeluar = document.querySelectorAll(".btn-logout");
  for (var j = 0; j < tombolKeluar.length; j++) {
    tombolKeluar[j].addEventListener("click", logout);
  }
}

function renderSidebar() {
  var box = document.querySelector("#sidebar");
  var user = getCurrentUser();
  if (box === null || user === null) { return; }
  var menus = {
    pelapor: [
      ["user-dashboard.html", "Dashboard"],
      ["create-report.html", "Buat Laporan"],
      ["reports.html", "Daftar Laporan"],
      ["notifications.html", "Notifikasi"],
      ["profile.html", "Profil"],
      ["help.html", "Bantuan"]
    ],
    admin: [
      ["admin-dashboard.html", "Dashboard"],
      ["admin-reports.html", "Kelola Laporan"],
      ["admin-technicians.html", "Teknisi"],
      ["admin-settings.html", "Kategori & Lokasi"],
      ["notifications.html", "Notifikasi"],
      ["profile.html", "Profil"],
      ["page-testing.html", "Pengujian"],
      ["help.html", "Bantuan"]
    ],
    teknisi: [
      ["technician-dashboard.html", "Dashboard"],
      ["notifications.html", "Notifikasi"],
      ["profile.html", "Profil"],
      ["help.html", "Bantuan"]
    ]
  };
  var list = menus[user.role] || menus.pelapor;
  var belumDibaca = 0;
  var semuaNotif = getData(KEYS.notifications);
  for (var n = 0; n < semuaNotif.length; n++) {
    if (String(semuaNotif[n].userId) === String(user.id) && !semuaNotif[n].isRead) { belumDibaca++; }
  }
  var active = box.getAttribute("data-active");
  var linksHtml = "";
  for (var i = 0; i < list.length; i++) {
    var label = list[i][1];
    if (list[i][0] === "notifications.html" && belumDibaca > 0) {
      label += ' <span class="badge badge-darurat" style="margin-left:6px">' + belumDibaca + '</span>';
    }
    linksHtml += '<a href="' + list[i][0] + '"' + (list[i][0] === active ? ' class="active"' : '') + '>' + label + '</a>';
  }
  linksHtml += '<a href="#" id="sidebar-logout">Keluar</a>';

  box.innerHTML =
    '<div class="sidebar">' +
      '<div class="sidebar-top">' +
        '<div>' +
          '<a href="index.html" class="sidebar-logo">Lapor<span>RusDi</span></a>' +
          '<p class="sidebar-user">' + escapeHtml(user.name) + ' (' + escapeHtml(user.role) + ')</p>' +
        '</div>' +
        '<button type="button" id="sidebar-toggle" class="sidebar-burger" aria-label="Menu navigasi">' +
          '<svg width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16"/></svg>' +
        '</button>' +
      '</div>' +
      '<div id="sidebar-links" class="sidebar-links">' + linksHtml + '</div>' +
    '</div>';

  var toggleBtn = box.querySelector("#sidebar-toggle");
  if (toggleBtn) {
    toggleBtn.addEventListener("click", function () {
      box.querySelector("#sidebar-links").classList.toggle("open");
    });
  }
  box.querySelector("#sidebar-logout").addEventListener("click", function (e) {
    e.preventDefault();
    logout();
  });
}

function renderFooter() {
  var box = document.querySelector("#footer");
  if (box === null) { return; }
  var user = getCurrentUser();
  var menuAksi = user === null
    ? '<a href="create-report.html">Buat Laporan</a><a href="login.html">Masuk</a>'
    : (user.role === "pelapor"
        ? '<a href="create-report.html">Buat Laporan</a><a href="' + getDashboardPage(user.role) + '">Dashboard</a>'
        : '<a href="' + getDashboardPage(user.role) + '">Dashboard</a><a href="help.html">Bantuan</a>');

  var infoMode = IS_API_MODE
    ? '<p class="text-sm">Terhubung ke server Back-End Express &amp; database PostgreSQL (<code>lapor_rusdi</code>).</p>'
    : '<p class="text-sm">Mode pratinjau lokal (LocalStorage browser). Jalankan <code>npm start</code> untuk terhubung ke PostgreSQL.</p>' +
      '<a href="#" id="btn-reset" class="text-[#3B82F6] text-sm inline-block mt-2">Reset data demo lokal</a>';

  box.innerHTML = '<footer class="bg-[#111827] text-slate-400 py-12"><div class="max-w-6xl mx-auto px-6">' +
    '<div class="grid md:grid-cols-3 gap-8">' +
    '<div><p class="text-xl font-extrabold text-white">Lapor<span class="text-[#3B82F6]">RusDi</span></p>' +
    '<p class="text-sm mt-2">Lapor kerusakan fasilitas kampus, pantau sampai beres.</p></div>' +
    '<div><p class="font-semibold text-white mb-2">Menu</p><div class="flex flex-col gap-1 text-sm">' +
    '<a href="index.html">Home</a><a href="reports.html">Laporan</a>' + menuAksi + '</div></div>' +
    '<div><p class="font-semibold text-white mb-2">Status Sistem</p>' + infoMode + '</div></div>' +
    '<p class="text-xs border-t border-slate-700 mt-8 pt-5">&copy; 2026 Lapor RusDi</p></div></footer>';

  var btnReset = box.querySelector("#btn-reset");
  if (btnReset) {
    btnReset.addEventListener("click", function (e) {
      e.preventDefault();
      showConfirm("Semua data lokal akan dikembalikan ke data demo awal. Lanjutkan?", function () {
        if (typeof resetDemoData === "function") { resetDemoData(); }
        showToast("Data demo lokal berhasil direset.", "success");
        setTimeout(function () { window.location.href = "index.html"; }, 800);
      });
    });
  }
}

async function initializeApplication() {
  if (window.location.protocol !== "file:") {
    try {
      await refreshBootstrap();
    } catch (e) {
      IS_API_MODE = false;
      ensureTechnicians();
      ensureLocations();
    }
  } else {
    IS_API_MODE = false;
    ensureTechnicians();
    ensureLocations();
  }

  renderNavbar();
  renderSidebar();
  renderFooter();
  consumeFlashToast();

  APP_READY = true;
  var antrean = readyCallbacks.slice();
  readyCallbacks = [];
  for (var i = 0; i < antrean.length; i++) {
    try { antrean[i](); } catch (err) { console.error(err); }
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initializeApplication);
} else {
  initializeApplication();
}
