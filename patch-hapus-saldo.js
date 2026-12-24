/* patch-hapus-saldo.js
   Hapus akun: saldo dompet 1 s/d 9.999 otomatis dialihkan ke admin.
   - Banner peringatan muncul di atas layar.
   - Saldo >= 10.000 tetap diblokir (wajib tarik dulu).
   - Pemindahan dicatat di koleksi "mutasi" (j:"sisa") dan "sisa", dalam satu batch.
   Pasang di index.html, paling bawah sebelum </body>:
   <script src="patch-hapus-saldo.js"></script>
*/
(function () {
  "use strict";
  var BATAS = 10000;
  var T = function (f) { try { return f(); } catch (e) { console.error(e); } };

  /* ---------- 1. Pindahkan sisa saldo ke admin (satu batch) ---------- */
  async function pindahSisaSaldo() {
    var ds = await db.doc("dompet/" + U.uid).get();           /* baca saldo terbaru dari server */
    var s = ds.exists ? ds.data().s : 0;
    if (!(s > 0 && s < BATAS)) return;
    var now = Date.now(), mid = "x_" + U.uid + "_" + now, b = db.batch();
    b.set(db.doc("mutasi/" + mid), {
      uid: U.uid, j: "sisa", d: -s,
      k: "Sisa saldo akun dihapus, dialihkan ke admin",
      ref: String(now), at: now
    });
    b.set(db.doc("sisa/" + mid), { uid: U.uid, nama: UD.nama, jumlah: s, at: now });
    b.update(db.doc("dompet/" + U.uid), { s: 0, lm: mid, at: now });
    await b.commit();
  }

  /* ---------- 2. Layar Hapus akun (dengan banner di atas layar) ---------- */
  window.hapusAkun = function () {
    if (!U || !UD) return;
    var aktif = [].concat(OM, OI).filter(function (o) { return o.st === "menunggu" || o.st === "diterima"; }).length;
    var dana = OI.filter(function (o) { return o.st === "selesai" && pay(o) === "lunas" && ["saldo", "dicairkan"].indexOf(o.cair) < 0; }).length;
    var saldo = (DP && DP.s) || 0;
    var kecil = saldo > 0 && saldo < BATAS;
    var besar = saldo >= BATAS;
    var ok = !aktif && !dana && !besar;

    var row = function (l, v, warna) {
      return '<div class="row" style="padding:8px 0;border-bottom:1px solid var(--line)"><span>' + l +
        '</span><b style="color:' + warna + '">' + v + '</b></div>';
    };
    var MERAH = "#B3382C", HIJAU = "#1F7A5A", AMBER = "#B26A00";

    var banner = kecil
      ? '<div id="sa-top" style="position:fixed;top:calc(12px + env(safe-area-inset-top,0px));left:12px;right:12px;max-width:456px;margin:0 auto;z-index:100000;background:#FFF4DC;color:#6b4300;border:1.5px solid #F2B134;border-radius:14px;padding:12px 14px;font-size:13.5px;line-height:1.45;box-shadow:0 6px 20px rgba(0,0,0,.25)">' +
        '<b>⚠️ Saldo Anda ' + rp(saldo) + ' di bawah batas penarikan (' + rp(BATAS) + ').</b><br>' +
        'Jika akun dihapus, saldo ini dialihkan ke saldo admin dan tidak dapat dikembalikan.</div>'
      : "";

    var catatan = "";
    if (besar || aktif || dana) catatan = '<div class="nt">Selesaikan pesanan, cairkan pendapatan, dan tarik saldo dulu (baris merah).</div>';
    else if (kecil) catatan = '<div class="nt" style="background:#FFF4DC;color:#6b4300">Dengan menekan <b>Hapus akun saya</b>, Anda setuju saldo ' + rp(saldo) + ' dialihkan ke admin.</div>';

    var o = document.getElementById("hpsov"); if (o) o.remove();
    o = document.createElement("div"); o.id = "hpsov";
    o.innerHTML = banner +
      '<div class="sheet"><h2 style="margin:0 0 8px">Hapus akun</h2>' +
      '<p class="mute" style="margin:0 0 10px">Profil, foto KTP, dan jasa Anda dihapus permanen. Catatan transaksi dipertahankan untuk pembukuan.</p>' +
      row("Pesanan berjalan", aktif ? aktif + " pesanan" : "Tidak ada", aktif ? MERAH : HIJAU) +
      row("Pendapatan belum dicairkan", dana ? dana + " pesanan" : "Tidak ada", dana ? MERAH : HIJAU) +
      row("Saldo dompet", rp(saldo), besar ? MERAH : kecil ? AMBER : HIJAU) +
      catatan +
      '<input id="hpw" type="password" placeholder="Sandi Anda" ' + (ok ? "" : "disabled") + ' style="margin-top:12px">' +
      '<input id="hkf" placeholder="Ketik HAPUS" ' + (ok ? "" : "disabled") + '>' +
      '<button class="btn" id="hbtn" disabled style="margin-top:8px;background:#B3382C;color:#fff;border:0" onclick="hapusAkun2()">Hapus akun saya</button>' +
      '<button class="btn o" style="margin-top:8px" onclick="document.getElementById(\'hpsov\').remove()">Batal</button></div>';
    document.body.appendChild(o);
        var adaPw = auth.currentUser.providerData.some(function (p) { return p.providerId === "password"; });
    if (!adaPw) document.getElementById("hpw").style.display = "none";
    var chk = function () { document.getElementById("hbtn").disabled = !(ok && (!adaPw || document.getElementById("hpw").value) && document.getElementById("hkf").value.trim() === "HAPUS"); };
    document.getElementById("hpw").oninput = chk;
    document.getElementById("hkf").oninput = chk;
  };

  /* ---------- 3. Eksekusi: sandi -> pindah saldo -> hapus data -> hapus login ---------- */
  window.hapusAkun2 = async function () {
    var pw = document.getElementById("hpw").value;
    try {
      var u = auth.currentUser;
      if (u.providerData.some(function (p) { return p.providerId === "password"; }))
        await u.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(u.email, pw));
      else await u.reauthenticateWithPopup(new firebase.auth.GoogleAuthProvider());
      await pindahSisaSaldo();                       /* harus sebelum users/{uid} dihapus */
      var b = db.batch();
      J.filter(function (j) { return j.uid === u.uid; }).forEach(function (j) { b.delete(db.doc("jasa/" + j.id)); });
      OM.filter(function (o) { return pay(o) !== "belum"; }).forEach(function (o) { b.delete(db.doc("bukti/" + o.id)); });
      b.delete(db.doc("kyc/" + u.uid));                 /* foto lama (teks biasa), bila belum dimigrasi */
      b.delete(db.doc("kycx/" + u.uid + "/f/ktp"));      /* foto KTP terenkripsi */
      b.delete(db.doc("kycx/" + u.uid + "/f/selfie"));   /* foto selfie terenkripsi */
      b.delete(db.doc("profil/" + u.uid));
      b.delete(db.doc("fav/" + u.uid));
      (await db.collection("galeri").where("uid", "==", u.uid).get()).docs.forEach(function (d) { b.delete(d.ref); });
      try { (await db.collection("blokir").where("by", "==", u.uid).get()).docs.forEach(function (d) { b.delete(d.ref); }); } catch (e) {}
      b.delete(db.doc("users/" + u.uid));
      await b.commit();
      await u.delete();
      var ov = document.getElementById("hpsov"); if (ov) ov.remove();
      toast("Akun dihapus");
    } catch (e) {
      toast(e.code === "auth/wrong-password" || e.code === "auth/invalid-credential" ? "Sandi salah" : err(e));
    }
  };

  /* ---------- 4. Admin: lihat saldo yang masuk dari akun dihapus ---------- */
  window.SISA = [];
  var sUn = null, aUn = null;
  auth.onAuthStateChanged(function (u) {
    if (sUn) { sUn(); sUn = null; }
    if (aUn) { aUn(); aUn = null; }
    window.SISA = [];
    if (u) aUn = db.doc("users/" + u.uid).onSnapshot(function (s) {
      var a = !!(s.exists && s.data().role === "admin");
      if (a && !sUn) sUn = db.collection("sisa").onSnapshot(function (q) {
        window.SISA = q.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }).sort(function (x, y) { return y.at - x.at; });
        T(soft);
      }, function () {});
      if (!a && sUn) { sUn(); sUn = null; window.SISA = []; }
    }, function () {});
  });

  var sisaTot = function () { return (window.SISA || []).reduce(function (x, s) { return x + (s.jumlah || 0); }, 0); };

  /* Saldo admin = komisi + sisa saldo akun dihapus - penarikan admin.
     Diterapkan lewat pembungkus supaya kode lama di index.html tidak perlu diubah. */
  var _sa = window.saldoAdminUI;
  saldoAdminUI = function () {
    var h = _sa(), l = window.SISA || [], t = sisaTot();
    if (!l.length) return h;
    var tot = t, saldo = rp(komTersedia2() + t);
    h = h.replace(/(Saldo admin \(komisi\)<\/span><b>)[^<]*(<\/b>)/, "$1" + saldo + "$2")
         .replace(/(Jumlah \(maks )Rp[^)]*(\))/, "$1" + saldo + "$2");
    return h + '<h3>Sisa saldo akun dihapus</h3><div class="card"><div class="in"><div class="row"><span>Total masuk ke admin</span><b>' + rp(tot) + '</b></div>' +
      l.slice(0, 8).map(function (s) {
        return '<div class="row" style="margin-top:6px"><div><div>' + esc(s.nama || "Pengguna") + '</div><div class="mute">' + new Date(s.at).toLocaleString("id-ID") + '</div></div><b>' + rp(s.jumlah) + '</b></div>';
      }).join("") + '</div></div>';
  };

  /* Halaman Pembayaran admin: kartu "Saldo admin" ikut bertambah */
  var _bv = window.bayarView2;
  bayarView2 = function () {
    var h = _bv(), t = sisaTot();
    if (!t) return h;
    return h.replace(/(Saldo admin<\/span><b>)[^<]*(<\/b>)/, "$1" + rp(komTersedia2() + t) + "$2");
  };

  /* Tarik saldo admin: batas maksimum memasukkan sisa saldo akun dihapus */
  tarikKomisi = async function () {
    var v = Math.round(+($("#ta") ? $("#ta").value : 0)), tsd = komTersedia2() + sisaTot();
    if (!UD.rek) { toast("Isi rekening pribadi admin dulu"); return; }
    if (!(v > 0)) { toast("Masukkan jumlah penarikan"); return; }
    if (v > tsd) { toast("Melebihi saldo komisi tersedia (" + rp(tsd) + ")"); return; }
    var id = Date.now(), ket = ("Ke " + UD.rek + " " + ($("#tk") ? $("#tk").value.trim() : "")).slice(0, 100);
    try { await db.doc("tarik/" + id).set({ jumlah: v, ket: ket, at: id }); toast("Penarikan saldo admin dicatat ✓"); }
    catch (e) { toast(err(e)); }
  };

  /* ---------- 5. Banner "Email belum terverifikasi": hilang otomatis setelah diverifikasi ----------
     Penyebab banner bertahan: aplikasi memakai status email yang tersimpan di perangkat dan
     baru diperbarui sekitar 1 jam sekali. Di sini status dicek ulang ke server saat aplikasi
     dibuka, saat kembali ke aplikasi, dan tiap 15 detik selama email belum terverifikasi. */
  (function () {
    var sibuk = false, terakhir = 0;
    async function segarkan(paksa) {
      var u = auth.currentUser;
      if (!u || u.emailVerified || sibuk) return;
      var now = Date.now();
      if (!paksa && now - terakhir < 4000) return;
      terakhir = now; sibuk = true;
      try {
        await u.reload();
        if (u.emailVerified) {
          await u.getIdToken(true);          /* token baru agar aturan Firestore ikut mengenali email terverifikasi */
          toast("Email terverifikasi ✓");
          render();
        }
      } catch (e) { /* abaikan, dicoba lagi nanti */ }
      finally { sibuk = false; }
    }
    auth.onAuthStateChanged(function (u) { if (u && !u.emailVerified) segarkan(true); });
    document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") segarkan(); });
    window.addEventListener("focus", function () { segarkan(); });
    setInterval(function () { if (document.visibilityState === "visible") segarkan(); }, 15000);
  })();

  T(render);
})();
