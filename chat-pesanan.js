/* SERBA JASA - CHAT PESANAN + FILTER PERCAKAPAN
   Dimuat paling akhir di index.html, sebelum </body>. Hanya menimpa fungsi chat; fitur lain tidak disentuh.
   - Chat hanya ada setelah pemesanan dikirim (ID chat = ID pesanan). Tidak ada chat sebelum memesan.
   - Chat tertutup setelah pesanan selesai DAN dana sudah dikirim admin ke penyedia, atau jika pesanan ditolak/dibatalkan.
   - Pesan disaring: nomor HP/rekening, tautan, ajakan pindah ke luar aplikasi, makian/hinaan, kata seksual, ancaman.
   - Admin tetap bisa membaca dan menulis di semua chat (diatur di firestore.rules). */
(function () {
  "use strict";
  var T = function (f) { try { return f(); } catch (e) { console.error(e); } };

  function ords() {
    var a = (typeof OM !== "undefined" && OM) ? OM : [];
    var b = (typeof OI !== "undefined" && OI) ? OI : [];
    return a.concat(b);
  }
  function orderOf(id) {
    return ords().find(function (x) { return String(x.id) === String(id); });
  }
  function chatAktif(o) {
    if (!o) return false;
    if (o.st === "menunggu" || o.st === "diterima") return true;
    if (o.st === "selesai") { var c = o.cair || "belum"; return c !== "saldo" && c !== "dicairkan"; }
    return false;
  }
  function alasanTutup(o) {
    return o && o.st === "selesai"
      ? "Chat ditutup karena pesanan selesai dan dana sudah dikirim ke penyedia."
      : "Chat ditutup karena pesanan ditolak atau dibatalkan.";
  }

  /* ===================== FILTER PERCAKAPAN ===================== */
  var ANGKA = { nol: 0, kosong: 0, satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7, delapan: 8, sembilan: 9 };
  var RE_ANGKA = /\b(nol|kosong|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan)\b/g;

  /* Pola kata: huruf boleh diulang dan disisipi 1-2 tanda/spasi (a.n.j.i.n.g, anjiiing, a n j i n g) */
  function mk(w) {
    var p = w.split("").map(function (c) { return c + "+"; }).join("[^a-z0-9]{0,2}");
    return new RegExp("(^|[^a-z])" + p + "(nya|lah|kah|mu|ku|an|in)?([^a-z]|$)");
  }
  var KASAR = ["anjing", "anjg", "ajg", "bangsat", "bgst", "bajingan", "brengsek", "keparat", "kampret", "sialan",
    "tolol", "goblok", "gblk", "idiot", "dungu", "bangke", "asu", "setan", "iblis",
    "jancok", "jancuk", "jnck", "mampus"].map(mk);
  var SEKS = ["kontol", "kntl", "memek", "pepek", "ngentot", "entot", "ngewe", "colmek", "bokep", "porno", "pornografi",
    "telanjang", "bugil", "sex", "seks", "seksual", "sange", "horny", "pelacur", "lonte", "sundal", "jablay",
    "toket", "ngesex"].map(mk);
  var ANCAM = [
    /(^|\s)(ku|aku|saya|tak|gue|gua)?\s?(bunuh|habisi|bacok|hajar|gebuk|tikam|tusuk|pukul|santet|culik|celakai)\s?(kamu|km|lu|lo|elu|loe|anda|keluarga)(\s|$)/,
    /(^|\s)(awas|mati)\s(kamu|km|lu|lo|elu|loe)(\s|$)/,
    /(^|\s)(dasar|kamu|km|lu|lo|elu|loe)\s(babi|monyet|tai)(\s|$)/,
    /(^|\s)(ku|aku|saya|gue|gua)\s?ancam(\s|$)/
  ];

  var PESAN = {
    nomor: "Nomor HP atau rekening tidak boleh dikirim di chat. Transaksi hanya lewat Serba Jasa.",
    tautan: "Tautan, email, atau akun medsos tidak boleh dikirim di chat. Transaksi hanya lewat Serba Jasa.",
    kontak: "Ajakan pindah ke WhatsApp/Telegram atau menyebut rekening tidak diperbolehkan. Transaksi hanya lewat Serba Jasa.",
    luar: "Transaksi di luar aplikasi tidak diperbolehkan dan tidak dilindungi. Gunakan Serba Jasa.",
    seksual: "Kata atau ajakan yang berbau seksual tidak diperbolehkan di Serba Jasa.",
    kasar: "Kata kasar, hinaan, atau makian tidak diperbolehkan. Mohon gunakan bahasa yang sopan.",
    ancaman: "Ancaman tidak diperbolehkan. Pelanggaran berulang dapat membuat akun diblokir."
  };

  function normalisasi(s) {
    var a = String(s || "").toLowerCase();
    try { a = a.normalize("NFKD").replace(/[\u0300-\u036f]/g, ""); } catch (e) {}
    return a.replace(/[\u200b-\u200d\ufeff]/g, "")
      .replace(/@/g, "a").replace(/4/g, "a").replace(/3/g, "e").replace(/1/g, "i")
      .replace(/0/g, "o").replace(/7/g, "t").replace(/[$5]/g, "s");
  }
  function cekChat(t) {
    var x = String(t || "").toLowerCase();
    if (!x.trim()) return "";
    var m = x.replace(RE_ANGKA, function (w) { return ANGKA[w]; });   /* "nol delapan satu" -> "0 8 1" */
    if (/(\d[^\d]{0,2}){10,}/.test(m)) return "nomor";
    if (/https?:|www\.|wa\.me|t\.me|bit\.ly|\.com|\.net|\.co\.id|@/.test(x)) return "tautan";
    if (/(^|[^a-z])(wa|whatsapp|watsap|wasap|telegram|instagram|norek|rekening)([^a-z]|$)/.test(x)) return "kontak";
    if (/luar aplikasi|bayar langsung|transfer langsung|langsung transfer|langsung ke rekening/.test(x)) return "luar";
    var a = normalisasi(x), i;
    for (i = 0; i < SEKS.length; i++) if (SEKS[i].test(a)) return "seksual";
    for (i = 0; i < KASAR.length; i++) if (KASAR[i].test(a)) return "kasar";
    var b = a.replace(/[^a-z\s]/g, " ").replace(/\s+/g, " ").trim();
    for (i = 0; i < ANCAM.length; i++) if (ANCAM[i].test(b)) return "ancaman";
    return "";
  }
  window.sjCekChat = cekChat;

  function peringatan(msg) {
    var e = document.createElement("div");
    e.className = "toast";
    e.textContent = msg;
    document.body.appendChild(e);
    setTimeout(function () { e.remove(); }, 4500);
  }
  var _kirim = window.kirimC;
  if (typeof _kirim === "function") {
    window.kirimC = function () {
      var t = (typeof CT === "string") ? CT : "";
      var h = cekChat(t);
      if (h) { peringatan(PESAN[h]); return; }
      return _kirim.apply(this, arguments);
    };
  }

  /* ===================== CHAT PESANAN ===================== */
  /* Tombol "Chat" di kartu pesanan: buka / buat chat dengan ID = ID pesanan */
  window.bukaChatO = async function (id) {
    try {
      var o = orderOf(id);
      if (!o) { toast("Pesanan tidak ditemukan"); return; }
      var c = String(o.id);
      if (!roomOf(c)) {
        if (!chatAktif(o)) { toast("Chat untuk pesanan ini sudah ditutup"); return; }
        await db.doc("chats/" + c).set({
          cus: o.cus, pen: o.pen, jid: String(o.jid), jn: o.jn, cn: o.cn, pn: o.pn,
          last: "", at: Date.now(), lu: "", rc: 0, rp: 0
        });
      }
      S.tab = "chat";
      openRoom(c);
    } catch (e) { toast(err(e)); }
  };

  /* Tombol "Chat penyedia" di halaman jasa: hanya bisa jika sudah ada pesanan aktif untuk jasa ini
     (diarahkan ke chat pesanan); jika belum, pengguna diminta memesan dulu. */
  window.bukaChat = function (id) {
    var uid = (typeof U !== "undefined" && U) ? U.uid : "";
    var o = ords().filter(function (x) { return String(x.jid) === String(id) && x.cus === uid && chatAktif(x); })
      .sort(function (a, b) { return Number(b.id) - Number(a.id); })[0];
    if (o) return window.bukaChatO(o.id);
    toast("Chat dibuka setelah Anda mengirim pesanan. Ketuk Pesan sekarang untuk mulai.");
  };

  var _dv = window.detailView;
  if (typeof _dv === "function") {
    window.detailView = function (j) {
      var h = _dv(j);
      if (typeof h === "string") {
        h = h.replace(/<button[^>]*onclick="bukaChat\([^)]*\)"[^>]*>[\s\S]*?<\/button>/,
          '<p class="mute sj-chatinfo" style="margin-top:8px">\uD83D\uDD12 Chat dengan penyedia dibuka setelah Anda mengirim pesanan.</p>');
      }
      return h;
    };
  }

  var _cl = window.chatList;
  if (typeof _cl === "function") {
    window.chatList = function () {
      var h = _cl();
      return typeof h === "string"
        ? h.replace(/Buka sebuah jasa lalu tekan Chat penyedia\./, "Chat muncul setelah Anda mengirim pesanan.")
        : h;
    };
  }

  /* Di dalam ruang chat: banner dan penutupan chat (pesanan selesai/dibatalkan, atau ruang lama) */
  var _render = window.render;
  window.render = function () {
    _render();
    T(function () {
      if (!S.room) return;
      var top = document.querySelector(".chat-top");
      var comp = document.querySelector(".chat-comp");
      if (!top) return;
      if (!top.querySelector(".sj-safe")) {
        var d = document.createElement("div");
        d.className = "nt sj-safe";
        d.textContent = "\uD83D\uDD12 Dana Anda aman di Serba Jasa sampai pekerjaan selesai. Nomor HP, tautan, dan rekening tidak boleh dikirim; kata kasar dan ancaman juga diblokir. Transaksi di luar aplikasi tidak dilindungi.";
        top.appendChild(d);
      }
      var tutup = "";
      if (String(S.room).indexOf("_") === -1) {
        var o = orderOf(S.room);
        if (o && !chatAktif(o)) tutup = alasanTutup(o);
      } else {
        tutup = "Ruang chat lama (sebelum pemesanan) sudah ditutup. Chat dibuka lewat pesanan (menu Pesanan, lalu tombol Chat).";
      }
      if (tutup) {
        if (comp) comp.style.display = "none";
        if (!top.querySelector(".sj-tutup")) {
          var t = document.createElement("div");
          t.className = "nt sj-tutup";
          t.textContent = tutup;
          top.appendChild(t);
        }
      }
    });
  };

  T(function () { render(); });
})();
(function(){
  var _cv = window.cariView;
  if (typeof _cv === "function") {
    window.cariView = function () {
      return _cv().replace(/innerHTML=list\(/g, "innerHTML=window.list(");
    };
  }
  try { render(); } catch (e) {}
})();
(function(){
  document.addEventListener("input", function (e) {
    var el = e.target;
    if (!el || el.id !== "q" || typeof S === "undefined") return;
    e.stopImmediatePropagation();
    S.q = el.value;
    var r = document.getElementById("res");
    if (r && typeof window.list === "function") r.innerHTML = window.list(S.q, S.kat || "");
  }, true);
})();
(function(){
  var rules=function(p){
    return p+" body.sj-auth .sj-sheet a{color:#8fb3ff!important}"
      +p+" body.sj-auth .sj-sheet .btn.o{color:#fff!important;border-color:#8fb3ff!important}"
      +p+" body.sj-auth .sj-sheet input::placeholder{color:#a9b8d6!important}";
  };
  var s=document.createElement("style");
  s.textContent="@media (prefers-color-scheme:dark){"+rules(':root:not([data-theme="light"])')+"}"+rules(':root[data-theme="dark"]');
  document.head.appendChild(s);

  window.pgFoto = async function (el) {
    var f = el.files[0];
    if (!f) return;
    try {
      var d = await avatarDari(f);
      var p = PF[U.uid] || {};
      var doc = { nama: UD.nama, foto: d, bio: p.bio || "", dom: p.dom || "", at: Date.now() };
      await db.doc("profil/" + U.uid).set(doc, { merge: true });
      PF[U.uid] = Object.assign({}, p, doc);
      delete PUB[U.uid];
      toast("Foto profil diperbarui ✓");
      render();
    } catch (e) { toast(err(e)); }
  };
})();
