/* patch-antar.js — Tahap 2 Delivery (sisi aplikasi): satu pembayaran untuk makanan + ongkir ojek, dan kode serah-terima.
   Tambahan saja: jasa biasa dan mode "Antar sendiri" tidak tersentuh. Bagian uang dikerjakan Worker (worker.js):
   /antar/buat-transaksi, /antar/kode, /antar/serah. */
(function () {
  "use strict";
  if (window.SJ_ADMIN || window.__sjAntar) return;
  window.__sjAntar = true;

  var AWAL = "Antar makanan #";
  function antar(o) { return !!(o && o.catatan && String(o.catatan).indexOf(AWAL) === 0); }
  function idMakanan(o) { var m = /^Antar makanan #([A-Za-z0-9_-]+)/.exec(String(o.catatan || "")); return m ? m[1] : null; }
  function makanan(o) { return !!(o && o.catatan && String(o.catatan).indexOf("Pesanan: ") === 0 && !antar(o)); }
  function milikku() { return typeof OM !== "undefined" && OM ? OM : []; }
  function cariO(id) { var l = milikku(); for (var i = 0; i < l.length; i++) if (String(l[i].id) === String(id)) return l[i]; return null; }
  function ojekDari(fid) {
    var l = milikku();
    for (var i = 0; i < l.length; i++) {
      var x = l[i];
      if (antar(x) && idMakanan(x) === String(fid) && ["ditolak", "dibatalkan"].indexOf(x.st) === -1) return x;
    }
    return null;
  }
  function pasangan(o) { // {f, r} bila pesanan ini bagian dari pasangan Delivery-ojek milik pencari, selain itu null
    if (!o) return null;
    if (antar(o)) { var f = cariO(idMakanan(o)); return f ? { f: f, r: o } : null; }
    if (makanan(o)) { var r = ojekDari(o.id); return r ? { f: o, r: r } : null; }
    return null;
  }
  var $q = function (s) { return document.querySelector(s); };

  function gaya() {
    if ($q("#sjak")) return;
    var s = document.createElement("style");
    s.id = "sjak";
    s.textContent =
      ".sjk-ov{position:fixed;inset:0;z-index:300;background:rgba(5,14,39,.55);display:flex;align-items:center;justify-content:center;padding:18px}" +
      ".sjk-bx{background:var(--card,#fff);color:var(--ink,#0f172a);border-radius:20px;max-width:360px;width:100%;padding:22px 18px;text-align:center;box-shadow:0 20px 50px rgba(0,0,0,.3)}" +
      ".sjk-kd{font-size:44px;font-weight:800;letter-spacing:12px;margin:10px 0 6px;padding-left:12px;color:#1d4ed8}" +
      ".sjk-in{width:100%;box-sizing:border-box;text-align:center;font-size:22px;letter-spacing:8px;padding:10px;border:1.5px solid #cbd5e1;border-radius:12px;margin:8px 0}" +
      ".sjk-nt{background:#eef4ff;border-radius:12px;padding:9px 12px;margin-top:8px;font-size:13px;line-height:1.4}";
    document.head.appendChild(s);
  }

  // ---- Bayar gabungan (membungkus bayarOnline; jasa biasa tetap memakai fungsi asli)
  var _bo = window.bayarOnline;
  if (typeof _bo === "function") {
    window.bayarOnline = async function (id) {
      var p = pasangan(cariO(id));
      if (!p) return _bo.apply(this, arguments);
      try {
        toast("Membuka pembayaran...");
        var r = await panggilGw("/antar/buat-transaksi", { oid: String(p.f.id) });
        try { await muatSnap(r.snapJs, r.clientKey); } catch (e) { location.href = r.url; return; }
        window.snap.pay(r.token, {
          onSuccess: function () {
            toast("Pembayaran berhasil. Makanan dan ongkir otomatis menjadi Lunas.");
            /* beri tahu toko agar mulai memasak */
            if (typeof window.kirimNotif === "function") window.kirimNotif(p.f.pen, "pembayaran", "Pesanan " + p.f.jn + " sudah dibayar. Pastikan Lunas, lalu masak.");
          },
          onPending: function () { toast("Menunggu pembayaran. Selesaikan sesuai instruksi."); },
          onError: function () { toast("Pembayaran gagal, silakan coba lagi."); },
          onClose: function () { toast("Jendela pembayaran ditutup"); }
        });
      } catch (e) {
        if (e && (e.code === "gw/down" || e.name === "TypeError")) { toast("Pembayaran online belum aktif."); }
        else toast((e && e.message) || "Pembayaran gagal.");
      }
    };
  }

  // ---- Pencari: tampilkan kode serah-terima
  function tutup() { var e = $q("#sjk"); if (e) e.remove(); }
  window.sjKode = async function (rid) {
    try {
      gaya();
      var r = await panggilGw("/antar/kode", { oid: String(rid) });
      tutup();
      var d = document.createElement("div");
      d.id = "sjk"; d.className = "sjk-ov";
      d.innerHTML = '<div class="sjk-bx"><b>Kode serah-terima</b><div class="sjk-kd">' + String(r.kode).replace(/[^0-9]/g, "") + '</div>' +
        '<div class="sjk-nt">Berikan kode ini ke ojek <b>hanya setelah makanan sampai di tanganmu</b>. Setelah ojek memasukkan kode, pesanan selesai dan dana diteruskan ke toko dan ojek.</div>' +
        '<button class="btn" style="margin-top:14px" id="sjk_x">Tutup</button></div>';
      document.body.appendChild(d);
      $q("#sjk_x").onclick = tutup;
      d.addEventListener("click", function (e) { if (e.target === d) tutup(); });
    } catch (e) { toast((e && e.message) || "Kode belum tersedia"); }
  };

  // ---- Ojek: masukkan kode dari pencari
  window.sjSerah = async function (rid) {
    var el = $q("#sjk_" + rid), kode = el ? String(el.value || "").trim() : "";
    if (!/^\d{4}$/.test(kode)) { toast("Masukkan 4 angka kode dari pencari"); return; }
    try {
      await panggilGw("/antar/serah", { oid: String(rid), kode: kode });
      toast("Pesanan diserahkan ✓ Dana diteruskan dalam beberapa menit.");
    } catch (e) { toast((e && e.message) || "Gagal memeriksa kode"); }
  };

  // ---- Tampilan di kartu pesanan
  var _ak = window.aksi;
  if (typeof _ak === "function") {
    window.aksi = function (o, m) {
      var h = _ak.apply(this, arguments);
      try {
        if (m === "c") {
          if (makanan(o) && o.st === "diterima" && pay(o) !== "lunas")
            h += '<div class="mute" style="margin:6px 0">👨‍🍳 Toko mulai memasak setelah pembayaran lunas.</div>';
          var p = pasangan(o);
          if (!p) return h;
          var aktifF = p.f.st === "diterima", aktifR = p.r.st === "diterima";
          if (aktifF && aktifR && pay(p.f) !== "lunas" && pay(p.r) !== "lunas")
            h += '<div class="mute" style="margin:6px 0">💡 Makanan ' + rp(p.f.h) + ' + ongkir ' + rp(p.r.h) + ' = ' + rp(p.f.h + p.r.h) + ' (sebelum diskon, bila ada). Dibayar sekali lewat tombol bayar.</div>';
          if (aktifR && pay(p.r) === "lunas")
            h += '<div class="row" style="margin-top:8px;justify-content:flex-start"><button class="btn s y" onclick="sjKode(\'' + p.r.id + '\')">🔑 Lihat kode serah-terima</button></div>';
          return h;
        }
        if (m === "p" && !antar(o) && /^Pesanan: /.test(String(o.catatan || "")) && /Ongkir Rp/.test(String(o.catatan || "")) && o.st !== "ditolak")
          h += '<div class="mute" style="margin:6px 0">💰 Anda terima ± ' + rp(Math.round((+o.h || 0) * 0.9)) + ' (makanan ' + rp(+o.h || 0) + ' dikurangi komisi 10%). Ongkir dibayar pencari langsung ke ojek.</div>';
        if (m === "p" && antar(o) && o.st === "diterima" && pay(o) === "lunas") {
          return h + '<div class="sjk-nt">Setelah makanan diterima pencari, minta <b>kode 4 angka</b> dari pencari lalu masukkan di sini.' +
            '<input class="sjk-in" id="sjk_' + o.id + '" inputmode="numeric" maxlength="4" placeholder="••••" autocomplete="off">' +
            '<button class="btn s y" onclick="sjSerah(\'' + o.id + '\')">✅ Serahkan pesanan</button></div>';
        }
      } catch (_) {}
      return h;
    };
  }
  // ---- Toko: masak hanya setelah lunas (kartu "Pesanan masuk")
  var _or = window.oRapi;
  if (typeof _or === "function") {
    window.oRapi = function (o) {
      var h = _or.apply(this, arguments);
      try {
        if (!makanan(o) || o.st !== "diterima") return h;
        var sendiri = !/Ongkir Rp[\d.]+ \(ojek/.test(String(o.catatan));
        return h
          .replace("⏳ Menunggu pembayaran pencari", "⛔ <b>Jangan masak dulu.</b> Menunggu pembayaran pembeli.")
          .replace("⏳ Pembayaran sedang diperiksa admin", "⛔ <b>Jangan masak dulu.</b> Pembayaran sedang diperiksa admin.")
          .replace("💰 Dana tertahan. Kerjakan lalu kirim foto laporan.", "✅ <b>Sudah lunas, silakan masak.</b>" + (sendiri ? " Setelah diantar, kirim foto laporan." : ""));
      } catch (_) { return h; }
    };
  }
  window.__sjAntarApi = { pasangan: pasangan, antar: antar };
})();
