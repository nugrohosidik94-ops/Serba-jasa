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
  var GCA = [], CFGA = { aktif: true, tnc: "" }, unsub = [], mulaiOk = false, FIL = "diajukan", ERR = false, MINOM = 500000;
  T(function () { var v = +localStorage.getItem("ga_min"); if (v >= 0 && localStorage.getItem("ga_min") !== null) MINOM = v; });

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
  function userU(uid) { return (typeof UAL !== "undefined" ? UAL : []).find(function (x) { return x.id === uid; }); }
  function namaU(uid) {
    var u = userU(uid);
    if (u && (u.nama || u.email)) return u.nama || u.email;
    var o = (typeof OA !== "undefined" ? OA : []).find(function (x) { return x.pen === uid && x.pn; });
    return o ? o.pn : "Penyedia " + String(uid).slice(0, 6);
  }
  function wa(hp) { var d = String(hp || "").replace(/\D/g, ""); if (!d) return ""; if (d.charAt(0) === "0") d = "62" + d.slice(1); return "https://wa.me/" + d; }
  function nm(uid, teks) { return '<a href="javascript:void(0)" style="color:inherit;text-decoration:underline;text-decoration-style:dotted" onclick="GAA.d(\'' + e2(uid) + '\')">' + e2(teks) + '</a>'; }

  /* detail satu penyedia: poin per hari, pesanan terhitung, klaim, penanda kewaspadaan */
  function detail(uid) {
    var u = userU(uid) || {}, os = (typeof OA !== "undefined" ? OA : []).filter(function (o) { return o.pen === uid && sah(o); }).sort(function (a, b) { return wkt(b) - wkt(a); });
    var hari = {}, tot = 0;
    os.forEach(function (o) { var k = dk(wkt(o)); (hari[k] = hari[k] || { jml: 0, n: 0, cus: {} }); hari[k].jml += +o.h || 0; hari[k].n++; hari[k].cus[o.cus] = (hari[k].cus[o.cus] || 0) + 1; tot += +o.h || 0; });
    var ks = Object.keys(hari).sort().reverse(), poin = 0, tanda = [];
    ks.forEach(function (k) {
      var p = Math.floor(hari[k].jml / PER); poin += p;
      Object.keys(hari[k].cus).forEach(function (c) { if (hari[k].cus[c] >= 3) tanda.push(k + ": " + hari[k].cus[c] + " pesanan dari satu pelanggan"); });
    });
    var per = {}; os.forEach(function (o) { per[o.cus] = (per[o.cus] || 0) + (+o.h || 0); });
    if (os.length >= 5) Object.keys(per).forEach(function (c) { if (per[c] / tot > 0.6) tanda.push("Lebih dari 60% omzet berasal dari satu pelanggan"); });
    var hi = hari[dk(Date.now())], nx = TIERS.find(function (t) { return poin < t.poin; });
    var tr = ks.slice(0, 60).map(function (k) {
      var p = Math.floor(hari[k].jml / PER);
      return '<div class="row" style="padding:6px 0;border-bottom:1px solid #eef0f3"><span>' + k + '<div class="mute">' + hari[k].n + ' pesanan · ' + rpf(hari[k].jml) + '</div></span><span style="display:flex;align-items:center;gap:8px"><span style="min-width:34px;text-align:center;padding:3px 9px;border-radius:999px;font-weight:700;font-size:13px;color:#fff;background:' + (p > 0 ? "#16a34a" : "#cbd5e1") + '">+' + p + '</span><b>' + p + ' poin</b></span></div>';
    }).join("") || '<p class="mute">Belum ada pesanan yang terhitung.</p>';
    var po = os.slice(0, 30).map(function (o) {
      return '<div class="row" style="padding:6px 0;border-bottom:1px solid #eef0f3"><span>' + e2(o.jn) + '<div class="mute">#' + e2(o.id) + " · " + e2(o.cn) + " · " + new Date(wkt(o)).toLocaleDateString("id-ID") + '</div></span><b>' + rpf(o.h) + '</b></div>';
    }).join("");
    var kl = GCA.filter(function (c) { return c.uid === uid; }).map(function (c) { return klaimKartu(c, petaPoin()); }).join("") || '<p class="mute">Belum ada klaim.</p>';
    var link = wa(u.hp);
    return '<button class="back" onclick="GAA.kembali()">‹ Kembali</button><h2>' + e2(namaU(uid)) + '</h2>' +
      '<div class="card"><div class="in"><div class="mute">' + e2(u.hp || "HP belum diisi") + (u.email ? " · " + e2(u.email) : "") + '</div>' +
      '<div class="mute">Penyedia: ' + e2(u.penyedia || "-") + " · KTP: " + e2(u.ktp || "-") + '</div>' +
      (link ? '<a class="btn s o" style="margin-top:8px;display:inline-block" href="' + link + '" target="_blank" rel="noopener">Hubungi lewat WhatsApp</a>' : "") + '</div></div>' +
      '<div class="card"><div class="in"><div class="row"><span class="mute">Total poin</span><b>' + nf(poin) + '</b></div><div class="row"><span class="mute">Omzet terkumpul (admin)</span><b>' + rpf(tot) + '</b></div><div class="row"><span class="mute">Hari ini</span><b>' + (hi ? rpf(hi.jml) + " · " + Math.floor(hi.jml / PER) + " poin" : "belum ada") + '</b></div><div class="mute" style="margin-top:4px">' + (nx ? nf(nx.poin - poin) + " poin lagi ke tingkat " + nx.n : "Semua tingkat tercapai") + '</div></div></div>' +
      (tanda.length ? '<div class="card"><div class="in" style="background:#fef3c7;border-radius:12px"><b>Perlu diperiksa</b>' + tanda.slice(0, 8).map(function (t) { return '<div class="mute">' + e2(t) + '</div>'; }).join("") + '</div></div>' : "") +
      '<h3>Poin per hari</h3><div class="card"><div class="in">' + tr + '</div></div>' +
      '<h3>Pesanan terhitung (30 terbaru)</h3><div class="card"><div class="in">' + (po || '<p class="mute">Kosong.</p>') + '</div></div>' +
      '<h3>Klaim hadiah</h3>' + kl;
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

  window.sjKlaim = function () { return jumlahBaru(); }; /* dipakai lencana menu Kantor */
  function jumlahBaru() { return GCA.filter(function (c) { return c.st === "diajukan"; }).length; }

  function klaimKartu(c, pm) {
    var t = TIERS[c.tier - 1] || {}, pa = pm.poin[c.uid] || 0, kurang = pa < (t.poin || 0);
    var aksi = "";
    if (c.st === "diajukan") aksi = '<button class="btn s y" onclick="GAA.st(\'' + c.id + '\',\'diproses\')">Setujui dan proses</button><button class="btn s o" onclick="GAA.tolak(\'' + c.id + '\')">Tolak</button>';
    else if (c.st === "diproses") aksi = '<button class="btn s y" onclick="GAA.st(\'' + c.id + '\',\'dikirim\')">Tandai dikirim</button><button class="btn s o" onclick="GAA.tolak(\'' + c.id + '\')">Tolak</button>';
    else if (c.st === "dikirim") aksi = '<button class="btn s y" onclick="GAA.st(\'' + c.id + '\',\'selesai\')">Tandai selesai</button>';
    return '<div class="card"><div class="in">' +
      '<div class="row"><b>' + e2(c.hadiah) + (c.ukuran ? " · " + e2(c.ukuran) : "") + '</b><span class="tag ' + (c.st === "ditolak" ? "" : "ok") + '">' + e2(STAT[c.st] || c.st) + '</span></div>' +
      '<div class="mute">' + nm(c.uid, c.nama) + " · " + e2(c.hp) + " · tingkat " + c.tier + " (" + nf(t.poin) + ' poin)</div>' +
      '<div class="mute">Alamat: ' + e2(c.alamat) + '</div>' +
      '<div class="mute">Poin saat klaim ' + nf(c.poin) + " · poin terhitung admin <b>" + nf(pa) + "</b> · " + new Date(c.at || 0).toLocaleString("id-ID") + '</div>' +
      (kurang && (c.st === "diajukan" || c.st === "diproses") ? '<div style="margin-top:6px;padding:8px 10px;border-radius:8px;background:#fee2e2;color:#7f1d1d;font-size:13px">Poin terhitung admin kurang dari syarat tingkat ini. Periksa dulu sebelum menyetujui.</div>' : "") +
      (c.cat ? '<div class="mute" style="margin-top:4px">Catatan: ' + e2(c.cat) + '</div>' : "") +
      (aksi ? '<div class="row" style="justify-content:flex-start;gap:8px;margin-top:8px;flex-wrap:wrap">' + aksi + '</div>' : "") +
      '</div></div>';
  }

  function halaman() {
    mulai();
    var dd = S.det; if (typeof dd === "string" && dd.indexOf("ga:") === 0) return detail(dd.slice(3));
    var pm = petaPoin();
    var daftar = GCA.filter(function (c) { return !FIL || c.st === FIL; });
    var fil = [["diajukan", "Diajukan"], ["diproses", "Diproses"], ["dikirim", "Dikirim"], ["selesai", "Selesai"], ["ditolak", "Ditolak"], ["", "Semua"]].map(function (x) {
      var n = x[0] ? GCA.filter(function (c) { return c.st === x[0]; }).length : GCA.length;
      return '<button class="btn s ' + (FIL === x[0] ? "y" : "o") + '" onclick="GAA.f(\'' + x[0] + '\')">' + x[1] + " (" + n + ')</button>';
    }).join("");
    var semua = Object.keys(pm.omzet), uids = semua.filter(function (u) { return (pm.omzet[u] || 0) >= MINOM; }).sort(function (a, b) { return (pm.poin[b] || 0) - (pm.poin[a] || 0) || pm.omzet[b] - pm.omzet[a]; }).slice(0, 20), sembunyi = semua.length - semua.filter(function (u) { return (pm.omzet[u] || 0) >= MINOM; }).length;
    var rank = uids.length ? uids.map(function (u, i) {
      var p = pm.poin[u] || 0, nx = TIERS.find(function (t) { return p < t.poin; });
      return '<div class="card"><div class="in row"><div><b>' + (i + 1) + ". " + nm(u, namaU(u)) + '</b><div class="mute">Omzet terkumpul ' + rpf(pm.omzet[u]) + (nx ? " · " + nf(nx.poin - p) + " poin lagi ke tingkat " + nx.n : " · semua tingkat tercapai") + '</div></div><b>' + nf(p) + ' poin</b></div></div>';
    }).join("") : '<p class="mute">Belum ada penyedia di atas batas omzet.</p>';
    return '<button class="back" onclick="sjBack()">‹ Kembali</button><h2>Give Away</h2>' +
      (ERR ? '<div class="card"><div class="in" style="color:#7f1d1d">Data klaim belum bisa dibaca. Pasang aturan Firestore untuk koleksi giveaway terlebih dulu.</div></div>' : "") +
      '<div class="card"><div class="in row"><div><b>Status program</b><div class="mute">' + (CFGA.aktif ? "Aktif. Penyedia dapat mengklaim hadiah." : "Dijeda. Poin tetap terkumpul, klaim ditutup.") + '</div></div><button class="btn s ' + (CFGA.aktif ? "o" : "y") + '" onclick="GAA.aktif()">' + (CFGA.aktif ? "Jeda program" : "Aktifkan") + '</button></div></div>' +
      '<h3>Klaim hadiah</h3><div class="row" style="justify-content:flex-start;gap:6px;flex-wrap:wrap;margin-bottom:8px">' + fil + '</div>' +
      (daftar.map(function (c) { return klaimKartu(c, pm); }).join("") || '<p class="mute">Tidak ada klaim.</p>') +
      '<h3>Peringkat poin penyedia</h3><p class="mute">Omzet terkumpul hanya terlihat oleh admin. Ketuk nama untuk melihat detail.</p>' +
      '<div class="row" style="justify-content:flex-start;gap:8px;margin-bottom:8px"><span class="mute">Tampilkan omzet minimal Rp</span><input type="number" inputmode="numeric" min="0" value="' + MINOM + '" style="width:130px;padding:8px;border-radius:8px;border:1px solid #d1d5db" onchange="GAA.min(this.value)"></div>' +
      (sembunyi > 0 ? '<p class="mute">' + sembunyi + ' penyedia di bawah batas omzet disembunyikan.</p>' : "") + rank +
      '<h3>Syarat dan ketentuan</h3><p class="mute">Satu poin per baris. Kosongkan untuk memakai teks bawaan aplikasi.</p>' +
      '<textarea id="gatnc" rows="8" style="width:100%;padding:10px;border-radius:10px;border:1px solid #d1d5db" placeholder="Teks bawaan dipakai bila kosong">' + e2(CFGA.tnc) + '</textarea>' +
      '<button class="btn y" style="margin-top:8px" onclick="GAA.simpanTnc()">Simpan syarat dan ketentuan</button>';
  }

  window.GAA = {
    f: function (s) { FIL = s; render(); },
    d: function (u) { S.det = u ? "ga:" + u : null; render(); try { window.scrollTo(0, 0); } catch (e) { } },
    kembali: function () { var i = history.state && history.state.i; if (i > 1) history.back(); else GAA.d(null); },
    min: function (v) { v = Math.max(0, Math.round(+v || 0)); MINOM = v; try { localStorage.setItem("ga_min", String(v)); } catch (e) { } render(); },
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
