// =====================================================================
// backend/routes/notifications.js - Manajemen Notifikasi Pengguna
// =====================================================================

var express = require("express");
var db = require("../db");
var { requireAuth } = require("../middleware/auth");

var router = express.Router();

router.patch("/notifications/read-all", requireAuth, async function (req, res) {
  try {
    await db.pool.query("UPDATE notifications SET is_read = TRUE WHERE user_id = $1", [req.user.id]);
    return res.json({ message: "Semua notifikasi ditandai sudah dibaca." });
  } catch (err) {
    return res.status(500).json({ error: "Gagal memperbarui notifikasi: " + err.message });
  }
});

router.delete("/notifications/clear-read", requireAuth, async function (req, res) {
  try {
    var del = await db.pool.query("DELETE FROM notifications WHERE user_id = $1 AND is_read = TRUE", [req.user.id]);
    return res.json({ deleted: del.rowCount });
  } catch (err) {
    return res.status(500).json({ error: "Gagal menghapus notifikasi: " + err.message });
  }
});

router.patch("/notifications/:id/toggle", requireAuth, async function (req, res) {
  try {
    await db.pool.query(
      "UPDATE notifications SET is_read = NOT is_read WHERE id = $1 AND user_id = $2",
      [req.params.id, req.user.id]
    );
    return res.json({ message: "Status baca diperbarui." });
  } catch (err) {
    return res.status(500).json({ error: "Gagal mengubah status notifikasi: " + err.message });
  }
});

router.delete("/notifications/:id", requireAuth, async function (req, res) {
  try {
    await db.pool.query("DELETE FROM notifications WHERE id = $1 AND user_id = $2", [req.params.id, req.user.id]);
    return res.json({ message: "Notifikasi dihapus." });
  } catch (err) {
    return res.status(500).json({ error: "Gagal menghapus notifikasi: " + err.message });
  }
});

module.exports = router;
