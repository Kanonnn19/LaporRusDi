# LaporRusDi — Sistem Pelaporan Kerusakan Fasilitas Kampus (Full-Stack)

**LaporRusDi** (*Lapor Kerusakan, Ditindaklanjuti*) adalah aplikasi web *full-stack* pelaporan dan pemantauan perbaikan fasilitas kampus untuk tiga peran (**Pelapor**, **Admin Sarpras**, dan **Teknisi**).

- **Front-End:** HTML5, Tailwind CSS v4 + custom CSS, Vanilla JavaScript (`fetch()` REST client).
- **Back-End:** Node.js + Express.js REST API, `bcryptjs` (*password hashing*), `jsonwebtoken` (JWT *Authentication* & *Role-Based Authorization*).
- **Database:** PostgreSQL (`database: lapor_rusdi`, 12 tabel relasional + *Trigger* sinkronisasi otomatis + *Soft Delete* `is_deleted`).

---

## Struktur Folder Proyek

```text
LaporRusDi/
├── api/
│   └── index.js                    # Serverless entrypoint untuk Vercel
├── backend/
│   ├── server.js                   # Server Express REST API + penyaji Front-End lokal
│   ├── db.js                       # Pool koneksi PostgreSQL & serialisasi state
│   ├── seed.js                     # Skrip otomatis pembuatan tabel & data awal (npm run seed)
│   ├── middleware/
│   │   └── auth.js                 # Middleware JWT Authentication & Role Authorization
│   └── routes/
│       ├── auth.js                 # POST /api/auth/register, /login, PUT /api/profile, /password
│       ├── reports.js              # GET /api/bootstrap, CRUD /api/reports, /support, /comments
│       ├── admin.js                # GET /api/admin/analytics (12 query SQL), PATCH /api/admin/reports/:id, CRUD teknisi & master
│       ├── technician.js           # PATCH /api/technician/tasks/:id (progres & foto sebelum/sesudah)
│       └── notifications.js        # PATCH/DELETE /api/notifications/*
├── database/
│   └── schema.sql                  # DDL 12 tabel PostgreSQL, Constraint, Index, & Trigger
├── public/
│   ├── assets/
│   │   └── favicon.svg             # Ikon situs (SVG)
│   ├── css/
│   │   ├── input.css               # Konfigurasi sumber Tailwind CSS v4
│   │   ├── tailwind.css            # Hasil kompilasi Tailwind CSS
│   │   └── style.css               # Komponen UI & tata letak responsif
│   ├── js/
│   │   ├── data.js                 # Data fallback lokal (aktif hanya jika dibuka tanpa server)
│   │   ├── common.js               # Klien REST API (apiRequest/JWT), validasi, kompresi gambar, navbar/sidebar
│   │   ├── admin-technicians.js    # Logika halaman manajemen teknisi & pembagian tugas
│   │   ├── technician-dashboard.js # Logika daftar tugas teknisi
│   │   └── technician-task.js      # Logika pembaruan progres & dokumentasi teknisi
│   └── *.html                      # 17 halaman antarmuka pengguna
├── vercel.json                     # Konfigurasi deployment Vercel (outputDirectory: public + API rewrite)
└── package.json
```

---

## Prosedur Menjalankan di Lokal (Laptop + pgAdmin 4)

### 1. Siapkan Database di pgAdmin 4 / PostgreSQL
1. Buka **pgAdmin 4**, buat database baru bernama **`lapor_rusdi`** (jika belum ada).
2. *(Catatan)* Jika kamu **sudah punya** database `lapor_rusdi` berisi 60 data dummy dari tugas Basis Data, kamu bisa langsung memakainya tanpa perlu `npm run seed` — server otomatis menyesuaikan kolom UI tambahan tanpa menghapus datamu.

### 2. Pasang Paket Node.js & Konfigurasi `.env`
Buka terminal pada folder proyek ini, lalu jalankan:
```bash
npm install
```
Salin file `.env.example` menjadi `.env`, lalu sesuaikan *username* dan *password* PostgreSQL kamu:
```env
PORT=3000
JWT_SECRET=rahasia_jwt_laporrusdi_2026_aman
DATABASE_URL=postgresql://postgres:PASSWORD_PGADMIN_KAMU@localhost:5432/lapor_rusdi
DB_SSL=false
```

### 3. Inisialisasi Tabel & Data Awal (Khusus Database Kosong)
Jika database `lapor_rusdi` masih kosong, jalankan:
```bash
npm run seed
```
Perintah ini akan mengeksekusi `database/schema.sql` dan mengisi akun demo dengan password ter-enkripsi `bcrypt`.

### 4. Jalankan Server Full-Stack
```bash
npm start
```
Buka browser ke **`http://localhost:3000`** (cek juga status koneksi database di **`http://localhost:3000/api/health`**).
Karena Express menyajikan *Front-End* dan *Back-End* pada satu origin (`localhost:3000`), seluruh halaman otomatis terhubung ke `/api/*` tanpa kendala CORS.

---

## Prosedur Hosting Online (Untuk Demo UAS)

1. **Database PostgreSQL Cloud Gratis (Supabase / Neon.tech):**
   - Buat proyek gratis di **Supabase** atau **Neon.tech**, lalu salin **Connection String (URI)** PostgreSQL-nya.
   - Koneksi cloud tersebut juga bisa kamu tambahkan ke **pgAdmin 4** (*Register &rarr; Server*) untuk didemokan langsung di depan Asisten Lab Basis Data.
   - Jalankan isi `database/schema.sql` (atau file SQL 60 data dummy kelompokmu) pada SQL Editor Supabase/Neon, atau jalankan `npm run seed` dari laptop dengan `DATABASE_URL` diarahkan ke URI cloud tersebut dan `DB_SSL=true`.
2. **Deploy Aplikasi Full-Stack (Render / Railway / Vercel):**
   - Push seluruh kode (tanpa `node_modules` dan tanpa `.env`) ke **GitHub**.
   - Hubungkan repositori GitHub ke **Render** (*Web Service*), **Railway**, atau **Vercel**.
   - Isi *Environment Variables* di dashboard hosting:
     - `DATABASE_URL` = URI PostgreSQL dari Supabase/Neon
     - `DB_SSL` = `true`
     - `JWT_SECRET` = string acak rahasia
   - *(Opsional — Hosting Terpisah)* Jika *Front-End* di-host terpisah (misal GitHub Pages) sedangkan *Back-End* di Render/Railway, cukup ubah variabel `API_BASE_URL` di baris atas `js/common.js` menjadi URL server Back-End kamu (misal `"https://laporrusdi-api.onrender.com"`).

---

## Akun Demo (`npm run seed`)

| Peran | Email | Password |
| :--- | :--- | :--- |
| **Pelapor** | `budi@mahasiswa.ac.id` | `budi123` |
| **Pelapor 2** | `sari@mahasiswa.ac.id` | `sari123` |
| **Admin Sarpras** | `admin@rusdi.ac.id` | `admin123` |
| **Teknisi (Kelistrikan & AC)** | `agus@rusdi.ac.id` | `teknisi123` |
| **Teknisi (Perpipaan & Air)** | `budi.teknisi@rusdi.ac.id` | `teknisi123` |
| **Teknisi (Bangunan & Furnitur)** | `rahmat@rusdi.ac.id` | `teknisi123` |
