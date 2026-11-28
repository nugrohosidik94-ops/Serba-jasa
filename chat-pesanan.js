/* SERBA JASA - CHAT PER PESANAN (Langkah 2)
   Dimuat paling akhir di index.html, sebelum </body>. Hanya menimpa fungsi chat; fitur lain tidak disentuh.
   Aturan: ID chat = ID pesanan. Chat terbuka setelah pesanan dibayar (diterima + lunas),
   dan ditutup 3 hari setelah pesanan selesai (sama dengan firestore.rules). */
(function () {
  "use strict";
  var T = function (f) { try { return f(); } catch (e) { console.error(e); } };
  var DAY3 = 259200000;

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
    var p = o.pay || "belum";
    return (o.st === "diterima" && p === "lunas") ||
           (o.st === "selesai" && Date.now() < (o.ts || 0) + DAY3);
  }

  /* 1. Daftar Chat: hanya chat pesanan (ID chat lama berformat jasa_uid mengandung "_") */
  var _rooms = window.rooms;
  if (typeof _rooms === "function") {
    window.rooms = function () {
      return _rooms().filter(function (r) { return String(r.id).indexOf("_") === -1; });
    };
  }

  /* 2. Tombol "Chat" di kartu pesanan: buka / buat chat dengan ID = ID pesanan */
  window.bukaChatO = async function (id) {
    try {
      var o = orderOf(id);
      if (!o) { toast("Pesanan tidak ditemukan"); return; }
      var c = String(o.id);
      if (!roomOf(c)) {
        if (!chatAktif(o)) { toast("Chat terbuka setelah pesanan dibayar"); return; }
        await db.doc("chats/" + c).set({
          cus: o.cus, pen: o.pen, jid: String(o.jid), jn: o.jn, cn: o.cn, pn: o.pn,
          last: "", at: Date.now(), lu: "", rc: 0, rp: 0
        });
      }
      S.tab = "chat";
      openRoom(c);
    } catch (e) { toast(err(e)); }
  };

  /* 3. Chat langsung dari halaman jasa (sebelum memesan) ditutup */
  window.bukaChat = function () {
    toast("Chat dengan penyedia dibuka setelah pesanan dibayar. Silakan pesan jasa dulu.");
  };

  var _dv = window.detailView;
  if (typeof _dv === "function") {
    window.detailView = function (j) {
      var h = _dv(j);
      if (typeof h === "string") {
        h = h.replace(/<button[^>]*onclick="bukaChat\([^)]*\)"[^>]*>[\s\S]*?<\/button>/,
          '<p class="mute sj-chatinfo" style="margin-top:8px">\uD83D\uDD12 Chat dengan penyedia dibuka setelah pesanan dibayar.</p>');
      }
      return h;
    };
  }

  /* 4. Teks daftar kosong */
  var _cl = window.chatList;
  if (typeof _cl === "function") {
    window.chatList = function () {
      var h = _cl();
      return typeof h === "string"
        ? h.replace(/Buka sebuah jasa lalu tekan Chat penyedia\./, "Chat muncul setelah pesanan Anda dibayar.")
        : h;
    };
  }

  /* 5. Di dalam ruang chat: banner jaminan, dan kolom ketik disembunyikan jika chat sudah ditutup */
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
        d.textContent = "\uD83D\uDD12 Dana Anda aman di Serba Jasa sampai pekerjaan selesai. Transaksi di luar aplikasi tidak dilindungi.";
        top.appendChild(d);
      }
      var o = orderOf(S.room);
      if (o && !chatAktif(o)) {
        if (comp) comp.style.display = "none";
        if (!top.querySelector(".sj-tutup")) {
          var t = document.createElement("div");
          t.className = "nt sj-tutup";
          t.textContent = "Chat ditutup karena pesanan sudah selesai lebih dari 3 hari.";
          top.appendChild(t);
        }
      }
    });
  };

  T(function () { render(); });
})();
