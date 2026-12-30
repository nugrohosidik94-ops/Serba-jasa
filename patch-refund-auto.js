/* Refund otomatis ke saldo pencari (diproses Worker) */
(function () {
  "use strict";
  if (window.SJ_ADMIN) return;
  async function minta(id) {
    if (!confirm("Ajukan refund ke saldo pencari? Jika Anda penyedia, pesanan bisa langsung dibatalkan.")) return;
    try {
      var r = await panggilGw("/refund/minta", { oid: String(id) });
      toast(r.langsung ? "Dana masuk ke saldo pencari, pesanan dibatalkan"
        : r.otomatis ? "Terkirim. Otomatis masuk saldo dalam 24 jam jika tidak dibantah"
        : "Terkirim. Admin akan memeriksa");
    } catch (e) {
      /* Worker belum diperbarui atau tidak terjangkau: pakai cara lama (diperiksa admin) */
      if (e instanceof TypeError || e.code === "gw/down" || e.message === "Tidak ditemukan") {
        try { await db.doc("pesanan/" + id).update({ rf: "diminta" }); toast("Permintaan dikirim ke admin"); }
        catch (x) { toast(err(x)); }
      } else toast(e.message || err(e));
    }
  }
  window.mintaRefund = window.rfMinta = minta;
  window.bantahRefund = async function (id) {
    if (!confirm("Bantah permintaan refund? Admin yang akan memutuskan.")) return;
    try { await panggilGw("/refund/bantah", { oid: String(id) }); toast("Bantahan terkirim ke admin"); }
    catch (e) { toast(e.message || err(e)); }
  };
  var asal = aksi;
  aksi = function (o, m) {
    var h = asal(o, m);
    if (m === "p" && o.st === "diterima" && o.rf === "diminta" && !o.rfBantah)
      h += '<div class="row" style="margin-top:8px;justify-content:flex-start"><button class="btn s o" onclick="bantahRefund(\'' + o.id + '\')">Bantah refund</button></div>';
    return h;
  };
  render();
})();
