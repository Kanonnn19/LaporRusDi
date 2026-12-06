// =====================================================================
// backend/routes/technician.js - Progres Tugas & Dokumentasi Foto Teknisi
// =====================================================================

var express = require("express");
var db = require("../db");
var { requireAuth, requireRoles } = require("../middleware/auth");

var router = express.Router();

router.patch("/technician/tasks/:id", requireAuth, requireRoles("teknisi"), async function (req, res) {
  var client = await db.pool.connect();
  try {
    var r = await db.findReport(client, req.params.id);
    if (!r || Number(r.technician_id) !== Number(req.user.id) || String(r.status).toLowerCase() === "ditolak") {
      return res.status(404).json({ error: "Tugas tidak ditemukan atau bukan tanggung jawabmu." });
    }

    var statusBaru = db.toDbStatus(req.body.status || r.status);
    var repairNote = String(req.body.repairNote || "").trim();

    if (statusBaru === "selesai" && !repairNote) {
      return res.status(400).json({ error: "Isi catatan pengerjaan sebelum menandai selesai." });
    }

    await client.query("BEGIN");

    var oldStatus = String(r.status).toLowerCase();
    var resolvedAt = statusBaru === "selesai" ? (r.resolved_at || new Date()) : null;

    await client.query(
      "UPDATE reports SET status = $1, repair_note = $2, resolved_at = $3 WHERE id = $4",
      [statusBaru, repairNote, resolvedAt, r.id]
    );
    await client.query(
      "UPDATE assignments SET completed_at = $1 WHERE report_id = $2",
      [resolvedAt, r.id]
    );

    if (req.body.beforePhoto !== undefined) {
      await db.upsertAttachment(client, r.id, "sebelum", req.body.beforePhoto, req.user.id);
    }
    if (req.body.afterPhoto !== undefined) {
      await db.upsertAttachment(client, r.id, "sesudah", req.body.afterPhoto, req.user.id);
    }

    if (oldStatus !== statusBaru) {
      var code = r.code_norm;
      var noteHist = repairNote || "Status diperbarui oleh teknisi.";
      await client.query(
        "INSERT INTO status_history (report_id, status, note, actor_id) VALUES ($1, $2, $3, $4)",
        [r.id, statusBaru, noteHist, req.user.id]
      );
      await client.query(
        "INSERT INTO notifications (user_id, report_id, title, message) VALUES ($1, $2, 'Status laporan diperbarui', $3)",
        [r.reporter_id, r.id, code + " kini berstatus " + db.toUiStatus(statusBaru) + "."]
      );
      if (statusBaru === "selesai") {
        var admins = await client.query("SELECT id FROM users WHERE LOWER(role) = 'admin'");
        for (var i = 0; i < admins.rows.length; i++) {
          await client.query(
            "INSERT INTO notifications (user_id, report_id, title, message) VALUES ($1, $2, 'Perbaikan selesai', $3)",
            [admins.rows[i].id, r.id, req.user.full_name + " menyelesaikan " + code + ": " + r.title + "."]
          );
        }
      }
    }

    await client.query("COMMIT");
    return res.json({ message: "Progres perbaikan berhasil disimpan." });
  } catch (err) {
    await client.query("ROLLBACK");
    return res.status(500).json({ error: "Gagal memperbarui tugas: " + err.message });
  } finally {
    client.release();
  }
});

module.exports = router;
