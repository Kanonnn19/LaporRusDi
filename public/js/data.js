// =====================================================
// data.js - kunci LocalStorage + data demo LaporRusDi
// Harus dimuat SEBELUM common.js
// =====================================================

var KEYS = {
  users: "laporrusdi_users",
  reports: "laporrusdi_reports",
  categories: "laporrusdi_categories",
  locations: "laporrusdi_locations",
  history: "laporrusdi_history",
  notifications: "laporrusdi_notifications",
  comments: "laporrusdi_comments",
  supports: "laporrusdi_supports",
  session: "laporrusdi_session"
};

function duaDigit(angka) {
  var teks = String(angka);
  return teks.length < 2 ? "0" + teks : teks;
}

// Tanggal "n hari yang lalu" dalam format YYYY-MM-DD (n negatif = masa depan)
function tanggalMundur(n) {
  var d = new Date();
  d.setDate(d.getDate() - n);
  return d.getFullYear() + "-" + duaDigit(d.getMonth() + 1) + "-" + duaDigit(d.getDate());
}

// Tanggal + jam "n hari yang lalu" dalam format YYYY-MM-DD HH:mm:ss
function waktuMundur(n, jam, menit) {
  return tanggalMundur(n) + " " + duaDigit(jam || 9) + ":" + duaDigit(menit || 0) + ":00";
}

// Ilustrasi SVG ringan untuk contoh foto bukti & dokumentasi perbaikan pada data demo
function buatFotoDemoSvg(judul, subjudul, warnaLatar, warnaAksen) {
  var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="380" viewBox="0 0 640 380">' +
    '<rect width="640" height="380" fill="' + warnaLatar + '"/>' +
    '<rect x="24" y="24" width="592" height="332" rx="16" fill="#ffffff" fill-opacity="0.92" stroke="' + warnaAksen + '" stroke-width="3"/>' +
    '<circle cx="320" cy="145" r="42" fill="' + warnaAksen + '" fill-opacity="0.15"/>' +
    '<path d="M304 145h32M320 129v32" stroke="' + warnaAksen + '" stroke-width="5" stroke-linecap="round"/>' +
    '<text x="320" y="232" text-anchor="middle" font-family="sans-serif" font-size="22" font-weight="bold" fill="#151E32">' + judul + '</text>' +
    '<text x="320" y="264" text-anchor="middle" font-family="sans-serif" font-size="15" fill="#64748B">' + subjudul + '</text>' +
    '</svg>';
  return "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(svg);
}

