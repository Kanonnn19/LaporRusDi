-- =====================================================================
-- SKEMA DATABASE POSTGRESQL: LAPOR RUSDI (database: lapor_rusdi)
-- Selaras dengan Website Full-Stack & 12 Query Analitik UAS Basis Data
-- =====================================================================

BEGIN;

DROP TABLE IF EXISTS audit_log CASCADE;
DROP TABLE IF EXISTS notifications CASCADE;
DROP TABLE IF EXISTS status_history CASCADE;
DROP TABLE IF EXISTS report_comments CASCADE;
DROP TABLE IF EXISTS report_supports CASCADE;
DROP TABLE IF EXISTS attachments CASCADE;
DROP TABLE IF EXISTS assignments CASCADE;
DROP TABLE IF EXISTS reports CASCADE;
DROP TABLE IF EXISTS rooms CASCADE;
DROP TABLE IF EXISTS buildings CASCADE;
DROP TABLE IF EXISTS categories CASCADE;
DROP TABLE IF EXISTS users CASCADE;

-- 1. Tabel Pengguna (Pelapor, Admin, Teknisi)
CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  phone VARCHAR(30) DEFAULT '',
  role VARCHAR(20) NOT NULL CHECK (role IN ('pelapor', 'admin', 'teknisi')),
  specialization VARCHAR(120) DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 2. Tabel Master Kategori Kerusakan
CREATE TABLE categories (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 3. Tabel Master Gedung Kampus
CREATE TABLE buildings (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 4. Tabel Master Ruangan Kampus
CREATE TABLE rooms (
  id SERIAL PRIMARY KEY,
  building_id INTEGER NOT NULL REFERENCES buildings(id) ON DELETE CASCADE,
  name VARCHAR(120) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  UNIQUE (building_id, name)
);

-- 5. Tabel Transaksi Laporan Kerusakan
CREATE TABLE reports (
  id SERIAL PRIMARY KEY,
  report_code VARCHAR(20) UNIQUE,
  title VARCHAR(150) NOT NULL,
  description TEXT NOT NULL,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  building_id INTEGER NOT NULL REFERENCES buildings(id) ON DELETE RESTRICT,
  room_id INTEGER REFERENCES rooms(id) ON DELETE SET NULL,
  location_label VARCHAR(200) NOT NULL DEFAULT '',
  priority VARCHAR(20) CHECK (priority IS NULL OR priority IN ('rendah', 'sedang', 'tinggi', 'darurat')),
  status VARCHAR(20) NOT NULL DEFAULT 'menunggu'
    CHECK (status IN ('menunggu', 'diverifikasi', 'diproses', 'selesai', 'ditolak')),
  reporter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  admin_note TEXT NOT NULL DEFAULT '',
  repair_note TEXT NOT NULL DEFAULT '',
  support_count INTEGER NOT NULL DEFAULT 0,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMP
);

-- 6. Tabel Penugasan Teknisi (Assignments)
CREATE TABLE assignments (
  id SERIAL PRIMARY KEY,
  report_id INTEGER NOT NULL UNIQUE REFERENCES reports(id) ON DELETE CASCADE,
  technician_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  assigned_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  scheduled_at TIMESTAMP,
  completed_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 7. Tabel Lampiran Foto (Bukti Pelapor, Sebelum, & Sesudah Perbaikan)
CREATE TABLE attachments (
  id SERIAL PRIMARY KEY,
  report_id INTEGER NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  photo_type VARCHAR(20) NOT NULL CHECK (photo_type IN ('bukti', 'sebelum', 'sesudah')),
  file_data TEXT NOT NULL,
  uploaded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  UNIQUE (report_id, photo_type)
);

-- 8. Tabel Dukungan Laporan (Upvote Pelapor Lain)
CREATE TABLE report_supports (
  report_id INTEGER NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  PRIMARY KEY (report_id, user_id)
);

-- 9. Tabel Komentar Laporan
CREATE TABLE report_comments (
  id SERIAL PRIMARY KEY,
  report_id INTEGER NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  comment_text TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 10. Tabel Riwayat Perubahan Status (Timeline)
CREATE TABLE status_history (
  id SERIAL PRIMARY KEY,
  report_id INTEGER NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  status VARCHAR(20) NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 11. Tabel Notifikasi Pengguna
CREATE TABLE notifications (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  report_id INTEGER REFERENCES reports(id) ON DELETE CASCADE,
  title VARCHAR(150) NOT NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 12. Tabel Audit Log Sistem
CREATE TABLE audit_log (
  id SERIAL PRIMARY KEY,
  actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action VARCHAR(60) NOT NULL,
  entity_type VARCHAR(40) NOT NULL,
  entity_id INTEGER,
  detail TEXT DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- =====================================================================
-- TRIGGER 1: Otomatis isi report_code (LRD-0001) & sinkronisasi building_id dari room_id
-- =====================================================================
CREATE OR REPLACE FUNCTION fn_before_write_report()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.room_id IS NOT NULL THEN
    SELECT building_id INTO NEW.building_id FROM rooms WHERE id = NEW.room_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_before_write_report
BEFORE INSERT OR UPDATE OF room_id ON reports
FOR EACH ROW
EXECUTE FUNCTION fn_before_write_report();

CREATE OR REPLACE FUNCTION fn_after_insert_report_code()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.report_code IS NULL OR NEW.report_code = '' THEN
    UPDATE reports
    SET report_code = 'LRD-' || LPAD(NEW.id::text, 4, '0')
    WHERE id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_after_insert_report_code
AFTER INSERT ON reports
FOR EACH ROW
EXECUTE FUNCTION fn_after_insert_report_code();

-- =====================================================================
-- TRIGGER 2: Sinkronisasi otomatis reports.support_count dari report_supports
-- =====================================================================
CREATE OR REPLACE FUNCTION fn_sync_support_count()
RETURNS TRIGGER AS $$
DECLARE
  target_id INTEGER;
BEGIN
  target_id := COALESCE(NEW.report_id, OLD.report_id);
  UPDATE reports
  SET support_count = (SELECT COUNT(*) FROM report_supports WHERE report_id = target_id)
  WHERE id = target_id;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_sync_support_count
AFTER INSERT OR DELETE ON report_supports
FOR EACH ROW
EXECUTE FUNCTION fn_sync_support_count();

-- Indeks untuk mempercepat filter dan dashboard analitik
CREATE INDEX idx_reports_status_deleted ON reports(status, is_deleted);
CREATE INDEX idx_reports_created_at ON reports(created_at DESC);
CREATE INDEX idx_assignments_tech ON assignments(technician_id);
CREATE INDEX idx_notifications_user ON notifications(user_id, is_read);

COMMIT;
