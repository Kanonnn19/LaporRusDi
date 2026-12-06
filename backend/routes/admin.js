// =====================================================================
// backend/routes/admin.js - Kelola Laporan, Teknisi, Master Data, & 12 Query Analitik
// =====================================================================

var express = require("express");
var bcrypt = require("bcryptjs");
var db = require("../db");
var { requireAuth, requireRoles } = require("../middleware/auth");

var router = express.Router();

// Endpoint Analitik: Menjalankan 12 Query SQL sesuai rancangan UAS Basis Data
router.get("/admin/analytics", requireAuth, requireRoles("admin"), async function (req, res) {
  try {
    var [q1, q2, q3, q4, q5, q6, q7, q8, q9, q10, q11, q12] = await Promise.all([
      // Query 1: Ringkasan Laporan Bulan Berjalan
      db.pool.query(`
        SELECT COUNT(*)::int AS laporan_masuk,
               COUNT(*) FILTER (WHERE priority IN ('tinggi','darurat'))::int AS tinggi_darurat,
               COUNT(*) FILTER (WHERE status = 'selesai')::int AS selesai,
               COUNT(*) FILTER (WHERE status IN ('menunggu','diverifikasi','diproses'))::int AS belum_selesai,
               COUNT(*) FILTER (WHERE status = 'ditolak')::int AS ditolak
        FROM reports
        WHERE is_deleted = FALSE
          AND TO_CHAR(created_at, 'YYYY-MM') = TO_CHAR(CURRENT_DATE, 'YYYY-MM')
      `),
      // Query 2: Tingkat Penyelesaian Laporan Valid
      db.pool.query(`
        SELECT COUNT(*)::int AS total_laporan,
               COUNT(*) FILTER (WHERE status <> 'ditolak')::int AS laporan_valid,
               COUNT(*) FILTER (WHERE status = 'selesai')::int AS selesai,
               COUNT(*) FILTER (WHERE status IN ('menunggu','diverifikasi','diproses'))::int AS masih_aktif,
               COALESCE(ROUND(100.0 * COUNT(*) FILTER (WHERE status = 'selesai') / NULLIF(COUNT(*) FILTER (WHERE status <> 'ditolak'), 0), 1), 0) AS persen_selesai
        FROM reports
        WHERE is_deleted = FALSE
      `),
      // Query 3: Rata-rata Waktu Penyelesaian Perbaikan
      db.pool.query(`
        SELECT COUNT(*)::int AS laporan_selesai,
               COALESCE(ROUND(AVG(resolved_at::date - created_at::date), 1), 0) AS rata_rata_hari,
               COALESCE(MIN(resolved_at::date - created_at::date), 0) AS tercepat_hari,
               COALESCE(MAX(resolved_at::date - created_at::date), 0) AS terlama_hari
        FROM reports
        WHERE status = 'selesai'
          AND is_deleted = FALSE
          AND resolved_at IS NOT NULL
      `),
      // Query 4: Distribusi Laporan per Status
      db.pool.query(`
        SELECT status,
               COUNT(*)::int AS jumlah,
               COALESCE(ROUND(100.0 * COUNT(*) / NULLIF((SELECT COUNT(*) FROM reports WHERE is_deleted = FALSE), 0), 1), 0) AS persen
        FROM reports
        WHERE is_deleted = FALSE
        GROUP BY status
        ORDER BY jumlah DESC, status
      `),
      // Query 5: Tren Laporan Masuk per Bulan
      db.pool.query(`
        SELECT TO_CHAR(created_at, 'YYYY-MM') AS bulan,
               COUNT(*)::int AS laporan_masuk,
               COUNT(*) FILTER (WHERE priority IN ('tinggi','darurat'))::int AS tinggi_darurat,
               COUNT(*) FILTER (WHERE status = 'selesai')::int AS sudah_selesai
        FROM reports
        WHERE is_deleted = FALSE
        GROUP BY TO_CHAR(created_at, 'YYYY-MM')
        ORDER BY bulan
      `),
      // Query 6: Kategori Kerusakan Paling Sering
      db.pool.query(`
        SELECT c.name AS kategori,
               COUNT(*)::int AS total_laporan,
               COUNT(*) FILTER (WHERE r.status = 'selesai')::int AS selesai,
               ROUND(AVG(CASE WHEN r.status = 'selesai' THEN r.resolved_at::date - r.created_at::date END), 1) AS rata_hari_selesai,
               COALESCE(SUM(r.support_count), 0)::int AS total_dukungan
        FROM reports r
        JOIN categories c ON c.id = r.category_id
        WHERE r.is_deleted = FALSE
        GROUP BY c.id, c.name
        ORDER BY total_laporan DESC, kategori
      `),
      // Query 7: Gedung dengan Beban Kerusakan Tertinggi
      db.pool.query(`
        SELECT b.name AS gedung,
               COUNT(*)::int AS total_laporan,
               COUNT(*) FILTER (WHERE r.priority IN ('tinggi','darurat'))::int AS tinggi_darurat,
               COUNT(*) FILTER (WHERE r.status IN ('menunggu','diverifikasi','diproses'))::int AS belum_selesai
        FROM reports r
        JOIN buildings b ON b.id = r.building_id
        WHERE r.is_deleted = FALSE
        GROUP BY b.id, b.name
        ORDER BY total_laporan DESC, gedung
      `),
      // Query 8: Kinerja Teknisi
      db.pool.query(`
        SELECT u.full_name AS teknisi,
               COUNT(*)::int AS total_tugas,
               COUNT(*) FILTER (WHERE a.completed_at IS NOT NULL)::int AS selesai,
               COUNT(*) FILTER (WHERE a.completed_at IS NULL AND r.status IN ('diverifikasi','diproses'))::int AS sedang_berjalan,
               ROUND(AVG(a.completed_at::date - a.created_at::date), 1) AS rata_hari_pengerjaan
        FROM assignments a
        JOIN users u ON u.id = a.technician_id
        JOIN reports r ON r.id = a.report_id
        WHERE r.is_deleted = FALSE
        GROUP BY u.id, u.full_name
        ORDER BY selesai DESC, teknisi
      `),
      // Query 9: 5 Laporan Aktif dengan Dukungan Terbanyak
      db.pool.query(`
        SELECT COALESCE(r.report_code, 'LRD-' || LPAD(r.id::text, 4, '0')) AS id,
               r.title AS judul,
               c.name AS kategori,
               r.priority AS prioritas,
               r.status,
               r.support_count AS dukungan
        FROM reports r
        JOIN categories c ON c.id = r.category_id
        WHERE r.is_deleted = FALSE
          AND r.status IN ('menunggu','diverifikasi','diproses')
        ORDER BY r.support_count DESC, r.created_at, r.id
        LIMIT 5
      `),
      // Query 10: Laporan Tinggi/Darurat Menunggu > 2 Hari
      db.pool.query(`
        SELECT COALESCE(r.report_code, 'LRD-' || LPAD(r.id::text, 4, '0')) AS id,
               r.title AS judul,
               b.name AS gedung,
               r.priority AS prioritas,
               r.created_at AS dilaporkan,
               (CURRENT_DATE - r.created_at::date)::int AS hari_menunggu
        FROM reports r
        JOIN buildings b ON b.id = r.building_id
        WHERE r.status = 'menunggu'
          AND r.priority IN ('tinggi','darurat')
          AND r.is_deleted = FALSE
          AND CURRENT_DATE - r.created_at::date > 2
        ORDER BY (r.priority = 'darurat') DESC, r.created_at
      `),
      // Query 11: Penugasan Melewati Jadwal Pengerjaan
      db.pool.query(`
        SELECT COALESCE(r.report_code, 'LRD-' || LPAD(r.id::text, 4, '0')) AS id,
               r.title AS judul,
               u.full_name AS teknisi,
               r.status,
               a.scheduled_at AS jadwal,
               (CURRENT_DATE - a.scheduled_at::date)::int AS hari_terlambat
        FROM assignments a
        JOIN reports r ON r.id = a.report_id
        JOIN users u ON u.id = a.technician_id
        WHERE a.completed_at IS NULL
          AND r.status IN ('diverifikasi','diproses')
          AND r.is_deleted = FALSE
          AND a.scheduled_at < NOW()
        ORDER BY a.scheduled_at
      `),
      // Query 12: Ruangan dengan Kerusakan Berulang
      db.pool.query(`
        SELECT rm.name AS ruangan,
               b.name AS gedung,
               COUNT(*)::int AS jumlah_laporan,
               COUNT(DISTINCT r.category_id)::int AS jenis_kerusakan,
               MAX(r.created_at) AS laporan_terakhir
        FROM reports r
        JOIN rooms rm ON rm.id = r.room_id
        JOIN buildings b ON b.id = rm.building_id
        WHERE r.is_deleted = FALSE
        GROUP BY rm.id, rm.name, b.name
        HAVING COUNT(*) >= 2
        ORDER BY jumlah_laporan DESC, ruangan
        LIMIT 5
      `)
    ]);

    return res.json({
      bulanBerjalan: q1.rows[0],
      tingkatPenyelesaian: q2.rows[0],
      waktuPenyelesaian: q3.rows[0],
      distribusiStatus: q4.rows,
      trenBulanan: q5.rows,
      perKategori: q6.rows,
      bebanGedung: q7.rows,
      kinerjaTeknisi: q8.rows,
      topDukungan: q9.rows,
      daruratTertunda: q10.rows,
      terlambatJadwal: q11.rows,
      ruanganBerulang: q12.rows
    });
  } catch (err) {
    return res.status(500).json({ error: "Gagal menjalankan query analitik: " + err.message });
  }
});

