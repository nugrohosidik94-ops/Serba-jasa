/* SERBA JASA - batas bayar 10 menit: hitung mundur, keterangan batal, dan sanksi pencari.
   Pembatalan dan pencatatan sanksi dilakukan Worker (push-worker.js), bukan file ini. */
(function () {
  "use strict";
  var MULAI = Date.parse("2026-12-28T13:00:00+07:00"), LAMA = 600000, SAN = null, lepas = null;
  function batas(o) {
    if (!o || o.st !== "diterima" || !/^(belum|ditolak)$/.test(o.pay || "belum") || !(o.ta > MULAI)) return 0;
    var m = o.pay === "ditolak" ? (o.tl > (o.tb || 0) ? o.tl : 0) : o.ta;
    return m ? m + LAMA : 0;
  }
  function sisa(t) {
    var s = Math.max(0, Math.ceil((t - Date.now()) / 1000));
    return s ? Math.floor(s / 60) + ":" + ("0" + s % 60).slice(-2) : "habis";
  }
  function catatan(o, m) {
    var t = batas(o);
    if (t) return '<div class="nt">⏱ ' + (m === "c" ? "Bayar sebelum waktu habis: " : "Batas bayar pencari: ") +
      '<b data-bayar="' + t + '">' + sisa(t) + "</b>. Lewat batas, pesanan batal otomatis.</div>";
    if (o.st === "dibatalkan" && o.bb) return '<div class="nt">⛔ Dibatalkan otomatis: tidak dibayar dalam 10 menit.' +
      (m === "c" && SAN && SAN.n ? " Pelanggaran " + SAN.n + " (3 kali dalam 30 hari = tidak bisa memesan 24 jam)." : "") + "</div>";
    return "";
  }
  setInterval(function () {
    document.querySelectorAll("[data-bayar]").forEach(function (e) { e.textContent = sisa(+e.getAttribute("data-bayar")); });
  }, 1000);

  /* layar pembayaran dan detail pesanan */
  var _alur = alur;
  alur = function (o, m) { return catatan(o, m) + _alur(o, m); };
  /* kartu pesanan di daftar: keterangan diselipkan di dalam kartu */
  function selip(h, c) { var i = h.lastIndexOf("</div></div>"); return c && i >= 0 ? h.slice(0, i) + c + h.slice(i) : h; }
  if (typeof oRapiC === "function") { var _c = oRapiC; oRapiC = function (o) { return selip(_c.apply(this, arguments), catatan(o, "c")); }; }
  if (typeof oRapi === "function") { var _p = oRapi; oRapi = function (o) { return selip(_p.apply(this, arguments), catatan(o, "p")); }; }

  /* tombol bayar ditolak bila waktu sudah habis */
  ["bayarOnline", "bayarSaldo", "kirimBukti", "lapTransfer"].forEach(function (nama) {
    var asal = window[nama];
    if (typeof asal !== "function") return;
    window[nama] = function (id) {
      var oid = nama === "kirimBukti" && typeof BPP !== "undefined" && BPP ? BPP.id : id;
      var o = (OM || []).find(function (x) { return String(x.id) === String(oid); });
      var t = batas(o);
      if (t && Date.now() >= t) { toast("Waktu bayar sudah habis. Pesanan dibatalkan."); return; }
      return asal.apply(this, arguments);
    };
  });

  /* sanksi: tidak bisa membuat pesanan baru selama masa blokir */
  auth.onAuthStateChanged(function (u) {
    if (lepas) lepas();
    lepas = null; SAN = null;
    if (!u) return;
    lepas = db.doc("sanksi/" + u.uid).onSnapshot(function (s) { SAN = s.exists ? s.data() : null; }, function () {});
  });
  var _doc = db.doc;
  db.doc = function (path) {
    var ref = _doc.apply(this, arguments);
    if (/^(pesanan|ojekreq)\//.test(path)) {
      var _set = ref.set;
      ref.set = function () {
        if (SAN && SAN.sampai > Date.now()) {
          var pesan = "Anda tidak bisa memesan sampai " + new Date(SAN.sampai).toLocaleString("id-ID") + " karena 3 kali tidak membayar.";
          toast(pesan);
          return Promise.reject(new Error(pesan));
        }
        return _set.apply(this, arguments);
      };
    }
    return ref;
  };
  render();
})();
