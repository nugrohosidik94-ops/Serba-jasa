/* patch-lacak.js — Tahap 1 Delivery: pelacakan ojek untuk pencari (tambahan; fungsi lama tidak diubah).
   1) Ojek yang membawa pesanan "Antar makanan" otomatis membagikan lokasi live (memakai mulaiLive yang sudah ada,
      sama persis dengan tombol "Mulai bagikan lokasi live"), selama pesanannya berjalan dan sudah lunas.
   2) Pesanan makanan milik pencari mendapat tombol "Lacak ojek" ke peta yang sudah ada (openOmap).
   3) Teks peta untuk antar makanan: jarak ojek ke alamat antar, dan penanda rumah di peta.
   Tidak menambah koleksi atau aturan Firestore baru: memakai koleksi live dan ojekreq yang sudah ada. */
(function () {
  "use strict";
  if (window.SJ_ADMIN || window.__sjLacak) return;
  window.__sjLacak = true;

  var AWAL = "Antar makanan #";
  var TUJ = {};      // id pesanan ojek -> {la,lo} alamat antar (dari ojekreq)
  var COBA = {};     // id pesanan yang sudah pernah dicoba dimulai otomatis (jangan diulang bila ojek menghentikan sendiri)

  function antar(o) { return !!(o && o.catatan && String(o.catatan).indexOf(AWAL) === 0); }

  function tujuan(id) {
    id = String(id);
    if (TUJ[id] !== undefined) return TUJ[id];
    TUJ[id] = null;
    try {
      db.doc("ojekreq/" + id).get().then(function (s) {
        var d = s.exists ? s.data() : null;
        if (d && typeof d.tla === "number" && typeof d.tlo === "number") {
          TUJ[id] = { la: d.tla, lo: d.tlo };
          try { if (S.omap === id && MP) liveUpd(); } catch (_) {}
        }
      }).catch(function () { delete TUJ[id]; });
    } catch (_) { delete TUJ[id]; }
    return null;
  }

  // 1) Ojek: bagikan lokasi otomatis
  function otomatis() {
    try {
      if (!U || typeof OI === "undefined" || typeof mulaiLive !== "function") return;
      if (WK) return; // sedang membagikan untuk pesanan lain
      for (var i = 0; i < OI.length; i++) {
        var o = OI[i];
        if (!antar(o) || o.pen !== U.uid || o.st !== "diterima") continue;
        if (pay(o) !== "lunas") continue; // sama dengan syarat tombol manual
        if (COBA[o.id]) continue;
        COBA[o.id] = 1;
        mulaiLive(String(o.id));
        return;
      }
    } catch (e) { console.warn("lacak", e); }
  }
  setInterval(otomatis, 5000);

  // 3) Teks dan penanda peta
  var _lt = window.liveTxt;
  if (typeof _lt === "function") {
    window.liveTxt = function (o) {
      if (!antar(o)) return _lt(o);
      var isP = U && o.pen === U.uid;
      var v = (typeof LV !== "undefined" && LV && LV.la) ? LV : (isP && typeof LP !== "undefined" && LP ? LP : null);
      if (!v) return isP ? "Lokasi live belum dibagikan." : "Ojek belum membagikan lokasi. Tunggu sebentar.";
      var t = tujuan(o.id), dari = t ? "dari alamat antar" : "dari toko";
      var d = t ? km(v.la, v.lo, t.la, t.lo) : km(v.la, v.lo, o.la, o.lo);
      var s = Math.round((Date.now() - (v.at || Date.now())) / 1000);
      return "🛵 Ojek " + fk(d) + " " + dari + " · ±" + eta(d) + " menit (perkiraan garis lurus) · diperbarui " +
        (s < 60 ? s + " dtk" : Math.round(s / 60) + " mnt") + " lalu" + (s > 300 ? " (sinyal lama)" : "");
    };
  }
  var _lu = window.liveUpd;
  if (typeof _lu === "function") {
    window.liveUpd = function () {
      _lu.apply(this, arguments);
      try {
        var o = ordO(S.omap);
        if (!antar(o) || !MP || typeof L === "undefined") return;
        var t = tujuan(o.id);
        if (t && !MK.t) MK.t = L.marker([t.la, t.lo], { icon: ic("🏠") }).addTo(MP);
      } catch (_) {}
    };
  }

  // 2) Pencari: tombol Lacak ojek di pesanan makanan
  var _ak = window.aksi;
  if (typeof _ak === "function") {
    window.aksi = function (o, m) {
      var h = _ak.apply(this, arguments);
      try {
        if (m !== "c" || !o || antar(o) || String(o.catatan || "").indexOf("Pesanan: ") !== 0) return h;
        if (["ditolak", "dibatalkan", "selesai"].indexOf(o.st) !== -1) return h;
        var d = (typeof OM !== "undefined" ? OM : []).filter(function (x) {
          return antar(x) && String(x.catatan).indexOf(AWAL + o.id) === 0 && ["ditolak", "dibatalkan"].indexOf(x.st) === -1;
        })[0];
        if (!d) return h;
        return h + '<div class="row" style="margin-top:8px;justify-content:flex-start"><button class="btn s y" onclick="openOmap(\'' + d.id + '\')">🛵 Lacak ojek</button></div>';
      } catch (_) { return h; }
    };
  }
  window.__sjLacakApi = { antar: antar, otomatis: otomatis };
})();