// Verifikasi laporan, prioritas, jadwal, dan penugasan teknisi dalam 1 transaksi
router.patch("/admin/reports/:id", requireAuth, requireRoles("admin"), async function (req, res) {
  var client = await db.pool.connect();
  try {
    var r = await db.findReport(client, req.params.id);
    if (!r) {
      return res.status(404).json({ error: "Laporan tidak ditemukan." });
    }

    var statusDb = db.toDbStatus(req.body.status || r.status);
    var priorityDb = req.body.priority !== undefined ? db.toDbPriority(req.body.priority) : r.priority;
    var techId = req.body.technicianId ? Number(req.body.technicianId) : null;
    var scheduledDate = req.body.scheduledDate ? String(req.body.scheduledDate).trim() : null;
    var adminNote = req.body.adminNote !== undefined ? String(req.body.adminNote).trim() : (r.admin_note || "");

    if (statusDb === "menunggu" && techId) {
      statusDb = "diverifikasi";
    }
    if (statusDb === "ditolak" && !adminNote) {
      return res.status(400).json({ error: "Isi alasan penolakan di kolom catatan." });
    }
    if ((statusDb === "diproses" || statusDb === "selesai") && !techId) {
      return res.status(400).json({ error: "Tugaskan teknisi sebelum status Diproses atau Selesai." });
    }
    if ((statusDb === "diverifikasi" || statusDb === "diproses" || statusDb === "selesai") && !priorityDb) {
      return res.status(400).json({ error: "Tentukan prioritas laporan terlebih dahulu." });
    }

    await client.query("BEGIN");

    var oldTechId = r.technician_id ? Number(r.technician_id) : null;
    var oldStatus = String(r.status).toLowerCase();
    var code = r.code_norm;

    if (statusDb === "ditolak") {
      if (oldTechId) {
        await client.query(
          "INSERT INTO notifications (user_id, report_id, title, message) VALUES ($1, $2, 'Tugas dibatalkan', $3)",
          [oldTechId, r.id, "Tiket " + code + " telah ditolak/ditutup oleh Admin."]
        );
      }
      await client.query("DELETE FROM assignments WHERE report_id = $1", [r.id]);
      await client.query(
        "UPDATE reports SET status = 'ditolak', priority = $1, admin_note = $2, resolved_at = NULL WHERE id = $3",
        [priorityDb, adminNote, r.id]
      );
      if (oldStatus !== "ditolak" || adminNote !== (r.admin_note || "")) {
        await client.query(
          "INSERT INTO status_history (report_id, status, note, actor_id) VALUES ($1, 'ditolak', $2, $3)",
          [r.id, adminNote, req.user.id]
        );
        await client.query(
          "INSERT INTO notifications (user_id, report_id, title, message) VALUES ($1, $2, 'Laporan ditolak', $3)",
          [r.reporter_id, r.id, code + " ditolak: " + adminNote]
        );
      }
      await client.query("COMMIT");
      return res.json({ message: "Laporan ditandai Ditolak." });
    }

    var resolvedAt = statusDb === "selesai" ? (r.resolved_at || new Date()) : null;
    await client.query(
      "UPDATE reports SET status = $1, priority = $2, admin_note = $3, resolved_at = $4 WHERE id = $5",
      [statusDb, priorityDb, adminNote, resolvedAt, r.id]
    );

    if (techId) {
      var techRes = await client.query("SELECT id, full_name FROM users WHERE id = $1 AND LOWER(role) = 'teknisi' LIMIT 1", [techId]);
      if (techRes.rows.length === 0) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: "Teknisi tidak ditemukan." });
      }
      var tech = techRes.rows[0];
      var completedAt = statusDb === "selesai" ? resolvedAt : null;

      var existAss = await client.query("SELECT id FROM assignments WHERE report_id = $1 LIMIT 1", [r.id]);
      if (existAss.rows.length > 0) {
        await client.query(
          "UPDATE assignments SET technician_id = $1, assigned_by = $2, scheduled_at = $3, completed_at = $4 WHERE id = $5",
          [tech.id, req.user.id, scheduledDate || null, completedAt, existAss.rows[0].id]
        );
      } else {
        await client.query(
          "INSERT INTO assignments (report_id, technician_id, assigned_by, scheduled_at, completed_at) VALUES ($1, $2, $3, $4, $5)",
          [r.id, tech.id, req.user.id, scheduledDate || null, completedAt]
        );
      }

      if (oldTechId && oldTechId !== tech.id) {
        await client.query(
          "INSERT INTO notifications (user_id, report_id, title, message) VALUES ($1, $2, 'Penugasan dialihkan', $3)",
          [oldTechId, r.id, "Tiket " + code + " telah dialihkan ke teknisi lain."]
        );
      }

      if (oldTechId !== tech.id) {
        var noteHist = "Ditugaskan kepada " + tech.full_name +
          (scheduledDate ? " (Jadwal: " + scheduledDate + ")" : "") +
          (adminNote ? ". " + adminNote : ".");
        await client.query(
          "INSERT INTO status_history (report_id, status, note, actor_id) VALUES ($1, $2, $3, $4)",
          [r.id, statusDb, noteHist, req.user.id]
        );
        await client.query(
          "INSERT INTO notifications (user_id, report_id, title, message) VALUES ($1, $2, 'Tugas perbaikan baru', $3)",
          [tech.id, r.id, "Kamu ditugaskan menangani " + code + ": " + r.title + "."]
        );
        await client.query(
          "INSERT INTO notifications (user_id, report_id, title, message) VALUES ($1, $2, 'Laporan ditugaskan', $3)",
          [r.reporter_id, r.id, code + " ditangani oleh " + tech.full_name + " (Status: " + db.toUiStatus(statusDb) + ")."]
        );
      } else if (oldStatus !== statusDb) {
        await client.query(
          "INSERT INTO status_history (report_id, status, note, actor_id) VALUES ($1, $2, $3, $4)",
          [r.id, statusDb, adminNote || "Status diperbarui oleh Admin.", req.user.id]
        );
        await client.query(
          "INSERT INTO notifications (user_id, report_id, title, message) VALUES ($1, $2, 'Status laporan diperbarui', $3)",
          [r.reporter_id, r.id, code + " kini berstatus " + db.toUiStatus(statusDb) + "."]
        );
      }
    } else {
      if (oldTechId) {
        await client.query("DELETE FROM assignments WHERE report_id = $1", [r.id]);
        await client.query(
          "INSERT INTO notifications (user_id, report_id, title, message) VALUES ($1, $2, 'Penugasan dilepas', $3)",
          [oldTechId, r.id, "Penugasan tiket " + code + " telah dilepas oleh Admin."]
        );
        await client.query(
          "INSERT INTO status_history (report_id, status, note, actor_id) VALUES ($1, $2, $3, $4)",
          [r.id, statusDb, "Penugasan teknisi dilepas oleh Admin." + (adminNote ? " " + adminNote : ""), req.user.id]
        );
      } else if (oldStatus !== statusDb) {
        await client.query(
          "INSERT INTO status_history (report_id, status, note, actor_id) VALUES ($1, $2, $3, $4)",
          [r.id, statusDb, adminNote || "Status diperbarui oleh Admin.", req.user.id]
        );
        await client.query(
          "INSERT INTO notifications (user_id, report_id, title, message) VALUES ($1, $2, 'Status laporan diperbarui', $3)",
          [r.reporter_id, r.id, code + " kini berstatus " + db.toUiStatus(statusDb) + "."]
        );
      }
    }

    await client.query("COMMIT");
    return res.json({ message: "Perubahan berhasil disimpan." });
  } catch (err) {
    await client.query("ROLLBACK");
    return res.status(500).json({ error: "Gagal menyimpan perubahan: " + err.message });
  } finally {
    client.release();
  }
});

