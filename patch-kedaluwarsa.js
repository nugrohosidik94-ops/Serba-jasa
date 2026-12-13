/* SERBA JASA - batas waktu respons pesanan (tahap 1: aplikasi).
   File ini tidak menulis data baru ke Firestore. Status "kedaluwarsa" nanti diisi oleh Worker (tahap 2). */
(function () {
  "use strict";
  var MENIT = 60000, JAM = 3600000, HABIS = "Ditolak otomatis (kedaluwarsa)";

  ST.kedaluwarsa = [HABIS, ""];
  if (typeof STC !== "undefined") STC.kedaluwarsa = "#c0392b";

  /* Mulai dihitung dari tawaran terakhir pencari. Berhenti saat menunggu jawaban pencari. */
  function batas(o) {
    if (o.st !== "menunggu" || o.ob === "p") return null;
    var mulai = o.at;
    (o.nh || []).forEach(function (x) { if (x.b === "c") mulai = x.t; });
    var sisa = new Date(String(o.jadwal).replace(" ", "T")).getTime() - mulai;
    var lama = !(sisa >= 3 * JAM) ? 10 * MENIT : Math.min(sisa / 2, 24 * JAM);
    return { akhir: mulai + lama, lama: lama };
  }

  function teksSisa(ms) {
    if (ms <= 0) return "Waktu respons habis";
    var d = Math.floor(ms / 1000), j = Math.floor(d / 3600), m = Math.floor(d % 3600 / 60), s = d % 60;
    var dua = function (n) { return (n < 10 ? "0" : "") + n; };
    return "Sisa waktu respons " + (j ? j + " jam " + dua(m) + " mnt" : dua(m) + ":" + dua(s));
  }

  function hitungMundur(o, peran) {
    var b = batas(o);
    if (!b) return "";
    var sisa = b.akhir - Date.now();
    return '<div class="nt" data-batas="' + b.akhir + '" data-lama="' + b.lama + '" data-id="' + o.id +
      '" data-peran="' + peran + '" style="font-weight:700' + (sisa <= b.lama * 0.2 ? ";color:#c0392b" : "") +
      '">' + teksSisa(sisa) + "</div>";
  }

  /* Tambahkan isi di bagian bawah kartu pesanan */
  function sisip(h, isi) {
    return isi ? h.replace(/<\/div><\/div>\s*$/, function (tutup) { return isi + tutup; }) : h;
  }

  /* Tiga penyedia lain di kategori yang sama: terdekat dulu, lalu rating */
  function rekomendasi(o) {
    var asal = jb(Number(o.jid)) || jb(o.jid);
    if (!asal) return "";
    var jarak = function (j) { return o.la && j.la ? km(o.la, o.lo, j.la, j.lo) : 99999; };
    var sudah = {};
    var l = J.filter(function (j) { return j.k === asal.k && j.uid !== o.pen && j.uid !== U.uid; })
      .sort(function (a, b) { return jarak(a) - jarak(b) || (b.r || 0) - (a.r || 0); })
      .filter(function (j) { if (sudah[j.uid]) return false; sudah[j.uid] = 1; return true; })
      .slice(0, 3);
    if (!l.length) return '<p class="mute">Belum ada penyedia lain di kategori ini.</p>';
    return '<div style="margin-top:10px"><b>Penyedia lain yang bisa dipilih</b>' + l.map(function (j) {
      var d = jarak(j);
      return '<div class="row" style="margin-top:8px"><div><div>' + esc(j.p) + '</div><div class="mute">' +
        esc(j.n) + (j.r ? " · ⭐ " + j.r : "") + (d < 99999 ? " · " + fk(d) : "") +
        '</div></div><button class="btn s o" onclick="S.det=' + j.id + ';render()">Lihat</button></div>';
    }).join("") + "</div>";
  }

  /* Pesanan kedaluwarsa masuk ke tab "Lainnya" */
  function denganHabis(fn) {
    return function () {
      var a = OM, b = OI;
      var ubah = function (o) { return o.st === "kedaluwarsa" ? Object.assign({}, o, { st: "ditolak", kd: 1 }) : o; };
      OM = a.map(ubah); OI = b.map(ubah);
      try { return fn.apply(this, arguments); } finally { OM = a; OI = b; }
    };
  }
  pesananBaru = denganHabis(pesananBaru);
  masukBaru = denganHabis(masukBaru);

  var _c = oRapiC, _p = oRapi;
  oRapiC = function (o) {
    var h = _c(o);
    if (o.kd) {
      h = h.replace(">Ditolak</span>", ">" + HABIS + "</span>");
      return sisip(h, '<button class="btn y" style="margin-top:10px" onclick="pesanLagi(\'' + o.id +
        '\')">🔁 Pesan ulang</button>' + rekomendasi(o));
    }
    return sisip(h, hitungMundur(o, "c"));
  };
  oRapi = function (o) {
    var h = _p(o);
    if (o.kd) return h.replace(">Ditolak</span>", ">" + HABIS + "</span>");
    return sisip(h, hitungMundur(o, "p"));
  };

  /* Hitung mundur berjalan, plus pengingat penyedia saat sisa 50% dan 20% */
  var diingatkan = {};
  setInterval(function () {
    document.querySelectorAll("[data-batas]").forEach(function (e) {
      var sisa = e.dataset.batas - Date.now();
      e.textContent = teksSisa(sisa);
      if (sisa <= e.dataset.lama * 0.2) e.style.color = "#c0392b";
    });
    if (!U) return;
    OI.forEach(function (o) {
      var b = batas(o);
      if (!b) return;
      var sisa = b.akhir - Date.now(), tahap = sisa <= 0 ? 0 : sisa <= b.lama * 0.2 ? 20 : sisa <= b.lama * 0.5 ? 50 : 0;
      var kunci = o.id + "_" + b.akhir + "_" + tahap;
      if (!tahap || diingatkan[kunci]) return;
      diingatkan[kunci] = 1;
      toast("⏰ Sisa waktu " + tahap + "%: segera jawab pesanan " + o.jn);
    });
  }, 1000);

  render();
})();
