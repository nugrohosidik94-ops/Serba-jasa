/* patch-backup.js (v1) - tombol "Backup" di portal admin.
   Hanya menambah satu tombol kecil melayang + jendela kecil. Tidak mengubah fungsi lain.
   Pasang di admin.html SETELAH patch-biaya-tarik.js:  <script src="patch-backup.js"></script>
   Alamat Worker backup diisi di BACKUP_URL di bawah (atau lewat window.BACKUP_URL). */
(function () {
  "use strict";
  var BACKUP_URL = window.BACKUP_URL || "https://serba-jasa-backup.nugrohosidik94.workers.dev";
  var box = null, btn = null, sibuk = false;

  function user() { try { return firebase.auth().currentUser; } catch (e) { return null; } }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function mb(n) { return (n / 1048576).toFixed(2) + " MB"; }
  function wib(ms) { return new Date(ms + 7 * 3600e3).toISOString().replace("T", " ").slice(0, 16) + " WIB"; }

  async function panggil(path, body, ulang) {
    var u = user(); if (!u) throw new Error("Masuk dulu.");
    for (var t = 0; t < 2; t++) {
      var tk = await u.getIdToken();
      var r = await fetch(BACKUP_URL + path, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tk }, body: JSON.stringify(body || {}) });
      var j = await r.json().catch(function () { return {}; });
      if (r.ok) return j;
      if (r.status === 401 && t === 0 && window.sjStepup) {
        if (!(await window.sjStepup(null))) throw new Error("Konfirmasi sandi dibatalkan.");
        continue;
      }
      throw new Error(j.error || "Gagal (" + r.status + ")");
    }
  }

  function tampil(html) { var b = box && box.querySelector("#sjbk-isi"); if (b) b.innerHTML = html; }

  async function muat() {
    tampil("Memuat…");
    try {
      var j = await panggil("/admin/backup/daftar", {});
      var h = "";
      if (j.berjalan && !j.berjalan.selesai) h += '<p style="color:#b45309">Sedang berjalan: ' + esc(j.berjalan.run) + " (" + j.berjalan.dokumen + " dokumen)" + (j.berjalan.err ? " - " + esc(j.berjalan.err) : "") + "</p>";
      h += '<button data-a="jalan" style="padding:8px 12px;border-radius:8px;border:0;background:#6d28d9;color:#fff;font-weight:600">Backup sekarang</button>';
      if (!j.runs.length) h += "<p>Belum ada backup tersimpan.</p>";
      j.runs.forEach(function (r) {
        h += '<div style="border:1px solid #ddd;border-radius:10px;padding:8px;margin-top:8px"><b>' + esc(wib(r.mulai)) + "</b><br>" + r.dokumen + " dokumen · " + mb(r.byte) +
          '<br><button data-a="unduh" data-r="' + esc(r.run) + '" style="margin-top:6px;padding:6px 10px;border-radius:8px;border:1px solid #6d28d9;background:#fff;color:#6d28d9">Unduh (terenkripsi)</button></div>';
      });
      tampil(h);
    } catch (e) { tampil('<p style="color:#b91c1c">' + esc(e.message) + "</p>"); }
  }

  async function jalan() {
    if (sibuk) return; sibuk = true;
    try {
      tampil("Menjalankan backup… jangan tutup jendela ini.");
      var j = await panggil("/admin/backup/jalan", { baru: true });
      var n = 0;
      while (j.status && !j.status.selesai && n < 60) {
        tampil("Berjalan: " + j.status.dokumen + " dokumen…" + (j.status.err ? "<br>" + esc(j.status.err) : ""));
        j = await panggil("/admin/backup/jalan", {}); n++;
        if (j.status && j.status.err) { await new Promise(function (r) { setTimeout(r, 2000); }); }
      }
    } catch (e) { tampil('<p style="color:#b91c1c">' + esc(e.message) + "</p>"); sibuk = false; return; }
    sibuk = false; muat();
  }

  async function unduh(run) {
    if (sibuk) return; sibuk = true;
    try {
      tampil("Menyiapkan unduhan…");
      var iz = await panggil("/admin/backup/izin", { run: run });
      var out = { v: 1, run: run, manifest: iz.manifest, chunks: [] }, total = 0;
      for (var ci = 0; ci < iz.manifest.cols.length; ci++) {
        var col = iz.manifest.cols[ci];
        for (var k = 0; k < col.ch.length; k++) {
          var n = col.ch[k][0];
          var r = await fetch(BACKUP_URL + "/admin/backup/ambil", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ t: iz.token, ci: ci, n: n }) });
          if (!r.ok) throw new Error("Potongan " + col.c + " #" + n + " gagal (" + r.status + ")");
          var buf = new Uint8Array(await r.arrayBuffer()), bin = "";
          for (var i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
          out.chunks.push({ c: col.c, ci: ci, n: n, d: btoa(bin) });
          total++;
          if (total % 5 === 0) tampil("Mengunduh… " + total + " potongan");
        }
      }
      var blob = new Blob([JSON.stringify(out)], { type: "application/json" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = "serba-jasa-backup-" + run + ".sjbackup.json";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 10000);
    } catch (e) { tampil('<p style="color:#b91c1c">' + esc(e.message) + "</p>"); sibuk = false; return; }
    sibuk = false; muat();
  }

  function buka() {
    if (box) { box.remove(); box = null; return; }
    box = document.createElement("div");
    box.style.cssText = "position:fixed;left:12px;bottom:64px;z-index:9998;width:min(92vw,340px);max-height:70vh;overflow:auto;background:#fff;color:#111;border-radius:14px;box-shadow:0 8px 30px rgba(0,0,0,.3);padding:12px;font:14px system-ui,sans-serif";
    box.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center"><b>Backup data</b><button data-a="tutup" style="border:0;background:none;font-size:18px">✕</button></div>' +
      '<p style="font-size:12px;color:#555;margin:6px 0">Salinan terenkripsi, otomatis tiap malam, disimpan 7 hari. File unduhan hanya bisa dibuka dengan kunci backup.</p><div id="sjbk-isi"></div>';
    box.addEventListener("click", function (ev) {
      var t = ev.target.closest("button[data-a]"); if (!t) return;
      var a = t.getAttribute("data-a");
      if (a === "tutup") { box.remove(); box = null; } else if (a === "jalan") jalan(); else if (a === "unduh") unduh(t.getAttribute("data-r"));
    });
    document.body.appendChild(box);
    muat();
  }

  function pasang() {
    var u = user();
    var tampilkan = !!(u && document.querySelector("nav, #n, #app"));
    if (tampilkan && !btn) {
      btn = document.createElement("button");
      btn.textContent = "💾 Backup";
      btn.style.cssText = "position:fixed;left:12px;bottom:12px;z-index:9997;padding:8px 12px;border-radius:20px;border:0;background:#6d28d9;color:#fff;font:600 13px system-ui,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.3)";
      btn.addEventListener("click", buka);
      document.body.appendChild(btn);
    } else if (!tampilkan && btn) { btn.remove(); btn = null; if (box) { box.remove(); box = null; } }
  }
  try { setInterval(pasang, 1500); } catch (e) {}
})();