// CRUD Teknisi
router.post("/admin/technicians", requireAuth, requireRoles("admin"), async function (req, res) {
  try {
    var name = String(req.body.name || "").trim();
    var specialization = String(req.body.specialization || "").trim();
    var email = String(req.body.email || "").trim().toLowerCase();
    var phone = String(req.body.phone || "").trim();
    var password = String(req.body.password || "");

    if (!name || !specialization || !email || password.length < 6) {
      return res.status(400).json({ error: "Nama, spesialisasi, email, dan password (minimal 6 karakter) wajib diisi." });
    }
    var dup = await db.pool.query("SELECT id FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1", [email]);
    if (dup.rows.length > 0) {
      return res.status(409).json({ error: "Email sudah digunakan akun lain." });
    }
    var hash = await bcrypt.hash(password, 10);
    var ins = await db.pool.query(
      `INSERT INTO users (full_name, email, password_hash, phone, role, specialization)
       VALUES ($1, $2, $3, $4, 'teknisi', $5)
       RETURNING id, full_name, email, phone, role, specialization`,
      [name, email, hash, phone, specialization]
    );
    return res.status(201).json({ technician: db.serializeUser(ins.rows[0]) });
  } catch (err) {
    return res.status(500).json({ error: "Gagal menambah teknisi: " + err.message });
  }
});

