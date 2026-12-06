// =====================================================================
// backend/db.js - Koneksi Pool PostgreSQL & Helper Serialisasi Data
// =====================================================================

require("dotenv").config();
var { Pool } = require("pg");

var rawConnStr = process.env.DATABASE_URL || "postgresql://postgres:postgres@localhost:5432/lapor_rusdi";
var isLocalDb = rawConnStr.indexOf("@localhost") !== -1 || rawConnStr.indexOf("@127.0.0.1") !== -1;
var envSsl = String(process.env.DB_SSL || "").trim().toLowerCase();
var useSsl = envSsl === "true" ||
  (envSsl !== "false" && !isLocalDb) ||
  rawConnStr.indexOf("sslmode=require") !== -1;

// Bersihkan parameter sslmode pada URI cloud (Supabase/Neon) agar pg v8.13+ tidak menimpa rejectUnauthorized: false
var cleanConnStr = useSsl
  ? rawConnStr.replace(/([?&])sslmode=[^&]*(&|$)/i, function (_, p1, p2) {
      return p2 === "&" ? p1 : "";
    }).replace(/[?&]$/, "")
  : rawConnStr;

var pool = new Pool({
  connectionString: cleanConnStr,
  ssl: useSsl ? { rejectUnauthorized: false } : false
});

function padTwo(n) {
  var s = String(n);
  return s.length < 2 ? "0" + s : s;
}

function formatTimestamp(val) {
  if (!val) { return null; }
  var d = val instanceof Date ? val : new Date(val);
  if (isNaN(d.getTime())) { return String(val); }
  return d.getFullYear() + "-" + padTwo(d.getMonth() + 1) + "-" + padTwo(d.getDate()) +
    " " + padTwo(d.getHours()) + ":" + padTwo(d.getMinutes()) + ":" + padTwo(d.getSeconds());
}

function formatDateOnly(val) {
  if (!val) { return null; }
  var d = val instanceof Date ? val : new Date(val);
  if (isNaN(d.getTime())) { return String(val).slice(0, 10); }
  return d.getFullYear() + "-" + padTwo(d.getMonth() + 1) + "-" + padTwo(d.getDate());
}

function toUiStatus(s) {
  var map = {
    menunggu: "Menunggu",
    diverifikasi: "Diverifikasi",
    diproses: "Diproses",
    selesai: "Selesai",
    ditolak: "Ditolak"
  };
  var key = String(s || "menunggu").toLowerCase();
  return map[key] || "Menunggu";
}

function toDbStatus(s) {
  var key = String(s || "menunggu").trim().toLowerCase();
  var valid = ["menunggu", "diverifikasi", "diproses", "selesai", "ditolak"];
  return valid.indexOf(key) !== -1 ? key : "menunggu";
}

function toUiPriority(p) {
  if (!p) { return ""; }
  var map = {
    rendah: "Rendah",
    sedang: "Sedang",
    tinggi: "Tinggi",
    darurat: "Darurat"
  };
  var key = String(p).toLowerCase();
  return map[key] || "";
}

function toDbPriority(p) {
  if (!p || String(p).trim() === "") { return null; }
  var key = String(p).trim().toLowerCase();
  var valid = ["rendah", "sedang", "tinggi", "darurat"];
  return valid.indexOf(key) !== -1 ? key : null;
}

function serializeUser(row) {
  if (!row) { return null; }
  var roleNorm = String(row.role || "pelapor").toLowerCase();
  if (roleNorm === "mahasiswa" || roleNorm === "dosen" || roleNorm === "user") {
    roleNorm = "pelapor";
  }
  return {
    id: String(row.id),
    name: row.full_name,
    email: row.email,
    phone: row.phone || "",
    role: roleNorm,
    specialization: row.specialization || ""
  };
}

