// =====================================================================
// backend/seed.js - Inisialisasi Skema & Data Awal PostgreSQL (lapor_rusdi)
// Jalankan dengan: npm run seed
// =====================================================================

require("dotenv").config();
var fs = require("fs");
var path = require("path");
var bcrypt = require("bcryptjs");
var db = require("./db");

async function main() {
  console.log("Menghubungkan ke PostgreSQL...");
  var schemaPath = path.join(__dirname, "..", "database", "schema.sql");
  var schemaSql = fs.readFileSync(schemaPath, "utf8");

  var client = await db.pool.connect();
  try {
    console.log("Menjalankan database/schema.sql...");
    await client.query(schemaSql);

    await client.query("BEGIN");

    // 1. Seed Users (Password di-hash dengan bcryptjs)
    var hBudi = await bcrypt.hash("budi123", 10);
    var hSari = await bcrypt.hash("sari123", 10);
    var hAdmin = await bcrypt.hash("admin123", 10);
    var hTeknisi = await bcrypt.hash("teknisi123", 10);

    var uBudi = (await client.query(
      "INSERT INTO users (full_name, email, password_hash, phone, role) VALUES ($1,$2,$3,$4,'pelapor') RETURNING id",
      ["Budi Pratama", "budi@mahasiswa.ac.id", hBudi, "0813-1111-2222"]
    )).rows[0].id;

    var uSari = (await client.query(
      "INSERT INTO users (full_name, email, password_hash, phone, role) VALUES ($1,$2,$3,$4,'pelapor') RETURNING id",
      ["Sari Lestari", "sari@mahasiswa.ac.id", hSari, "0813-3333-4444"]
    )).rows[0].id;

    var uAdmin = (await client.query(
      "INSERT INTO users (full_name, email, password_hash, phone, role) VALUES ($1,$2,$3,$4,'admin') RETURNING id",
      ["Admin Sarpras", "admin@rusdi.ac.id", hAdmin, "0811-0000-1111"]
    )).rows[0].id;

    var uTek1 = (await client.query(
      "INSERT INTO users (full_name, email, password_hash, phone, role, specialization) VALUES ($1,$2,$3,$4,'teknisi',$5) RETURNING id",
      ["Agus Septio", "agus@rusdi.ac.id", hTeknisi, "0812-3456-7890", "Kelistrikan & AC"]
    )).rows[0].id;

    var uTek2 = (await client.query(
      "INSERT INTO users (full_name, email, password_hash, phone, role, specialization) VALUES ($1,$2,$3,$4,'teknisi',$5) RETURNING id",
      ["Budi Santoso", "budi.teknisi@rusdi.ac.id", hTeknisi, "0821-9876-5432", "Perpipaan & Air"]
    )).rows[0].id;

    var uTek3 = (await client.query(
      "INSERT INTO users (full_name, email, password_hash, phone, role, specialization) VALUES ($1,$2,$3,$4,'teknisi',$5) RETURNING id",
      ["Rahmat Hidayat", "rahmat@rusdi.ac.id", hTeknisi, "0822-5555-7777", "Bangunan & Furnitur"]
    )).rows[0].id;

    // 2. Seed Categories (Selaras dengan UAS BD & Website)
    var daftarKategori = [
      "AC",
      "Listrik dan Penerangan",
      "Perpipaan dan Air",
      "Furnitur",
      "Bangunan",
      "Kebersihan",
      "Jaringan & Lab"
    ];
    var katMap = {};
    for (var i = 0; i < daftarKategori.length; i++) {
      var resKat = await client.query(
        "INSERT INTO categories (name) VALUES ($1) RETURNING id",
        [daftarKategori[i]]
      );
      katMap[daftarKategori[i]] = resKat.rows[0].id;
    }

    // 3. Seed Buildings & Rooms
    var daftarGedung = ["Gedung A", "Gedung B", "Gedung C", "Perpustakaan", "Kantin Kampus"];
    var gedungMap = {};
    for (var g = 0; g < daftarGedung.length; g++) {
      var resGed = await client.query(
        "INSERT INTO buildings (name) VALUES ($1) RETURNING id",
        [daftarGedung[g]]
      );
      gedungMap[daftarGedung[g]] = resGed.rows[0].id;
    }

    var daftarRuang = [
      ["Gedung A", "Lab Komputer 3"],
      ["Gedung A", "Ruang A.201"],
      ["Gedung A", "Lab Komputer 2"],
      ["Gedung B", "Koridor Lantai 2"],
      ["Gedung B", "Toilet Lantai 1"],
      ["Gedung B", "Ruang B.204"],
      ["Gedung C", "Aula Gedung C"],
      ["Perpustakaan", "Ruang Baca Lantai 2"],
      ["Kantin Kampus", "Area Makan Utama"]
    ];
    var ruangMap = {};
    for (var r = 0; r < daftarRuang.length; r++) {
      var bId = gedungMap[daftarRuang[r][0]];
      var resRm = await client.query(
        "INSERT INTO rooms (building_id, name) VALUES ($1, $2) RETURNING id",
        [bId, daftarRuang[r][1]]
      );
      ruangMap[daftarRuang[r][0] + " — " + daftarRuang[r][1]] = {
        buildingId: bId,
        roomId: resRm.rows[0].id
      };
    }

    // 4. Seed Reports + Assignments + History + Supports + Comments + Notifications
    var r1 = (await client.query(
      `INSERT INTO reports
       (title, description, category_id, building_id, room_id, location_label, priority, status, reporter_id, admin_note, repair_note, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,'tinggi','diproses',$7,$8,$9, NOW() - INTERVAL '5 days') RETURNING id, report_code`,
      [
        "AC Ruang Lab 3 mati",
        "AC di Lab Komputer 3 tidak menyala sejak Senin. Ruangan panas dan komputer sering overheat.",
        katMap["AC"],
        ruangMap["Gedung A — Lab Komputer 3"].buildingId,
        ruangMap["Gedung A — Lab Komputer 3"].roomId,
        "Gedung A — Lab Komputer 3",
        uBudi,
        "Cek kapasitor dan tekanan freon.",
        "Sedang mengganti kapasitor unit indoor."
      ]
    )).rows[0];

    await client.query(
      "INSERT INTO assignments (report_id, technician_id, assigned_by, scheduled_at, created_at) VALUES ($1,$2,$3, NOW() + INTERVAL '1 day', NOW() - INTERVAL '4 days')",
      [r1.id, uTek1, uAdmin]
    );
    await client.query("INSERT INTO status_history (report_id, status, note, actor_id, created_at) VALUES ($1,'menunggu','Laporan dikirim oleh pelapor.',$2, NOW() - INTERVAL '5 days')", [r1.id, uBudi]);
    await client.query("INSERT INTO status_history (report_id, status, note, actor_id, created_at) VALUES ($1,'diverifikasi','Ditugaskan kepada Agus Septio. Cek kapasitor dan tekanan freon.',$2, NOW() - INTERVAL '4 days')", [r1.id, uAdmin]);
    await client.query("INSERT INTO status_history (report_id, status, note, actor_id, created_at) VALUES ($1,'diproses','Teknisi mulai memeriksa unit AC dan mengganti kapasitor.',$2, NOW() - INTERVAL '3 days')", [r1.id, uTek1]);
    await client.query("INSERT INTO report_supports (report_id, user_id, created_at) VALUES ($1,$2, NOW() - INTERVAL '4 days')", [r1.id, uSari]);
    await client.query("INSERT INTO report_comments (report_id, user_id, comment_text, created_at) VALUES ($1,$2,'Di Lab 2 sebelah juga mulai kurang dingin, mohon sekalian dicek.', NOW() - INTERVAL '4 days')", [r1.id, uSari]);

    var r2 = (await client.query(
      `INSERT INTO reports
       (title, description, category_id, building_id, room_id, location_label, priority, status, reporter_id, admin_note, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,'sedang','diverifikasi',$7,$8, NOW() - INTERVAL '4 days') RETURNING id`,
      [
        "Kran wastafel bocor",
        "Kran wastafel paling kiri bocor terus dan lantai menjadi licin.",
        katMap["Perpipaan dan Air"],
        ruangMap["Gedung B — Toilet Lantai 1"].buildingId,
        ruangMap["Gedung B — Toilet Lantai 1"].roomId,
        "Gedung B — Toilet Lantai 1",
        uSari,
        "Bawa seal kran cadangan ukuran 1/2 inci."
      ]
    )).rows[0];
    await client.query(
      "INSERT INTO assignments (report_id, technician_id, assigned_by, scheduled_at, created_at) VALUES ($1,$2,$3, NOW() + INTERVAL '2 days', NOW() - INTERVAL '3 days')",
      [r2.id, uTek2, uAdmin]
    );
    await client.query("INSERT INTO status_history (report_id, status, note, actor_id, created_at) VALUES ($1,'menunggu','Laporan dikirim oleh pelapor.',$2, NOW() - INTERVAL '4 days')", [r2.id, uSari]);
    await client.query("INSERT INTO status_history (report_id, status, note, actor_id, created_at) VALUES ($1,'diverifikasi','Ditugaskan kepada Budi Santoso.',$2, NOW() - INTERVAL '3 days')", [r2.id, uAdmin]);

    var r3 = (await client.query(
      `INSERT INTO reports
       (title, description, category_id, building_id, room_id, location_label, priority, status, reporter_id, created_at)
       VALUES ($1,$2,$3,$4,$5,$6, NULL, 'menunggu',$7, NOW() - INTERVAL '1 day') RETURNING id`,
      [
        "Lampu koridor mati",
        "Tiga lampu di koridor depan ruang B.204 mati, koridor gelap saat sore.",
        katMap["Listrik dan Penerangan"],
        ruangMap["Gedung B — Koridor Lantai 2"].buildingId,
        ruangMap["Gedung B — Koridor Lantai 2"].roomId,
        "Gedung B — Koridor Lantai 2",
        uBudi
      ]
    )).rows[0];
    await client.query("INSERT INTO status_history (report_id, status, note, actor_id, created_at) VALUES ($1,'menunggu','Laporan dikirim oleh pelapor.',$2, NOW() - INTERVAL '1 day')", [r3.id, uBudi]);

    var r4 = (await client.query(
      `INSERT INTO reports
       (title, description, category_id, building_id, room_id, location_label, priority, status, reporter_id, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,'darurat','menunggu',$7, NOW() - INTERVAL '3 hours') RETURNING id`,
      [
        "Stop kontak korslet",
        "Stop kontak dekat papan tulis mengeluarkan percikan api kecil dan bau gosong.",
        katMap["Listrik dan Penerangan"],
        ruangMap["Gedung B — Ruang B.204"].buildingId,
        ruangMap["Gedung B — Ruang B.204"].roomId,
        "Gedung B — Ruang B.204",
        uSari
      ]
    )).rows[0];
    await client.query("INSERT INTO status_history (report_id, status, note, actor_id, created_at) VALUES ($1,'menunggu','Laporan dikirim oleh pelapor.',$2, NOW() - INTERVAL '3 hours')", [r4.id, uSari]);
    await client.query("INSERT INTO report_supports (report_id, user_id, created_at) VALUES ($1,$2, NOW() - INTERVAL '2 hours')", [r4.id, uBudi]);

    var r5 = (await client.query(
      `INSERT INTO reports
       (title, description, category_id, building_id, room_id, location_label, priority, status, reporter_id, admin_note, repair_note, created_at, resolved_at)
       VALUES ($1,$2,$3,$4,$5,$6,'rendah','selesai',$7,$8,$9, NOW() - INTERVAL '9 days', NOW() - INTERVAL '2 days') RETURNING id`,
      [
        "Kursi kuliah patah",
        "Dua kursi di barisan belakang patah kakinya dan berbahaya diduduki.",
        katMap["Furnitur"],
        ruangMap["Gedung A — Ruang A.201"].buildingId,
        ruangMap["Gedung A — Ruang A.201"].roomId,
        "Gedung A — Ruang A.201",
        uBudi,
        "Ganti dengan kursi cadangan.",
        "Dua kursi rusak telah ditarik ke gudang dan diganti unit kursi kuliah baru."
      ]
    )).rows[0];
    await client.query(
      "INSERT INTO assignments (report_id, technician_id, assigned_by, scheduled_at, completed_at, created_at) VALUES ($1,$2,$3, NOW() - INTERVAL '3 days', NOW() - INTERVAL '2 days', NOW() - INTERVAL '8 days')",
      [r5.id, uTek3, uAdmin]
    );
    await client.query("INSERT INTO status_history (report_id, status, note, actor_id, created_at) VALUES ($1,'menunggu','Laporan dikirim oleh pelapor.',$2, NOW() - INTERVAL '9 days')", [r5.id, uBudi]);
    await client.query("INSERT INTO status_history (report_id, status, note, actor_id, created_at) VALUES ($1,'diverifikasi','Ditugaskan kepada Rahmat Hidayat.',$2, NOW() - INTERVAL '8 days')", [r5.id, uAdmin]);
    await client.query("INSERT INTO status_history (report_id, status, note, actor_id, created_at) VALUES ($1,'selesai','Dua kursi diganti dengan unit baru dari gudang.',$2, NOW() - INTERVAL '2 days')", [r5.id, uTek3]);

    var r6 = (await client.query(
      `INSERT INTO reports
       (title, description, category_id, building_id, room_id, location_label, priority, status, reporter_id, admin_note, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,'sedang','ditolak',$7,$8, NOW() - INTERVAL '7 days') RETURNING id`,
      [
        "Wifi lambat di perpustakaan",
        "Wifi lantai 2 perpustakaan sangat lambat sehingga sulit mengunduh jurnal.",
        katMap["Jaringan & Lab"],
        ruangMap["Perpustakaan — Ruang Baca Lantai 2"].buildingId,
        ruangMap["Perpustakaan — Ruang Baca Lantai 2"].roomId,
        "Perpustakaan — Ruang Baca Lantai 2",
        uSari,
        "Bukan kewenangan Sarpras fisik, silakan ajukan tiket ke UPT TIK."
      ]
    )).rows[0];
    await client.query("INSERT INTO status_history (report_id, status, note, actor_id, created_at) VALUES ($1,'menunggu','Laporan dikirim oleh pelapor.',$2, NOW() - INTERVAL '7 days')", [r6.id, uSari]);
    await client.query("INSERT INTO status_history (report_id, status, note, actor_id, created_at) VALUES ($1,'ditolak','Bukan kewenangan Sarpras fisik, silakan ajukan tiket ke UPT TIK.',$2, NOW() - INTERVAL '6 days')", [r6.id, uAdmin]);

    // Notifikasi awal
    await client.query(
      "INSERT INTO notifications (user_id, report_id, title, message, is_read, created_at) VALUES ($1,$2,'Status laporan diperbarui','LRD-0001 kini berstatus Diproses.',FALSE, NOW() - INTERVAL '3 days')",
      [uBudi, r1.id]
    );
    await client.query(
      "INSERT INTO notifications (user_id, report_id, title, message, is_read, created_at) VALUES ($1,$2,'Perbaikan selesai','LRD-0005 sudah selesai diperbaiki.',FALSE, NOW() - INTERVAL '2 days')",
      [uBudi, r5.id]
    );
    await client.query(
      "INSERT INTO notifications (user_id, report_id, title, message, is_read, created_at) VALUES ($1,$2,'Laporan baru masuk','Sari Lestari mengirim laporan: Stop kontak korslet.',FALSE, NOW() - INTERVAL '3 hours')",
      [uAdmin, r4.id]
    );
    await client.query(
      "INSERT INTO notifications (user_id, report_id, title, message, is_read, created_at) VALUES ($1,$2,'Tugas perbaikan baru','Kamu ditugaskan menangani LRD-0002: Kran wastafel bocor.',FALSE, NOW() - INTERVAL '3 days')",
      [uTek2, r2.id]
    );

    await client.query(
      "INSERT INTO audit_log (actor_id, action, entity_type, detail) VALUES ($1, 'SEED_INIT', 'system', 'Inisialisasi skema dan data demo berhasil')",
      [uAdmin]
    );

    await client.query("COMMIT");
    console.log("Berhasil! Database PostgreSQL (lapor_rusdi) siap digunakan.");
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Gagal melakukan seed database:", err.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await db.pool.end();
  }
}

main();