router.put("/admin/technicians/:id", requireAuth, requireRoles("admin"), async function (req, res) {
  try {
    var techId = Number(req.params.id);
    var name = String(req.body.name || "").trim();
    var specialization = String(req.body.specialization || "").trim();
    var email = String(req.body.email || "").trim().toLowerCase();
    var phone = String(req.body.phone || "").trim();
    var password = String(req.body.password || "");

    if (!name || !specialization || !email) {
      return res.status(400).json({ error: "Nama, spesialisasi, dan email wajib diisi." });
    }
    var dup = await db.pool.query("SELECT id FROM users WHERE LOWER(email) = LOWER($1) AND id <> $2 LIMIT 1", [email, techId]);
    if (dup.rows.length > 0) {
      return res.status(409).json({ error: "Email sudah digunakan akun lain." });
    }

    if (password !== "") {
      if (password.length < 6) {
        return res.status(400).json({ error: "Password baru minimal 6 karakter." });
      }
      var hash = await bcrypt.hash(password, 10);
      await db.pool.query(
        "UPDATE users SET full_name = $1, specialization = $2, email = $3, phone = $4, password_hash = $5 WHERE id = $6 AND LOWER(role) = 'teknisi'",
        [name, specialization, email, phone, hash, techId]
      );
    } else {
      await db.pool.query(
        "UPDATE users SET full_name = $1, specialization = $2, email = $3, phone = $4 WHERE id = $5 AND LOWER(role) = 'teknisi'",
        [name, specialization, email, phone, techId]
      );
    }
    return res.json({ message: "Data teknisi berhasil diperbarui." });
  } catch (err) {
    return res.status(500).json({ error: "Gagal memperbarui teknisi: " + err.message });
  }
});