// Pastikan kolom tambahan UI tersedia meskipun dihubungkan ke database lapor_rusdi yang sudah ada sebelumnya
var compatChecked = false;
async function ensureDatabaseCompat() {
  if (compatChecked) { return; }
  var client = await pool.connect();
  try {
    await client.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(30) DEFAULT ''");
    await client.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS specialization VARCHAR(120) DEFAULT ''");
    await client.query("ALTER TABLE reports ADD COLUMN IF NOT EXISTS report_code VARCHAR(20)");
    await client.query("ALTER TABLE reports ADD COLUMN IF NOT EXISTS location_label VARCHAR(200) DEFAULT ''");
    await client.query("ALTER TABLE reports ADD COLUMN IF NOT EXISTS admin_note TEXT DEFAULT ''");
    await client.query("ALTER TABLE reports ADD COLUMN IF NOT EXISTS repair_note TEXT DEFAULT ''");
    await client.query("UPDATE reports SET report_code = 'LRD-' || LPAD(id::text, 4, '0') WHERE report_code IS NULL OR report_code = ''");
    compatChecked = true;
  } finally {
    client.release();
  }
}

async function findReport(clientOrPool, idOrCode) {
  var param = String(idOrCode || "").trim();
  var res = await clientOrPool.query(
    `SELECT r.*, COALESCE(r.report_code, 'LRD-' || LPAD(r.id::text, 4, '0')) AS code_norm,
            a.technician_id, a.scheduled_at, a.completed_at AS assign_completed_at
     FROM reports r
     LEFT JOIN assignments a ON a.report_id = r.id
     WHERE r.is_deleted = FALSE
       AND (r.report_code = $1 OR r.id::text = $1)
     LIMIT 1`,
    [param]
  );
  return res.rows[0] || null;
}

// Resolusi string lokasi UI ("Gedung A — Ruang Lab 3") menjadi building_id & room_id di PostgreSQL
async function resolveBuildingAndRoom(client, locationString) {
  var teks = String(locationString || "").trim();
  var bagian = teks.split(" — ");
  var namaGedung = (bagian[0] || "Gedung Kampus").trim();
  var namaRuang = bagian.length > 1 ? bagian.slice(1).join(" — ").trim() : "";

  if (namaGedung.indexOf(",") !== -1 && namaRuang === "") {
    var pecahKoma = namaGedung.split(",");
    namaGedung = pecahKoma[0].trim();
    namaRuang = pecahKoma.slice(1).join(",").trim();
  }

  var bRes = await client.query("SELECT id FROM buildings WHERE LOWER(name) = LOWER($1) LIMIT 1", [namaGedung]);
  var buildingId;
  if (bRes.rows.length > 0) {
    buildingId = bRes.rows[0].id;
  } else {
    buildingId = (await client.query("INSERT INTO buildings (name) VALUES ($1) RETURNING id", [namaGedung])).rows[0].id;
  }

  var roomId = null;
  if (namaRuang !== "") {
    var rRes = await client.query(
      "SELECT id FROM rooms WHERE building_id = $1 AND LOWER(name) = LOWER($2) LIMIT 1",
      [buildingId, namaRuang]
    );
    if (rRes.rows.length > 0) {
      roomId = rRes.rows[0].id;
    } else {
      roomId = (await client.query(
        "INSERT INTO rooms (building_id, name) VALUES ($1, $2) RETURNING id",
        [buildingId, namaRuang]
      )).rows[0].id;
    }
  }

  return { buildingId: buildingId, roomId: roomId, label: teks };
}

async function upsertAttachment(client, reportId, photoType, fileData, actorId) {
  if (fileData === undefined) { return; }
  if (!fileData || fileData === "") {
    await client.query("DELETE FROM attachments WHERE report_id = $1 AND photo_type = $2", [reportId, photoType]);
    return;
  }
  await client.query("DELETE FROM attachments WHERE report_id = $1 AND photo_type = $2", [reportId, photoType]);
  await client.query(
    "INSERT INTO attachments (report_id, photo_type, file_data, uploaded_by) VALUES ($1, $2, $3, $4)",
    [reportId, photoType, fileData, actorId || null]
  );
}

