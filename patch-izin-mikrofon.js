/* Saat izin mikrofon ditolak, tampilkan layar dengan tombol menuju Izin Aplikasi */
(function () {
  var asli = window.toast;
  window.toast = function (t) {
    if (String(t).indexOf("Izin mikrofon ditolak") !== 0) return asli.apply(this, arguments);
    var e = document.createElement("div");
    e.style.cssText = "position:fixed;inset:0;z-index:10060;background:#0b1b45;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px;text-align:center";
    e.innerHTML = '<b style="font-size:22px">Mikrofon belum aktif</b><span>Aktifkan izin mikrofon, lalu coba telepon lagi.</span>';
    [["Aktifkan", function () { e.remove(); window.sjIzin(); }], ["Tutup", function () { e.remove(); }]].forEach(function (b) {
      var x = document.createElement("button");
      x.textContent = b[0];
      x.style.cssText = "border:0;border-radius:999px;padding:14px 32px;font-weight:700";
      x.onclick = b[1];
      e.appendChild(x);
    });
    document.body.appendChild(e);
  };
})();

/* Halaman izin dibuka di atas aplikasi, sehingga tombol kembali hanya menutup halaman ini */
(function () {
  window.sjIzin = function () {
    if (document.getElementById("sjizin")) return;
    var f = document.createElement("iframe");
    f.id = "sjizin";
    f.allow = "microphone; camera; geolocation";
    f.src = "izin-aplikasi.html";
    f.style.cssText = "position:fixed;inset:0;width:100%;height:100%;border:0;z-index:10070;background:#f4f8ff";
    history.pushState({ sjizin: 1 }, "");
    document.body.appendChild(f);
  };
  window.addEventListener("popstate", function (ev) {
    var f = document.getElementById("sjizin");
    if (f) { ev.stopImmediatePropagation(); f.remove(); }
  }, true);
})();