router.delete("/admin/technicians/:id", requireAuth, requireRoles("admin"), async function (req, res) {
  try {
    var techId = Number(req.params.id);
    var aktif = await db.pool.query(
      `SELECT COUNT(*)::int AS jml
       FROM assignments a
       JOIN reports r ON r.id = a.report_id
       WHERE a.technician_id = $1 AND r.is_deleted = FALSE AND r.status IN ('diverifikasi', 'diproses')`,
      [techId]
    );
    if (aktif.rows[0].jml > 0) {
      return res.status(400).json({ error: "Teknisi masih memiliki tugas aktif. Alihkan tugasnya terlebih dahulu." });
    }
    await db.pool.query("DELETE FROM assignments WHERE technician_id = $1", [techId]);
    await db.pool.query("DELETE FROM users WHERE id = $1 AND LOWER(role) = 'teknisi'", [techId]);
    return res.json({ message: "Teknisi berhasil dihapus." });
  } catch (err) {
    return res.status(500).json({ error: "Gagal menghapus teknisi: " + err.message });
  }
});

// Master Kategori & Lokasi
router.post("/categories", requireAuth, requireRoles("admin"), async function (req, res) {
  try {
    var name = String(req.body.name || "").trim();
    if (!name) { return res.status(400).json({ error: "Nama kategori wajib diisi." }); }
    var dup = await db.pool.query("SELECT id FROM categories WHERE LOWER(name) = LOWER($1) LIMIT 1", [name]);
    if (dup.rows.length > 0) {
      return res.status(409).json({ error: "Kategori tersebut sudah ada." });
    }
    await db.pool.query("INSERT INTO categories (name) VALUES ($1)", [name]);
    return res.status(201).json({ message: "Kategori berhasil ditambahkan." });
  } catch (err) {
    return res.status(500).json({ error: "Gagal menambah kategori: " + err.message });
  }
});

