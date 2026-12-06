var admin = null;

function hitungTugasAktif(teknisiId, semuaLaporan) {
  var aktif = 0;
  var diproses = 0;
  for (var i = 0; i < semuaLaporan.length; i++) {
    var r = semuaLaporan[i];
    if (String(r.technicianId) === String(teknisiId) && (r.status === "Diverifikasi" || r.status === "Diproses")) { aktif++; }
    if (String(r.technicianId) === String(teknisiId) && r.status === "Diproses") { diproses++; }
  }
  return { aktif: aktif, diproses: diproses };
}

function tampilkanRingkasan() {
  var teknisi = getTechnicians();
  var laporan = getData(KEYS.reports);
  var standby = 0;
  var lapangan = 0;
  for (var i = 0; i < teknisi.length; i++) {
    if (hitungTugasAktif(teknisi[i].id, laporan).diproses > 0) { lapangan++; } else { standby++; }
  }

  var batas = new Date();
  batas.setHours(0, 0, 0, 0);
  batas.setDate(batas.getDate() - 7);
  var selesai = 0;
  for (var j = 0; j < laporan.length; j++) {
    var tglSelesai = parseLocalDate(laporan[j].completedDate);
    if (laporan[j].status === "Selesai" && tglSelesai !== null && tglSelesai >= batas) {
      selesai++;
    }
  }

  document.getElementById("kpi-total").textContent = teknisi.length + " Orang";
  document.getElementById("kpi-standby").textContent = standby + " Orang";
  document.getElementById("kpi-lapangan").textContent = lapangan + " Orang";
  document.getElementById("kpi-selesai").textContent = selesai + " Perbaikan";
}

function renderTabel() {
  var keyword = document.getElementById("input-cari").value.trim().toLowerCase();
  var teknisi = getTechnicians();
  var laporan = getData(KEYS.reports);
  var html = "";

  for (var i = 0; i < teknisi.length; i++) {
    var t = teknisi[i];
    var teksCari = ((t.name || "") + " " + (t.specialization || "") + " " + (t.email || "")).toLowerCase();
    if (keyword !== "" && teksCari.indexOf(keyword) === -1) { continue; }
    var hitung = hitungTugasAktif(t.id, laporan);
    var di = hitung.diproses > 0;
    var warna = di ? "background:#DBEAFE;color:#1D4ED8" : "background:#DCFCE7;color:#166534";
    html += '<tr>' +
      '<td class="font-bold">' + escapeHtml(t.name) + '<div class="muted" style="font-size:12px;font-weight:400">' + escapeHtml(t.email || "") + '</div></td>' +
      '<td>' + escapeHtml(t.specialization || "-") + '</td>' +
      '<td><span class="badge" style="' + warna + '">' + (di ? "Di Lapangan" : "Standby") + '</span></td>' +
      '<td>' + escapeHtml(t.phone || "-") + '</td>' +
      '<td>' + hitung.aktif + ' tugas</td>' +
      '<td style="white-space:nowrap">' +
        '<button type="button" class="link-blue" style="background:none;border:0;cursor:pointer;margin-right:10px" data-edit="' + escapeHtml(t.id) + '">Edit</button>' +
        '<button type="button" class="text-red-600 font-semibold" style="background:none;border:0;cursor:pointer" data-hapus="' + escapeHtml(t.id) + '">Hapus</button>' +
      '</td></tr>';
  }
  if (html === "") { html = '<tr><td colspan="6"><div class="empty-state">Teknisi tidak ditemukan.</div></td></tr>'; }
  document.getElementById("tabel-body").innerHTML = html;
}

function isiPilihanPenugasan() {
  var laporan = getData(KEYS.reports);
  laporan.sort(function (a, b) { return reportNumber(a.id) - reportNumber(b.id); });
  var html = '<option value="">-- Pilih Tiket Laporan --</option>';
  for (var i = 0; i < laporan.length; i++) {
    var r = laporan[i];
    if (r.status === "Selesai" || r.status === "Ditolak") { continue; }
    var sudah = r.technicianId ? " (sudah ditugaskan)" : "";
    html += '<option value="' + escapeHtml(r.id) + '">[' + escapeHtml(r.id) + '] ' + escapeHtml(r.title) + ' - ' + escapeHtml(getReportLocation(r)) + sudah + '</option>';
  }
  document.getElementById("select-laporan").innerHTML = html;

  var teknisi = getTechnicians();
  var html2 = '<option value="">-- Pilih Teknisi --</option>';
  for (var j = 0; j < teknisi.length; j++) {
    var spes = teknisi[j].specialization ? " (" + teknisi[j].specialization + ")" : "";
    html2 += '<option value="' + escapeHtml(teknisi[j].id) + '">' + escapeHtml(teknisi[j].name + spes) + '</option>';
  }
  document.getElementById("select-teknisi").innerHTML = html2;
}

function segarkan() {
  tampilkanRingkasan();
  renderTabel();
  isiPilihanPenugasan();
}

