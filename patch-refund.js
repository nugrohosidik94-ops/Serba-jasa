/* ===== PATCH: REFUND & PESANAN MACET =====
   Pasang SETELAH script terakhir, sebelum </body>, di index.html DAN admin.html:
   <script src="patch-refund.js"></script>
   Admin (window.SJ_ADMIN): menu "Refund & Pesanan Macet", banner di dashboard, notifikasi.
   Pengguna: tombol minta refund di detail pesanan + label mutasi "Refund pesanan". */
(function () {
  "use strict";
  var DAY = 864e5, T3 = 3 * DAY;
  var TT = function (f) { try { return f(); } catch (e) { console.error(e); } };

  /* label riwayat dompet untuk refund (dipakai pengguna & admin) */
  TT(function () { if (typeof JN !== "undefined") JN.balik = ["↩️", "Refund pesanan"]; });

  /* ================= SISI PENGGUNA ================= */
  if (!window.SJ_ADMIN) {
    window.mintaRefund = async function (id) {
      if (!confirm("Ajukan refund? Admin akan memeriksa lalu mengembalikan dana Anda.")) return;
      try {
        await db.doc("pesanan/" + id).update({ rf: "diminta" });
        toast("Permintaan refund dikirim ke admin");
      } catch (e) { toast(err(e)); }
    };
    var _ak = aksi;
    aksi = function (o, m) {
      var h = _ak(o, m);
      if (m === "a" || o.st !== "diterima" || pay(o) !== "lunas") return h;
      if (o.rf === "diminta")
        return h + '<div class="mute" style="margin-top:6px">↩️ Permintaan refund sedang diproses admin</div>';
      if (m === "p")
        return h + '<div class="row" style="margin-top:8px;justify-content:flex-start"><button class="btn s o" onclick="mintaRefund(\'' + o.id + '\')">↩️ Tidak bisa hadir (ajukan refund)</button></div>';
      if (m === "c") {
        var ok = o.ta && Date.now() > o.ta + T3;
        return h + (ok
          ? '<div class="row" style="margin-top:8px;justify-content:flex-start"><button class="btn s o" onclick="mintaRefund(\'' + o.id + '\')">↩️ Minta refund</button></div>'
          : '<div class="mute" style="margin-top:6px">Refund bisa diminta jika penyedia belum menyelesaikan dalam 3 hari sejak pesanan diterima.</div>');
      }
      return h;
    };
    render();
    return;
  }

  /* ================= SISI ADMIN ================= */
  var minta = function () { return OA.filter(function (o) { return o.st === "diterima" && pay(o) === "lunas" && o.rf === "diminta"; }); };
  var macet = function () { return OA.filter(function (o) { return o.st === "diterima" && pay(o) === "lunas" && o.rf !== "diminta" && o.ta && Date.now() > o.ta + T3; }); };
  var diam = function () { return OA.filter(function (o) { return o.st === "menunggu" && Date.now() > o.at + 2 * DAY; }); };
  var umur = function (t) { var d = Math.floor((Date.now() - t) / DAY); return d < 1 ? "hari ini" : d + " hari lalu"; };

  async function refundDompet(id) {
    var o = OA.find(function (x) { return String(x.id) === String(id); }); if (!o) return;
    var jml = o.h - (o.pot || 0);
    if (!confirm("Kembalikan " + rp(jml) + " ke dompet " + o.cn + " dan batalkan pesanan ini?")) return;
    var now = Date.now(), mid = "f_" + id;
    try {
      await db.runTransaction(async function (t) {
        var rf = db.doc("dompet/" + o.cus), pr = db.doc("pesanan/" + id);
        var s = await t.get(rf), ps = await t.get(pr), d = ps.data();
        if (!d || d.st !== "diterima" || d.pay !== "lunas") throw new Error("Status pesanan sudah berubah");
        t.update(pr, { st: "dibatalkan", pay: "refund" });
        t.set(db.doc("mutasi/" + mid), { uid: o.cus, j: "balik", d: jml, k: ("Refund: " + o.jn).slice(0, 100), ref: String(id), at: now });
        if (s.exists) t.update(rf, { s: s.data().s + jml, lm: mid, at: now });
        else t.set(rf, { s: jml, lm: mid, at: now });
      });
      toast("Refund ke dompet pencari berhasil ✓");
    } catch (e) { toast(err(e)); }
  }

  async function refundManual(id) {
    var o = OA.find(function (x) { return String(x.id) === String(id); }); if (!o) return;
    var jml = o.h - (o.pot || 0);
    if (!confirm("Pastikan Anda SUDAH mengembalikan " + rp(jml) + " ke " + o.cn + " (di luar aplikasi). Lanjutkan menandai refund?")) return;
    try {
      await db.doc("pesanan/" + id).update({ st: "dibatalkan", pay: "refund" });
      toast("Pesanan dibatalkan, refund manual dicatat ✓");
    } catch (e) { toast(err(e)); }
  }
  async function refundGateway(id) {
    var o = OA.find(function (x) { return String(x.id) === String(id); }); if (!o) return;
    var jml = o.h - (o.pot || 0);
    if (!confirm("Kembalikan " + rp(jml) + " ke " + o.cn + " lewat Midtrans? Uang kembali ke metode bayar pencari.")) return;
    try {
      toast("Memproses refund...");
      await panggilGw("/refund", { oid: String(id) });
      toastL("✅ Refund dikirim ke pencari lewat Midtrans. Pesanan dibatalkan.");
    } catch (e) {
      toastL("⚠️ " + (e.message || "Refund gagal") + " Jika metode bayar tidak didukung, pakai Tandai refund manual.");
    }
  }
  window.SJR = { dompet: refundDompet, manual: refundManual, gateway: refundGateway };

  function kartu(o) {
    var jml = o.h - (o.pot || 0), pw = o.pw === true,
      via = o.via === "gateway" ? "payment gateway" : pw ? "dompet" : "QRIS / transfer",
      gw = o.via === "gateway",
      btn = pw
        ? '<button class="btn s y" onclick="SJR.dompet(\'' + o.id + '\')">↩️ Refund ke dompet pencari</button>'
        : gw
          ? '<button class="btn s y" onclick="SJR.gateway(\'' + o.id + '\')">💸 Refund otomatis (Midtrans)</button>' +
            '<button class="btn s o" onclick="SJR.manual(\'' + o.id + '\')">Tandai manual</button>'
          : '<button class="btn s y" onclick="SJR.manual(\'' + o.id + '\')">↩️ Tandai refund manual</button>';
    return '<div class="card" style="border-left:5px solid #dc2626"><div class="in">' +
      '<div class="row"><b>' + esc(o.jn) + '</b><b class="price">' + rp(jml) + '</b></div>' +
      '<div class="mute">' + esc(o.cn) + ' → ' + esc(o.pn) + '</div>' +
      '<div class="mute">Dibayar via ' + via + ' · diterima ' + (o.ta ? umur(o.ta) : "-") + '</div>' +
      '<div class="mute">📅 ' + esc(o.jadwal) + '</div>' +
      (pw ? "" : gw
        ? '<div class="mute" style="margin-top:4px">Refund otomatis berhasil untuk QRIS, e-wallet, dan kartu. Virtual Account tidak didukung: kembalikan manual lalu ketuk Tandai manual.</div>'
        : '<div class="mute" style="margin-top:4px">⚠️ Dana ada di luar dompet: kembalikan manual ke pencari lebih dulu.</div>') +
      '<div class="row" style="margin-top:10px;justify-content:flex-start;gap:8px;flex-wrap:wrap">' + btn +
      '<button class="btn s o" onclick="openTrk(\'' + o.id + '\')">🧭 Lacak</button></div></div></div>';
  }

  function refundView() {
    var a = minta(), b = macet(), c = diam(), kosong = '<p class="mute">Tidak ada.</p>';
    return '<button class="back" onclick="go(\'dash\')">‹ Dashboard</button><h2>Refund &amp; Pesanan Macet</h2>' +
      '<p class="mute">Pesanan berbayar yang tidak berjalan. Refund dompet otomatis menambah saldo pencari.</p>' +
      '<h3>Permintaan refund (' + a.length + ')</h3>' + (a.map(kartu).join("") || kosong) +
      '<h3>Dibayar tapi belum selesai &gt; 3 hari (' + b.length + ')</h3>' + (b.map(kartu).join("") || kosong) +
      '<h3>Menunggu respons penyedia &gt; 48 jam (' + c.length + ')</h3>' + (c.map(oAdm).join("") || kosong);
  }

  window.sjRefund = function () { return minta().length + macet().length; }; /* dipakai lencana menu Kantor */

  /* ---- sambungan ke tampilan admin ---- */
  var _av = admView;
  admView = function () {
    if (S.tab === "refund" && !S.trk && !S.pw) return refundView();
    var h = _av();
    if (typeof h !== "string") return h;
    var n = minta().length + macet().length;
    if (S.tab === "menu")
      h = h.replace("<h3>Pengelolaan</h3>", "<h3>Pengelolaan</h3>" +
        '<div class="mr" onclick="go(\'refund\')"><div class="ci" style="background:#dc2626">↩️</div><div class="tx"><b>Refund &amp; Pesanan Macet</b><small>Permintaan refund, pesanan berbayar yang tertahan</small></div>' +
        (n ? '<span class="bd2">' + n + "</span>" : "") + '<span class="chv">›</span></div>');
    if (S.tab === "dash" && n)
      h = h.replace('<div class="al', '<div class="al" style="background:#fff7ed;border-color:#fed7aa;color:#7c2d12" onclick="go(\'refund\')"><div class="ex" style="background:#ea580c">↩</div><div><b>' + n + ' Refund / Pesanan Macet</b><small>Dana pencari tertahan, perlu keputusan admin</small></div><button style="background:#ea580c" onclick="go(\'refund\')">Lihat →</button></div><div class="al');
    return h;
  };

  var _nf = notifs;
  notifs = function () {
    var n = _nf();
    TT(function () { var r = minta().length; if (r) n.push(["↩️", r + " permintaan refund menunggu", "a", "refund"]); });
    return n;
  };

  var _r = render;
  render = function () {
    _r();
    TT(function () { var nb = document.querySelectorAll("#n button"); if (S.tab === "refund" && nb[2]) nb[2].classList.add("on"); });
  };
  render();
})();
