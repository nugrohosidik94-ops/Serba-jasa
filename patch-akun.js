/* patch-akun.js (versi aman): pesan error, alasan penolakan, Nama KTP saat admin menyetujui.
   Rekening dan penarikan TIDAK ditimpa (sudah ditangani PIN + worker). */
(function () {
  "use strict";
  var T = function (f) { try { return f(); } catch (e) { console.error(e); } };
  var norm = function (s) { return String(s || "").replace(/\s+/g, " ").trim().toLowerCase(); };

  /* 1. Pesan error umum lebih jelas */
  T(function () {
    if (typeof ERR !== "undefined")
      ERR["permission-denied"] = "Aksi ditolak sistem. Periksa data Anda sudah benar dan akun tidak diblokir.";
  });

  /* 2. Admin: Nama KTP wajib diketik saat menyetujui KTP; alasan penolakan wajib */
  T(function () {
    if (typeof setuju !== "function") return;
    setuju = async function (id, t, ok) {
      var u = (typeof UAL !== "undefined" ? UAL.find(function (x) { return x.id === id; }) : null) || {}, d;
      if (ok) {
        if (t === "k") {
          var nm = prompt("Ketik NAMA PERSIS seperti di foto KTP.\n\nNama akun akan disamakan dengan nama ini lalu dikunci. Nama ini juga satu-satunya nama yang boleh dipakai sebagai atas nama rekening penarikan.", u.nama || "");
          if (nm === null) return;
          var n = nm.trim().replace(/\s+/g, " ");
          if (n.length < 3 || n.length > 60) { toast("Nama KTP harus 3 sampai 60 huruf"); return; }
          d = { ktp: "disetujui", nama: n, namaKtp: n, ktpAlasan: "" };
        } else d = { penyedia: "disetujui" }; /* penyediaAlasan tidak ikut: kunci itu belum diizinkan firestore.rules untuk admin */
      } else {
        if (t === "k" && typeof tolakKtp === "function") return tolakKtp(id);
        var r = prompt("Alasan penolakan (dilihat pengguna). Contoh: nama di KTP tidak sama dengan nama akun, foto buram");
        if (r === null) return;
        r = r.trim();
        if (r.length < 5) { toast("Tulis alasan minimal 5 huruf"); return; }
        r = r.slice(0, 200);
        d = t === "k" ? { ktp: "ditolak", ktpAlasan: r } : { penyedia: "ditolak", penyediaAlasan: r };
      }
      try {
        try { await db.doc("users/" + id).update(d); }
        catch (e1) {
          /* bila rules belum mengizinkan penyediaAlasan, simpan status tanpa alasan supaya aksi tetap berhasil */
          if (e1 && e1.code === "permission-denied" && "penyediaAlasan" in d) { delete d.penyediaAlasan; await db.doc("users/" + id).update(d); }
          else throw e1;
        }
        SEL = null; LOADED = 0; toast(ok ? "Disetujui" : "Ditolak"); render();
      } catch (e) { toast(err(e) + " [v2: " + Object.keys(d).join(",") + (e && e.code ? " / " + e.code : "") + "]"); }
    };
  });

  /* 3. Pengguna: tampilkan alasan penolakan */
  T(function () {
    var _v = view;
    view = function () {
      var h = _v();
      if (typeof h !== "string" || !U || !UD || UD.role === "admin") return h;
      if (S.tab !== "profil" && S.tab !== "home") return h;
      var m = "";
      /* alasan penolakan KTP sudah ditampilkan oleh profilView aplikasi */
      if (UD.penyedia === "ditolak" && UD.penyediaAlasan)
        m += '<div style="background:#fee2e2;color:#7f1d1d;border-radius:12px;padding:10px 12px;margin-bottom:12px;font-size:13px">❌ <b>Pengajuan penyedia ditolak:</b> ' + esc(UD.penyediaAlasan) + '</div>';
      return m + h;
    };
  });

  render();
})();
