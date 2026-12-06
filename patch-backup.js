/* patch-backup.js (v3) - menu "Backup data" di Pengaturan (profil) admin.
   Hanya menambah satu baris menu di halaman Pengaturan admin + jendela kecil. Tidak mengubah fungsi lain.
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
          '<br><button data-a="unduh" data-r="' + esc(r.run) + '" style="margin-top:6px;padding:6px 10px;border-radius:8px;border:1px solid #6d28d9;background:#fff;color:#6d28d9">Unduh (terenkripsi)</button> <button data-a="periksa" data-r="' + esc(r.run) + '" style="margin-top:6px;padding:6px 10px;border-radius:8px;border:1px solid #15803d;background:#fff;color:#15803d">Periksa</button></div>';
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


  // Periksa: unduh potongan, buka di browser dengan kunci yang diketik (tidak dikirim ke mana pun), cocokkan jumlah dokumen.
  async function periksa(run) {
    if (sibuk) return;
    var kt = prompt("Tempel kunci backup (BACKUP_KEY). Kunci hanya dipakai di browser ini dan tidak dikirim ke mana pun.");
    if (!kt) return;
    sibuk = true;
    try {
      var kb = Uint8Array.from(atob(kt.trim()), function (c) { return c.charCodeAt(0); });
      if (kb.length !== 32) throw new Error("Kunci harus 32 byte (base64).");
      var key = await crypto.subtle.importKey("raw", kb, "AES-GCM", false, ["decrypt"]);
      tampil("Menyiapkan…");
      var iz = await panggil("/admin/backup/izin", { run: run });
      var hit = {}, total = 0, salah = 0;
      for (var ci = 0; ci < iz.manifest.cols.length; ci++) {
        var col = iz.manifest.cols[ci]; hit[col.c] = 0;
        for (var k = 0; k < col.ch.length; k++) {
          var n = col.ch[k][0];
          var r = await fetch(BACKUP_URL + "/admin/backup/ambil", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ t: iz.token, ci: ci, n: n }) });
          if (!r.ok) throw new Error("Potongan " + col.c + " #" + n + " gagal (" + r.status + ")");
          var buf = new Uint8Array(await r.arrayBuffer());
          try {
            var p = await crypto.subtle.decrypt({ name: "AES-GCM", iv: buf.subarray(1, 13), additionalData: new TextEncoder().encode("sjbackup:v1:" + run + ":" + col.c + ":" + n) }, key, buf.subarray(13));
            hit[col.c] += JSON.parse(new TextDecoder().decode(p)).length;
          } catch (e) { salah++; }
          total++;
          if (total % 5 === 0) tampil("Memeriksa… " + total + " potongan");
        }
      }
      if (salah) throw new Error(salah + " potongan gagal dibuka. Kunci salah atau data rusak.");
      var h = '<p style="color:#15803d"><b>Berhasil dibuka.</b> Backup ' + esc(run) + "</p>", semua = true;
      iz.manifest.cols.forEach(function (c) {
        var cocok = hit[c.c] === c.total; if (!cocok) semua = false;
        h += "<div>" + esc(c.c) + ": " + hit[c.c] + " dokumen " + (cocok ? "✓" : '<span style="color:#b91c1c">✗ (catatan ' + c.total + ")</span>") + (c.lewat ? ' <small style="color:#b91c1c">dilewati: ' + esc(c.lewat) + "</small>" : "") + "</div>";
      });
      h += '<p style="margin-top:8px">' + (semua ? "Semua koleksi cocok dengan catatan backup." : "Ada koleksi yang tidak cocok.") + '</p><button data-a="muat" style="padding:6px 10px;border-radius:8px;border:1px solid #6d28d9;background:#fff;color:#6d28d9">Kembali</button>';
      tampil(h);
    } catch (e) { tampil('<p style="color:#b91c1c">' + esc(e.message) + '</p><button data-a="muat" style="padding:6px 10px;border-radius:8px;border:1px solid #6d28d9;background:#fff;color:#6d28d9">Kembali</button>'); }
    sibuk = false;
  }

  function buka() {
    if (box) { box.remove(); box = null; return; }
    box = document.createElement("div");
    box.style.cssText = "position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:9998;width:min(92vw,360px);max-height:80vh;overflow:auto;background:#fff;color:#111;border-radius:14px;box-shadow:0 8px 30px rgba(0,0,0,.3);padding:12px;font:14px system-ui,sans-serif";
    box.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center"><b>Backup data</b><button data-a="tutup" style="border:0;background:none;font-size:18px">✕</button></div>' +
      '<p style="font-size:12px;color:#555;margin:6px 0">Salinan terenkripsi, otomatis tiap malam, disimpan 7 hari. File unduhan hanya bisa dibuka dengan kunci backup.</p><div id="sjbk-isi"></div>';
    box.addEventListener("click", function (ev) {
      var t = ev.target.closest("button[data-a]"); if (!t) return;
      var a = t.getAttribute("data-a");
      if (a === "tutup") { box.remove(); box = null; } else if (a === "jalan") jalan(); else if (a === "unduh") unduh(t.getAttribute("data-r")); else if (a === "periksa") periksa(t.getAttribute("data-r")); else if (a === "muat") muat();
    });
    document.body.appendChild(box);
    muat();
  }

  var IKON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/></svg>';

  // Menambah satu baris "Backup data" ke halaman Pengaturan admin (di kartu yang memuat "Peran & Mode").
  function pasang() {
    try {
      var adm = !!(typeof UD !== "undefined" && UD && UD.role === "admin" && user());
      if (!adm) { if (box) { box.remove(); box = null; } return; }
      var rows = document.querySelectorAll("main .pg-row, #m .pg-row");
      var target = null;
      rows.forEach(function (r) { if (!target && /Peran|Role/.test(r.textContent || "")) target = r; });
      if (!target || !target.parentNode || target.parentNode.querySelector("[data-bk]")) return;
      var d = document.createElement("div");
      d.className = "pg-row"; d.setAttribute("data-bk", "1");
      d.innerHTML = '<span class="pg-ic" style="--c:#6d28d9">' + IKON + '</span><div class="pg-t"><b>Backup data</b><small>Salinan terenkripsi, otomatis tiap malam</small></div><i class="pg-ch">\u203A</i>';
      d.addEventListener("click", buka);
      target.parentNode.appendChild(d);
    } catch (e) { /* diam: jangan mengganggu tampilan lain */ }
  }

  var prev = window.render;
  if (typeof prev === "function") {
    window.render = function () { var r = prev.apply(this, arguments); pasang(); return r; };
  }
})();
