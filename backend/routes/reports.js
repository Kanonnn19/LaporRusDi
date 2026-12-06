// =====================================================================
// backend/routes/reports.js - Bootstrap State, CRUD Laporan, Support, Komentar
// =====================================================================

var express = require("express");
var db = require("../db");
var { optionalAuth, requireAuth, requireRoles } = require("../middleware/auth");

var router = express.Router();

router.get("/bootstrap", optionalAuth, async function (req, res) {
  try {
    var state = await db.fetchBootstrapState(req.user);
    return res.json(state);
  } catch (err) {
    return res.status(500).json({ error: "Gagal memuat data dari database: " + err.message });
  }
});

router.get("/reports", optionalAuth, async function (req, res) {
  try {
    var state = await db.fetchBootstrapState(req.user);
    return res.json({ reports: state.reports });
  } catch (err) {
    return res.status(500).json({ error: "Gagal memuat daftar laporan: " + err.message });
  }
});

router.post("/reports", requireAuth, requireRoles("pelapor"), async function (req, res) {
  var client = await db.pool.connect();
  try {
    await db.ensureDatabaseCompat();
    var title = String(req.body.title || "").trim();
    var categoryName = String(req.body.category || "").trim();
    var locationStr = String(req.body.location || "").trim();
    var description = String(req.body.description || "").trim();
    var priorityDb = db.toDbPriority(req.body.priority);
    var reportPhoto = req.body.reportPhoto || "";

    if (!title || !categoryName || !locationStr || !description) {
      return res.status(400).json({ error: "Judul, kategori, lokasi, dan deskripsi wajib diisi." });
    }

    await client.query("BEGIN");

    var catRes = await client.query("SELECT id FROM categories WHERE LOWER(name) = LOWER($1) LIMIT 1", [categoryName]);
    var categoryId = catRes.rows.length > 0
      ? catRes.rows[0].id
      : (await client.query("INSERT INTO categories (name) VALUES ($1) RETURNING id", [categoryName])).rows[0].id;

    var locInfo = await db.resolveBuildingAndRoom(client, locationStr);

    var ins = await client.query(
      `INSERT INTO reports
       (title, description, category_id, building_id, room_id, location_label, priority, status, reporter_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'menunggu', $8)
       RETURNING id`,
      [title, description, categoryId, locInfo.buildingId, locInfo.roomId, locInfo.label, priorityDb, req.user.id]
    );
    var newId = ins.rows[0].id;
    var code = "LRD-" + String(newId).padStart(4, "0");
    await client.query("UPDATE reports SET report_code = $1 WHERE id = $2 AND (report_code IS NULL OR report_code = '')", [code, newId]);

    if (reportPhoto) {
      await db.upsertAttachment(client, newId, "bukti", reportPhoto, req.user.id);
    }

    await client.query(
      "INSERT INTO status_history (report_id, status, note, actor_id) VALUES ($1, 'menunggu', 'Laporan dikirim oleh pelapor.', $2)",
      [newId, req.user.id]
    );

    var admins = await client.query("SELECT id FROM users WHERE LOWER(role) = 'admin'");
    for (var i = 0; i < admins.rows.length; i++) {
      await client.query(
        "INSERT INTO notifications (user_id, report_id, title, message) VALUES ($1, $2, 'Laporan baru masuk', $3)",
        [admins.rows[i].id, newId, req.user.full_name + " mengirim laporan: " + title + "."]
      );
    }

    await client.query(
      "INSERT INTO audit_log (actor_id, action, entity_type, entity_id, detail) VALUES ($1, 'CREATE_REPORT', 'reports', $2, $3)",
      [req.user.id, newId, code + ": " + title]
    ).catch(function () {});

    await client.query("COMMIT");
    return res.status(201).json({ id: code, dbId: newId, message: "Laporan berhasil dikirim." });
  } catch (err) {
    await client.query("ROLLBACK");
    return res.status(500).json({ error: "Gagal menyimpan laporan: " + err.message });
  } finally {
    client.release();
  }
});

