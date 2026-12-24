/* patch-2fa.js: verifikasi 2 langkah pengguna lewat kode email (diperiksa di Worker).
   Diminta sekali tiap login, lalu lagi saat tarik saldo dan ganti rekening. Admin dikecualikan. */
(function () {
  if (window.SJ_ADMIN) return;
  var wajib = false;
  var panggil = window.panggilGw;
  if (typeof panggil !== "function") return;
  var $ = function (id) { return document.getElementById(id); };
  var tutup = function () { var o = $("v2l"); if (o) o.remove(); };

  /* Kotak isian kode. resolve(true) bila cek() berhasil, resolve(false) bila dibatalkan. */
  function kotak(untuk, judul, cek, teksBatal) {
    return new Promise(function (resolve) {
      tutup();
      var o = document.createElement("div");
      o.id = "v2l";
      o.style.cssText = "position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;padding:16px;background:" + (untuk === "masuk" ? "var(--bg,#f4f6fb)" : "rgba(0,0,0,.55)");
      o.innerHTML = '<div style="background:var(--card,#fff);color:var(--ink,#181e2d);border-radius:16px;padding:18px;width:100%;max-width:360px">' +
        '<b style="font-size:17px">' + judul + '</b><div class="mute" id="v2l-info" style="margin-top:6px">Mengirim kode ke email Anda...</div>' +
        '<input id="v2l-kode" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="Kode 6 angka" style="letter-spacing:6px;text-align:center;font-size:20px;margin-top:10px">' +
        '<button class="btn y" id="v2l-ok" style="margin-top:12px">Verifikasi</button>' +
        '<button class="btn o" id="v2l-lagi" style="margin-top:8px">Kirim ulang kode</button>' +
        '<button class="btn o" id="v2l-batal" style="margin-top:8px">' + (teksBatal || "Batal") + "</button></div>";
      document.body.appendChild(o);
      var info = function (t) { var e = $("v2l-info"); if (e) e.textContent = t; };
      var kirim = function () {
        info("Mengirim kode ke email Anda...");
        panggil("/2fa/kirim", {untuk: untuk}).then(function (r) {
          info((r.sudahDikirim ? "Kode sebelumnya masih berlaku di " : "Kode dikirim ke ") + r.email + ". Berlaku 5 menit. Cek juga folder Spam.");
        }).catch(function (e) { info(e.message || "Gagal mengirim kode."); });
      };
      $("v2l-lagi").onclick = kirim;
      $("v2l-batal").onclick = function () { o.remove(); resolve(false); };
      $("v2l-ok").onclick = async function () {
        var kode = $("v2l-kode").value.trim(), b = this;
        if (!/^\d{6}$/.test(kode)) { info("Masukkan 6 angka dari email."); return; }
        b.disabled = true;
        try { await cek(kode); o.remove(); resolve(true); }
        catch (e) { info(e.message || "Kode ditolak."); b.disabled = false; }
      };
      kirim();
    });
  }

  /* Tarik saldo dan ganti rekening: minta kode email, lalu kirim bersama PIN. */
  window.panggilGw = async function (path, body) {
    var untuk = path === "/tarik" ? "tarik" : path === "/rekening" ? "rekening" : "";
    if (!untuk || !wajib) return panggil(path, body);
    var hasil, galat = null;
    var jadi = await kotak(untuk, untuk === "tarik" ? "Konfirmasi penarikan" : "Konfirmasi ganti rekening", async function (kode) {
      try { hasil = await panggil(path, Object.assign({}, body, {otp: kode})); galat = null; }
      catch (e) {
        /* Kode salah: tetap di kotak ini. Galat lain (mis. PIN salah): tutup dan tampilkan seperti biasa. */
        if (/^Kode /.test(e.message || "")) throw e;
        galat = e;
      }
    });
    if (galat) throw galat;
    if (!jadi) throw new Error("Dibatalkan.");
    return hasil;
  };

  async function periksa(user) {
    wajib = false;
    tutup();
    if (!user) return;
    var s;
    try { s = await panggil("/2fa/status", {}); }
    catch (e) { console.warn("2fa status", e); return; } /* Worker tidak terjangkau: aksi uang tetap dijaga server */
    if (firebase.auth().currentUser !== user) return;
    wajib = !!s.wajib;
    if (!wajib || s.ok) return;
    var lolos = await kotak("masuk", "Verifikasi 2 langkah", function (kode) { return panggil("/2fa/verifikasi", {kode: kode}); }, "Keluar");
    if (!lolos) firebase.auth().signOut();
  }
  firebase.auth().onAuthStateChanged(periksa);
})();
