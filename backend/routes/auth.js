// =====================================================================
// backend/routes/auth.js - Endpoint Register, Login, Profil, & Password
// =====================================================================

var express = require("express");
var bcrypt = require("bcryptjs");
var db = require("../db");
var { signToken, requireAuth } = require("../middleware/auth");

var router = express.Router();

function validEmail(s) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s || "").trim());
}

async function checkPasswordMatch(plainInput, storedHash, userId) {
  if (!storedHash) { return false; }
  if (storedHash.indexOf("$2a$") === 0 || storedHash.indexOf("$2b$") === 0 || storedHash.indexOf("$2y$") === 0) {
    return bcrypt.compare(plainInput, storedHash);
  }
  // Kompatibilitas bila data dummy BD diisi string non-bcrypt, lalu otomatis di-upgrade ke bcrypt
  if (plainInput === storedHash) {
    var upgraded = await bcrypt.hash(plainInput, 10);
    await db.pool.query("UPDATE users SET password_hash = $1 WHERE id = $2", [upgraded, userId]);
    return true;
  }
  return false;
}

router.post("/auth/register", async function (req, res) {
  try {
    await db.ensureDatabaseCompat();
    var name = String(req.body.name || "").trim();
    var email = String(req.body.email || "").trim().toLowerCase();
    var phone = String(req.body.phone || "").trim();
    var password = String(req.body.password || "");

    if (!name || !email) {
      return res.status(400).json({ error: "Nama lengkap dan email wajib diisi." });
    }
    if (!validEmail(email)) {
      return res.status(400).json({ error: "Format email tidak valid." });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: "Password minimal 6 karakter." });
    }

    var dup = await db.pool.query("SELECT id FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1", [email]);
    if (dup.rows.length > 0) {
      return res.status(409).json({ error: "Email sudah terdaftar." });
    }

    var hash = await bcrypt.hash(password, 10);
    var ins = await db.pool.query(
      `INSERT INTO users (full_name, email, password_hash, phone, role)
       VALUES ($1, $2, $3, $4, 'pelapor')
       RETURNING id, full_name, email, phone, role, specialization`,
      [name, email, hash, phone]
    );
    var userRow = ins.rows[0];
    await db.pool.query(
      "INSERT INTO audit_log (actor_id, action, entity_type, entity_id, detail) VALUES ($1, 'REGISTER', 'users', $1, $2)",
      [userRow.id, "Pendaftaran akun pelapor: " + email]
    ).catch(function () {});

    return res.status(201).json({
      token: signToken(userRow),
      user: db.serializeUser(userRow)
    });
  } catch (err) {
    return res.status(500).json({ error: "Gagal mendaftarkan akun: " + err.message });
  }
});

router.post("/auth/login", async function (req, res) {
  try {
    await db.ensureDatabaseCompat();
    var email = String(req.body.email || "").trim().toLowerCase();
    var password = String(req.body.password || "");

    if (!email || !password) {
      return res.status(400).json({ error: "Email dan password wajib diisi." });
    }

    var q = await db.pool.query(
      "SELECT id, full_name, email, password_hash, phone, role, specialization FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1",
      [email]
    );
    if (q.rows.length === 0) {
      return res.status(401).json({ error: "Email atau password salah." });
    }

    var userRow = q.rows[0];
    var cocok = await checkPasswordMatch(password, userRow.password_hash, userRow.id);
    if (!cocok) {
      return res.status(401).json({ error: "Email atau password salah." });
    }

    return res.json({
      token: signToken(userRow),
      user: db.serializeUser(userRow)
    });
  } catch (err) {
    return res.status(500).json({ error: "Gagal memproses login: " + err.message });
  }
});

router.get("/auth/me", requireAuth, function (req, res) {
  res.json({ user: db.serializeUser(req.user) });
});

router.put("/profile", requireAuth, async function (req, res) {
  try {
    var name = String(req.body.name || "").trim();
    var email = String(req.body.email || "").trim().toLowerCase();
    var phone = String(req.body.phone || "").trim();
    var specialization = String(req.body.specialization || "").trim();

    if (!name || !email) {
      return res.status(400).json({ error: "Nama lengkap dan email wajib diisi." });
    }
    if (!validEmail(email)) {
      return res.status(400).json({ error: "Format email tidak valid." });
    }
    if (req.user.role === "teknisi" && !specialization) {
      return res.status(400).json({ error: "Spesialisasi teknisi wajib diisi." });
    }

    var dup = await db.pool.query(
      "SELECT id FROM users WHERE LOWER(email) = LOWER($1) AND id <> $2 LIMIT 1",
      [email, req.user.id]
    );
    if (dup.rows.length > 0) {
      return res.status(409).json({ error: "Email sudah digunakan oleh akun lain." });
    }

    var upd = await db.pool.query(
      `UPDATE users
       SET full_name = $1, email = $2, phone = $3,
           specialization = CASE WHEN role = 'teknisi' THEN $4 ELSE specialization END
       WHERE id = $5
       RETURNING id, full_name, email, phone, role, specialization`,
      [name, email, phone, specialization, req.user.id]
    );

    return res.json({ user: db.serializeUser(upd.rows[0]) });
  } catch (err) {
    return res.status(500).json({ error: "Gagal memperbarui profil: " + err.message });
  }
});

router.put("/profile/password", requireAuth, async function (req, res) {
  try {
    var oldPassword = String(req.body.oldPassword || "");
    var newPassword = String(req.body.newPassword || "");

    if (!oldPassword || newPassword.length < 6) {
      return res.status(400).json({ error: "Password lama wajib diisi dan password baru minimal 6 karakter." });
    }

    var cocok = await checkPasswordMatch(oldPassword, req.user.password_hash, req.user.id);
    if (!cocok) {
      return res.status(400).json({ error: "Password saat ini tidak sesuai." });
    }
    if (oldPassword === newPassword) {
      return res.status(400).json({ error: "Password baru harus berbeda dari password saat ini." });
    }

    var hashBaru = await bcrypt.hash(newPassword, 10);
    await db.pool.query("UPDATE users SET password_hash = $1 WHERE id = $2", [hashBaru, req.user.id]);
    return res.json({ message: "Password berhasil diperbarui." });
  } catch (err) {
    return res.status(500).json({ error: "Gagal memperbarui password: " + err.message });
  }
});

module.exports = router;