router.put("/reports/:id", requireAuth, requireRoles("pelapor"), async function (req, res) {
  var client = await db.pool.connect();
  try {
    var existing = await db.findReport(client, req.params.id);
    if (!existing) {
      return res.status(404).json({ error: "Laporan tidak ditemukan." });
    }
    if (Number(existing.reporter_id) !== Number(req.user.id)) {
      return res.status(403).json({ error: "Kamu hanya dapat mengedit laporan milikmu sendiri." });
    }
    if (String(existing.status).toLowerCase() !== "menunggu") {
      return res.status(400).json({ error: "Laporan yang sudah diverifikasi/diproses tidak dapat diedit lagi." });
    }

    var title = String(req.body.title || "").trim();
    var categoryName = String(req.body.category || "").trim();
    var locationStr = String(req.body.location || "").trim();
    var description = String(req.body.description || "").trim();
    var priorityDb = db.toDbPriority(req.body.priority);

    if (!title || !categoryName || !locationStr || !description) {
      return res.status(400).json({ error: "Judul, kategori, lokasi, dan deskripsi wajib diisi." });
    }

    await client.query("BEGIN");

    var catRes = await client.query("SELECT id FROM categories WHERE LOWER(name) = LOWER($1) LIMIT 1", [categoryName]);
    var categoryId = catRes.rows.length > 0
      ? catRes.rows[0].id
      : (await client.query("INSERT INTO categories (name) VALUES ($1) RETURNING id", [categoryName])).rows[0].id;
    var locInfo = await db.resolveBuildingAndRoom(client, locationStr);

    await client.query(
      `UPDATE reports
       SET title = $1, description = $2, category_id = $3, building_id = $4, room_id = $5,
           location_label = $6, priority = $7
       WHERE id = $8`,
      [title, description, categoryId, locInfo.buildingId, locInfo.roomId, locInfo.label, priorityDb, existing.id]
    );

    if (req.body.reportPhoto !== undefined) {
      await db.upsertAttachment(client, existing.id, "bukti", req.body.reportPhoto, req.user.id);
    }

    await client.query(
      "INSERT INTO status_history (report_id, status, note, actor_id) VALUES ($1, 'menunggu', 'Detail laporan diperbarui oleh pelapor.', $2)",
      [existing.id, req.user.id]
    );

    await client.query("COMMIT");
    return res.json({ id: existing.code_norm, message: "Laporan berhasil diperbarui." });
  } catch (err) {
    await client.query("ROLLBACK");
    return res.status(500).json({ error: "Gagal memperbarui laporan: " + err.message });
  } finally {
    client.release();
  }
});

router.delete("/reports/:id", requireAuth, async function (req, res) {
  var client = await db.pool.connect();
  try {
    var existing = await db.findReport(client, req.params.id);
    if (!existing) {
      return res.status(404).json({ error: "Laporan tidak ditemukan." });
    }
    var isAdmin = req.user.role === "admin";
    var isOwnerWaiting = Number(existing.reporter_id) === Number(req.user.id) &&
      String(existing.status).toLowerCase() === "menunggu";

    if (!isAdmin && !isOwnerWaiting) {
      return res.status(403).json({ error: "Tidak diizinkan menghapus laporan ini." });
    }

    await client.query("BEGIN");
    // Soft delete sesuai rancangan database UAS Basis Data (is_deleted = TRUE)
    await client.query("UPDATE reports SET is_deleted = TRUE WHERE id = $1", [existing.id]);
    await client.query(
      "INSERT INTO audit_log (actor_id, action, entity_type, entity_id, detail) VALUES ($1, 'SOFT_DELETE_REPORT', 'reports', $2, $3)",
      [req.user.id, existing.id, "Soft delete tiket " + existing.code_norm]
    ).catch(function () {});
    await client.query("COMMIT");

    return res.json({ message: "Laporan berhasil dihapus." });
  } catch (err) {
    await client.query("ROLLBACK");
    return res.status(500).json({ error: "Gagal menghapus laporan: " + err.message });
  } finally {
    client.release();
  }
});

