// =====================================================================
// backend/server.js - Server Express REST API + Static Front-End Lokal
// =====================================================================

require("dotenv").config();
var path = require("path");
var express = require("express");
var cors = require("cors");
var db = require("./db");

var authRoutes = require("./routes/auth");
var reportRoutes = require("./routes/reports");
var adminRoutes = require("./routes/admin");
var technicianRoutes = require("./routes/technician");
var notificationRoutes = require("./routes/notifications");

var app = express();
var PORT = process.env.PORT || 3000;
var rootDir = path.join(__dirname, "..");
var publicDir = path.join(rootDir, "public");

app.use(cors());
app.use(express.json({ limit: "8mb" }));

// Endpoint pengecekan koneksi server & database PostgreSQL
app.get(["/api/health", "/health"], async function (req, res) {
  try {
    var check = await db.pool.query("SELECT current_database() AS db, NOW() AS server_time");
    res.json({
      status: "ok",
      mode: "postgresql",
      database: check.rows[0].db,
      serverTime: check.rows[0].server_time
    });
  } catch (err) {
    res.status(500).json({ status: "error", error: err.message || err.code || String(err) });
  }
});

// Mount seluruh route REST API di /api
app.use("/api", authRoutes);
app.use("/api", reportRoutes);
app.use("/api", adminRoutes);
app.use("/api", technicianRoutes);
app.use("/api", notificationRoutes);

// Blokir akses publik ke folder backend/database/env saat dijalankan lokal
app.use(["/backend", "/database", "/.env"], function (req, res) {
  res.status(403).json({ error: "Akses ditolak." });
});

// Sajikan file statis Front-End dari folder public/ saat dijalankan lokal (npm start)
app.use(express.static(publicDir));

app.get("/", function (req, res) {
  res.sendFile(path.join(publicDir, "index.html"));
});

// Fallback route tanpa prefiks /api khusus serverless rewrite
app.use("/", authRoutes);
app.use("/", reportRoutes);
app.use("/", adminRoutes);
app.use("/", technicianRoutes);
app.use("/", notificationRoutes);

app.use("/api/*", function (req, res) {
  res.status(404).json({ error: "Endpoint API tidak ditemukan." });
});

if (require.main === module) {
  app.listen(PORT, function () {
    console.log("=====================================================");
    console.log(" Server LaporRusDi aktif di: http://localhost:" + PORT);
    console.log(" Health check DB           : http://localhost:" + PORT + "/api/health");
    console.log("=====================================================");
  });
}

module.exports = app;