router.delete("/categories", requireAuth, requireRoles("admin"), async function (req, res) {
  try {
    var name = String(req.body.name || "").trim();
    var used = await db.pool.query(
      "SELECT COUNT(*)::int AS jml FROM reports r JOIN categories c ON c.id = r.category_id WHERE LOWER(c.name) = LOWER($1) AND r.is_deleted = FALSE",
      [name]
    );
    if (used.rows[0].jml > 0) {
      return res.status(400).json({ error: "Kategori masih digunakan oleh " + used.rows[0].jml + " laporan aktif dan tidak dapat dihapus." });
    }
    await db.pool.query("DELETE FROM categories WHERE LOWER(name) = LOWER($1)", [name]);
    return res.json({ message: "Kategori berhasil dihapus." });
  } catch (err) {
    return res.status(500).json({ error: "Gagal menghapus kategori: " + err.message });
  }
});

router.post("/locations", requireAuth, requireRoles("admin"), async function (req, res) {
  var client = await db.pool.connect();
  try {
    var name = String(req.body.name || "").trim();
    if (!name) { return res.status(400).json({ error: "Nama lokasi wajib diisi." }); }
    await client.query("BEGIN");
    await db.resolveBuildingAndRoom(client, name);
    await client.query("COMMIT");
    return res.status(201).json({ message: "Lokasi berhasil ditambahkan." });
  } catch (err) {
    await client.query("ROLLBACK");
    return res.status(500).json({ error: "Gagal menambah lokasi: " + err.message });
  } finally {
    client.release();
  }
});

router.delete("/locations", requireAuth, requireRoles("admin"), async function (req, res) {
  try {
    var name = String(req.body.name || "").trim();
    if (name.indexOf(" — ") !== -1) {
      var parts = name.split(" — ");
      var bName = parts[0].trim();
      var rName = parts.slice(1).join(" — ").trim();
      await db.pool.query(
        `DELETE FROM rooms
         WHERE LOWER(name) = LOWER($1)
           AND building_id IN (SELECT id FROM buildings WHERE LOWER(name) = LOWER($2))`,
        [rName, bName]
      );
    } else {
      var used = await db.pool.query(
        "SELECT COUNT(*)::int AS jml FROM reports r JOIN buildings b ON b.id = r.building_id WHERE LOWER(b.name) = LOWER($1) AND r.is_deleted = FALSE",
        [name]
      );
      if (used.rows[0].jml > 0) {
        return res.status(400).json({ error: "Gedung masih digunakan oleh laporan aktif." });
      }
      await db.pool.query("DELETE FROM buildings WHERE LOWER(name) = LOWER($1)", [name]);
    }
    return res.json({ message: "Lokasi berhasil dihapus." });
  } catch (err) {
    return res.status(500).json({ error: "Gagal menghapus lokasi: " + err.message });
  }
});

module.exports = router;
