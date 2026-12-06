// =====================================================================
// server.js - Entry Point Back-End Express + Penyaji Front-End LaporRusDi
// Jalankan dengan: npm start
// =====================================================================

require("dotenv").config();
var path = require("path");
var express = require("express");
var cors = require("cors");
var db = require("./backend/db");

var authRoutes = require("./backend/routes/auth");
var reportRoutes = require("./backend/routes/reports");
var adminRoutes = require("./backend/routes/admin");
var technicianRoutes = require("./backend/routes/technician");
var notificationRoutes = require("./backend/routes/notifications");

var app = express();
var PORT = process.env.PORT || 3000;

app.use(cors());
// Batas payload 8mb agar foto bukti/perbaikan hasil kompresi dapat dikirim dalam JSON
app.use(express.json({ limit: "8mb" }));

// Endpoint pengecekan koneksi server & database PostgreSQL
app.get("/api/health", async function (req, res) {
  try {
    var check = await db.pool.query("SELECT current_database() AS db, NOW() AS server_time");
    res.json({
      status: "ok",
      mode: "postgresql",
      database: check.rows[0].db,
      serverTime: check.rows[0].server_time
    });
  } catch (err) {
    res.status(500).json({ status: "error", error: err.message });
  }
});

// Mount seluruh route REST API di bawah /api
app.use("/api", authRoutes);
app.use("/api", reportRoutes);
app.use("/api", adminRoutes);
app.use("/api", technicianRoutes);
app.use("/api", notificationRoutes);

// Blokir akses publik ke file konfigurasi/backend sensitif
app.use(["/backend", "/database", "/.env"], function (req, res) {
  res.status(403).json({ error: "Akses ditolak." });
});

// Sajikan seluruh halaman statis Front-End (index.html, css/, js/, assets/)
app.use(express.static(path.join(__dirname)));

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
