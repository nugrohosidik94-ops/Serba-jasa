/* SERBA JASA - Pemberitahuan hasil aksi admin.
   Setiap kali admin menekan OK pada aksi penting (reset PIN, blokir, setujui, dst), muncul kotak hasil
   yang tampil DI ATAS semua panel dan bertahan sampai ditutup, supaya admin bisa memberi tahu pengguna.
   Tidak mengubah logika aksi: hanya menangkap pesan toast yang keluar selama aksi berjalan. */
(function () {
  "use strict";
  if (!window.SJ_ADMIN && !document.getElementById("app")) { /* tetap lanjut: aman di halaman lain */ }
  var LABEL = {
    resetPin: "Reset PIN penarikan", blokir: "Blokir / buka blokir akun", cabut: "Cabut", setuju: "Persetujuan",
    tolakKtp: "Tolak KTP", koreksiNama: "Koreksi nama KTP", izinRek: "Izin nama rekening", hapusUlasan: "Hapus ulasan",
    hapus: "Hapus", bayarOk: "Konfirmasi pembayaran", isiOk: "Konfirmasi isi saldo", teruskan: "Teruskan dana",
    teruskanSemua: "Teruskan semua dana", cairOk: "Pencairan", tarikKirim: "Kirim penarikan", simpanCfg: "Simpan pengaturan",
    tarikKomisi: "Tarik komisi", toggleDw: "Ubah pengaturan", rfSetuju: "Setujui refund", fixSimpan: "Simpan perbaikan akun",
    fixReset: "Kirim reset sandi", fixSaldo: "Koreksi saldo", "SJR.dompet": "Refund ke dompet", "SJR.manual": "Refund manual", "SJR.gateway": "Refund lewat gateway"
  };
  var KRITIS = ["blokir", "cabut", "setuju", "tolakKtp", "koreksiNama", "izinRek", "hapusUlasan", "hapus", "bayarOk", "isiOk",
    "teruskan", "teruskanSemua", "cairOk", "tarikKirim", "simpanCfg", "tarikKomisi", "toggleDw", "rfSetuju", "fixSimpan", "fixReset", "fixSaldo", "resetPin"];
  var KRITIS_SJR = ["dompet", "manual", "gateway"];
  var aktif = 0, buf = [];
  var NEG = /gagal|salah|tidak (bisa|dapat|valid|ada)|ditolak oleh|error|galat|belum bisa|periksa|diperlukan|terlalu banyak|wajib|dinonaktifkan/i;

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  function tampil(nama, arg, pesan) {
    var neg = pesan.some(function (m) { return NEG.test(m); });
    var pengguna = "";
    try {
      if (typeof arg === "string" && typeof UAL !== "undefined") {
        var u = UAL.find(function (x) { return x.id === arg; });
        if (u && u.nama) pengguna = u.nama;
      }
    } catch (e) { /* abaikan */ }
    var old = document.getElementById("sjnotif"); if (old) old.remove();
    var d = document.createElement("div"); d.id = "sjnotif"; d.setAttribute("role", "alert");
    d.style.cssText = "position:fixed;left:12px;right:12px;top:78px;z-index:99999;border-radius:16px;padding:14px 16px;box-shadow:0 10px 30px rgba(0,0,0,.35);"
      + "font:14px/1.4 system-ui,sans-serif;color:#fff;background:" + (neg ? "#b45309" : "#166534");
    var jam = new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
    d.innerHTML = '<div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start">'
      + '<div style="min-width:0"><b style="font-size:15px">' + (neg ? "⚠️ Perhatikan hasil aksi" : "✅ Aksi dijalankan") + '</b>'
      + '<div style="margin-top:4px"><b>' + esc(LABEL[nama] || nama) + '</b>' + (pengguna ? " · " + esc(pengguna) : "") + ' · ' + jam + '</div>'
      + '<div style="margin-top:4px;opacity:.95">' + esc(pesan.join(" · ")) + '</div>'
      + (neg ? "" : '<div style="margin-top:6px;font-size:13px;opacity:.9">Beri tahu pengguna bahwa penanganannya sudah dijalankan.</div>')
      + '</div><button id="sjnotifx" style="flex:none;border:0;border-radius:10px;padding:8px 12px;background:rgba(255,255,255,.22);color:#fff;font-weight:700">Tutup</button></div>';
    document.body.appendChild(d);
    document.getElementById("sjnotifx").onclick = function () { d.remove(); };
    setTimeout(function () { if (d.parentNode) d.remove(); }, 30000);
  }

  function tangkap(nama) {
    var f = window[nama];
    if (typeof f !== "function") return;
    window[nama] = function () {
      var a = arguments, self = this;
      return runWrap(nama, a[0], function () { return f.apply(self, a); });
    };
    window[nama].__nt = 1; if (f.__sj) window[nama].__sj = 1; /* jangan dibungkus ganda oleh patch keamanan */
  }
  function runWrap(nama, arg, jalan) {
    aktif++; var mulai = buf.length;
    return Promise.resolve().then(jalan).then(function (r) { selesai(nama, arg, mulai); return r; },
      function (e) { selesai(nama, arg, mulai); throw e; });
  }
  function selesai(nama, arg, mulai) {
    aktif--; var p = buf.splice(mulai); if (aktif === 0) buf = [];
    if (p.length) tampil(nama, arg, p);
  }

  function bungkusToast(n) {
    var t = window[n]; if (typeof t !== "function" || t.__nt) return;
    window[n] = function (m) { if (aktif > 0 && m != null) buf.push(String(m)); return t.apply(this, arguments); };
    window[n].__nt = 1;
  }

  var coba = 0;
  var iv = setInterval(function () {
    coba++;
    bungkusToast("toast"); bungkusToast("toastL");
    var paksa = coba > 12; /* setelah ~12 detik bungkus tetap meski patch keamanan belum memasang bungkusnya */
    KRITIS.forEach(function (n) {
      var f = window[n];
      if (typeof f !== "function" || f.__nt) return;
      if (f.__sj || paksa) tangkap(n);
    });
    if (window.SJR) KRITIS_SJR.forEach(function (k) {
      var f = window.SJR[k]; if (typeof f !== "function" || f.__nt) return;
      if (f.__sj || paksa) {
        window.SJR[k] = function () { var a = arguments, s = this; return runWrap("SJR." + k, a[0], function () { return f.apply(s, a); }); };
        window.SJR[k].__nt = 1; if (f.__sj) window.SJR[k].__sj = 1;
      }
    });
    if (coba > 40) clearInterval(iv);
  }, 1000);
})();