function bukaFormTambah() {
  document.getElementById("form-teknisi").reset();
  document.getElementById("t-edit-id").value = "";
  document.getElementById("judul-form-teknisi").textContent = "Tambah Teknisi Baru";
  document.getElementById("label-t-password").textContent = "Password awal";
  document.getElementById("t-password").placeholder = "Minimal 6 karakter";
  document.getElementById("btn-simpan-teknisi").textContent = "Simpan Teknisi";
  document.getElementById("card-tambah").classList.remove("is-hidden");
}

function bukaFormEdit(techId) {
  var t = getUserById(techId);
  if (!t || t.role !== "teknisi") { return; }
  document.getElementById("t-edit-id").value = t.id;
  document.getElementById("t-nama").value = t.name || "";
  document.getElementById("t-spesialisasi").value = t.specialization || "";
  document.getElementById("t-email").value = t.email || "";
  document.getElementById("t-telepon").value = t.phone || "";
  document.getElementById("t-password").value = "";
  document.getElementById("judul-form-teknisi").textContent = "Edit Data Teknisi";
  document.getElementById("label-t-password").textContent = "Password baru (kosongkan jika tetap)";
  document.getElementById("t-password").placeholder = "Biarkan kosong bila tidak diubah";
  document.getElementById("btn-simpan-teknisi").textContent = "Simpan Perubahan";
  document.getElementById("card-tambah").classList.remove("is-hidden");
  document.getElementById("t-nama").focus();
}

async function simpanTeknisi(e) {
  e.preventDefault();
  var editId = document.getElementById("t-edit-id").value.trim();
  var nama = document.getElementById("t-nama").value.trim();
  var spes = document.getElementById("t-spesialisasi").value.trim();
  var email = document.getElementById("t-email").value.trim();
  var telepon = document.getElementById("t-telepon").value.trim();
  var password = document.getElementById("t-password").value;

  if (nama === "" || email === "" || spes === "") {
    showToast("Nama, spesialisasi, dan email teknisi wajib diisi.", "error");
    return;
  }
  if (!isValidEmail(email)) {
    showToast("Format email tidak valid.", "error");
    return;
  }
  if (!isValidPhone(telepon)) {
    showToast("Nomor telepon harus 8–15 digit angka.", "error");
    return;
  }
  if (editId === "" && password.length < 6) {
    showToast("Password awal minimal 6 karakter.", "error");
    return;
  }
  if (editId !== "" && password !== "" && password.length < 6) {
    showToast("Password baru minimal 6 karakter.", "error");
    return;
  }

  if (IS_API_MODE) {
    try {
      if (editId !== "") {
        await apiRequest("/admin/technicians/" + encodeURIComponent(editId), {
          method: "PUT",
          body: { name: nama, specialization: spes, email: email, phone: telepon, password: password }
        });
        showToast("Data teknisi berhasil diperbarui.", "success");
      } else {
        await apiRequest("/admin/technicians", {
          method: "POST",
          body: { name: nama, specialization: spes, email: email, phone: telepon, password: password }
        });
        showToast("Teknisi baru berhasil ditambahkan.", "success");
      }
      await refreshBootstrap();
      document.getElementById("form-teknisi").reset();
      document.getElementById("t-edit-id").value = "";
      document.getElementById("card-tambah").classList.add("is-hidden");
      segarkan();
    } catch (err) {
      showToast(err.message, "error");
    }
    return;
  }

  var users = getData(KEYS.users);
  for (var i = 0; i < users.length; i++) {
    if (String(users[i].id) !== String(editId) && (users[i].email || "").toLowerCase() === email.toLowerCase()) {
      showToast("Email sudah digunakan akun lain.", "error");
      return;
    }
  }

  if (editId !== "") {
    for (var j = 0; j < users.length; j++) {
      if (String(users[j].id) === String(editId)) {
        users[j].name = nama;
        users[j].specialization = spes;
        users[j].email = email;
        users[j].phone = telepon;
        if (password !== "") { users[j].password = password; }
        break;
      }
    }
    if (!saveData(KEYS.users, users)) { return; }
    syncUserDisplayName(editId, nama);
    showToast("Data teknisi berhasil diperbarui.", "success");
  } else {
    users.push({
      id: generateId("u"),
      name: nama,
      email: email,
      password: password,
      phone: telepon,
      role: "teknisi",
      specialization: spes
    });
    if (!saveData(KEYS.users, users)) { return; }
    showToast("Teknisi baru berhasil ditambahkan.", "success");
  }

  document.getElementById("form-teknisi").reset();
  document.getElementById("t-edit-id").value = "";
  document.getElementById("card-tambah").classList.add("is-hidden");
  segarkan();
}