function buatDataDemo() {
  var users = [
    { id: "u-budi", name: "Budi Pratama", email: "budi@mahasiswa.ac.id", password: "budi123", phone: "0813-1111-2222", role: "pelapor" },
    { id: "u-sari", name: "Sari Lestari", email: "sari@mahasiswa.ac.id", password: "sari123", phone: "0813-3333-4444", role: "pelapor" },
    { id: "u-admin", name: "Admin Sarpras", email: "admin@rusdi.ac.id", password: "admin123", phone: "0811-0000-1111", role: "admin" },
    { id: "u-teknisi1", name: "Agus Septio", email: "agus@rusdi.ac.id", password: "teknisi123", phone: "0812-3456-7890", role: "teknisi", specialization: "Kelistrikan & AC" },
    { id: "u-teknisi2", name: "Budi Santoso", email: "budi.teknisi@rusdi.ac.id", password: "teknisi123", phone: "0821-9876-5432", role: "teknisi", specialization: "Plumbing & Sanitasi" }
  ];

  var categories = ["AC", "Listrik", "Air", "Furnitur", "Bangunan", "Jaringan", "Peralatan Lab"];

  var locations = [
    "Gedung A, Lantai 2",
    "Gedung B, Lantai 2",
    "Toilet Lantai 1",
    "Perpustakaan",
    "Kantin Kampus",
    "Laboratorium Terpadu"
  ];

  var reports = [
    {
      id: "LRD-0001", title: "AC Ruang Lab 3 mati", category: "AC", location: "Gedung A, Lantai 2",
      description: "AC di Lab 3 tidak menyala sejak Senin. Ruangan panas dan komputer sering overheat.",
      priority: "Tinggi", userId: "u-budi", reporterName: "Budi Pratama", status: "Diproses",
      date: waktuMundur(5, 9, 15), scheduledDate: tanggalMundur(-1), completedDate: null,
      technicianId: "u-teknisi1", adminNote: "Cek kapasitor dan tekanan freon.", repairNote: "Sedang mengganti kapasitor unit indoor.",
      reportPhoto: buatFotoDemoSvg("Foto Bukti: Unit AC Lab 3", "Indikator daya mati pada unit indoor", "#EFF6FF", "#3B82F6"),
      beforePhoto: buatFotoDemoSvg("Sebelum Perbaikan: Kapasitor AC", "Kapasitor lama tampak menggembung", "#FEF3C7", "#D97706"),
      afterPhoto: ""
    },
    {
      id: "LRD-0002", title: "Kran wastafel bocor", category: "Air", location: "Toilet Lantai 1",
      description: "Kran wastafel paling kiri bocor terus dan lantai menjadi licin.",
      priority: "Sedang", userId: "u-sari", reporterName: "Sari Lestari", status: "Diverifikasi",
      date: waktuMundur(4, 10, 30), scheduledDate: tanggalMundur(-2), completedDate: null,
      technicianId: "u-teknisi2", adminNote: "Bawa seal kran cadangan ukuran 1/2 inci.", repairNote: "",
      reportPhoto: "", beforePhoto: "", afterPhoto: ""
    },
    {
      id: "LRD-0003", title: "Lampu koridor mati", category: "Listrik", location: "Gedung B, Lantai 2",
      description: "Tiga lampu di koridor depan ruang B.204 mati, koridor gelap saat sore.",
      priority: "", userId: "u-budi", reporterName: "Budi Pratama", status: "Menunggu",
      date: waktuMundur(1, 16, 45), scheduledDate: null, completedDate: null,
      technicianId: null, adminNote: "", repairNote: "",
      reportPhoto: "", beforePhoto: "", afterPhoto: ""
    },
    {
      id: "LRD-0004", title: "Stop kontak korslet", category: "Listrik", location: "Gedung B, Lantai 2",
      description: "Stop kontak dekat papan tulis mengeluarkan percikan api kecil dan bau gosong.",
      priority: "Darurat", userId: "u-sari", reporterName: "Sari Lestari", status: "Menunggu",
      date: waktuMundur(0, 8, 20), scheduledDate: null, completedDate: null,
      technicianId: null, adminNote: "", repairNote: "",
      reportPhoto: buatFotoDemoSvg("Foto Bukti: Stop Kontak Korslet", "Bekas menghitam di soket dekat papan tulis", "#FEE2E2", "#EF4444"),
      beforePhoto: "", afterPhoto: ""
    },
    {
      id: "LRD-0005", title: "Kursi kuliah patah", category: "Furnitur", location: "Gedung A, Lantai 2",
      description: "Dua kursi di barisan belakang patah kakinya dan berbahaya diduduki.",
      priority: "Rendah", userId: "u-budi", reporterName: "Budi Pratama", status: "Selesai",
      date: waktuMundur(9, 11, 0), scheduledDate: tanggalMundur(3), completedDate: waktuMundur(2, 14, 30),
      technicianId: "u-teknisi1", adminNote: "Ganti dengan kursi cadangan.",
      repairNote: "Dua kursi rusak telah ditarik ke gudang dan diganti unit kursi kuliah baru.",
      reportPhoto: buatFotoDemoSvg("Foto Bukti: Kursi Kuliah Patah", "Rangka kaki besi belakang patah", "#F1F5F9", "#64748B"),
      beforePhoto: buatFotoDemoSvg("Sebelum: 2 Kursi Rusak", "Kondisi sebelum penarikan ke gudang", "#FEF3C7", "#D97706"),
      afterPhoto: buatFotoDemoSvg("Sesudah: Kursi Pengganti Terpasang", "Dua kursi baru siap digunakan", "#DCFCE7", "#16A34A")
    },
    {
      id: "LRD-0006", title: "Wifi lambat di perpustakaan", category: "Jaringan", location: "Perpustakaan",
      description: "Wifi lantai 2 perpustakaan sangat lambat sehingga sulit mengunduh jurnal.",
      priority: "Sedang", userId: "u-sari", reporterName: "Sari Lestari", status: "Ditolak",
      date: waktuMundur(7, 13, 10), scheduledDate: null, completedDate: null,
      technicianId: null, adminNote: "Bukan kewenangan Sarpras fisik, silakan ajukan tiket ke UPT TIK.", repairNote: "",
      reportPhoto: "", beforePhoto: "", afterPhoto: ""
    },
    {
      id: "LRD-0007", title: "Proyektor tidak menyala", category: "Peralatan Lab", location: "Gedung A, Lantai 2",
      description: "Proyektor di Lab 2 tidak menyala meskipun kabel daya dan HDMI sudah dicek.",
      priority: "", userId: "u-budi", reporterName: "Budi Pratama", status: "Menunggu",
      date: waktuMundur(2, 14, 5), scheduledDate: null, completedDate: null,
      technicianId: null, adminNote: "", repairNote: "",
      reportPhoto: "", beforePhoto: "", afterPhoto: ""
    }
  ];

  var history = [
    { reportId: "LRD-0001", status: "Menunggu", note: "Laporan dikirim oleh pelapor.", date: waktuMundur(5, 9, 15), actorId: "u-budi" },
    { reportId: "LRD-0001", status: "Diverifikasi", note: "Ditugaskan kepada Agus Septio. Cek kapasitor dan tekanan freon.", date: waktuMundur(4, 10, 0), actorId: "u-admin" },
    { reportId: "LRD-0001", status: "Diproses", note: "Teknisi mulai memeriksa unit AC dan mengganti kapasitor.", date: waktuMundur(3, 13, 20), actorId: "u-teknisi1" },
    { reportId: "LRD-0002", status: "Menunggu", note: "Laporan dikirim oleh pelapor.", date: waktuMundur(4, 10, 30), actorId: "u-sari" },
    { reportId: "LRD-0002", status: "Diverifikasi", note: "Ditugaskan kepada Budi Santoso. Bawa seal kran cadangan ukuran 1/2 inci.", date: waktuMundur(3, 11, 15), actorId: "u-admin" },
    { reportId: "LRD-0003", status: "Menunggu", note: "Laporan dikirim oleh pelapor.", date: waktuMundur(1, 16, 45), actorId: "u-budi" },
    { reportId: "LRD-0004", status: "Menunggu", note: "Laporan dikirim oleh pelapor.", date: waktuMundur(0, 8, 20), actorId: "u-sari" },
    { reportId: "LRD-0005", status: "Menunggu", note: "Laporan dikirim oleh pelapor.", date: waktuMundur(9, 11, 0), actorId: "u-budi" },
    { reportId: "LRD-0005", status: "Diverifikasi", note: "Ditugaskan kepada Agus Septio. Ganti dengan kursi cadangan.", date: waktuMundur(8, 9, 30), actorId: "u-admin" },
    { reportId: "LRD-0005", status: "Diproses", note: "Mengambil dua kursi cadangan dari gudang sarpras.", date: waktuMundur(3, 10, 0), actorId: "u-teknisi1" },
    { reportId: "LRD-0005", status: "Selesai", note: "Dua kursi rusak telah ditarik ke gudang dan diganti unit kursi kuliah baru.", date: waktuMundur(2, 14, 30), actorId: "u-teknisi1" },
    { reportId: "LRD-0006", status: "Menunggu", note: "Laporan dikirim oleh pelapor.", date: waktuMundur(7, 13, 10), actorId: "u-sari" },
    { reportId: "LRD-0006", status: "Ditolak", note: "Bukan kewenangan Sarpras fisik, silakan ajukan tiket ke UPT TIK.", date: waktuMundur(6, 9, 45), actorId: "u-admin" },
    { reportId: "LRD-0007", status: "Menunggu", note: "Laporan dikirim oleh pelapor.", date: waktuMundur(2, 14, 5), actorId: "u-budi" }
  ];

  var notifications = [
    { id: "n-demo-1", userId: "u-budi", title: "Status laporan diperbarui", message: "LRD-0001 kini berstatus Diproses.", date: waktuMundur(3, 13, 20), isRead: false, reportId: "LRD-0001" },
    { id: "n-demo-2", userId: "u-budi", title: "Perbaikan selesai", message: "LRD-0005 sudah selesai diperbaiki.", date: waktuMundur(2, 14, 30), isRead: false, reportId: "LRD-0005" },
    { id: "n-demo-3", userId: "u-admin", title: "Laporan baru masuk", message: "Sari Lestari mengirim laporan: Stop kontak korslet.", date: waktuMundur(0, 8, 20), isRead: false, reportId: "LRD-0004" },
    { id: "n-demo-4", userId: "u-teknisi1", title: "Tugas perbaikan baru", message: "Kamu ditugaskan menangani LRD-0001: AC Ruang Lab 3 mati.", date: waktuMundur(4, 10, 0), isRead: true, reportId: "LRD-0001" },
    { id: "n-demo-5", userId: "u-teknisi2", title: "Tugas perbaikan baru", message: "Kamu ditugaskan menangani LRD-0002: Kran wastafel bocor.", date: waktuMundur(3, 11, 15), isRead: false, reportId: "LRD-0002" }
  ];

  var comments = [
    { id: "c-demo-1", reportId: "LRD-0001", userId: "u-sari", author: "Sari Lestari", text: "Di Lab 2 sebelah juga mulai kurang dingin, mohon sekalian dicek.", date: waktuMundur(4, 15, 10) }
  ];

  var supports = [
    { reportId: "LRD-0001", userId: "u-sari", date: waktuMundur(4, 15, 12) },
    { reportId: "LRD-0004", userId: "u-budi", date: waktuMundur(0, 8, 45) }
  ];

  return {
    users: users,
    categories: categories,
    locations: locations,
    reports: reports,
    history: history,
    notifications: notifications,
    comments: comments,
    supports: supports
  };
}

