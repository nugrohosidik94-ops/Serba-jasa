/* patch-telepon.js — telepon suara di dalam pesanan yang masih aktif (status "diterima").
   Suara langsung antar HP (WebRTC). Firestore hanya dipakai untuk menyambungkan: panggilan/{idPesanan}
   (perlu blok aturan "panggilan" di firestore.rules). Nomor HP tidak diperlihatkan. */
(function () {
  "use strict";
  if (window.SJ_ADMIN || window.__sjTel) return;
  window.__sjTel = true;

  var ICE = { iceServers: [{ urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }] };
  var BATAS = 45000;         // lama berdering
  var SUB = {};              // id pesanan -> fungsi berhenti memantau
  var P = null;              // panggilan yang sedang berlangsung di HP ini
  var SUDAH = {};            // sid yang sudah ditutup/ditolak di HP ini

  function daftar() {
    var a = [].concat(typeof OM !== "undefined" && OM ? OM : [], typeof OI !== "undefined" && OI ? OI : []);
    return a.filter(function (o) { return o && o.st === "diterima" && U && (o.cus === U.uid || o.pen === U.uid); });
  }
  function cari(id) { return daftar().filter(function (o) { return String(o.id) === String(id); })[0] || null; }
  function lawan(o) { return o.cus === U.uid ? { uid: o.pen, nama: o.pn || "Penyedia" } : { uid: o.cus, nama: o.cn || "Pelanggan" }; }
  function ref(id) { return db.doc("panggilan/" + id); }

  // ---- layar panggilan
  function layar(judul, ket, tombol) {
    var e = document.getElementById("sjtel");
    if (!e) {
      e = document.createElement("div");
      e.id = "sjtel";
      e.style.cssText = "position:fixed;inset:0;z-index:10050;background:#0b1b45;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;text-align:center";
      document.body.appendChild(e);
    }
    e.innerHTML = '<div style="font-size:56px">📞</div><div style="font-size:24px;font-weight:800">' + esc(judul) + '</div><div id="sjtel_k" style="opacity:.85">' + esc(ket) + '</div><div id="sjtel_b" style="display:flex;gap:14px;margin-top:18px"></div>';
    tombol.forEach(function (t) {
      var b = document.createElement("button");
      b.textContent = t[0];
      b.style.cssText = "border:0;border-radius:999px;padding:14px 26px;font-size:16px;font-weight:700;color:#fff;background:" + t[1];
      b.onclick = t[2];
      document.getElementById("sjtel_b").appendChild(b);
    });
  }
  function ket(t) { var e = document.getElementById("sjtel_k"); if (e) e.textContent = t; }

  // ---- nada dering
  var nada = null, ctx = null;
  function dering() {
    var bip = function () {
      try {
        if (navigator.vibrate) navigator.vibrate([400, 200, 400]);
        ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = 880; g.gain.value = 0.2; o.connect(g); g.connect(ctx.destination);
        o.start(); o.stop(ctx.currentTime + 0.6);
      } catch (_) {}
    };
    bip(); nada = setInterval(bip, 1800);
  }
  function diam() { if (nada) { clearInterval(nada); nada = null; } try { if (navigator.vibrate) navigator.vibrate(0); } catch (_) {} }

  // ---- koneksi suara
  async function mikrofon() {
    if (!navigator.mediaDevices || !window.RTCPeerConnection) throw new Error("Perangkat tidak mendukung telepon.");
    try { return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch (_) { throw new Error("Izin mikrofon ditolak. Aktifkan izin mikrofon untuk Serba Jasa."); }
  }
  function sambungan(x) {
    var pc = new RTCPeerConnection(ICE);
    x.pc = pc;
    x.mik.getTracks().forEach(function (t) { pc.addTrack(t, x.mik); });
    pc.ontrack = function (e) {
      if (!x.audio) { x.audio = document.createElement("audio"); x.audio.autoplay = true; document.body.appendChild(x.audio); }
      x.audio.srcObject = e.streams[0];
      x.audio.play().catch(function () {});
    };
    pc.onconnectionstatechange = function () {
      if (P !== x) return;
      var s = pc.connectionState;
      if (s === "connected") {
        if (!x.mulai) {
          x.mulai = Date.now(); clearTimeout(x.batas);
          x.jam = setInterval(function () {
            var d = Math.floor((Date.now() - x.mulai) / 1000);
            ket("Tersambung " + Math.floor(d / 60) + ":" + String(d % 60).padStart(2, "0"));
          }, 1000);
        }
      } else if (s === "failed") akhiri(true, "Suara tidak tersambung. Coba lagi dengan jaringan atau Wi-Fi lain.");
    };
    return pc;
  }
  function lengkap(pc) { // tunggu daftar alamat jaringan terkumpul (maks 3 detik)
    return new Promise(function (ok) {
      if (pc.iceGatheringState === "complete") return ok();
      var t = setTimeout(ok, 3000);
      pc.addEventListener("icegatheringstatechange", function () { if (pc.iceGatheringState === "complete") { clearTimeout(t); ok(); } });
    });
  }

  function akhiri(kabari, pesanToast) {
    var x = P; if (!x) return;
    P = null; SUDAH[x.sid] = 1; diam();
    clearTimeout(x.batas); clearInterval(x.jam);
    try { if (x.pc) x.pc.close(); } catch (_) {}
    try { if (x.mik) x.mik.getTracks().forEach(function (t) { t.stop(); }); } catch (_) {}
    if (x.audio) x.audio.remove();
    var e = document.getElementById("sjtel"); if (e) e.remove();
    if (kabari) ref(x.id).update({ st: "selesai" }).catch(function () {});
    if (pesanToast) toast(pesanToast);
  }
  var tutupBtn = ["Akhiri", "#dc2626", function () { akhiri(true); }];

  // ---- menelepon
  window.sjTelepon = async function (id) {
    if (P) return;
    var o = cari(id);
    if (!o) { toast("Telepon hanya tersedia saat pesanan masih aktif"); return; }
    var l = lawan(o), x = P = { id: String(o.id), sid: U.uid.slice(0, 6) + Date.now(), peran: "penelepon" };
    layar(l.nama, "Menyiapkan...", [tutupBtn]);
    try {
      x.mik = await mikrofon();
      if (P !== x) { x.mik.getTracks().forEach(function (t) { t.stop(); }); return; }
      var pc = sambungan(x);
      await pc.setLocalDescription(await pc.createOffer());
      await lengkap(pc);
      if (P !== x) return;
      await ref(x.id).set({ sid: x.sid, dari: U.uid, ke: l.uid, st: "dering", offer: pc.localDescription.sdp, at: Date.now() });
      if (P !== x) { ref(x.id).update({ st: "selesai" }).catch(function () {}); return; }
      ket("Memanggil...");
      x.batas = setTimeout(function () { if (P === x && !x.mulai) akhiri(true, "Tidak dijawab"); }, BATAS);
      if (typeof window.kirimNotif === "function") window.kirimNotif(l.uid, "chat", "📞 Panggilan suara. Buka aplikasi untuk menjawab.");
      pantau(o); ref(x.id).get().then(function (s) { masuk(x.id, s.exists ? s.data() : null); }).catch(function () {});
    } catch (e) {
      akhiri(false, e && e.code === "permission-denied" ? "Telepon belum aktif (aturan database belum dipasang)." : (e && e.message) || "Gagal menelepon");
    }
  };

  // ---- menjawab
  async function jawab(id, d) {
    var x = P; if (!x || x.sid !== d.sid || x.diproses) return;
    x.diproses = true; diam();
    var o = cari(id);
    layar(o ? lawan(o).nama : "Panggilan", "Menyambungkan...", [tutupBtn]);
    try {
      x.mik = await mikrofon();
      if (P !== x) { x.mik.getTracks().forEach(function (t) { t.stop(); }); return; }
      var pc = sambungan(x);
      await pc.setRemoteDescription({ type: "offer", sdp: d.offer });
      await pc.setLocalDescription(await pc.createAnswer());
      await lengkap(pc);
      if (P !== x) return;
      await ref(id).update({ st: "diangkat", answer: pc.localDescription.sdp });
      x.batas = setTimeout(function () { if (P === x && !x.mulai) akhiri(true, "Suara tidak tersambung. Coba jaringan lain."); }, 30000);
    } catch (e) { akhiri(true, (e && e.message) || "Gagal menjawab"); }
  }

  // ---- perubahan data panggilan
  function masuk(id, d) {
    if (!d || !U) return;
    if (P && P.id === id && d.sid === P.sid) {
      if (d.st === "selesai" || d.st === "tolak") { akhiri(false, d.st === "tolak" ? "Panggilan ditolak" : "Panggilan berakhir"); return; }
      if (P.peran === "penelepon" && d.st === "diangkat" && d.answer && P.pc && !P.pc.currentRemoteDescription && !P.menyambung) {
        P.menyambung = true; ket("Menyambungkan...");
        P.pc.setRemoteDescription({ type: "answer", sdp: d.answer }).catch(function () { akhiri(true, "Gagal menyambung"); });
      }
      return;
    }
    if (d.st !== "dering" || d.ke !== U.uid || SUDAH[d.sid] || Date.now() - d.at > BATAS) return;
    if (P) return; // sedang menelepon: biarkan berdering sampai waktunya habis
    var o = cari(id); if (!o) return;
    var x = P = { id: id, sid: d.sid, peran: "penerima" };
    layar(lawan(o).nama, "Panggilan suara masuk · " + (o.jn || ""), [
      ["Tolak", "#dc2626", function () { ref(id).update({ st: "tolak" }).catch(function () {}); akhiri(false); }],
      ["Terima", "#16a34a", function () { jawab(id, d); }]
    ]);
    dering();
    x.batas = setTimeout(function () { if (P === x && !x.diproses) akhiri(false, "Panggilan tak terjawab"); }, Math.max(1000, BATAS - (Date.now() - d.at)));
  }

  // ---- pantau hanya pesanan yang aktif
  function pantau(o) {
    var id = String(o.id);
    if (SUB[id]) return;
    var un = ref(id).onSnapshot(
      function (s) { masuk(id, s.exists ? s.data() : null); },
      function (e) { console.warn("telepon", e); delete SUB[id]; });
    SUB[id] = un;
  }
  var gagalSampai = {};
  setInterval(function () {
    try {
      if (typeof U === "undefined" || !U) { Object.keys(SUB).forEach(function (k) { SUB[k](); delete SUB[k]; }); akhiri(false); return; }
      var aktif = {};
      daftar().forEach(function (o) {
        var id = String(o.id); aktif[id] = 1;
        if (!SUB[id] && !(gagalSampai[id] > Date.now())) { gagalSampai[id] = Date.now() + 60000; pantau(o); }
      });
      Object.keys(SUB).forEach(function (k) { if (!aktif[k]) { SUB[k](); delete SUB[k]; delete gagalSampai[k]; } });
      if (P && !aktif[P.id]) akhiri(true, "Pesanan sudah tidak aktif, panggilan diakhiri");
    } catch (e) { console.warn("telepon", e); }
  }, 2000);

  // ---- tombol di kartu pesanan
  var _ak = window.aksi;
  if (typeof _ak === "function") {
    window.aksi = function (o, m) {
      var h = _ak.apply(this, arguments);
      try {
        if (m !== "a" && o && o.st === "diterima" && typeof h === "string")
          h += '<div class="row" style="margin-top:8px;justify-content:flex-start"><button class="btn s y" onclick="sjTelepon(\'' + o.id + '\')">📞 Telepon ' + (m === "c" ? "penyedia" : "pelanggan") + "</button></div>";
      } catch (_) {}
      return h;
    };
    try { render(); } catch (_) {}
  }
})();
