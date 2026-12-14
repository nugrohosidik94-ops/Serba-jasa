/* patch-admin-giveaway.js - Menu "Give Away" di dashboard admin.
   Pasang di admin.html SETELAH patch-backup.js:  <script src="patch-admin-giveaway.js"></script>
   Isi: ringkasan program, proses klaim hadiah, peringkat poin penyedia (termasuk omzet terkumpul, hanya terlihat admin),
   tombol aktif/jeda, dan editor syarat dan ketentuan. Tidak mengubah fitur lain. */
(function () {
  "use strict";
  var T = function (f) { try { return f(); } catch (e) { console.error(e); } };
  var PER = 100000;
  var TIERS = [{ n: 1, poin: 150, judul: "Jaket atau kaos" }, { n: 2, poin: 1500, judul: "Kulkas, mesin cuci, atau TV" }, { n: 3, poin: 15000, judul: "Motor matic" }];
  var STAT = { diajukan: "Diajukan", diproses: "Diproses", dikirim: "Dikirim", selesai: "Selesai", ditolak: "Ditolak" };
  var GCA = [], CFGA = { aktif: true, tnc: "" }, unsub = [], mulaiOk = false, FIL = "diajukan", ERR = false;

  function e2(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function rpf(n) { return "Rp" + Number(n || 0).toLocaleString("id-ID"); }
  function nf(n) { return Number(n || 0).toLocaleString("id-ID"); }
  function dk(ms) { return new Date(ms + 25200000).toISOString().slice(0, 10); }
  function wkt(o) { return +(o.tc || o.ts || o.at || 0); }
  function sah(o) {
    return !!o && o.pen && o.cus !== o.pen && o.st === "selesai" && o.pay === "lunas" && (o.cair === "saldo" || o.cair === "dicairkan") && +o.h > 0;
  }
  /* poin dan omzet per penyedia dari semua pesanan (sama dengan aturan di aplikasi pengguna) */
  function petaPoin() {
    var per = {}, tot = {}, out = {};
    (typeof OA !== "undefined" ? OA : []).forEach(function (o) {
      if (!sah(o)) return;
      var k = o.pen + "|" + dk(wkt(o));
      per[k] = (per[k] || 0) + (+o.h || 0); tot[o.pen] = (tot[o.pen] || 0) + (+o.h || 0);
    });
    Object.keys(per).forEach(function (k) { var u = k.split("|")[0]; out[u] = (out[u] || 0) + Math.floor(per[k] / PER); });
    return { poin: out, omzet: tot };
  }
  function namaU(uid) {
    var u = (typeof UAL !== "undefined" ? UAL : []).find(function (x) { return x.id === uid; });
    return u ? (u.nama || u.email || uid) : uid;
  }

  function mulai() {
    if (mulaiOk || !U || !UD || UD.role !== "admin") return;
    mulaiOk = true;
    try {
      unsub.push(db.collection("giveaway").onSnapshot(function (s) {
        GCA = s.docs.map(function (d) { var x = d.data(); x.id = d.id; return x; }).sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
        ERR = false; if (S.tab === "giveaway") T(render);
      }, function () { ERR = true; if (S.tab === "giveaway") T(render); }));
      unsub.push(db.doc("giveaway_cfg/main").onSnapshot(function (s) {
        var d = s.exists ? s.data() : {}; CFGA = { aktif: d.aktif !== false, tnc: d.tnc || "" }; if (S.tab === "giveaway") T(render);
      }, function () { }));
    } catch (x) { console.error(x); }
  }
  T(function () { firebase.auth().onAuthStateChanged(function (u) { if (!u) { unsub.forEach(function (f) { T(f); }); unsub = []; GCA = []; mulaiOk = false; } }); });

  function jumlahBaru() { return GCA.filter(function (c) { return c.st === "diajukan"; }).length; }

  function klaimKartu(c, pm) {
    var t = TIERS[c.tier - 1] || {}, pa = pm.poin[c.uid] || 0, kurang = pa < (t.poin || 0);
    var aksi = "";
    if (c.st === "diajukan") aksi = '<button class="btn s y" onclick="GAA.st(\'' + c.id + '\',\'diproses\')">Setujui dan proses</button><button class="btn s o" onclick="GAA.tolak(\'' + c.id + '\')">Tolak</button>';
    else if (c.st === "diproses") aksi = '<button class="btn s y" onclick="GAA.st(\'' + c.id + '\',\'dikirim\')">Tandai dikirim</button><button class="btn s o" onclick="GAA.tolak(\'' + c.id + '\')">Tolak</button>';
    else if (c.st === "dikirim") aksi = '<button class="btn s y" onclick="GAA.st(\'' + c.id + '\',\'selesai\')">Tandai selesai</button>';
    return '<div class="card"><div class="in">' +
      '<div class="row"><b>' + e2(c.hadiah) + (c.ukuran ? " · " + e2(c.ukuran) : "") + '</b><span class="tag ' + (c.st === "ditolak" ? "" : "ok") + '">' + e2(STAT[c.st] || c.st) + '</span></div>' +
      '<div class="mute">' + e2(c.nama) + " · " + e2(c.hp) + " · tingkat " + c.tier + " (" + nf(t.poin) + ' poin)</div>' +
      '<div class="mute">Alamat: ' + e2(c.alamat) + '</div>' +
      '<div class="mute">Poin saat klaim ' + nf(c.poin) + " · poin terhitung admin <b>" + nf(pa) + "</b> · " + new Date(c.at || 0).toLocaleString("id-ID") + '</div>' +
      (kurang && (c.st === "diajukan" || c.st === "diproses") ? '<div style="margin-top:6px;padding:8px 10px;border-radius:8px;background:#fee2e2;color:#7f1d1d;font-size:13px">Poin terhitung admin kurang dari syarat tingkat ini. Periksa dulu sebelum menyetujui.</div>' : "") +
      (c.cat ? '<div class="mute" style="margin-top:4px">Catatan: ' + e2(c.cat) + '</div>' : "") +
      (aksi ? '<div class="row" style="justify-content:flex-start;gap:8px;margin-top:8px;flex-wrap:wrap">' + aksi + '</div>' : "") +
      '</div></div>';
  }

  function halaman() {
    mulai();
    var pm = petaPoin();
    var daftar = GCA.filter(function (c) { return !FIL || c.st === FIL; });
    var fil = [["diajukan", "Diajukan"], ["diproses", "Diproses"], ["dikirim", "Dikirim"], ["selesai", "Selesai"], ["ditolak", "Ditolak"], ["", "Semua"]].map(function (x) {
      var n = x[0] ? GCA.filter(function (c) { return c.st === x[0]; }).length : GCA.length;
      return '<button class="btn s ' + (FIL === x[0] ? "y" : "o") + '" onclick="GAA.f(\'' + x[0] + '\')">' + x[1] + " (" + n + ')</button>';
    }).join("");
    var uids = Object.keys(pm.poin).sort(function (a, b) { return pm.poin[b] - pm.poin[a]; }).slice(0, 20);
    var rank = uids.length ? uids.map(function (u, i) {
      var p = pm.poin[u], nx = TIERS.find(function (t) { return p < t.poin; });
      return '<div class="card"><div class="in row"><div><b>' + (i + 1) + ". " + e2(namaU(u)) + '</b><div class="mute">Omzet terkumpul ' + rpf(pm.omzet[u]) + (nx ? " · " + nf(nx.poin - p) + " poin lagi ke tingkat " + nx.n : " · semua tingkat tercapai") + '</div></div><b>' + nf(p) + ' poin</b></div></div>';
    }).join("") : '<p class="mute">Belum ada poin.</p>';
    return '<button class="back" onclick="sjBack()">‹ Kembali</button><h2>Give Away</h2>' +
      (ERR ? '<div class="card"><div class="in" style="color:#7f1d1d">Data klaim belum bisa dibaca. Pasang aturan Firestore untuk koleksi giveaway terlebih dulu.</div></div>' : "") +
      '<div class="card"><div class="in row"><div><b>Status program</b><div class="mute">' + (CFGA.aktif ? "Aktif. Penyedia dapat mengklaim hadiah." : "Dijeda. Poin tetap terkumpul, klaim ditutup.") + '</div></div><button class="btn s ' + (CFGA.aktif ? "o" : "y") + '" onclick="GAA.aktif()">' + (CFGA.aktif ? "Jeda program" : "Aktifkan") + '</button></div></div>' +
      '<h3>Klaim hadiah</h3><div class="row" style="justify-content:flex-start;gap:6px;flex-wrap:wrap;margin-bottom:8px">' + fil + '</div>' +
      (daftar.map(function (c) { return klaimKartu(c, pm); }).join("") || '<p class="mute">Tidak ada klaim.</p>') +
      '<h3>Peringkat poin penyedia</h3><p class="mute">Omzet terkumpul hanya terlihat oleh admin.</p>' + rank +
      '<h3>Syarat dan ketentuan</h3><p class="mute">Satu poin per baris. Kosongkan untuk memakai teks bawaan aplikasi.</p>' +
      '<textarea id="gatnc" rows="8" style="width:100%;padding:10px;border-radius:10px;border:1px solid #d1d5db" placeholder="Teks bawaan dipakai bila kosong">' + e2(CFGA.tnc) + '</textarea>' +
      '<button class="btn y" style="margin-top:8px" onclick="GAA.simpanTnc()">Simpan syarat dan ketentuan</button>';
  }

  window.GAA = {
    f: function (s) { FIL = s; render(); },
    st: async function (id, st) {
      try { await db.doc("giveaway/" + id).update({ st: st, au: Date.now(), ab: U.uid }); toast("Status diperbarui"); } catch (e) { toast(typeof err === "function" ? err(e) : "Gagal"); }
    },
    tolak: async function (id) {
      var r = prompt("Alasan penolakan (dilihat penyedia):"); if (r === null) return; r = r.trim();
      if (r.length < 5) { toast("Tulis alasan minimal 5 huruf"); return; }
      try { await db.doc("giveaway/" + id).update({ st: "ditolak", cat: r.slice(0, 200), au: Date.now(), ab: U.uid }); toast("Klaim ditolak"); } catch (e) { toast(typeof err === "function" ? err(e) : "Gagal"); }
    },
    aktif: async function () {
      try { await db.doc("giveaway_cfg/main").set({ aktif: !CFGA.aktif, tnc: CFGA.tnc || "" }, { merge: true }); } catch (e) { toast(typeof err === "function" ? err(e) : "Gagal"); }
    },
    simpanTnc: async function () {
      var v = (document.getElementById("gatnc").value || "").trim().slice(0, 4000);
      try { await db.doc("giveaway_cfg/main").set({ aktif: CFGA.aktif, tnc: v }, { merge: true }); toast("Tersimpan"); } catch (e) { toast(typeof err === "function" ? err(e) : "Gagal"); }
    }
  };

  /* ---------- pasang ke dashboard dan menu admin ---------- */
  T(function () {
    var _v = view;
    view = function () {
      if (U && UD && UD.role === "admin") {
        mulai();
        if (S.tab === "giveaway") return halaman();
      }
      var h = _v();
      if (typeof h !== "string" || !U || !UD || UD.role !== "admin") return h;
      var n = jumlahBaru();
      if (h.indexOf("Menu Pengelolaan") >= 0 && h.indexOf("go('giveaway')") < 0) {
        var tile = '<button class="mt" style="background:linear-gradient(160deg,#fff,#fef3c7)" onclick="go(\'giveaway\')">' + (n ? '<span class="bd">' + n + '</span>' : "") + '<span class="ci" style="--c:#f59e0b">🎁</span>Give<br>Away</button>';
        h = h.replace(/<button class="mt"[^>]*onclick="go\('laporan'\)">/, function (m) { return tile + m; });
      }
      if (h.indexOf("Semua Menu") >= 0 && h.indexOf("go('giveaway')") < 0) {
        var row = '<div class="mr" onclick="go(\'giveaway\')"><div class="ci" style="background:#f59e0b">🎁</div><div class="tx"><b>Give Away</b><small>Klaim hadiah, peringkat poin penyedia, syarat dan ketentuan</small></div>' + (n ? '<span class="bd2">' + n + '</span>' : "") + '<span class="chv">›</span></div>';
        h = h.replace(/<div class="mr" onclick="go\('laporan'\)">/, function (m) { return row + m; });
      }
      return h;
    };
  });
  T(function () { if (U && UD) render(); });
})();
