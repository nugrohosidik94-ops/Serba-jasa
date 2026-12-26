/* SERBA JASA - Ojek tanpa penjadwalan. Muat PALING AKHIR.
   Kolom Tanggal/Jam hanya disembunyikan untuk kategori Ojek, lalu diisi waktu saat memesan.
   Format data "jadwal" di database tidak berubah. */
(function () {
  "use strict";
  if (window.__ojekSekarang || typeof formView !== "function" || typeof kirimPesanan !== "function") return;
  window.__ojekSekarang = true;
  var dua = function (n) { return (n < 10 ? "0" : "") + n; };
  var jamKini = function () { var n = new Date(); return dua(n.getHours()) + ":" + dua(n.getMinutes()); };

  var _fv = formView;
  formView = function (j) {
    var h = _fv.apply(this, arguments);
    if (!j || j.k !== "Ojek") return h;
    return h.replace(/<label class="mute">Tanggal<\/label>[\s\S]*?<input id="oj"[^>]*>/, function (blok) {
      return '<div style="display:none">' + blok + "</div>";
    });
  };

  var _kp = kirimPesanan;
  kirimPesanan = async function () {
    var j = jb(S.form);
    if (j && j.k === "Ojek") {
      var t = document.querySelector("#ot"), w = document.querySelector("#oj");
      if (t && w) { t.value = hariIni(); w.value = jamKini(); }
    }
    return _kp.apply(this, arguments);
  };
})();
