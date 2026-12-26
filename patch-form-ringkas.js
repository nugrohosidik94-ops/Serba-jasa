/* SERBA JASA - form "Pesan jasa" ringkas. Muat PALING AKHIR.
   Hanya mengubah tampilan: id isian (oa, otj, ot, oj, oc, obr, opn) dan data pesanan tetap sama. */
(function () {
  "use strict";
  if (window.__formRingkas || typeof formView !== "function" || typeof kirimPesanan !== "function") return;
  window.__formRingkas = true;

  var draf = {}, untuk = null, jadwalkan = false;
  var ID = ["oa", "otj", "ot", "oj", "oc", "obr", "opn", "oh"];
  var dua = function (n) { return (n < 10 ? "0" : "") + n; };

  var st = document.createElement("style");
  st.textContent =
    ".sjf input{margin:0 0 8px!important}.sjf .card{margin-bottom:10px}" +
    ".sjf #mp{height:180px!important}.sjf .dua{display:flex;gap:8px}.sjf .dua input{flex:1;min-width:0}" +
    ".sjf .pil{display:flex;gap:8px;margin:0 0 8px}.sjf .pil .chip{flex:1}" +
    ".sjf details{margin:0 0 8px}.sjf summary{cursor:pointer;font-weight:600;padding:6px 0;color:#1d4ed8}";
  document.head.appendChild(st);

  var _fv = formView;
  formView = function (j) {
    var h = _fv.apply(this, arguments);
    if (!j) return h;
    if (untuk !== j.id) { untuk = j.id; draf = {}; jadwalkan = false; }
    var w = document.createElement("div");
    w.className = "sjf";
    w.innerHTML = h;
    var $w = function (s) { return w.querySelector(s); };
    var ojek = j.k === "Ojek";

    /* label di atas kolom alamat dijadikan teks di dalam kolom */
    var isi = { oa: ojek ? "📍 Jemput di mana?" : j.k === "Delivery" ? "📍 Ambil di mana?" : "📍 Alamat lengkap",
      otj: ojek ? "🏁 Mau ke mana?" : "🏁 Antar ke mana?", obr: "📦 Barang yang diantar",
      opn: "👤 Nama dan HP penerima", oc: ojek ? "Patokan, mis. pagar biru" : "Catatan untuk penyedia" };
    Object.keys(isi).forEach(function (id) {
      var e = $w("#" + id);
      if (!e) return;
      var l = e.previousElementSibling;
      if (l && l.tagName === "LABEL") l.remove();
      e.setAttribute("placeholder", isi[id]);
      e.setAttribute("aria-label", isi[id].replace(/^\S+ /, ""));
    });

    /* jadwal: "Sekarang" atau pilih waktu. Ojek selalu sekarang. */
    var t = $w("#ot"), jm = $w("#oj");
    if (t && jm) {
      [t, jm].forEach(function (e) {
        var l = e.previousElementSibling;
        if (l && l.tagName === "LABEL") l.remove();
      });
      var blok = document.createElement("div");
      t.parentNode.insertBefore(blok, t);
      t.setAttribute("aria-label", "Tanggal");
      jm.setAttribute("aria-label", "Jam");
      blok.innerHTML = ojek ? "" :
        '<div class="pil"><button type="button" class="chip' + (jadwalkan ? "" : " on") + '" data-w="0">⚡ Secepatnya</button>' +
        '<button type="button" class="chip' + (jadwalkan ? " on" : "") + '" data-w="1">📅 Jadwalkan</button></div>';
      var baris = document.createElement("div");
      baris.className = "dua";
      if (ojek || !jadwalkan) baris.style.display = "none";
      baris.appendChild(t);
      baris.appendChild(jm);
      blok.appendChild(baris);
    }

    /* catatan disembunyikan sampai dibutuhkan */
    var c = $w("#oc");
    if (c) {
      var d = document.createElement("details");
      if (draf.oc) d.setAttribute("open", "");
      d.innerHTML = "<summary>+ Catatan (opsional)</summary>";
      c.parentNode.insertBefore(d, c);
      d.appendChild(c);
    }

    var mp = $w("#mp");
    if (mp && mp.previousElementSibling && mp.previousElementSibling.tagName === "LABEL")
      mp.previousElementSibling.textContent = ojek ? "Tandai titik jemput di peta" : "Tandai lokasi di peta";

    var kirim = $w('button[onclick="kirimPesanan()"]');
    if (kirim) {
      kirim.textContent = "Pesan sekarang";
      kirim.style.width = "100%";
      var ket = kirim.nextElementSibling;
      if (ket && ket.tagName === "P") ket.textContent = "Bayar lewat aplikasi setelah penyedia menerima.";
    }

    /* kartu harga: judul dan penjelasan panjang dibuang, tinggal isian tawaran */
    var oh = $w("#oh");
    if (oh) {
      var isiKartu = oh.parentNode;
      [isiKartu.querySelector(":scope > b"), isiKartu.querySelector(":scope > .mute:not(#jk):not(label)")].forEach(function (x) { if (x) x.remove(); });
    }

    /* isian tidak hilang saat layar digambar ulang */
    ID.forEach(function (id) {
      var e = $w("#" + id);
      if (e && draf[id]) e.setAttribute("value", draf[id]);
    });
    return w.outerHTML;
  };

  function simpanDraf(e) {
    var x = e.target;
    if (S.form && x && ID.indexOf(x.id) >= 0) draf[x.id] = x.value;
  }
  document.addEventListener("input", simpanDraf, true);
  document.addEventListener("change", simpanDraf, true);

  document.addEventListener("click", function (e) {
    if (e.target.closest && e.target.closest(".sjf #jk a")) setTimeout(function () { var x = document.querySelector("#oh"); if (x) draf.oh = x.value; }, 0);
  });

  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest(".sjf .pil button");
    if (!b) return;
    jadwalkan = b.getAttribute("data-w") === "1";
    b.parentNode.querySelectorAll("button").forEach(function (x) { x.classList.toggle("on", x === b); });
    b.parentNode.nextElementSibling.style.display = jadwalkan ? "" : "none";
  });

  var _kp = kirimPesanan;
  kirimPesanan = async function () {
    var j = jb(S.form);
    if (j && j.k !== "Ojek" && !jadwalkan) {
      var t = document.querySelector("#ot"), w = document.querySelector("#oj"), n = new Date();
      if (t && w) { t.value = hariIni(); w.value = dua(n.getHours()) + ":" + dua(n.getMinutes()); }
    }
    var h = await _kp.apply(this, arguments);
    if (!S.form) { draf = {}; untuk = null; jadwalkan = false; }
    return h;
  };
})();
