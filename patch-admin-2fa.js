/* patch-admin-2fa.js  (versi 1)
   Verifikasi 2 langkah (kode 6 angka dari aplikasi Authenticator) untuk portal admin. Hanya aktif di admin.html (window.SJ_ADMIN).
   Urutan di admin.html: patch-admin-fix.js, patch-admin-security.js, admin-sesi.js, patch-admin-2fa.js, patch-biaya-tarik.js
   Penjaga sebenarnya ada di worker.js (cekAdmin) dan firestore.rules (mfaOk). Berkas ini hanya layar daftar dan verifikasi,
   serta menyediakan window.sjMfaUser dan window.sjStepup yang sudah dipanggil patch-admin-security.js.
   Aturan berlaku bila dokumen adm2fa/_cfg berisi wajib = true (dibuat manual di Firebase Console). Sebelum itu admin hanya
   ditawari tombol "Aktifkan 2 langkah" dan tidak ada yang diblokir. */
(function () {
  if (!window.SJ_ADMIN || typeof firebase === "undefined") return;
  var auth = firebase.auth();
  var ST = {authAt: 0, ok: false, tokLama: "", tokAt: 0, next: 0, daftar: false, sibuk: false, warned: false};
  var $ = function (i) { return document.getElementById(i); };
  var tx = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return {"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]; }); };
  var kabar = function (m) { try { toast(m); } catch (e) { alert(m); } };

  /* ---------- panggilan ke Worker ---------- */
  async function api(path, body) {
    var u = auth.currentUser;
    if (!u) throw new Error("Masuk dulu.");
    var gw = window.GW_URL || "";
    if (!gw) { var e0 = new Error("Alamat server pembayaran belum diatur (gw.js)."); e0.kode = 0; throw e0; }
    var tk = await u.getIdToken();
    var opsi = {method: "POST", headers: {"Content-Type": "application/json", Authorization: "Bearer " + tk}, body: JSON.stringify(body || {})};
    if (window.AbortSignal && AbortSignal.timeout) opsi.signal = AbortSignal.timeout(20000);
    var r = await fetch(gw + path, opsi);
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok) { var e = new Error(j.error || "Gagal (" + r.status + ")"); e.kode = r.status; throw e; }
    return j;
  }
  /* Aksi yang butuh login baru (maks 15 menit): bila ditolak 401, minta sandi lagi lalu coba sekali lagi */
  async function apiBaru(path, body) {
    try { return await api(path, body); }
    catch (e) {
      if (e.kode !== 401) throw e;
      if (!(await reauth())) throw new Error("Konfirmasi sandi dibatalkan.");
      return await api(path, body);
    }
  }

  /* ---------- masukkan sandi lagi (atau Google) ---------- */
  function mintaSandi() {
    return new Promise(function (res) {
      var o = document.createElement("div");
      o.style.cssText = "position:fixed;inset:0;background:rgba(5,14,39,.6);z-index:100100;display:flex;align-items:center;justify-content:center;padding:16px";
      o.innerHTML = '<div style="background:var(--card,#fff);color:var(--ink,#111);border-radius:16px;padding:18px;width:100%;max-width:360px"><b style="font-size:17px">Konfirmasi keamanan</b><div class="mute" style="margin:6px 0 4px">Masukkan kata sandi admin.</div><input type="password" id="a2_pw" autocomplete="current-password" placeholder="Kata sandi"><div style="display:flex;gap:8px;margin-top:10px"><button class="btn o" id="a2_x" style="flex:1">Batal</button><button class="btn y" id="a2_ok" style="flex:1">Konfirmasi</button></div></div>';
      document.body.appendChild(o);
      var i = o.querySelector("#a2_pw"); i.focus();
      var done = function (v) { o.remove(); res(v); };
      o.querySelector("#a2_x").onclick = function () { done(null); };
      o.querySelector("#a2_ok").onclick = function () { done(i.value || null); };
      i.onkeydown = function (e) { if (e.key === "Enter") done(i.value || null); };
    });
  }
  async function reauth() {
    var u = auth.currentUser;
    if (!u) return false;
    var ada = function (p) { return (u.providerData || []).some(function (x) { return x.providerId === p; }); };
    try {
      if (ada("password")) {
        var pw = await mintaSandi();
        if (!pw) return false;
        await u.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(u.email, pw));
      } else if (ada("google.com")) {
        await u.reauthenticateWithPopup(new firebase.auth.GoogleAuthProvider());
      } else { kabar("Keluar lalu masuk lagi untuk aksi ini"); return false; }
      await u.getIdToken(true);
      return true;
    } catch (e) {
      if (e.code === "auth/popup-closed-by-user" || e.code === "auth/cancelled-popup-request") return false;
      kabar(e.code === "auth/too-many-requests" ? "Terlalu banyak percobaan, coba lagi nanti" : "Verifikasi gagal. Periksa sandi Anda");
      return false;
    }
  }

  /* ---------- tampilan ---------- */
  function lapis(html) {
    var o = $("a2fa");
    if (!o) {
      o = document.createElement("div"); o.id = "a2fa";
      o.style.cssText = "position:fixed;inset:0;z-index:100050;background:rgba(5,14,39,.9);display:flex;padding:16px;overflow:auto";
      document.body.appendChild(o);
    }
    o.innerHTML = '<div style="background:var(--card,#fff);color:var(--ink,#111);border-radius:16px;padding:20px;width:100%;max-width:380px;margin:auto">' + html + "</div>";
    return o;
  }
  function tutup() { var o = $("a2fa"); if (o) o.remove(); ST.daftar = false; }
  function chip(on) {
    var c = $("a2chip");
    if (!on) { if (c) c.remove(); return; }
    if (c) return;
    c = document.createElement("button"); c.id = "a2chip"; c.className = "btn o"; c.textContent = "🔐 Aktifkan 2 langkah";
    c.style.cssText = "position:fixed;left:12px;bottom:calc(76px + env(safe-area-inset-bottom,0px));width:auto;padding:8px 12px;font-size:13px;z-index:9000;background:var(--card,#fff)";
    c.onclick = function () { tampilDaftar(false); };
    document.body.appendChild(c);
  }
  var salin = function (t, pesan) {
    try { navigator.clipboard.writeText(t).then(function () { kabar(pesan); }, function () { prompt("Salin teks ini:", t); }); }
    catch (e) { prompt("Salin teks ini:", t); }
  };
  async function catatTerverifikasi() {
    var u = auth.currentUser; if (!u) return;
    var tr = await u.getIdTokenResult();
    ST.ok = true; ST.tokLama = tr.token; ST.tokAt = Date.parse(tr.authTime); ST.authAt = ST.tokAt;
  }

  /* Layar verifikasi saat masuk */
  function tampilVerif(bisaLewat) {
    var cad = false;
    lapis('<b style="font-size:18px">🔐 Verifikasi 2 langkah</b>' +
      '<div class="mute" id="a2h" style="margin:6px 0 10px">Masukkan 6 angka dari aplikasi Authenticator di HP Anda.</div>' +
      '<input id="a2k" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="000000" style="text-align:center;font-size:22px;letter-spacing:6px">' +
      '<div id="a2e" style="color:#c0392b;font-size:13px;min-height:18px"></div>' +
      '<button class="btn y" id="a2ok">Verifikasi</button>' +
      '<button class="btn o" id="a2cad" style="margin-top:8px">Pakai kode cadangan</button>' +
      (bisaLewat ? '<button class="btn o" id="a2lw" style="margin-top:8px">Nanti saja</button>' : "") +
      '<button class="btn o" id="a2out" style="margin-top:8px">Keluar</button>');
    var k = $("a2k"), e = $("a2e"), b = $("a2ok");
    k.focus();
    $("a2out").onclick = function () { auth.signOut(); };
    if ($("a2lw")) $("a2lw").onclick = function () { tutup(); };
    $("a2cad").onclick = function () {
      cad = !cad; k.value = ""; e.textContent = "";
      k.setAttribute("inputmode", cad ? "text" : "numeric"); k.setAttribute("autocomplete", cad ? "off" : "one-time-code");
      k.maxLength = cad ? 12 : 7; k.placeholder = cad ? "ABCDE-FGHIJ" : "000000";
      k.style.letterSpacing = cad ? "2px" : "6px"; k.style.fontSize = cad ? "18px" : "22px";
      $("a2h").textContent = cad ? "Masukkan salah satu kode cadangan Anda (sekali pakai)." : "Masukkan 6 angka dari aplikasi Authenticator di HP Anda.";
      $("a2cad").textContent = cad ? "Pakai kode Authenticator" : "Pakai kode cadangan";
      k.focus();
    };
    async function kirim() {
      var v = k.value.trim();
      if (!v) return;
      b.disabled = true; e.textContent = "";
      try {
        var r = await api("/admin/2fa/verifikasi", {kode: v});
        await catatTerverifikasi(); tutup();
        kabar("Verifikasi 2 langkah berhasil ✓");
        if (typeof r.sisaCadangan === "number" && r.sisaCadangan <= 2 && /[A-Za-z]/.test(v)) kabar("Kode cadangan tinggal " + r.sisaCadangan + ". Buat ulang lewat Firebase Console bila perlu.");
      } catch (x) { e.textContent = x.message; k.value = ""; k.focus(); }
      b.disabled = false;
    }
    b.onclick = kirim;
    k.onkeydown = function (ev) { if (ev.key === "Enter") kirim(); };
  }

  /* Layar pendaftaran: kode rahasia, lalu kode dari aplikasi, lalu kode cadangan */
  function tampilDaftar(wajib) {
    ST.daftar = true;
    var tombolKeluar = wajib ? '<button class="btn o" id="a2out" style="margin-top:8px">Keluar</button>' : '<button class="btn o" id="a2x" style="margin-top:8px">Nanti saja</button>';
    var pasangKeluar = function () {
      if ($("a2out")) $("a2out").onclick = function () { auth.signOut(); };
      if ($("a2x")) $("a2x").onclick = function () { tutup(); };
    };
    lapis('<b style="font-size:18px">🔐 Aktifkan verifikasi 2 langkah</b>' +
      '<div class="mute" style="margin:8px 0 12px">' + (wajib ? "Akun admin wajib memakai verifikasi 2 langkah. " : "") +
      'Anda perlu aplikasi Authenticator di HP (Google Authenticator, Microsoft Authenticator, Authy, atau sejenisnya). Setelah aktif, setiap masuk ke portal admin Anda memasukkan kode 6 angka dari aplikasi itu selain sandi.</div>' +
      '<div id="a2e" style="color:#c0392b;font-size:13px;min-height:18px"></div>' +
      '<button class="btn y" id="a2go">Mulai</button>' + tombolKeluar);
    pasangKeluar();
    $("a2go").onclick = async function () {
      var g = $("a2go"); g.disabled = true; $("a2e").textContent = "";
      try { langkahKode(await apiBaru("/admin/2fa/mulai"), wajib); }
      catch (x) { $("a2e").textContent = x.message; g.disabled = false; }
    };
  }
  function langkahKode(d, wajib) {
    var rapi = d.secret.replace(/(.{4})/g, "$1 ").trim();
    lapis('<b style="font-size:18px">🔐 Hubungkan aplikasi Authenticator</b>' +
      '<ol class="mute" style="margin:8px 0 8px 18px;padding:0;line-height:1.5"><li>Buka aplikasi Authenticator, pilih tambah akun, lalu pilih <b>masukkan kunci setelan</b>.</li><li>Isi nama <b>SERBA JASA</b> dan kunci di bawah ini (jenis: berbasis waktu).</li><li>Ketik 6 angka yang muncul di aplikasi.</li></ol>' +
      '<div style="font-family:monospace;font-size:16px;font-weight:700;word-break:break-all;background:var(--bg,#f4f7f8);border:1px solid var(--line,#ddd);border-radius:12px;padding:12px;text-align:center">' + tx(rapi) + '</div>' +
      '<div style="display:flex;gap:8px;margin:8px 0"><button class="btn o" id="a2cp" style="flex:1">Salin kunci</button><a class="btn o" href="' + tx(d.uri) + '" style="flex:1;text-align:center;text-decoration:none;box-sizing:border-box">Buka aplikasi</a></div>' +
      '<input id="a2k" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="000000" style="text-align:center;font-size:22px;letter-spacing:6px">' +
      '<div id="a2e" style="color:#c0392b;font-size:13px;min-height:18px"></div>' +
      '<button class="btn y" id="a2ok">Aktifkan</button>' +
      (wajib ? '<button class="btn o" id="a2out" style="margin-top:8px">Keluar</button>' : '<button class="btn o" id="a2x" style="margin-top:8px">Nanti saja</button>'));
    if ($("a2out")) $("a2out").onclick = function () { auth.signOut(); };
    if ($("a2x")) $("a2x").onclick = function () { tutup(); };
    $("a2cp").onclick = function () { salin(d.secret, "Kunci disalin"); };
    var k = $("a2k"), b = $("a2ok"), e = $("a2e");
    async function kirim() {
      var v = k.value.trim();
      if (!v) return;
      b.disabled = true; e.textContent = "";
      try { langkahCadangan(await apiBaru("/admin/2fa/aktifkan", {kode: v})); }
      catch (x) { e.textContent = x.message; k.value = ""; k.focus(); b.disabled = false; }
    }
    b.onclick = kirim;
    k.onkeydown = function (ev) { if (ev.key === "Enter") kirim(); };
  }
  async function langkahCadangan(d) {
    window.sjMfaUser = true; chip(false);
    try { await catatTerverifikasi(); } catch (e) { /* periksa() akan menyusul */ }
    var daftar = d.cadangan.join("\n");
    lapis('<b style="font-size:18px">✅ 2 langkah aktif</b>' +
      '<div class="mute" style="margin:8px 0">Simpan kode cadangan ini di tempat aman (bukan di HP yang sama). Dipakai bila HP hilang atau Authenticator tidak bisa dibuka. <b>Tiap kode hanya sekali pakai dan tidak akan ditampilkan lagi.</b></div>' +
      '<div style="font-family:monospace;font-size:16px;font-weight:700;line-height:1.9;text-align:center;background:var(--bg,#f4f7f8);border:1px solid var(--line,#ddd);border-radius:12px;padding:10px">' + d.cadangan.map(tx).join("<br>") + '</div>' +
      '<button class="btn o" id="a2cp" style="margin-top:8px">Salin semua kode</button>' +
      '<label style="display:flex;gap:10px;align-items:center;margin:12px 0"><input type="checkbox" id="a2cb" style="width:auto;margin:0"><span class="mute">Saya sudah menyimpan kode cadangan</span></label>' +
      '<button class="btn y" id="a2fin" disabled>Selesai</button>');
    $("a2cp").onclick = function () { salin(daftar, "Kode cadangan disalin"); };
    $("a2cb").onchange = function () { $("a2fin").disabled = !this.checked; };
    $("a2fin").onclick = function () { tutup(); kabar("Verifikasi 2 langkah aktif ✓"); };
  }

  /* ---------- pemeriksaan otomatis tiap login ---------- */
  async function periksa() {
    var u = auth.currentUser;
    if (!u || ST.sibuk || Date.now() < ST.next) return;
    if (!(typeof UD !== "undefined" && UD && UD.role === "admin")) return;
    var tr;
    try { tr = await u.getIdTokenResult(); } catch (e) { return; }
    var at = Date.parse(tr.authTime);
    if (ST.authAt === at) { if (ST.ok) { ST.tokLama = tr.token; ST.tokAt = at; } return; }
    if (ST.daftar) { ST.authAt = at; return; }   // sedang mendaftar; jangan ganggu
    ST.sibuk = true;
    var punyaLama = ST.ok && ST.tokLama;
    var lama = ST.tokLama;
    ST.authAt = at; ST.ok = false;
    try {
      if (punyaLama) {   // sandi baru saja dimasukkan lagi: pindahkan status terverifikasi dari token lama tanpa meminta kode
        try { await api("/admin/2fa/lanjut", {lama: lama}); ST.ok = true; ST.tokLama = tr.token; ST.tokAt = at; tutup(); return; }
        catch (e) { /* gagal: lanjut ke pemeriksaan biasa */ }
      }
      var s = await api("/admin/2fa/status");
      window.sjMfaUser = !!(s.wajib || s.aktif);
      if (s.terverifikasi) { ST.ok = true; ST.tokLama = tr.token; ST.tokAt = at; tutup(); chip(false); return; }
      if (s.aktif) { chip(false); tampilVerif(!s.wajib); return; }
      if (s.wajib) { tampilDaftar(true); return; }
      chip(true);
    } catch (e) {
      ST.authAt = 0;                                   // coba lagi nanti
      ST.next = Date.now() + (e.kode === 403 ? 600000 : 20000);
      if (e.kode !== 403 && !ST.warned) { ST.warned = true; kabar("Server verifikasi 2 langkah tidak dapat dihubungi"); }
    } finally { ST.sibuk = false; }
  }

  /* Dipanggil patch-admin-security.js saat login sudah lebih dari 10 menit dan aksi sensitif akan dijalankan */
  /* patch-admin-security.js memanggilnya tanpa menunggu hasil, jadi ketukan ganda dijadikan satu proses (satu kotak sandi saja) */
  var langkahJalan = null;
  window.sjStepup = function () {
    if (langkahJalan) return langkahJalan;
    langkahJalan = (async function () {
      var ok = await reauth();
      if (!ok) return false;
      ST.next = 0; await periksa();
      if (ST.ok) kabar("Sandi benar ✓ Ulangi aksi tadi.");
      return ST.ok;
    })().then(function (v) { langkahJalan = null; return v; }, function (e) { langkahJalan = null; throw e; });
    return langkahJalan;
  };

  auth.onAuthStateChanged(function (u) {
    if (u) return;
    ST.authAt = 0; ST.ok = false; ST.tokLama = ""; ST.tokAt = 0; ST.next = 0; ST.daftar = false; ST.warned = false;
    window.sjMfaUser = false;
    var o = $("a2fa"); if (o) o.remove();
    chip(false);
  });
  setInterval(function () { periksa().catch(function () {}); }, 2000);
})();
