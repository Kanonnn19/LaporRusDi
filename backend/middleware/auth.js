// =====================================================================
// backend/middleware/auth.js - Autentikasi JWT & Otorisasi Role
// =====================================================================

var jwt = require("jsonwebtoken");
var db = require("../db");

var JWT_SECRET = process.env.JWT_SECRET || "rahasia_jwt_laporrusdi_2026_aman";

function signToken(userRow) {
  var u = db.serializeUser(userRow);
  return jwt.sign(
    { id: Number(u.id), email: u.email, role: u.role },
    JWT_SECRET,
    { expiresIn: "24h" }
  );
}

function extractBearer(req) {
  var header = req.headers.authorization || req.headers.Authorization || "";
  if (typeof header === "string" && header.indexOf("Bearer ") === 0) {
    return header.slice(7).trim();
  }
  return null;
}

async function optionalAuth(req, res, next) {
  var token = extractBearer(req);
  if (!token) {
    req.user = null;
    return next();
  }
  try {
    var payload = jwt.verify(token, JWT_SECRET);
    var result = await db.pool.query(
      "SELECT id, full_name, email, phone, role, specialization FROM users WHERE id = $1 LIMIT 1",
      [payload.id]
    );
    req.user = result.rows[0] || null;
  } catch (e) {
    req.user = null;
  }
  next();
}

async function requireAuth(req, res, next) {
  var token = extractBearer(req);
  if (!token) {
    return res.status(401).json({ error: "Autentikasi diperlukan. Silakan masuk terlebih dahulu." });
  }
  try {
    var payload = jwt.verify(token, JWT_SECRET);
    var result = await db.pool.query(
      "SELECT id, full_name, email, phone, role, specialization, password_hash FROM users WHERE id = $1 LIMIT 1",
      [payload.id]
    );
    if (result.rows.length === 0) {
      return res.status(401).json({ error: "Sesi tidak valid atau akun tidak ditemukan." });
    }
    var row = result.rows[0];
    var roleNorm = String(row.role || "pelapor").toLowerCase();
    if (roleNorm === "mahasiswa" || roleNorm === "dosen" || roleNorm === "user") {
      row.role = "pelapor";
    } else {
      row.role = roleNorm;
    }
    req.user = row;
    next();
  } catch (e) {
    return res.status(401).json({ error: "Sesi telah berakhir. Silakan masuk kembali." });
  }
}

function requireRoles() {
  var allowed = Array.prototype.slice.call(arguments);
  return function (req, res, next) {
    if (!req.user) {
      return res.status(401).json({ error: "Autentikasi diperlukan." });
    }
    if (allowed.indexOf(req.user.role) === -1) {
      return res.status(403).json({ error: "Akses ditolak: peran akun tidak memiliki izin." });
    }
    next();
  };
}

module.exports = {
  signToken: signToken,
  optionalAuth: optionalAuth,
  requireAuth: requireAuth,
  requireRoles: requireRoles
};
