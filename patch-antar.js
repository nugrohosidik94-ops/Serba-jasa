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
  function pakaiOjek(o) { return makanan(o) && /Ongkir Rp[\d.]+ \(ojek/.test(String(o.catatan)); }
  function ongkir(o) { var m = /Ongkir Rp([\d.]+) \(ojek/.exec(String(o.catatan || "")); return m ? parseInt(m[1].replace(/\./g, ""), 10) : 0; }
  function belumLunas(o) { return o.st === "diterima" && ["belum", "ditolak"].indexOf(pay(o)) >= 0; }
  function hargaMakanan(o) { try { return bayarJumlah(o); } catch (_) { return +o.h || 0; } }
  var TOMBOL_FOTO = /<label[^>]*>(?:(?!<\/label>)[\s\S])*?selesaiFoto\([^>]*><\/label>/g;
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
      var o = cariO(id), p = pasangan(o);
      /* ojek belum ada (bayar dulu): pesanan makanan dengan ojek tetap satu tagihan */
      if (!p && o && pakaiOjek(o)) p = { f: o, r: null };
      if (!p) return _bo.apply(this, arguments);
      try {
        toast("Membuka pembayaran...");
        var r = await panggilGw("/antar/buat-transaksi", { oid: String(p.f.id) });
        try { await muatSnap(r.snapJs, r.clientKey); } catch (e) { location.href = r.url; return; }
        window.snap.pay(r.token, {
          onSuccess: function () {
            toast("Pembayaran berhasil. Makanan dan ongkir otomatis menjadi Lunas.");
            /* beri tahu toko agar mulai memasak */
            if (typeof window.kirimNotif === "function") window.kirimNotif(p.f.pen, "pembayaran", "Pesanan " + p.f.jn + " sudah dibayar. " + (p.r ? "Pastikan Lunas, lalu masak." : "Buka aplikasi agar ojek dicarikan."));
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

  // ---- Pencari: pesanan dengan ojek hanya bisa dibayar online, satu kali (makanan + ongkir)
  var _bu = window.bayarUI;
  if (typeof _bu === "function") {
    window.bayarUI = function (o) {
      if (!pakaiOjek(o) || pasangan(o)) return _bu.apply(this, arguments);
      var m = hargaMakanan(o), g = ongkir(o);
      return '<div class="card" style="margin:10px 0 0"><div class="in"><div class="row"><span>Makanan</span><b>' + rp(m) + '</b></div>' +
        '<div class="row"><span>Ongkir ojek</span><b>' + rp(g) + '</b></div><div class="row"><span><b>Total, bayar sekali</b></span><b>' + rp(m + g) + '</b></div>' +
        (window.GWDOWN ? '<div class="mute" style="margin-top:8px">⚠️ Pembayaran online sedang belum aktif. Coba lagi nanti.</div>'
          : '<button class="btn y" style="width:100%;margin-top:10px" onclick="bayarOnline(\'' + o.id + '\')">💳 Bayar online (QRIS, VA, e-wallet)</button>') +
        '<div class="mute" style="margin-top:6px">Setelah lunas, toko memasak dan mencarikan ojek.</div></div></div>';
    };
  }

  // judul halaman Pembayaran: total yang dibayar sudah termasuk ongkir ojek
  var _bp = window.bayarPage;
  if (typeof _bp === "function") {
    window.bayarPage = function (o) {
      var h = _bp.apply(this, arguments);
      if (!pakaiOjek(o) || pasangan(o)) return h;
      return h.replace(/(Total yang dibayar<\/span><b[^>]*>)[^<]*/, "$1" + rp(hargaMakanan(o) + ongkir(o)));
    };
  }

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
          if (!p) {
            if (pakaiOjek(o) && belumLunas(o))
              h += '<div class="mute" style="margin:6px 0">💡 Makanan ' + rp(o.h) + ' + ongkir ' + rp(ongkir(o)) + ' = ' + rp(o.h + ongkir(o)) + ' (sebelum diskon, bila ada). Dibayar sekali lewat tombol bayar.</div>';
            else if (pakaiOjek(o) && o.st === "diterima" && pay(o) === "lunas")
              h += '<div class="mute" style="margin:6px 0">🏍️ Toko sedang mencarikan ojek pengantar. Kode serah-terima muncul setelah ojek didapat.</div>';
            return h;
          }
          var aktifF = p.f.st === "diterima", aktifR = p.r.st === "diterima";
          if (aktifF && aktifR && pay(p.f) !== "lunas" && pay(p.r) !== "lunas")
            h += '<div class="mute" style="margin:6px 0">💡 Makanan ' + rp(p.f.h) + ' + ongkir ' + rp(p.r.h) + ' = ' + rp(p.f.h + p.r.h) + ' (sebelum diskon, bila ada). Dibayar sekali lewat tombol bayar.</div>';
          if (aktifR && pay(p.r) === "lunas")
            h += '<div class="row" style="margin-top:8px;justify-content:flex-start"><button class="btn s y" onclick="sjKode(\'' + p.r.id + '\')">🔑 Lihat kode serah-terima</button></div>';
          return h;
        }
        if (m === "p" && makanan(o) && /Ongkir Rp/.test(String(o.catatan)) && o.st !== "ditolak")
          h += '<div class="mute" style="margin:6px 0">💰 Anda terima ± ' + rp(Math.round((+o.h || 0) * 0.9)) + (pakaiOjek(o)
            ? ' (makanan ' + rp(+o.h || 0) + ' dikurangi komisi 10%). Ongkir dibayar pencari bersama makanan, lalu diteruskan ke ojek.</div>'
            : ' (makanan + ongkir ' + rp(+o.h || 0) + ' dikurangi komisi 10%).</div>');
        /* toko: ojek yang menyerahkan, jadi tanpa foto laporan; ada tombol cari ojek */
        if (m === "p" && pakaiOjek(o) && o.st === "diterima" && pay(o) === "lunas" && o.via === "gateway")
          h = h.replace(TOMBOL_FOTO, "") + '<div class="row" style="margin-top:8px;justify-content:flex-start"><button class="btn s y" onclick="sjCariOjek(\'' + o.id + '\')">🏍️ Cari ojek / cek ojek</button></div>';
        if (m === "p" && antar(o) && o.st === "diterima" && pay(o) === "lunas") {
          return h.replace(TOMBOL_FOTO, "") + '<div class="sjk-nt">Setelah makanan diterima pencari, minta <b>kode 4 angka</b> dari pencari lalu masukkan di sini.' +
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
        /* ojek: serah-terima pakai kode, bukan foto laporan */
        if (antar(o) && o.st === "diterima" && pay(o) === "lunas")
          return h.replace(TOMBOL_FOTO, "").replace("💰 Dana tertahan. Kerjakan lalu kirim foto laporan.", "✅ <b>Sudah lunas.</b> Antar, lalu minta kode 4 angka dari pembeli.");
        if (!makanan(o) || o.st !== "diterima") return h;
        var sendiri = !pakaiOjek(o);
        if (!sendiri && pay(o) === "lunas" && o.via === "gateway") h = h.replace(TOMBOL_FOTO, "");
        return h
          .replace("⏳ Menunggu pembayaran pencari", "⛔ <b>Jangan masak dulu.</b> Menunggu pembayaran pembeli.")
          .replace("⏳ Pembayaran sedang diperiksa admin", "⛔ <b>Jangan masak dulu.</b> Pembayaran sedang diperiksa admin.")
          .replace("💰 Dana tertahan. Kerjakan lalu kirim foto laporan.", "✅ <b>Sudah lunas, silakan masak.</b>" + (sendiri ? " Setelah diantar, kirim foto laporan." : " Ojek dicarikan otomatis."));
      } catch (_) { return h; }
    };
  }
  window.__sjAntarApi = { pasangan: pasangan, antar: antar };
})();