function resetDemoData() {
  var demo = buatDataDemo();
  localStorage.setItem(KEYS.users, JSON.stringify(demo.users));
  localStorage.setItem(KEYS.categories, JSON.stringify(demo.categories));
  localStorage.setItem(KEYS.locations, JSON.stringify(demo.locations));
  localStorage.setItem(KEYS.reports, JSON.stringify(demo.reports));
  localStorage.setItem(KEYS.history, JSON.stringify(demo.history));
  localStorage.setItem(KEYS.notifications, JSON.stringify(demo.notifications));
  localStorage.setItem(KEYS.comments, JSON.stringify(demo.comments));
  localStorage.setItem(KEYS.supports, JSON.stringify(demo.supports));
  localStorage.removeItem(KEYS.session);
}

// Normalisasi data lama di browser agar seluruh kolom baru selalu tersedia dan konsisten
function normalisasiDataLama() {
  var demo = buatDataDemo();

  try {
    var kat = JSON.parse(localStorage.getItem(KEYS.categories) || "null");
    if (!Array.isArray(kat) || kat.length === 0) {
      localStorage.setItem(KEYS.categories, JSON.stringify(demo.categories));
    }
  } catch (e) {
    localStorage.setItem(KEYS.categories, JSON.stringify(demo.categories));
  }

  try {
    var lok = JSON.parse(localStorage.getItem(KEYS.locations) || "null");
    if (!Array.isArray(lok) || lok.length === 0) {
      localStorage.setItem(KEYS.locations, JSON.stringify(demo.locations));
    }
  } catch (e) {
    localStorage.setItem(KEYS.locations, JSON.stringify(demo.locations));
  }

  try {
    var rawReports = localStorage.getItem(KEYS.reports);
    if (rawReports !== null) {
      var list = JSON.parse(rawReports);
      if (Array.isArray(list)) {
        var berubah = false;
        for (var i = 0; i < list.length; i++) {
          var r = list[i];
          if (r.technicianId === undefined) { r.technicianId = null; berubah = true; }
          if (r.adminNote === undefined) { r.adminNote = ""; berubah = true; }
          if (r.repairNote === undefined) { r.repairNote = ""; berubah = true; }
          if (r.scheduledDate === undefined) { r.scheduledDate = null; berubah = true; }
          if (r.completedDate === undefined) { r.completedDate = null; berubah = true; }
          if (r.reportPhoto === undefined) { r.reportPhoto = ""; berubah = true; }
          if (r.beforePhoto === undefined) { r.beforePhoto = ""; berubah = true; }
          if (r.afterPhoto === undefined) { r.afterPhoto = ""; berubah = true; }
          if (r.status === "Ditolak" && r.technicianId !== null) { r.technicianId = null; berubah = true; }
        }
        if (berubah) {
          localStorage.setItem(KEYS.reports, JSON.stringify(list));
        }
      }
    }
  } catch (e) {
    // Abaikan jika JSON rusak; getData() akan menangani fallback
  }
}

if (localStorage.getItem(KEYS.users) === null) {
  resetDemoData();
} else {
  normalisasiDataLama();
}
