/* SERBA JASA - pendaftaran: tandai kotak yang salah dan beri tahu cara memperbaikinya.
   Tidak mengubah syarat atau penyimpanan data; hanya menunjukkan letak kesalahan. */
(function () {
  "use strict";
  if (window.SJ_ADMIN) return;
  var el = function (s) { return document.querySelector(s); };
  var KOLOM = {
    nama: ["#an,#gn", "Nama"], hp: ["#ah,#gh", "Nomor HP"], email: ["#ae", "Email"], sandi: ["#ap", "Kata sandi"],
    ktp: ["input[onchange=\"foto('ktp',this)\"]", "Foto KTP"], selfie: ["input[onchange=\"foto('selfie',this)\"]", "Foto selfie"],
    setuju: ["#ag,#gag", "Centang persetujuan"]
  };

  function bersih(input) {
    var id = input.getAttribute("data-sj-salah");
    if (!id) return;
    input.removeAttribute("data-sj-salah");
    input.removeAttribute("aria-invalid");
    input.style.outline = "";
    var p = document.getElementById(id);
    if (p) p.remove();
  }
  function tandai(k, pesan) {
    var input = el(KOLOM[k][0]);
    if (!input) return null;
    bersih(input);
    var blok = input.closest(".sj-sheet > *, #m > *") || input, p = document.createElement("div");
    p.id = "sjerr_" + k;
    p.textContent = "⚠️ " + pesan;
    p.style.cssText = "color:#ef4444;font-size:13px;font-weight:700;margin:-2px 0 10px;text-align:left";
    blok.parentNode.insertBefore(p, blok.nextSibling);
    input.style.outline = "2px solid #ef4444";
    input.setAttribute("aria-invalid", "true");
    input.setAttribute("data-sj-salah", p.id);
    return input;
  }
  function tunjukkan(daftarSalah) {
    var pertama = null, nama = [];
    daftarSalah.forEach(function (x) {
      var i = tandai(x[0], x[1]);
      if (i) { pertama = pertama || i; nama.push(KOLOM[x[0]][1]); }
    });
    if (!pertama) return;
    pertama.scrollIntoView({ block: "center", behavior: "smooth" });
    toast("Gagal, perbaiki: " + nama.join(", "));
  }
  ["input", "change"].forEach(function (ev) {
    document.addEventListener(ev, function (e) { if (e.target && e.target.getAttribute) bersih(e.target); }, true);
  });

  function periksa(google) {
    var s = [], v = function (q) { var i = el(q); return i ? i.value.trim() : ""; };
    if (!v("#an,#gn")) s.push(["nama", "Isi nama lengkap sesuai KTP."]);
    var hp = v("#ah,#gh").replace(/[\s.()-]/g, "");
    if (!/^\+?\d{9,15}$/.test(hp)) s.push(["hp", hp ? "Nomor HP hanya angka, 9 sampai 15 digit." : "Isi nomor HP."]);
    if (!google) {
      if (!/^\S+@\S+\.\S+$/.test(v("#ae"))) s.push(["email", v("#ae") ? "Format email salah. Contoh: nama@gmail.com" : "Isi email."]);
      var p = el("#ap") ? el("#ap").value : "";
      if (!sandiOk(p)) s.push(["sandi", "Minimal 8 karakter, berisi huruf dan angka."]);
    }
    if (!FOT.ktp) s.push(["ktp", "Pilih foto KTP, tunggu sampai muncul tulisan siap."]);
    if (!FOT.selfie) s.push(["selfie", "Ambil foto selfie, tunggu sampai muncul tulisan siap."]);
    var c = el("#ag,#gag");
    if (c && !c.checked) s.push(["setuju", "Centang kotak persetujuan."]);
    return s;
  }

  /* kegagalan dari server atau pemeriksaan KTP: petakan pesannya ke kotak terkait */
  function dariPesan(m) {
    if (/sesuai dengan KTP/i.test(m)) return [["nama", "Nama harus sama persis dengan di KTP."], ["ktp", "Atau foto ulang KTP asli: terang, jelas, bukan screenshot."]];
    if (/Email sudah terdaftar|email ini sudah/i.test(m)) return [["email", "Email sudah terdaftar. Pakai email lain atau pilih Masuk."]];
    if (/Format email/i.test(m)) return [["email", "Format email salah."]];
    if (/Sandi (minimal|terlalu)|huruf kecil serta angka/i.test(m)) return [["sandi", m]];
    return null;
  }
  function bungkus(nama, google) {
    var asal = window[nama];
    if (typeof asal !== "function") return;
    var baru = async function () {
      if (!el(google ? "#gn" : "#an")) return asal.apply(this, arguments);
      Object.keys(KOLOM).forEach(function (k) { var i = el(KOLOM[k][0]); if (i) bersih(i); });
      var salah = periksa(google);
      if (salah.length) { tunjukkan(salah); return; }
      var toastAsli = window.toast, temuan = null;
      window.toast = function (m) { temuan = dariPesan(String(m)) || temuan; return toastAsli.apply(this, arguments); };
      try { return await asal.apply(this, arguments); }
      finally {
        window.toast = toastAsli;
        if (temuan) {
          var i = temuan.map(function (x) { return tandai(x[0], x[1]); })[0];
          if (i) i.scrollIntoView({ block: "center" });
        }
      }
    };
    /* sudah punya animasi tombol: jangan dianimasikan dua kali (tombol bisa macet berputar) */
    baru.__mph = asal.__mph;
    window[nama] = baru;
  }
  bungkus("daftar", false);
  bungkus("lengkapiAkun", true);
})();
