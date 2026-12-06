/* patch-badge.js (versi 1)
   Lencana angka merah di menu bawah untuk SEMUA mode (Pencari dan Penyedia):
   - Chat    : jumlah percakapan dengan pesan belum dibaca
   - Pesanan : jumlah pesanan saya yang masih berjalan (menunggu / diterima)
   - Masuk   : jumlah pesanan masuk yang menunggu jawaban (khusus penyedia)
   Juga mengisi lencana ikon aplikasi (jika didukung HP) dan judul tab.
   Pasang di index.html SETELAH patch-chat.js:  <script src="patch-badge.js"></script>
   Tidak mengubah data apa pun; hanya membaca keadaan yang sudah ada di aplikasi. */
(function () {
  "use strict";
  var T = function (f) { try { return f(); } catch (e) { console.warn("patch-badge", e); } };
  var prev = window.render;
  if (typeof prev !== "function") return;

  var hitung = function () {
    var c = 0, p = 0, m = 0;
    T(function () { c = rooms().filter(unread).length; });
    T(function () { p = (OM || []).filter(function (o) { return o.st === "diterima" || o.st === "menunggu"; }).length; });
    T(function () { m = (OI || []).filter(function (o) { return o.st === "menunggu"; }).length; });
    return { chat: c, pesanan: p, masuk: m };
  };

  function pasang() {
    if (!U || !UD) return;
    var n = hitung();
    document.querySelectorAll("#n .nb").forEach(function (x) { x.remove(); });
    document.querySelectorAll("#n button").forEach(function (b) {
      var t = b.getAttribute("onclick") || "", v = 0;
      if (t.indexOf("'chat'") >= 0) v = n.chat;
      else if (t.indexOf("'pesanan'") >= 0) v = n.pesanan;
      else if (t.indexOf("'masuk'") >= 0) v = n.masuk;
      if (v > 0) b.insertAdjacentHTML("beforeend", '<b class="nb">' + (v > 99 ? "99+" : v) + "</b>");
    });
    T(function () {
      if (navigator.setAppBadge) { if (n.chat > 0) navigator.setAppBadge(n.chat); else navigator.clearAppBadge(); }
    });
    T(function () {
      var j = document.title.replace(/^\(\d+\)\s*/, "");
      document.title = n.chat > 0 ? "(" + n.chat + ") " + j : j;
    });
  }

  window.render = function () {
    var r = prev.apply(this, arguments);
    T(pasang);
    return r;
  };
  T(function () { window.render(); });
})();
