/* patch-morph.js — tombol "morphing loading" (tambahan, tidak mengubah fungsi lama).
   Saat tombol penting ditekan: tombol mengecil jadi lingkaran + spinner, lalu jadi centang (berhasil)
   atau silang (gagal), lalu kembali seperti semula. Selama proses, klik kedua pada tombol yang sama diabaikan
   (mencegah pesanan/pembayaran ganda). Fungsi aslinya tetap dipanggil apa adanya. */
(function () {
  "use strict";
  if (window.__morphBtn) return;
  window.__morphBtn = true;

  // Fungsi global yang dibungkus. Hanya dibungkus bila memang ada dan mengembalikan Promise.
  var NAMA = ["masuk", "daftar", "simpanJasa", "simpanRek", "simpanProfil", "simpanSandi",
    "kirimPesanan", "kirimUlasan", "kirimLaporan", "kirimLapAkun", "kirimBukti",
    "bayarOnline", "bayarSaldo", "tarikSemua", "tarikKomisi", "tarikDompet", "tarikKirim",
    "mintaCair", "isiOnline", "konfSelesai", "terimaO", "tolakO", "cairOk", "sjSerah", "sjKode"];

  var OK_RE = /✓|berhasil|tersimpan|dikirim|diperbarui|disetujui|dikonfirmasi|terima kasih|selesai|lunas|diterima|ditolak|dibatalkan|dibuka|dihapus/i;
  var css = ".mph{transition:width .28s ease,padding .28s ease,border-radius .28s ease,background-color .2s ease,color .2s ease;" +
    "overflow:hidden;white-space:nowrap}" +
    ".mph.mph-run,.mph.mph-ok,.mph.mph-no{padding:0!important;border-radius:999px!important;flex:none!important;min-width:0!important;" +
    "display:flex!important;align-items:center;justify-content:center;pointer-events:none}" +
    ".mph.mph-ok{background:#16a34a!important;color:#fff!important}" +
    ".mph.mph-no{background:#dc2626!important;color:#fff!important}" +
    ".mph svg{width:20px;height:20px;display:block;flex:none}" +
    ".mph-spin{animation:mphr .8s linear infinite}@keyframes mphr{to{transform:rotate(360deg)}}" +
    ".mph-d{stroke-dasharray:30;stroke-dashoffset:30;animation:mphd .35s .1s ease forwards}@keyframes mphd{to{stroke-dashoffset:0}}" +
    "@media (prefers-reduced-motion:reduce){.mph,.mph-spin,.mph-d{transition:none;animation-duration:.01s}}";
  var st = document.createElement("style");
  st.textContent = css;
  document.head.appendChild(st);

  var SVG = {
    run: '<svg class="mph-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M12 3a9 9 0 1 0 9 9" opacity=".95"/></svg>',
    ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path class="mph-d" d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    no: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path class="mph-d" d="M6 6l12 12M18 6L6 18"/></svg>'
  };

  var lastBtn = null, lastT = 0, aktif = null; // aktif = {gagal, ada}

  function cariTombol(e) {
    var t = e.target;
    return t && t.closest ? t.closest("button,.btn,.sb") : null;
  }

  function bungkusToast() {
    var t = window.toast;
    if (typeof t !== "function" || t.__mph) return;
    var w = function (m) {
      if (aktif && m != null) {
        var s = String(m);
        if (!/\.\.\.$|…$/.test(s)) { // "Membuka pembayaran..." bukan hasil akhir
          aktif.ada = true;
          if (!OK_RE.test(s)) aktif.gagal = true;
        }
      }
      return t.apply(this, arguments);
    };
    w.__mph = true;
    window.toast = w;
  }

  function morph(btn, p) {
    var asli = { html: btn.innerHTML, css: btn.getAttribute("style") || "", cls: btn.className };
    var w = btn.offsetWidth, h = btn.offsetHeight;
    var mulai = Date.now();
    btn.setAttribute("data-mph", "1");
    btn.setAttribute("aria-busy", "true");
    btn.style.width = w + "px";
    btn.style.height = h + "px";
    btn.classList.add("mph");
    void btn.offsetWidth; // paksa reflow supaya transisi jalan
    btn.style.width = h + "px";
    btn.style.marginLeft = "auto";
    btn.style.marginRight = "auto";
    btn.classList.add("mph-run");
    btn.innerHTML = SVG.run;

    var konteks = { gagal: false, ada: false };
    var sebelum = aktif;
    aktif = konteks;

    function selesai(hasil) {
      if (aktif === konteks) aktif = sebelum;
      var lama = Date.now() - mulai;
      var kembali = function () {
        btn.removeAttribute("data-mph");
        btn.removeAttribute("aria-busy");
        btn.className = asli.cls;
        if (asli.css) btn.setAttribute("style", asli.css); else btn.removeAttribute("style");
        btn.innerHTML = asli.html;
      };
      if (!document.body.contains(btn)) return; // layar sudah digambar ulang
      // Proses sangat singkat tanpa pesan (mis. dialog konfirmasi dibatalkan): kembali tanpa ikon.
      if (lama < 150 && !konteks.ada && hasil !== "gagal") { kembali(); return; }
      var tampil = function () {
        if (!document.body.contains(btn)) return;
        var gagal = hasil === "gagal" || konteks.gagal;
        btn.classList.remove("mph-run");
        btn.classList.add(gagal ? "mph-no" : "mph-ok");
        btn.innerHTML = gagal ? SVG.no : SVG.ok;
        setTimeout(function () {
          if (!document.body.contains(btn)) return;
          btn.classList.remove("mph-ok", "mph-no");
          btn.style.width = w + "px";
          setTimeout(kembali, 300);
        }, 900);
      };
      var sisa = 350 - lama; // spinner tampil minimal 0,35 dtk agar tidak berkedip
      if (sisa > 0) setTimeout(tampil, sisa); else tampil();
    }
    p.then(function () { selesai("ok"); }, function () { selesai("gagal"); });
  }

  function bungkus(nama) {
    var f = window[nama];
    if (typeof f !== "function" || f.__mph) return;
    var w = function () {
      var btn = lastBtn;
      var cocok = btn && document.body.contains(btn) && Date.now() - lastT < 1500 &&
        (btn.getAttribute("onclick") || "").indexOf(nama + "(") !== -1;
      if (cocok && btn.getAttribute("data-mph")) return Promise.resolve(); // sedang diproses: abaikan klik ganda
      var r = f.apply(this, arguments);
      if (cocok && r && typeof r.then === "function") { lastBtn = null; morph(btn, r); }
      return r;
    };
    w.__mph = true;
    window[nama] = w;
  }

  function pasang() {
    bungkusToast();
    NAMA.forEach(bungkus);
  }

  // Fase tangkap: jalan sebelum onclick bawaan, sekaligus memasang ulang bungkus bila ada skrip yang menimpa fungsi.
  document.addEventListener("click", function (e) {
    var b = cariTombol(e);
    if (b && b.getAttribute("data-mph")) { e.stopImmediatePropagation(); e.preventDefault(); return; }
    lastBtn = b; lastT = Date.now();
    pasang();
  }, true);

  pasang();
  setTimeout(pasang, 1500);
  window.__morphBtnApi = { pasang: pasang, NAMA: NAMA };
})();
