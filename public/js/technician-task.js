var teknisi = null;
var tiketId = getQueryParam("id");
var laporan = null;
var fotoSebelumData = "";
var fotoSesudahData = "";

var progresStatus = {
  "Menunggu": { lebar: 10, label: "Menunggu verifikasi admin" },
  "Diverifikasi": { lebar: 30, label: "Ditugaskan, siap dikerjakan" },
  "Diproses": { lebar: 65, label: "Sedang dikerjakan di lapangan" },
  "Selesai": { lebar: 100, label: "Perbaikan selesai" },
  "Ditolak": { lebar: 0, label: "Laporan ditolak" }
};

function muatLaporan() {
  var data = getReportById(tiketId);
  if (data !== null && String(data.technicianId) === String(teknisi.id) && data.status !== "Ditolak") {
    laporan = data;
    fotoSebelumData = data.beforePhoto || "";
    fotoSesudahData = data.afterPhoto || "";
  } else {
    laporan = null;
  }
}

function setPratinjau(wrapId, imgId, src) {
  var wrap = document.getElementById(wrapId);
  var img = document.getElementById(imgId);
  if (src) {
    img.src = src;
    wrap.classList.remove("is-hidden");
  } else {
    img.src = "";
    wrap.classList.add("is-hidden");
  }
}

function tampilkanRiwayat() {
  var semua = getData(KEYS.history);
  var riwayat = [];
  for (var i = 0; i < semua.length; i++) {
    if (String(semua[i].reportId) === String(laporan.id)) { riwayat.push(semua[i]); }
  }
  riwayat.reverse();
  var html = "";
  for (var j = 0; j < riwayat.length; j++) {
    html += '<div class="timeline-item"><span class="timeline-dot"></span><div>' +
      '<p class="timeline-title">' + escapeHtml(riwayat[j].status) + '</p>' +
      '<p class="timeline-note">' + escapeHtml(riwayat[j].note || "") + '</p>' +
      '<p class="timeline-date">' + formatDateTime(riwayat[j].date) + '</p></div></div>';
  }
  if (html === "") { html = '<p class="muted">Belum ada riwayat.</p>'; }
  document.getElementById("timeline-list").innerHTML = html;
}

function tampilkanLaporan() {
  var pelapor = getUserById(laporan.userId);
  document.getElementById("label-tiket-id").textContent = laporan.id;
  document.getElementById("task-title").textContent = laporan.title;
  document.getElementById("task-location").textContent = "Lokasi: " + getReportLocation(laporan);
  document.getElementById("task-desc").textContent = laporan.description || "Tidak ada deskripsi.";
  document.getElementById("task-priority").innerHTML = priorityBadge(laporan.priority);
  document.getElementById("task-schedule").textContent = laporan.scheduledDate ? formatDate(laporan.scheduledDate) : "Belum dijadwalkan";
  document.getElementById("task-reporter").textContent = pelapor !== null ? pelapor.name : (laporan.reporterName || "Pengguna kampus");
  document.getElementById("task-admin-note").textContent = laporan.adminNote || "-";

  var rowCompleted = document.getElementById("row-completed");
  if (laporan.completedDate) {
    document.getElementById("task-completed-date").textContent = formatDateTime(laporan.completedDate);
    rowCompleted.classList.remove("is-hidden");
  } else {
    rowCompleted.classList.add("is-hidden");
  }

  setPratinjau("wrap-report-photo", "img-report-photo", laporan.reportPhoto || "");
  setPratinjau("wrap-before-photo", "img-before-photo", fotoSebelumData);
  setPratinjau("wrap-after-photo", "img-after-photo", fotoSesudahData);

  var selectStatus = document.getElementById("select-status-task");
  var btnUpdateStatus = document.getElementById("btn-update-status");
  var btnSubmitSelesai = document.getElementById("btn-submit-selesai");

  var statusPilihan = (laporan.status === "Diproses" || laporan.status === "Selesai") ? laporan.status : "Diverifikasi";
  selectStatus.value = statusPilihan;

  var sudahSelesai = laporan.status === "Selesai";
  selectStatus.disabled = sudahSelesai;
  btnUpdateStatus.disabled = sudahSelesai;
  btnSubmitSelesai.textContent = sudahSelesai
    ? "Simpan Pembaruan Catatan / Dokumentasi"
    : "Simpan dan Tandai Pekerjaan Selesai";

  document.getElementById("catatan-perbaikan").value = laporan.repairNote || "";
  var progres = progresStatus[laporan.status] || progresStatus["Menunggu"];
  document.getElementById("progress-bar").style.width = progres.lebar + "%";
  document.getElementById("progress-label").textContent = progres.label;
  tampilkanRiwayat();
}