router.post("/reports/:id/support", requireAuth, async function (req, res) {
  var client = await db.pool.connect();
  try {
    var existing = await db.findReport(client, req.params.id);
    if (!existing) {
      return res.status(404).json({ error: "Laporan tidak ditemukan." });
    }
    if (Number(existing.reporter_id) === Number(req.user.id)) {
      return res.status(400).json({ error: "Pelapor tidak dapat mendukung laporannya sendiri." });
    }

    await client.query("BEGIN");
    var cek = await client.query(
      "SELECT 1 FROM report_supports WHERE report_id = $1 AND user_id = $2",
      [existing.id, req.user.id]
    );
    var supported;
    if (cek.rows.length > 0) {
      await client.query("DELETE FROM report_supports WHERE report_id = $1 AND user_id = $2", [existing.id, req.user.id]);
      supported = false;
    } else {
      await client.query("INSERT INTO report_supports (report_id, user_id) VALUES ($1, $2)", [existing.id, req.user.id]);
      supported = true;
    }
    // Sinkronisasi juga secara eksplisit bila database belum memasang trigger
    await client.query(
      "UPDATE reports SET support_count = (SELECT COUNT(*) FROM report_supports WHERE report_id = $1) WHERE id = $1",
      [existing.id]
    );
    await client.query("COMMIT");

    return res.json({ supported: supported });
  } catch (err) {
    await client.query("ROLLBACK");
    return res.status(500).json({ error: "Gagal memperbarui dukungan: " + err.message });
  } finally {
    client.release();
  }
});

router.post("/reports/:id/comments", requireAuth, async function (req, res) {
  var client = await db.pool.connect();
  try {
    var existing = await db.findReport(client, req.params.id);
    if (!existing) {
      return res.status(404).json({ error: "Laporan tidak ditemukan." });
    }
    var text = String(req.body.text || "").trim();
    if (!text) {
      return res.status(400).json({ error: "Komentar tidak boleh kosong." });
    }

    await client.query("BEGIN");
    var ins = await client.query(
      "INSERT INTO report_comments (report_id, user_id, comment_text) VALUES ($1, $2, $3) RETURNING id",
      [existing.id, req.user.id, text]
    );
    if (Number(existing.reporter_id) !== Number(req.user.id)) {
      await client.query(
        "INSERT INTO notifications (user_id, report_id, title, message) VALUES ($1, $2, 'Komentar baru', $3)",
        [existing.reporter_id, existing.id, req.user.full_name + " berkomentar di " + existing.code_norm + "."]
      );
    }
    await client.query("COMMIT");

    return res.status(201).json({ id: String(ins.rows[0].id) });
  } catch (err) {
    await client.query("ROLLBACK");
    return res.status(500).json({ error: "Gagal mengirim komentar: " + err.message });
  } finally {
    client.release();
  }
});

router.delete("/comments/:id", requireAuth, async function (req, res) {
  try {
    var q = await db.pool.query("SELECT id, user_id FROM report_comments WHERE id = $1 LIMIT 1", [req.params.id]);
    if (q.rows.length === 0) {
      return res.status(404).json({ error: "Komentar tidak ditemukan." });
    }
    if (req.user.role !== "admin" && Number(q.rows[0].user_id) !== Number(req.user.id)) {
      return res.status(403).json({ error: "Tidak berhak menghapus komentar ini." });
    }
    await db.pool.query("DELETE FROM report_comments WHERE id = $1", [req.params.id]);
    return res.json({ message: "Komentar dihapus." });
  } catch (err) {
    return res.status(500).json({ error: "Gagal menghapus komentar: " + err.message });
  }
});

module.exports = router;