function hapusTeknisi(techId) {
  var t = getUserById(techId);
  if (!t) { return; }
  var laporan = getData(KEYS.reports);
  var hitung = hitungTugasAktif(techId, laporan);
  if (hitung.aktif > 0) {
    showToast("Teknisi masih memiliki " + hitung.aktif + " tugas aktif. Alihkan tugasnya terlebih dahulu.", "error");
    return;
  }
  var semuaTeknisi = getTechnicians();
  if (semuaTeknisi.length <= 1) {
    showToast("Minimal harus ada satu teknisi terdaftar di sistem.", "error");
    return;
  }
  showConfirm("Hapus akun teknisi " + t.name + "?", async function () {
    if (IS_API_MODE) {
      try {
        await apiRequest("/admin/technicians/" + encodeURIComponent(techId), { method: "DELETE" });
        await refreshBootstrap();
        segarkan();
        showToast("Teknisi " + t.name + " berhasil dihapus.", "success");
      } catch (err) {
        showToast(err.message, "error");
      }
      return;
    }
    var users = getData(KEYS.users).filter(function (u) { return String(u.id) !== String(techId); });
    saveData(KEYS.users, users);
    saveData(KEYS.notifications, getData(KEYS.notifications).filter(function (n) { return String(n.userId) !== String(techId); }));
    segarkan();
    showToast("Teknisi " + t.name + " berhasil dihapus.", "success");
  });
}

async function kirimPenugasan(e) {
  e.preventDefault();
  var laporanId = document.getElementById("select-laporan").value;
  var prioritas = document.getElementById("select-prioritas").value;
  var jadwal = document.getElementById("jadwal-perbaikan").value;
  var teknisiId = document.getElementById("select-teknisi").value;
  var catatan = document.getElementById("catatan-admin").value.trim();

  if (laporanId === "" || teknisiId === "") {
    showToast("Pilih tiket laporan dan teknisi terlebih dahulu.", "error");
    return;
  }
  if (prioritas === "") {
    showToast("Pilih prioritas penanganan tiket terlebih dahulu.", "error");
    document.getElementById("select-prioritas").focus();
    return;
  }

  var r = getReportById(laporanId);
  if (r && String(r.technicianId) === String(teknisiId) && (r.priority || "") === prioritas && (r.scheduledDate || "") === jadwal && catatan === (r.adminNote || "")) {
    showToast("Tiket ini sudah ditugaskan kepada teknisi tersebut tanpa perubahan data.", "info");
    return;
  }

  if (IS_API_MODE) {
    try {
      await apiRequest("/admin/reports/" + encodeURIComponent(laporanId), {
        method: "PATCH",
        body: {
          status: r && r.status !== "Menunggu" ? r.status : "Diverifikasi",
          priority: prioritas,
          technicianId: teknisiId,
          scheduledDate: jadwal || null,
          adminNote: catatan
        }
      });
      await refreshBootstrap();
      document.getElementById("form-penugasan").reset();
      showToast("Penugasan berhasil dikirim!", "success");
      segarkan();
    } catch (err) {
      showToast(err.message, "error");
    }
    return;
  }

  if (assignTechnician(laporanId, teknisiId, catatan, admin.id, { priority: prioritas, scheduledDate: jadwal || null })) {
    document.getElementById("form-penugasan").reset();
    showToast("Penugasan berhasil dikirim!", "success");
    segarkan();
  } else {
    showToast("Penugasan gagal: data tidak ditemukan.", "error");
  }
}

onAppReady(function () {
  admin = requireRole("admin");
  if (admin === null) { return; }

  segarkan();
  document.getElementById("input-cari").addEventListener("input", renderTabel);
  document.getElementById("form-penugasan").addEventListener("submit", kirimPenugasan);
  document.getElementById("form-teknisi").addEventListener("submit", simpanTeknisi);

  document.getElementById("select-laporan").addEventListener("change", function () {
    var r = getReportById(this.value);
    if (!r) { return; }
    document.getElementById("select-prioritas").value = r.priority || "";
    document.getElementById("jadwal-perbaikan").value = r.scheduledDate || "";
    document.getElementById("select-teknisi").value = r.technicianId || "";
    document.getElementById("catatan-admin").value = r.adminNote || "";
  });

  document.getElementById("tabel-body").addEventListener("click", function (e) {
    var btnEdit = e.target.closest("button[data-edit]");
    if (btnEdit) { bukaFormEdit(btnEdit.getAttribute("data-edit")); return; }
    var btnHapus = e.target.closest("button[data-hapus]");
    if (btnHapus) { hapusTeknisi(btnHapus.getAttribute("data-hapus")); }
  });

  document.getElementById("btn-tambah-teknisi").addEventListener("click", function () {
    var card = document.getElementById("card-tambah");
    if (card.classList.contains("is-hidden") || document.getElementById("t-edit-id").value !== "") {
      bukaFormTambah();
    } else {
      card.classList.add("is-hidden");
    }
  });
  document.getElementById("btn-batal-tambah").addEventListener("click", function () {
    document.getElementById("card-tambah").classList.add("is-hidden");
  });
});
