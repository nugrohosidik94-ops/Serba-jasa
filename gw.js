// Alamat Worker pembayaran (Cloudflare). Isi setelah Worker aktif, contoh:
// window.GW_URL = "https://serba-jasa-pay.NAMAAKUN.workers.dev";
window.GW_URL = "https://serba-jasa-pay.nugrohosidik94.workers.dev";

// Muat patch-akun.js setelah seluruh halaman siap (fungsi aplikasi sudah terdefinisi)
window.addEventListener("load", function () {
  var s = document.createElement("script");
  s.src = "patch-akun.js";
  s.onerror = function () { console.warn("patch-akun.js tidak termuat"); };
  document.body.appendChild(s);
});
