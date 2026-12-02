/* patch-admin-security.js
   Pasang di admin.html SETELAH patch-admin-fix.js:
   <script src="patch-admin-security.js"></script>
   Hanya aktif di portal admin (window.SJ_ADMIN). */
(function () {
  if (!window.SJ_ADMIN) return;
  var IDLE_MENIT = 15;   // otomatis keluar jika tidak aktif
  var STEPUP_MENIT = 10; // aksi uang wajib login ulang jika login lebih lama dari ini
  var SANDI_MIN = 12;

  /* 1. Sesi hanya hidup selama tab terbuka */
  auth.setPersistence(firebase.auth.Auth.Persistence.SESSION).catch(function () {});

  /* 2. Timeout tidak aktif */
  var tm;
  function reset() {
    clearTimeout(tm);
    tm = setTimeout(function () {
      if (auth.currentUser) { auth.signOut(); toastL("🔒 Sesi berakhir karena tidak aktif " + IDLE_MENIT + " menit."); }
    }, IDLE_MENIT * 60000);
  }
  ["click", "keydown", "touchstart", "scroll"].forEach(function (e) {
    addEventListener(e, reset, { passive: true, capture: true });
  });
  reset();

  /* 3. Peringatan jika claim admin belum aktif (rules baru akan menolak semua aksi) */
  auth.onAuthStateChanged(function (u) {
    if (!u) return;
    u.getIdTokenResult(true).then(function (t) {
      setTimeout(function () {
        if (UD && UD.role === "admin" && t.claims.admin !== true)
          toastL("⚠️ Claim admin belum aktif di akun ini. Jalankan set-admin-claim.js lalu keluar-masuk lagi.");
      }, 3000);
    }).catch(function () {});
  });

  /* 4. Modal sandi (type=password, bukan prompt) */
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

  /* 5. Step-up: login ulang sebelum aksi kritis */
  async function segar() {
    var u = auth.currentUser;
    if (!u) return false;
    var t = await u.getIdTokenResult();
    if (Date.now() - Date.parse(t.authTime) < STEPUP_MENIT * 60000) return true;
    /* Pengguna ber-MFA tidak bisa verifikasi ulang dengan sandi saja: arahkan ke halaman login (patch-admin-mfa.js) */
    if (window.sjMfaUser && window.sjStepup) { window.sjStepup(null); return false; }
    var pw = await mintaSandi();
    if (!pw) return false;
    try {
      await u.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(u.email, pw));
      await u.getIdToken(true);
      return true;
    } catch (e) {
      if (e.code === "auth/multi-factor-auth-required" && window.sjStepup) { window.sjStepup(null); return false; }
      toast(e.code === "auth/too-many-requests" ? "Terlalu banyak percobaan, coba lagi nanti" : "Sandi salah");
      return false;
    }
  }

  /* 6. Bungkus semua aksi sensitif: step-up + audit */
  // Aksi uang sudah dipindah ke Worker (patch-admin-worker.js). Sisanya masih langsung ke Firestore.
  var KRITIS = ["blokir", "cabut", "setuju", "koreksiNama", "izinRek", "hapusUlasan", "hapus"];
  KRITIS.forEach(function (n) {
    var f = window[n];
    if (typeof f !== "function") return;
    window[n] = async function () {
      var a = arguments;
      if (!(await segar())) return;
      try {
        await db.collection("auditklien").add({
          uid: auth.currentUser.uid, aksi: n,
          ref: String(a[0] == null ? "" : a[0]).slice(0, 60), at: Date.now()
        });
      } catch (e) { /* jangan blokir aksi jika audit gagal; rules akan menolak jika bukan admin */ }
      return f.apply(this, a);
    };
  });

  /* 7. Sandi admin minimal 12 karakter saat ubah sandi */
  var _ss = window.simpanSandi;
  if (typeof _ss === "function") {
    window.simpanSandi = function () {
      var b = document.getElementById("pw2");
      if (b && b.value.length < SANDI_MIN) { toast("Sandi admin minimal " + SANDI_MIN + " karakter"); return; }
      return _ss.apply(this, arguments);
    };
  }
})();
