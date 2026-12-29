/* SERBA JASA - pendaftaran: tandai kotak yang salah dan beri tahu cara memperbaikinya.
   Tidak mengubah syarat atau penyimpanan data; hanya menunjukkan letak kesalahan. */
(function () {
  "use strict";
  if (window.SJ_ADMIN) return;
  var el = function (s) { return document.querySelector(s); };
  var aktifTanda = {}, cadanganKtp = "", tolakKtp = 0;
  var PESAN_SANDI = "Buat sandi dengan HURUF dan ANGKA, minimal 8 karakter.";
  function pesanSandi(p) {
    var kurang = [];
    if (!/[a-z]/i.test(p)) kurang.push("huruf");
    if (!/\d/.test(p)) kurang.push("angka");
    if (p.length < 8) kurang.push((8 - p.length) + " karakter lagi");
    return PESAN_SANDI + (kurang.length ? " Yang kurang: " + kurang.join(", ") + "." : "");
  }
  var KOLOM = {
    nama: ["#an,#gn", "Nama"], hp: ["#ah,#gh", "Nomor HP"], email: ["#ae", "Email"], sandi: ["#ap", "Kata sandi"],
    ktp: ["input[onchange=\"foto('ktp',this)\"]", "Foto KTP"], selfie: ["input[onchange=\"foto('selfie',this)\"]", "Foto selfie"],
    setuju: ["#ag,#gag", "Centang persetujuan"]
  };

  function bersih(input) {
    var id = input.getAttribute("data-sj-salah");
    if (!id) return;
    delete aktifTanda[id.slice(6)];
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
    /* KTP asli yang buram/silau jangan sampai membuat orang tidak bisa mendaftar */
    if (k === "ktp" && cadanganKtp && tolakKtp >= 2) {
      var b = document.createElement("button");
      b.type = "button";
      b.id = "sj_tetap";
      b.textContent = "Ini KTP asli saya, kirim untuk diperiksa admin";
      b.style.cssText = "display:block;width:100%;margin-top:8px;padding:12px;border:1px solid #1d4ed8;border-radius:12px;background:#fff;color:#1d4ed8;font-weight:700;font-size:14px";
      b.onclick = function () {
        FOT.ktp = cadanganKtp;
        alasan.ktp = "";
        var i = el(KOLOM.ktp[0]);
        if (i) bersih(i);
        toast("Foto KTP diterima, admin akan memeriksa");
      };
      p.appendChild(b);
    }
    blok.parentNode.insertBefore(p, blok.nextSibling);
    input.style.outline = "2px solid #ef4444";
    input.setAttribute("aria-invalid", "true");
    input.setAttribute("data-sj-salah", p.id);
    aktifTanda[k] = pesan;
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
    toast(nama.length === 1 && nama[0] === KOLOM.sandi[1] ? "Gagal: " + PESAN_SANDI : "Gagal, perbaiki: " + nama.join(", "));
  }
  /* kegagalan yang tidak bisa dipastikan kotaknya: tampilkan tetap di atas tombol Daftar */
  function umum(pesan) {
    var t = el("button[onclick='daftar()'],button[onclick='lengkapiAkun()']");
    var lama = document.getElementById("sjerr_umum");
    if (lama) lama.remove();
    if (!t) return;
    var p = document.createElement("div");
    p.id = "sjerr_umum";
    p.setAttribute("role", "alert");
    p.textContent = "⚠️ Pendaftaran gagal: " + pesan.replace(/^Gagal:?\s*/i, "") + ". Periksa koneksi dan isian, lalu tekan tombol di bawah lagi.";
    p.style.cssText = "border:2px solid #ef4444;border-radius:12px;padding:10px;margin:8px 0;color:#ef4444;font-size:13px;font-weight:700";
    t.parentNode.insertBefore(p, t);
    p.scrollIntoView({ block: "center" });
  }
  var jadwal = 0;
  new MutationObserver(function () {
    if (jadwal) return;
    jadwal = setTimeout(function () {
      jadwal = 0;
      var sp = el("#an") && el("#ap");
      if (sp && sp.placeholder.indexOf("huruf") < 0) sp.placeholder = "Sandi: huruf + angka, min. 8";
      Object.keys(aktifTanda).forEach(function (k) {
        if (!document.getElementById("sjerr_" + k)) tandai(k, aktifTanda[k]);
      });
    }, 50);
  }).observe(document.body, { childList: true, subtree: true });

  ["input", "change"].forEach(function (ev) {
    document.addEventListener(ev, function (e) { if (e.target && e.target.getAttribute) bersih(e.target); }, true);
  });

  /* ===== tolak unggahan yang bukan KTP / bukan foto wajah ===== */
  var urut = { ktp: 0, selfie: 0 }, tunggu = {}, alasan = {}, tanda = {};
  var KATA_KTP = ["PROVINSI", "KABUPATEN", "KOTA", "NIK", "NAMA", "TEMPAT", "LAHIR", "KELAMIN", "ALAMAT", "AGAMA",
    "PERKAWINAN", "PEKERJAAN", "KEWARGANEGARAAN", "BERLAKU", "HINGGA", "KECAMATAN", "DARAH"];

  function jarak(a, b) {
    var m = [], i, j;
    for (i = 0; i <= a.length; i++) m[i] = [i];
    for (j = 1; j <= b.length; j++) m[0][j] = j;
    for (i = 1; i <= a.length; i++) for (j = 1; j <= b.length; j++)
      m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return m[a.length][b.length];
  }
  /* jumlah ciri KTP yang terbaca pada foto; KTP asli yang jelas biasanya lebih dari 8 */
  function skorKtp(t) {
    var w = String(t || "").toUpperCase().split(/[^A-Z0-9]+/);
    var n = KATA_KTP.filter(function (k) {
      return w.some(function (x) { return x === k || (k.length >= 6 && jarak(x, k) <= (k.length >= 9 ? 2 : 1)); });
    }).length;
    if (/\d{15,16}/.test(String(t || "").replace(/[ .]/g, ""))) n += 2;
    return n;
  }
  function batasWaktu(p, ms) {
    return Promise.race([p, new Promise(function (ok, no) { setTimeout(function () { no(new Error("waktu habis")); }, ms); })]);
  }
  /* hasil "" = diterima, "kurang" = diterima tetapi kurang jelas, selain itu = alasan ditolak.
     Hanya foto yang sama sekali tidak mirip KTP yang ditolak. */
  async function cekKtp() {
    try { if (OCRP) await batasWaktu(OCRP, 45000); } catch (e) { return ""; }
    if (typeof OCRS === "undefined" || OCRS.st !== "selesai") return "";
    var skor = skorKtp(OCRS.txt);
    if (skor >= 3) return "";
    if (skor >= 1) return "kurang";
    /* tulisan tidak terbaca sama sekali: kartu KTP masih punya pas foto kecil */
    try {
      var w = await cariWajah(FOT.ktp);
      if (w.daftar.length && !w.daftar.some(function (q) { return q[2] >= .22 * w.lebar; })) return "kurang";
    } catch (e) { return ""; }
    return "Ditolak: foto ini tidak terbaca sebagai KTP. Foto ulang KTP asli: letakkan datar, tanpa lampu kilat, hindari pantulan cahaya, seluruh kartu terlihat.";
  }
  async function cariWajah(data) {
    if (!window.SJWajah) throw new Error("tanpa pendeteksi");
    var img = new Image();
    await new Promise(function (ok, no) { img.onload = ok; img.onerror = no; img.src = data; });
    var r = Math.min(1, 320 / Math.max(img.width, img.height)), W = Math.round(img.width * r), H = Math.round(img.height * r);
    var c = document.createElement("canvas"); c.width = W; c.height = H;
    var x = c.getContext("2d"); x.drawImage(img, 0, 0, W, H);
    var d = x.getImageData(0, 0, W, H).data, g = new Uint8Array(W * H);
    for (var i = 0; i < W * H; i++) g[i] = (d[i * 4] * 299 + d[i * 4 + 1] * 587 + d[i * 4 + 2] * 114) / 1000;
    await new Promise(function (ok) { setTimeout(ok, 30); }); /* beri kesempatan layar menampilkan pesan */
    /* wajah asli terbaca berulang kali (>=5); deteksi palsu hanya sekali-dua */
    return { lebar: W, daftar: SJWajah.cari(g, W, H, Math.max(1, .1 * W / 24)).filter(function (q) { return q[3] >= 5; }) };
  }
  async function cekWajah() {
    if (!window.SJWajah) return "";
    try {
      var hasil = await cariWajah(FOT.selfie), W = hasil.lebar, wajah = hasil.daftar;
      if (wajah.some(function (q) { return q[2] >= .22 * W; })) return "";
      return wajah.length ? "Ditolak: wajah terlalu kecil. Ambil selfie dari dekat (bukan foto KTP)."
        : "Ditolak: ini bukan foto wajah. Ambil selfie: wajah menghadap depan, dekat, terang, tanpa masker.";
    } catch (e) { return ""; }
  }
  var fotoAsal = window.foto;
  if (typeof fotoAsal === "function") window.foto = function (k, input) {
    var self = this, args = arguments;
    if (k !== "ktp" && k !== "selfie") return fotoAsal.apply(self, args);
    var f = input.files && input.files[0], n = ++urut[k], lain = k === "ktp" ? "selfie" : "ktp";
    alasan[k] = "";
    if (k === "ktp") cadanganKtp = "";
    tanda[k] = f ? [f.name, f.size, f.lastModified].join("|") : "";
    tunggu[k] = (async function () {
      await fotoAsal.apply(self, args);
      if (!f || n !== urut[k] || !FOT[k]) return;
      var tolak = "";
      if (tanda[k] === tanda[lain] && FOT[lain]) tolak = "Ditolak: fotonya sama dengan " + KOLOM[lain][1] + ". Unggah dua foto yang berbeda.";
      else {
        if (k === "selfie") toast("Memeriksa foto wajah...");
        tolak = k === "ktp" ? await cekKtp() : await cekWajah();
      }
      if (n !== urut[k]) return;
      if (tolak === "kurang") { toast("Foto KTP diterima, kurang jelas. Admin akan memeriksa"); return; }
      if (!tolak) { if (k === "selfie") toast("Foto selfie siap"); return; }
      if (k === "ktp" && /^Ditolak: foto ini/.test(tolak)) { cadanganKtp = FOT.ktp; tolakKtp++; }
      FOT[k] = "";
      alasan[k] = tolak;
      if (k === "ktp" && typeof OCRS !== "undefined") { OCRS = { st: "", txt: "" }; OCRP = null; }
      var i = el(KOLOM[k][0]);
      if (i) { i.value = ""; tandai(k, tolak); }
      toast("Gagal: " + KOLOM[k][1] + " ditolak");
    })().catch(function () {});
    return tunggu[k];
  };
  async function tungguFoto() {
    if (tunggu.ktp || tunggu.selfie) await Promise.all([tunggu.ktp, tunggu.selfie]);
  }
  var ulang = window.kirimUlang, sibukUlang = false;
  if (typeof ulang === "function") window.kirimUlang = async function () {
    if (sibukUlang) return;
    sibukUlang = true;
    try { await tungguFoto(); return await ulang.apply(this, arguments); }
    finally { sibukUlang = false; }
  };

  function periksa(google) {
    var s = [], v = function (q) { var i = el(q); return i ? i.value.trim() : ""; };
    if (!v("#an,#gn")) s.push(["nama", "Isi nama lengkap sesuai KTP."]);
    var hp = v("#ah,#gh").replace(/[\s.()-]/g, "");
    if (!/^\+?\d{9,15}$/.test(hp)) s.push(["hp", hp ? "Nomor HP hanya angka, 9 sampai 15 digit." : "Isi nomor HP."]);
    if (!google) {
      if (!/^\S+@\S+\.\S+$/.test(v("#ae"))) s.push(["email", v("#ae") ? "Format email salah. Contoh: nama@gmail.com" : "Isi email."]);
      var p = el("#ap") ? el("#ap").value : "";
      if (!sandiOk(p)) s.push(["sandi", pesanSandi(p)]);
    }
    if (!FOT.ktp) s.push(["ktp", alasan.ktp || "Pilih foto KTP, tunggu sampai muncul tulisan siap."]);
    if (!FOT.selfie) s.push(["selfie", alasan.selfie || "Ambil foto selfie, tunggu sampai muncul tulisan siap."]);
    var c = el("#ag,#gag");
    if (c && !c.checked) s.push(["setuju", "Centang kotak persetujuan."]);
    return s;
  }

  /* kegagalan dari server atau pemeriksaan KTP: petakan pesannya ke kotak terkait */
  function dariPesan(m) {
    if (/sesuai dengan KTP/i.test(m)) return [["nama", "Nama harus sama persis dengan di KTP."], ["ktp", "Atau foto ulang KTP asli: terang, jelas, bukan screenshot."]];
    if (/Email sudah terdaftar|email ini sudah/i.test(m)) return [["email", "Email sudah terdaftar. Pakai email lain atau pilih Masuk."]];
    if (/Format email/i.test(m)) return [["email", "Format email salah."]];
    if (/Sandi (minimal|terlalu)|huruf kecil serta angka/i.test(m)) return [["sandi", PESAN_SANDI]];
    if (/KTP|selfie|foto/i.test(m)) {
      var k = /selfie/i.test(m) ? "selfie" : "ktp";
      return [[k, m + " Pilih ulang fotonya."]];
    }
    return null;
  }
  var BUKAN_GAGAL = /\.\.\.$|…$|siap$|berhasil|terkirim|dikirim|selamat/i;
  function bungkus(nama, google) {
    var asal = window[nama];
    if (typeof asal !== "function") return;
    var sibuk = false;
    var jalan = async function () {
      if (!el(google ? "#gn" : "#an")) return asal.apply(this, arguments);
      Object.keys(KOLOM).forEach(function (k) { var i = el(KOLOM[k][0]); if (i) bersih(i); });
      aktifTanda = {};
      var lamaUmum = document.getElementById("sjerr_umum");
      if (lamaUmum) lamaUmum.remove();
      var salah = periksa(google);
      if (salah.length) { tunjukkan(salah); return; }
      var toastAsli = window.toast, temuan = null, lain = null;
      window.toast = function (m) {
        var t = String(m), x = dariPesan(t);
        if (x) temuan = x; else if (!BUKAN_GAGAL.test(t)) lain = t;
        return toastAsli.apply(this, arguments);
      };
      try { return await asal.apply(this, arguments); }
      finally {
        window.toast = toastAsli;
        if (temuan) {
          var i = temuan.map(function (x) { return tandai(x[0], x[1]); })[0];
          if (i) i.scrollIntoView({ block: "center" });
        } else if (lain) umum(lain);
      }
    };
    var baru = async function () {
      if (sibuk) return;
      sibuk = true;
      try { await tungguFoto(); return await jalan.apply(this, arguments); }
      finally { sibuk = false; }
    };
    /* sudah punya animasi tombol: jangan dianimasikan dua kali (tombol bisa macet berputar) */
    baru.__mph = asal.__mph;
    window[nama] = baru;
  }
  bungkus("daftar", false);
  bungkus("lengkapiAkun", true);
})();
