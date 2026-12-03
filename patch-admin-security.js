/* patch-admin-security.js  (versi 2)
   Urutan di admin.html: patch-admin-fix.js, patch-admin-security.js, admin-sesi.js, patch-biaya-tarik.js
   Hanya aktif di portal admin (window.SJ_ADMIN).
   Fungsi: login ulang (step-up) sebelum aksi sensitif + catatan audit.
   Penjaga sebenarnya ada di firestore.rules (recent()) dan worker.js; berkas ini membuat admin diminta
   login ulang SEBELUM aksi ditolak server. Timer tidak aktif ada di admin-sesi.js. */
(function () {
  if (!window.SJ_ADMIN) return;
  var STEPUP_MENIT = 10;  // harus lebih kecil dari batas rules (15 menit)
  var SANDI_MIN = 12;
  var sibuk = false;

  function mintaSandi() {
    return new Promise(function (res) {
      var o = document.createElement("div");
      o.style.cssText = "position:fixed;inset:0;background:rgba(5,14,39,.6);z-index:99999;display:flex;align-items:center;justify-content:center;padding:16px";
      o.innerHTML = '<div style="background:var(--card,#fff);color:var(--ink,#111);border-radius:16px;padding:18px;width:100%;max-width:360px"><b style="font-size:17px">Konfirmasi keamanan</b><div class="mute" style="margin:6px 0 4px">Aksi ini memindahkan dana atau mengubah data sensitif. Masukkan kata sandi admin.</div><input type="password" id="sa_pw" autocomplete="current-password" placeholder="Kata sandi"><div style="display:flex;gap:8px;margin-top:10px"><button class="btn o" id="sa_x" style="flex:1">Batal</button><button class="btn y" id="sa_ok" style="flex:1">Konfirmasi</button></div></div>';
      document.body.appendChild(o);
      var i = o.querySelector("#sa_pw"); i.focus();
      var done = function (v) { o.remove(); res(v); };
      o.querySelector("#sa_x").onclick = function () { done(null); };
      o.querySelector("#sa_ok").onclick = function () { done(i.value || null); };
      i.onkeydown = function (e) { if (e.key === "Enter") done(i.value || null); };
    });
  }

  /* Login ulang bila login terakhir lebih lama dari STEPUP_MENIT. Mendukung akun sandi dan akun Google. */
  async function segar() {
    var u = auth.currentUser;
    if (!u) return false;
    var t = await u.getIdTokenResult();
    if (Date.now() - Date.parse(t.authTime) < STEPUP_MENIT * 60000) return true;
    if (window.sjMfaUser && window.sjStepup) { window.sjStepup(null); return false; }
    var adaSandi = (u.providerData || []).some(function (p) { return p.providerId === "password"; });
    var adaGoogle = (u.providerData || []).some(function (p) { return p.providerId === "google.com"; });
    try {
      if (adaSandi) {
        var pw = await mintaSandi();
        if (!pw) return false;
        await u.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(u.email, pw));
      } else if (adaGoogle) {
        await u.reauthenticateWithPopup(new firebase.auth.GoogleAuthProvider());
      } else { toast("Keluar lalu masuk lagi untuk aksi ini"); return false; }
      await u.getIdToken(true);
      return true;
    } catch (e) {
      if (e.code === "auth/multi-factor-auth-required" && window.sjStepup) { window.sjStepup(null); return false; }
      if (e.code === "auth/popup-closed-by-user" || e.code === "auth/cancelled-popup-request") return false;
      toast(e.code === "auth/too-many-requests" ? "Terlalu banyak percobaan, coba lagi nanti" : "Verifikasi gagal. Periksa sandi Anda");
      return false;
    }
  }

  /* Aksi yang memindahkan uang atau mengubah data sensitif (sama dengan yang diminta recent() di firestore.rules) */
  var KRITIS = ["blokir", "cabut", "setuju", "tolakKtp", "koreksiNama", "izinRek", "hapusUlasan", "hapus",
    "bayarOk", "isiOk", "teruskan", "teruskanSemua", "cairOk", "tarikKirim", "simpanCfg", "tarikKomisi", "toggleDw", "rfSetuju"];

  function pasang() {
    KRITIS.forEach(function (n) {
      var f = window[n];
      if (typeof f !== "function" || f.__sj) return;
      var w = async function () {
        var a = arguments;
        if (sibuk) return;
        sibuk = true;
        try {
          if (!(await segar())) return;
          try {
            await db.collection("auditklien").add({
              uid: auth.currentUser.uid, aksi: n,
              ref: String(a[0] == null ? "" : a[0]).slice(0, 60), at: Date.now()
            });
          } catch (e) { /* audit klien hanya pelengkap; audit utama ditulis Worker */ }
        } finally { sibuk = false; }
        return f.apply(this, a);
      };
      w.__sj = 1;
      window[n] = w;
    });
    /* Sandi admin minimal 12 karakter */
    var _ss = window.simpanSandi;
    if (typeof _ss === "function" && !_ss.__sj) {
      var w2 = function () {
        var b = document.getElementById("pw2");
        if (b && b.value.length < SANDI_MIN) { toast("Sandi admin minimal " + SANDI_MIN + " karakter"); return; }
        return _ss.apply(this, arguments);
      };
      w2.__sj = 1; window.simpanSandi = w2;
    }
  }
  /* Dipasang setelah SEMUA skrip selesai dimuat, supaya tidak tertimpa patch-biaya-tarik.js dan lainnya */
  if (document.readyState === "complete") pasang(); else addEventListener("load", pasang);
})();
