/* SERBA JASA - laporan pembayaran transfer manual tanpa wajib foto bukti.
   Pesanan baru dianggap lunas setelah admin melihat uang masuk di mutasi rekening. */
(function () {
  "use strict";
  function nilai(o) {
    try { return o.h - (hitungKom(o, OA).pot || 0); } catch (e) { return o.h - (Number(o.pot) || 0); }
  }

  /* pencari: tombol "Saya sudah transfer" */
  window.lapTransfer = async function (id) {
    if (!confirm("Laporkan hanya jika uang SUDAH terkirim. Admin mencocokkannya dengan mutasi rekening. Lanjutkan?")) return;
    try {
      await db.doc("pesanan/" + id).update({ pay: "diperiksa", tb: Date.now() });
      toast("Laporan terkirim. Admin akan mengecek uang masuk.");
    } catch (e) { toast(err(e)); }
  };

  if (!window.SJ_ADMIN && typeof bayarUI === "function") {
    var _bu = bayarUI;
    bayarUI = function (o) {
      var h = _bu.apply(this, arguments);
      if (h.indexOf("buktiFoto('") < 0 && h.indexOf('onclick="kirimBukti()"') < 0) return h;
      var tombol = '<button class="btn s y" onclick="lapTransfer(\'' + o.id + '\')">✅ Saya sudah transfer</button>';
      h = h.replace(/Unggah bukti pembayaran di bawah ini\./g, 'Tekan "Saya sudah transfer". Foto bukti tidak wajib.')
        .replace(/📷 Unggah bukti (pembayaran|transfer)<input/, "📷 Lampirkan foto (opsional)<input")
        .replace('<label class="btn s y"', tombol + '<label class="btn s o"');
      return h;
    };
  }
  if (typeof bayarPage === "function") {
    var _bp = bayarPage;
    bayarPage = function (o) {
      return _bp.apply(this, arguments)
        .replace(/Bukti sebelumnya ditolak admin\. Unggah bukti yang jelas dengan nominal/, "Uang belum ditemukan admin. Periksa transfer Anda, nominal")
        .replace("Bukti pembayaran sudah dikirim.", "Laporan pembayaran sudah dikirim.");
    };
  }
  if (typeof payUI === "function") {
    var _pu = payUI;
    payUI = function (o) { return _pu.apply(this, arguments).replace("Bukti ditolak, unggah ulang", "Uang belum ditemukan, cek lalu lapor ulang"); };
  }
  if (typeof alur === "function") {
    var _al = alur;
    alur = function () { return _al.apply(this, arguments).replace("Bukti transfer Anda sedang diperiksa admin.", "Laporan transfer Anda sedang dicek admin."); };
  }

  /* admin: laporan tanpa foto, dan konfirmasi cek mutasi sebelum menyetujui */
  if (typeof lihatBukti === "function") {
    var _lb = lihatBukti;
    lihatBukti = async function (id) {
      try {
        var s = await db.doc("bukti/" + id).get();
        if (!s.exists) { toast("Pencari melapor tanpa foto. Cek mutasi rekening."); return; }
      } catch (e) {}
      return _lb.apply(this, arguments);
    };
  }
  if (typeof bayarOk === "function") {
    var _ok = bayarOk;
    var ok = function (id, setuju) {
      if (setuju) {
        var o = (OA || []).find(function (x) { return String(x.id) === String(id); });
        if (o && !confirm("Sudah cek MUTASI REKENING dan " + rp(nilai(o)) + " benar-benar masuk? Jangan hanya percaya foto.")) return;
      }
      return _ok.apply(this, arguments);
    };
    ok.__sj = _ok.__sj;
    bayarOk = ok;
  }
  if (typeof render === "function") render();
})();
