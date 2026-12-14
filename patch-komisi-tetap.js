/* patch-komisi-tetap.js - Komisi dipatok TETAP sesuai pengaturan dasar (10%), tanpa komisi turun.
   Menghapus efek: level Perak/Emas (potongan komisi), komisi langganan lebih rendah, dan potongan pesan ulang.
   Pasang di index.html DAN admin.html, di bagian paling akhir:  <script src="patch-komisi-tetap.js"></script>
   Sisi server (worker.js dan functions/index.js) juga sudah diubah dengan aturan yang sama. */
(function () {
  "use strict";
  var T = function (f) { try { return f(); } catch (e) { console.error(e); } };

  T(function () { levelOf = function () { return { n: "Tetap", ic: "", cut: 0, next: null }; }; });
  T(function () { levelUI = function () { return ""; }; });
  T(function () { hematUI = function () { return ""; }; });
  /* PU() dan PD() membaca CFG.pu dan CFG.pd: samakan dengan komisi dasar dan tanpa potongan */
  T(function () {
    var _r = render;
    render = function () {
      T(function () { if (typeof CFG !== "undefined") { CFG.pu = CFG.persen || 10; CFG.pd = 0; } });
      return _r.apply(this, arguments);
    };
  });
  T(function () { if (typeof CFG !== "undefined") { CFG.pu = CFG.persen || 10; CFG.pd = 0; } });
})();