async function terapkanStatus(statusBaru, catatan) {
  if (IS_API_MODE) {
    try {
      await apiRequest("/technician/tasks/" + encodeURIComponent(laporan.id), {
        method: "PATCH",
        body: {
          status: statusBaru,
          repairNote: catatan,
          beforePhoto: fotoSebelumData,
          afterPhoto: fotoSesudahData
        }
      });
      await refreshBootstrap();
      renderSidebar();
      muatLaporan();
      tampilkanLaporan();
      return true;
    } catch (err) {
      showToast(err.message, "error");
      return false;
    }
  }

  var sebelumnyaSelesai = laporan.status === "Selesai";
  var perubahan = {
    status: statusBaru,
    repairNote: catatan,
    beforePhoto: fotoSebelumData,
    afterPhoto: fotoSesudahData,
    completedDate: statusBaru === "Selesai" ? (laporan.completedDate || getNowTimestamp()) : null
  };
  if (!updateReport(laporan.id, perubahan)) { return false; }

  if (!(sebelumnyaSelesai && statusBaru === "Selesai") && statusBaru !== laporan.status) {
    var teks = catatan !== "" ? catatan : "Status diperbarui oleh teknisi.";
    addStatusHistory(laporan.id, statusBaru, teks, teknisi.id);
    addNotification(laporan.userId, "Status laporan diperbarui", laporan.id + " kini berstatus " + statusBaru + ".", laporan.id);
    if (statusBaru === "Selesai") {
      notifyRole("admin", "Perbaikan selesai", teknisi.name + " menyelesaikan " + laporan.id + ": " + laporan.title + ".", laporan.id);
    }
  }

  muatLaporan();
  tampilkanLaporan();
  return true;
}

function pasangInputFoto(inputId, hapusId, tipe) {
  document.getElementById(inputId).addEventListener("change", function () {
    var file = this.files && this.files[0];
    if (!file) { return; }
    var el = this;
    compressImageFile(file, function (hasil, galat) {
      if (galat) {
        showToast(galat, "error");
        el.value = "";
        return;
      }
      if (tipe === "before") {
        fotoSebelumData = hasil;
        setPratinjau("wrap-before-photo", "img-before-photo", fotoSebelumData);
      } else {
        fotoSesudahData = hasil;
        setPratinjau("wrap-after-photo", "img-after-photo", fotoSesudahData);
      }
    });
  });

  document.getElementById(hapusId).addEventListener("click", function () {
    document.getElementById(inputId).value = "";
    if (tipe === "before") {
      fotoSebelumData = "";
      setPratinjau("wrap-before-photo", "img-before-photo", "");
    } else {
      fotoSesudahData = "";
      setPratinjau("wrap-after-photo", "img-after-photo", "");
    }
  });
}

onAppReady(function () {
  teknisi = requireRole("teknisi");
  if (teknisi === null) { return; }

  muatLaporan();
  if (laporan === null) {
    document.getElementById("task-missing").classList.remove("is-hidden");
  } else {
    document.getElementById("task-content").classList.remove("is-hidden");
    pasangInputFoto("foto-sebelum", "hapus-before", "before");
    pasangInputFoto("foto-sesudah", "hapus-after", "after");
    tampilkanLaporan();

    document.getElementById("btn-update-status").addEventListener("click", async function () {
      if (laporan.status === "Selesai") {
        showToast("Tugas ini sudah selesai.", "info");
        return;
      }
      var statusBaru = document.getElementById("select-status-task").value;
      var catatan = document.getElementById("catatan-perbaikan").value.trim();
      if (statusBaru === laporan.status) {
        showToast("Status tidak berubah.", "info");
        return;
      }
      if (statusBaru === "Selesai" && catatan === "") {
        showToast("Isi catatan pengerjaan sebelum menandai selesai.", "error");
        document.getElementById("catatan-perbaikan").focus();
        return;
      }
      if (await terapkanStatus(statusBaru, catatan)) {
        showToast("Status berhasil diperbarui ke " + statusBaru + ".", "success");
      }
    });

    document.getElementById("form-selesai").addEventListener("submit", async function (e) {
      e.preventDefault();
      var catatan = document.getElementById("catatan-perbaikan").value.trim();
      if (catatan === "") {
        showToast("Isi catatan pengerjaan terlebih dahulu.", "error");
        document.getElementById("catatan-perbaikan").focus();
        return;
      }
      var sudahSelesai = laporan.status === "Selesai";
      if (await terapkanStatus("Selesai", catatan)) {
        showToast(
          sudahSelesai ? "Catatan dan dokumentasi perbaikan berhasil diperbarui." : "Pekerjaan berhasil diselesaikan!",
          "success"
        );
      }
    });
  }
});
