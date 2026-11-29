/* patch-akun.js: nama akun, nama KTP, nama rekening.
   Pasang lewat gw.js (index.html dan admin.html), tanpa mengubah firestore.rules. */
(function () {
  "use strict";
  var T = function (f) { try { return f(); } catch (e) { console.error(e); } };
  var norm = function (s) { return String(s || "").replace(/\s+/g, " ").trim().toLowerCase(); };

  /* 1. Pesan error umum lebih jelas */
  T(function () {
    if (typeof ERR !== "undefined")
      ERR["permission-denied"] = "Aksi ditolak sistem. Periksa data Anda sudah benar dan akun tidak diblokir.";
  });

  /* 2. Rekening: atas nama wajib sama dengan nama akun (nama KTP) */
  T(function () {
    if (typeof rekForm !== "function") return;
    var _rf = rekForm;
    rekForm = function () {
      var h = _rf();
      if (UD && UD.role !== "admin") {
        h = h.replace('<input id="ra" placeholder="Atas nama" value="">',
          '<input id="ra" placeholder="Atas nama" value="' + esc(UD.nama) + '">');
        h = h.replace('<input id="rb"',
          '<p class="mute">⚠️ Atas nama rekening wajib sama dengan nama akun/KTP Anda: <b>' + esc(UD.nama) +
          '</b>. Rekening atas nama orang lain ditolak sistem.</p><input id="rb"');
      }
      return h;
    };

    simpanRek = async function () {
      var b = $("#rb").value.replace(/\|/g, " ").trim(),
        n = $("#rn").value.replace(/[\s|\-]/g, ""),
        a = $("#ra").value.replace(/\|/g, " ").trim(),
        adm = UD.role === "admin";
      if (!b || n.length < 5 || !a) { toast("Lengkapi bank, nomor, dan atas nama"); return; }
      if (!adm) {
        if (norm(a) !== norm(UD.nama)) {
          toastL("Atas nama rekening (" + a + ") harus sama dengan nama akun/KTP Anda (" + UD.nama + ").");
          return;
        }
        a = UD.nama.trim(); /* persis sama dengan nama akun agar lolos aturan */
      }
      var ubah = !!UD.rek && !adm;
      if (ubah && !confirm("Mengganti rekening mengunci penarikan saldo selama 24 jam demi keamanan. Lanjutkan?")) return;
      var d = { rek: [b, n, a].join(" | ") };
      if (ubah) d.rt = firebase.firestore.FieldValue.serverTimestamp(); /* wajib oleh aturan saat rekening diganti */
      try {
        await db.doc("users/" + U.uid).update(d);
        EDR = false; render(); window.scrollTo(0, 0); toast("Rekening tersimpan");
      } catch (e) { toast(err(e)); }
    };

    if (typeof tarikDompet === "function") {
      var _td = tarikDompet;
      tarikDompet = function () {
        var rt = UD && UD.rt && UD.rt.toMillis ? UD.rt.toMillis() : 0;
        if (rt && Date.now() < rt + 864e5) {
          var j = Math.ceil((rt + 864e5 - Date.now()) / 36e5);
          toastL("Rekening baru saja diganti. Penarikan dibuka lagi sekitar " + j + " jam lagi.");
          return;
        }
        return _td();
      };
    }
  });

  /* 3. Admin: konfirmasi kecocokan nama KTP dan alasan penolakan wajib */
  T(function () {
    if (typeof setuju !== "function") return;
    setuju = async function (id, t, ok) {
      var u = (typeof UAL !== "undefined" ? UAL.find(function (x) { return x.id === id; }) : null) || {}, d;
      if (ok) {
        if (t === "k" && !confirm("Pastikan nama di KTP sama persis dengan nama akun:\n" + (u.nama || "-") + "\n\nSetelah disetujui, nama akun terkunci. Setujui?")) return;
        d = t === "k" ? { ktp: "disetujui", ktpAlasan: "" } : { penyedia: "disetujui", penyediaAlasan: "" };
      } else {
        var r = prompt("Alasan penolakan (dilihat pengguna). Contoh: nama di KTP tidak sama dengan nama akun, foto buram");
        if (r === null) return;
        r = r.trim();
        if (r.length < 5) { toast("Tulis alasan minimal 5 huruf"); return; }
        r = r.slice(0, 200);
        d = t === "k" ? { ktp: "ditolak", ktpAlasan: r } : { penyedia: "ditolak", penyediaAlasan: r };
      }
      try {
        await db.doc("users/" + id).update(d);
        SEL = null; LOADED = 0; toast(ok ? "Disetujui" : "Ditolak"); render();
      } catch (e) { toast(err(e)); }
    };
  });

  /* 4. Pengguna: tampilkan alasan penolakan */
  T(function () {
    var _v = view;
    view = function () {
      var h = _v();
      if (typeof h !== "string" || !U || !UD || UD.role === "admin") return h;
      if (S.tab !== "profil" && S.tab !== "home") return h;
      var m = "";
      if (UD.ktp === "ditolak" && UD.ktpAlasan)
        m += '<div style="background:#fee2e2;color:#7f1d1d;border-radius:12px;padding:10px 12px;margin-bottom:12px;font-size:13px">❌ <b>KTP ditolak:</b> ' + esc(UD.ktpAlasan) + '<br>Unggah ulang di Profil, lalu Verifikasi Identitas.</div>';
      if (UD.penyedia === "ditolak" && UD.penyediaAlasan)
        m += '<div style="background:#fee2e2;color:#7f1d1d;border-radius:12px;padding:10px 12px;margin-bottom:12px;font-size:13px">❌ <b>Pengajuan penyedia ditolak:</b> ' + esc(UD.penyediaAlasan) + '</div>';
      return m + h;
    };
  });

  render();
})();
