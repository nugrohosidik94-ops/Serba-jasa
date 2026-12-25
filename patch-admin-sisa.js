/* patch-admin-sisa.js (khusus admin): sisa saldo dari akun yang dihapus masuk ke saldo admin.
   Menampilkan daftarnya dan ikut menghitungnya dalam batas penarikan admin.
   Muat di admin.html SEBELUM patch-admin-fix.js agar pengaman admin tetap membungkus tarikKomisi. */
(function () {
  "use strict";
  var daftar = [], lepas = null;
  var total = function () { return daftar.reduce(function (t, s) { return t + (+s.jumlah || 0); }, 0); };

  var tampil = window.saldoAdminUI;
  window.saldoAdminUI = function () {
    var h = tampil();
    if (!daftar.length) return h;
    var dasar = komTersedia2(), lama = rp(dasar), baru = rp(dasar + total());
    var i = h.indexOf("Saldo admin &amp; laporan");
    if (i >= 0) h = h.slice(0, i) + h.slice(i).replace(lama, function () { return baru; });
    h = h.replace("Jumlah (maks " + lama + ")", function () { return "Jumlah (maks " + baru + ")"; });
    return h + '<h3>Sisa saldo akun dihapus</h3><div class="card"><div class="in"><div class="row"><span>Total masuk ke admin</span><b>' + rp(total()) + "</b></div>" +
      daftar.slice(0, 8).map(function (s) {
        return '<div class="row" style="margin-top:6px"><div><div>' + esc(s.nama || "Pengguna") + '</div><div class="mute">' + new Date(s.at).toLocaleString("id-ID") + "</div></div><b>" + rp(s.jumlah) + "</b></div>";
      }).join("") + "</div></div>";
  };

  window.tarikKomisi = async function () {
    var v = Math.round(+($("#ta") ? $("#ta").value : 0)), tsd = komTersedia2() + total();
    if (!UD.rek) { toast("Isi rekening pribadi admin dulu"); return; }
    if (!(v > 0)) { toast("Masukkan jumlah penarikan"); return; }
    if (v > tsd) { toast("Melebihi saldo admin tersedia (" + rp(tsd) + ")"); return; }
    var id = Date.now(), ket = ("Ke " + UD.rek + " " + ($("#tk") ? $("#tk").value.trim() : "")).slice(0, 100);
    try { await db.doc("tarik/" + id).set({jumlah: v, ket: ket, at: id}); toast("Penarikan saldo admin dicatat ✓"); }
    catch (e) { toast(err(e)); }
  };

  auth.onAuthStateChanged(async function (u) {
    if (lepas) { lepas(); lepas = null; }
    daftar = [];
    if (!u) return;
    try {
      var d = await db.doc("users/" + u.uid).get();
      if (auth.currentUser !== u || !d.exists || d.data().role !== "admin") return;
      lepas = db.collection("sisa").onSnapshot(function (q) {
        daftar = q.docs.map(function (x) { return x.data(); }).sort(function (a, b) { return b.at - a.at; });
        render();
      }, function (e) { console.warn("sisa", e); });
    } catch (e) { console.warn("sisa", e); }
  });
})();