async function fetchBootstrapState(currentUser) {
  await ensureDatabaseCompat();

  var [
    usersRes,
    catRes,
    locRes,
    bldgOnlyRes,
    repRes,
    attRes,
    histRes,
    comRes,
    supRes,
    notifRes
  ] = await Promise.all([
    pool.query("SELECT id, full_name, email, phone, role, specialization FROM users ORDER BY id"),
    pool.query("SELECT name FROM categories ORDER BY id"),
    pool.query("SELECT b.name AS building_name, rm.name AS room_name FROM rooms rm JOIN buildings b ON b.id = rm.building_id ORDER BY b.name, rm.name"),
    pool.query("SELECT b.name FROM buildings b WHERE NOT EXISTS (SELECT 1 FROM rooms rm WHERE rm.building_id = b.id) ORDER BY b.name"),
    pool.query(
      `SELECT r.id,
              COALESCE(r.report_code, 'LRD-' || LPAD(r.id::text, 4, '0')) AS report_code,
              r.title, r.description, r.location_label, r.priority, r.status,
              r.reporter_id, u.full_name AS reporter_name,
              c.name AS category_name,
              b.name AS building_name,
              rm.name AS room_name,
              r.admin_note, r.repair_note, r.created_at, r.resolved_at,
              a.technician_id, a.scheduled_at, a.completed_at
       FROM reports r
       LEFT JOIN categories c ON c.id = r.category_id
       LEFT JOIN buildings b ON b.id = r.building_id
       LEFT JOIN rooms rm ON rm.id = r.room_id
       LEFT JOIN users u ON u.id = r.reporter_id
       LEFT JOIN LATERAL (
         SELECT technician_id, scheduled_at, completed_at
         FROM assignments
         WHERE report_id = r.id
         ORDER BY id DESC
         LIMIT 1
       ) a ON TRUE
       WHERE r.is_deleted = FALSE
       ORDER BY r.id DESC`
    ),
    pool.query(
      `SELECT att.report_id, att.photo_type, att.file_data
       FROM attachments att
       JOIN reports r ON r.id = att.report_id
       WHERE r.is_deleted = FALSE`
    ),
    pool.query(
      `SELECT COALESCE(r.report_code, 'LRD-' || LPAD(r.id::text, 4, '0')) AS report_code,
              h.status, h.note, h.created_at, h.actor_id
       FROM status_history h
       JOIN reports r ON r.id = h.report_id
       WHERE r.is_deleted = FALSE
       ORDER BY h.created_at ASC, h.id ASC`
    ),
    pool.query(
      `SELECT cm.id,
              COALESCE(r.report_code, 'LRD-' || LPAD(r.id::text, 4, '0')) AS report_code,
              cm.user_id, u.full_name AS author_name, cm.comment_text, cm.created_at
       FROM report_comments cm
       JOIN reports r ON r.id = cm.report_id
       LEFT JOIN users u ON u.id = cm.user_id
       WHERE r.is_deleted = FALSE
       ORDER BY cm.created_at ASC, cm.id ASC`
    ),
    pool.query(
      `SELECT COALESCE(r.report_code, 'LRD-' || LPAD(r.id::text, 4, '0')) AS report_code,
              s.user_id, s.created_at
       FROM report_supports s
       JOIN reports r ON r.id = s.report_id
       WHERE r.is_deleted = FALSE`
    ),
    currentUser
      ? pool.query(
          `SELECT n.id, n.user_id, n.title, n.message, n.is_read, n.created_at,
                  CASE WHEN r.id IS NOT NULL AND r.is_deleted = FALSE
                       THEN COALESCE(r.report_code, 'LRD-' || LPAD(r.id::text, 4, '0'))
                       ELSE NULL END AS report_code
           FROM notifications n
           LEFT JOIN reports r ON r.id = n.report_id
           WHERE n.user_id = $1
           ORDER BY n.created_at DESC, n.id DESC`,
          [currentUser.id]
        )
      : Promise.resolve({ rows: [] })
  ]);

  var attMap = {};
  attRes.rows.forEach(function (a) {
    if (!attMap[a.report_id]) { attMap[a.report_id] = {}; }
    if (a.file_data && (a.file_data.indexOf("data:") === 0 || a.file_data.indexOf("http") === 0 || a.file_data.indexOf("assets/") === 0)) {
      attMap[a.report_id][a.photo_type] = a.file_data;
    }
  });

  var locations = [];
  locRes.rows.forEach(function (l) {
    locations.push(l.building_name + " — " + l.room_name);
  });
  bldgOnlyRes.rows.forEach(function (b) {
    locations.push(b.name);
  });

  var reports = repRes.rows.map(function (r) {
    var lokasi = r.location_label && r.location_label.trim() !== ""
      ? r.location_label
      : (r.building_name ? (r.room_name ? r.building_name + " — " + r.room_name : r.building_name) : "-");
    var photos = attMap[r.id] || {};
    var statusUi = toUiStatus(r.status);
    return {
      id: r.report_code,
      dbId: r.id,
      title: r.title,
      category: r.category_name || "Lainnya",
      location: lokasi,
      description: r.description || "",
      priority: toUiPriority(r.priority),
      userId: String(r.reporter_id),
      reporterName: r.reporter_name || "Pengguna kampus",
      status: statusUi,
      date: formatTimestamp(r.created_at),
      scheduledDate: r.scheduled_at ? formatDateOnly(r.scheduled_at) : null,
      completedDate: r.resolved_at ? formatTimestamp(r.resolved_at) : (r.completed_at ? formatTimestamp(r.completed_at) : null),
      technicianId: statusUi === "Ditolak" || !r.technician_id ? null : String(r.technician_id),
      adminNote: r.admin_note || "",
      repairNote: r.repair_note || "",
      reportPhoto: photos.bukti || "",
      beforePhoto: photos.sebelum || "",
      afterPhoto: photos.sesudah || ""
    };
  });

  return {
    user: currentUser ? serializeUser(currentUser) : null,
    users: usersRes.rows.map(serializeUser),
    categories: catRes.rows.map(function (c) { return c.name; }),
    locations: locations,
    reports: reports,
    history: histRes.rows.map(function (h) {
      return {
        reportId: h.report_code,
        status: toUiStatus(h.status),
        note: h.note || "",
        date: formatTimestamp(h.created_at),
        actorId: h.actor_id ? String(h.actor_id) : null
      };
    }),
    comments: comRes.rows.map(function (cm) {
      return {
        id: String(cm.id),
        reportId: cm.report_code,
        userId: String(cm.user_id),
        author: cm.author_name || "Pengguna kampus",
        text: cm.comment_text || "",
        date: formatTimestamp(cm.created_at)
      };
    }),
    supports: supRes.rows.map(function (s) {
      return {
        reportId: s.report_code,
        userId: String(s.user_id),
        date: formatTimestamp(s.created_at)
      };
    }),
    notifications: notifRes.rows.map(function (n) {
      return {
        id: String(n.id),
        userId: String(n.user_id),
        title: n.title,
        message: n.message,
        date: formatTimestamp(n.created_at),
        isRead: !!n.is_read,
        reportId: n.report_code
      };
    })
  };
}

module.exports = {
  pool: pool,
  ensureDatabaseCompat: ensureDatabaseCompat,
  formatTimestamp: formatTimestamp,
  formatDateOnly: formatDateOnly,
  toUiStatus: toUiStatus,
  toDbStatus: toDbStatus,
  toUiPriority: toUiPriority,
  toDbPriority: toDbPriority,
  serializeUser: serializeUser,
  findReport: findReport,
  resolveBuildingAndRoom: resolveBuildingAndRoom,
  upsertAttachment: upsertAttachment,
  fetchBootstrapState: fetchBootstrapState
};
