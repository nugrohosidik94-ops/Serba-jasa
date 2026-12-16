/* SERBA JASA - Panggil ojek (tahap 1, aplikasi terbuka). Idempotent.
   Pencari: tombol "Cari ojek sekarang" -> titik jemput + tujuan + tarif -> permintaan ke driver di sekitar.
   Driver (akun yang punya jasa Ojek, tidak libur, nego aktif): posisi dibaca dari GPS HP sendiri (tidak disimpan),
   permintaan dalam 1 km langsung muncul, 1-3 km muncul setelah 15 detik. Yang menerima pertama yang dapat
   (dijaga rules). Setelah itu pesanan dibuat dengan alur yang sudah ada.
   Butuh tambahan firestore.rules (lihat rules-ojekreq.txt). Muat paling akhir. */
(function () {
  "use strict";
  try {
    if (window.__ojekPanggil) return;
    var DASAR = 8000, PERKM = 2500, FAKTOR = 1.3;      /* tarif saran untuk permintaan */
    var R1 = 1, R2 = 3, TUNDA2 = 15000;                /* radius (km) dan tunda untuk ring kedua */
    var TTL_REQ = 180000, TTL_LIHAT = 90000, TUNGGU = 120000;
    var q = function (s) { return document.querySelector(s); };
    var b3 = function (x) { return Math.round(x * 1000) / 1000; };
    var depan = function (s) { return String(s || "").trim().split(/\s+/)[0].slice(0, 30); };
    var tarifSaran = function (d) { return Math.max(DASAR, Math.round((DASAR + PERKM * d) / 500) * 500); };

    function bunyi() {
      try {
        var C = window.AudioContext || window.webkitAudioContext, c = new C(), o = c.createOscillator(), g = c.createGain();
        o.connect(g); g.connect(c.destination); o.frequency.value = 880; g.gain.value = 0.15;
        o.start(); setTimeout(function () { o.stop(); c.close(); }, 450);
      } catch (_) {}
      try { if (navigator.vibrate) navigator.vibrate([300, 150, 300]); } catch (_) {}
    }
    function ikon(e) {
      return L.divIcon({
        html: '<div style="width:36px;height:36px;line-height:32px;font-size:22px;text-align:center;border-radius:50%;background:#fff;border:3px solid #194ac8;box-shadow:0 2px 8px rgba(0,0,0,.3)">' + e + "</div>",
        className: "", iconSize: [36, 36], iconAnchor: [18, 18]
      });
    }

    /* ======================= SISI DRIVER ======================= */
    var D = { on: false, watch: null, unsub: null, t0: 0, pos: null, req: {}, seen: {}, ign: {}, shown: null, libur: false, uid: null, unL: null };

    function jasaOjek() {
      if (typeof U === "undefined" || !U || typeof J === "undefined") return null;
      return J.find(function (j) { return j.uid === U.uid && j.k === "Ojek" && j.nego !== false; }) || null;
    }
    function layak() { return !!(U && UD && jasaOjek() && !D.libur); }

    function kandidat() {
      if (!D.pos || !U) return null;
      var now = Date.now(), best = null;
      Object.keys(D.req).forEach(function (id) {
        var r = D.req[id];
        if (!r || r.st !== "cari" || r.cus === U.uid || D.ign[id] || now - r.at > TTL_REQ) return;
        var d = km(D.pos.la, D.pos.lo, r.la, r.lo);
        if (d > R2) return;
        if (!D.seen[id]) D.seen[id] = now;
        var tunda = d <= R1 ? 0 : TUNDA2;
        if (now - D.seen[id] < tunda || now - D.seen[id] > TTL_LIHAT + tunda) return;
        if (!best || d < best.d) best = { id: id, r: r, d: d };
      });
      return best;
    }
    function tutupBanner() { var b = q("#pjb"); if (b) b.remove(); D.shown = null; }
    function tampil() {
      var k = layak() ? kandidat() : null;
      if (!k) { if (D.shown) tutupBanner(); return; }
      if (D.shown === k.id && q("#pjb")) return;
      tutupBanner();
      D.shown = k.id;
      var b = document.createElement("div");
      b.id = "pjb";
      b.style.cssText = "position:fixed;left:8px;right:8px;top:8px;z-index:10000;background:#fff;color:#111;border:2px solid #194ac8;border-radius:14px;padding:12px;box-shadow:0 8px 28px rgba(0,0,0,.35)";
      b.innerHTML = '<b>🏍️ Permintaan ojek</b><div style="margin:6px 0">' + esc(k.r.cn || "Pencari") + " · <b>" + fk(k.d) + "</b> dari Anda · perjalanan ± " + fk(k.r.km) +
        "<br>Tarif <b>" + rp(k.r.h) + '</b></div><div style="display:flex;gap:8px"><button class="btn y" id="pjb_ok" style="flex:1">Terima</button><button class="btn o" id="pjb_no" style="flex:1">Abaikan</button></div>';
      document.body.appendChild(b);
      q("#pjb_ok").onclick = function () { terima(k.id); };
      q("#pjb_no").onclick = function () { D.ign[k.id] = 1; tutupBanner(); tampil(); };
      bunyi();
    }
    async function terima(id) {
      var j = jasaOjek();
      tutupBanner();
      if (!j) return;
      D.ign[id] = 1;
      try {
        await db.doc("ojekreq/" + id).update({ st: "diambil", drv: U.uid, jid: String(j.id), dn: depan(UD.nama) });
        toast("Permintaan Anda terima. Menunggu pencari mengonfirmasi...");
        pantau(id);
      } catch (e) { toast("Permintaan sudah diambil driver lain atau dibatalkan"); }
    }
    /* setelah pencari membuat pesanan (id sama), terima otomatis lewat fungsi bawaan */
    function pantau(id) {
      var selesai = false, un = null;
      var stop = function () { selesai = true; if (un) { un(); un = null; } };
      un = db.collection("pesanan").where("pen", "==", U.uid).where("at", "==", Number(id)).onSnapshot(function (s) {
        if (selesai) return;
        s.docs.forEach(function (d) {
          var o = d.data();
          if (o.st === "menunggu") { stop(); if (typeof ubahO === "function") ubahO(id, "diterima"); }
          else if (o.st) stop();
        });
      }, function () { stop(); });
      setTimeout(stop, 120000);
    }

    function mulai() {
      D.on = true; D.t0 = Date.now(); D.req = {};
      try {
        D.watch = navigator.geolocation.watchPosition(function (p) { D.pos = { la: p.coords.latitude, lo: p.coords.longitude }; tampil(); },
          function () {}, { enableHighAccuracy: true, maximumAge: 15000, timeout: 30000 });
      } catch (_) {}
      D.unsub = db.collection("ojekreq").where("at", ">", Date.now() - TTL_REQ).onSnapshot(function (s) {
        D.req = {}; s.docs.forEach(function (d) { D.req[d.id] = d.data(); }); tampil();
      }, function (e) { console.warn("ojekreq", e); });
    }
    function henti() {
      D.on = false;
      try { if (D.watch != null) navigator.geolocation.clearWatch(D.watch); } catch (_) {}
      D.watch = null;
      if (D.unsub) { D.unsub(); D.unsub = null; }
      D.req = {}; D.pos = null; tutupBanner();
    }
    function cek() {
      try {
        var uid = (typeof U !== "undefined" && U) ? U.uid : null;
        if (uid !== D.uid) {
          if (D.unL) { D.unL(); D.unL = null; }
          henti(); D.libur = false; D.uid = uid; D.seen = {}; D.ign = {};
          if (uid) D.unL = db.doc("libur/" + uid).onSnapshot(function (s) { D.libur = s.exists; }, function () {});
        }
        var l = layak();
        if (l && !D.on) mulai();
        else if (!l && D.on) henti();
        else if (l && D.on && Date.now() - D.t0 > 600000) { henti(); mulai(); }
        tampil();
      } catch (e) { console.warn("patch-ojek-panggil", e); }
    }
    setInterval(cek, 4000);

    /* ======================= SISI PENCARI ======================= */
    var P = null;   /* state permintaan yang sedang dibuat */

    function tutupPanggil(batal) {
      if (!P) return;
      var p = P; P = null;
      if (p.timer) clearTimeout(p.timer);
      if (p.unsub) p.unsub();
      if (batal && p.rid && !p.selesai) db.doc("ojekreq/" + p.rid).update({ st: "batal" }).catch(function () {});
      try { if (p.m1) p.m1.remove(); if (p.m2) p.m2.remove(); } catch (_) {}
      var o = q("#pjk"); if (o) o.remove();
    }
    function buatPeta(id, awal, onSet, emoji) {
      var el = q(id);
      if (typeof L === "undefined") { el.innerHTML = '<p class="mute" style="padding:12px">Peta gagal dimuat. Periksa koneksi internet.</p>'; return null; }
      var m = L.map(el).setView(awal || [-7.48, 110.22], awal ? 15 : 13), mk = null;
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(m);
      var set = function (la, lo, geser) {
        if (!mk) { mk = L.marker([la, lo], { draggable: true, icon: ikon(emoji) }).addTo(m); mk.on("dragend", function (e) { var p = e.target.getLatLng(); set(p.lat, p.lng); }); }
        else mk.setLatLng([la, lo]);
        if (geser) m.setView([la, lo], 16);
        onSet(la, lo);
      };
      m.on("click", function (e) { set(e.latlng.lat, e.latlng.lng); });
      m.set = set;
      if (awal) set(awal[0], awal[1]);
      setTimeout(function () { try { m.invalidateSize(); } catch (_) {} }, 250);
      return m;
    }
    function infoTarif() {
      var e = q("#pjinfo"); if (!e || !P) return;
      if (!P.pick || !P.tuj) { e.textContent = "Tandai titik jemput dan tujuan di peta."; return; }
      P.km = km(P.pick.la, P.pick.lo, P.tuj.la, P.tuj.lo) * FAKTOR;
      var s = tarifSaran(P.km);
      e.textContent = "Jarak perjalanan ± " + fk(P.km) + " · tarif saran " + rp(s);
      var h = q("#pjh"); if (h && !h.dataset.manual) h.value = s;
    }

    window.panggilOjek = function () {
      if (typeof U === "undefined" || !U || !UD) { toast("Masuk dulu untuk memanggil ojek"); return; }
      if (q("#pjk")) return;
      P = { pick: null, tuj: null, km: 0 };
      var o = document.createElement("div");
      o.id = "pjk";
      o.style.cssText = "position:fixed;inset:0;z-index:9999;background:rgba(10,20,45,.55);overflow:auto";
      o.innerHTML = '<div style="background:var(--bg,#f2f6fe);color:var(--ink,#111);margin:0 auto;max-width:560px;min-height:100%;padding:16px"><div class="row"><h2 style="margin:0">Panggil ojek</h2><button class="btn s o" id="pjk_x">Tutup</button></div><div id="pjk_b">' +
        '<label class="mute">Titik jemput (ketuk peta atau geser penanda)</label><div id="pjm1" style="height:200px;border-radius:12px;margin:6px 0"></div>' +
        '<div class="row" style="margin-bottom:8px"><span class="mute" id="pjt1">Belum dipilih</span><button class="btn s o" id="pjk_gps">📍 Lokasi saya</button></div>' +
        '<input id="pjd" maxlength="80" placeholder="Patokan titik jemput, mis. depan toko">' +
        '<label class="mute">Titik tujuan (ketuk peta atau geser penanda)</label><div id="pjm2" style="height:200px;border-radius:12px;margin:6px 0"></div>' +
        '<div class="mute" id="pjt2" style="margin-bottom:8px">Belum dipilih</div><input id="pjx" maxlength="80" placeholder="Nama tempat atau alamat tujuan">' +
        '<div class="mute" id="pjinfo" style="margin:6px 0"></div><label class="mute">Tarif yang Anda tawarkan (Rp)</label><input id="pjh" type="number" inputmode="numeric">' +
        '<button class="btn y" id="pjgo" style="width:100%;margin-top:8px">Cari ojek sekarang</button></div></div>';
      document.body.appendChild(o);
      q("#pjk_x").onclick = function () { tutupPanggil(true); };
      q("#pjh").addEventListener("input", function (e) { e.target.dataset.manual = "1"; });
      var awal = (typeof UP !== "undefined" && UP) ? [UP.la, UP.lo] : null;
      P.m1 = buatPeta("#pjm1", awal, function (la, lo) { P.pick = { la: la, lo: lo }; q("#pjt1").textContent = "Titik jemput dipilih ✓"; infoTarif(); }, "📍");
      P.m2 = buatPeta("#pjm2", null, function (la, lo) { P.tuj = { la: la, lo: lo }; q("#pjt2").textContent = "Titik tujuan dipilih ✓"; infoTarif(); }, "🏁");
      var gps = function () {
        if (!navigator.geolocation) { toast("Perangkat tidak mendukung lokasi"); return; }
        navigator.geolocation.getCurrentPosition(function (p) { if (P && P.m1) P.m1.set(p.coords.latitude, p.coords.longitude, true); },
          function (e) { toast(e.code === 1 ? "Izin lokasi ditolak. Aktifkan izin lokasi." : "Lokasi tidak tersedia"); }, { enableHighAccuracy: true, timeout: 15000 });
      };
      q("#pjk_gps").onclick = gps;
      if (!awal) gps();
      q("#pjgo").onclick = kirim;
      infoTarif();
    };

    async function kirim() {
      if (!P) return;
      var txt = q("#pjx").value.trim(), det = q("#pjd").value.trim(), h = Math.round(+q("#pjh").value);
      if (!P.pick) { toast("Tandai titik jemput di peta"); return; }
      if (!P.tuj) { toast("Tandai titik tujuan di peta"); return; }
      if (txt.length < 3) { toast("Isi nama tempat atau alamat tujuan"); return; }
      if (!(h >= 1000 && h <= 1000000)) { toast("Isi tarif yang valid"); return; }
      var id = Date.now(), rid = String(id), pick = P.pick, tuj = P.tuj, jarak = +P.km.toFixed(1);
      var data = { id: id, cus: U.uid, cn: depan(UD.nama) || "Pencari", la: b3(pick.la), lo: b3(pick.lo), tla: b3(tuj.la), tlo: b3(tuj.lo), km: jarak, h: h, st: "cari", at: id };
      try { await db.doc("ojekreq/" + rid).set(data); } catch (e) { toast(err(e)); return; }
      P.rid = rid;
      var b = q("#pjk_b");
      b.innerHTML = '<div style="text-align:center;padding:40px 8px"><div style="font-size:48px">🏍️</div><h3>Mencari ojek di sekitar Anda...</h3><p class="mute">Tarif ' + rp(h) + " · perjalanan ± " + fk(jarak) +
        '</p><p class="mute">Jangan tutup aplikasi sampai ada ojek yang menerima.</p><button class="btn o" id="pjk_batal">Batalkan</button></div>';
      q("#pjk_batal").onclick = function () { tutupPanggil(true); toast("Permintaan dibatalkan"); };
      var p = P, dibuat = false;
      p.timer = setTimeout(function () {
        if (P !== p || p.selesai) return;
        tutupPanggil(true);
        toast("Belum ada ojek yang menerima. Coba lagi atau naikkan tarif.");
      }, TUNGGU);
      p.unsub = db.doc("ojekreq/" + rid).onSnapshot(async function (s) {
        var r = s.data();
        if (!r || P !== p || dibuat || r.st !== "diambil") return;
        dibuat = true; p.selesai = true;
        try {
          await buatPesanan(r, pick, tuj, det, txt);
          tutupPanggil(false);
          if (typeof S !== "undefined") { if (S.role !== "c" && typeof setRole === "function") setRole("c"); S.tab = "pesanan"; S.det = null; }
          toast("Ojek ditemukan: " + (r.dn || "driver") + ". Menunggu konfirmasi.");
          if (typeof render === "function") render();
        } catch (e) { tutupPanggil(false); toast(err(e)); }
      }, function () {});
    }

    async function buatPesanan(r, pick, tuj, det, txt) {
      var j = J.find(function (x) { return String(x.id) === String(r.jid); });
      if (!j) { var d = await db.doc("jasa/" + r.jid).get(); j = d.exists ? d.data() : null; }
      if (!j) throw new Error("Jasa driver tidak ditemukan");
      var id = r.id, now = new Date(), p2 = function (n) { return String(n).padStart(2, "0"); };
      await db.doc("pesanan/" + id).set({
        id: id, jid: String(j.id), jn: j.n, h: r.h, pen: r.drv, pn: j.p, cus: U.uid, cn: UD.nama, hp: UD.hp || "",
        alamat: ("Jemput: " + (det || "titik di peta") + " → Tujuan: " + txt).slice(0, 200),
        jadwal: hariIni() + " " + p2(now.getHours()) + ":" + p2(now.getMinutes()),
        catatan: ("Ojek panggil | Jarak ±" + fk(r.km) + " | Tujuan peta: " + tuj.la.toFixed(5) + "," + tuj.lo.toFixed(5)).slice(0, 200),
        st: "menunggu", at: id, la: pick.la, lo: pick.lo, ob: "c", nh: [{ b: "c", h: r.h, t: id }]
      });
    }

    /* tombol di beranda */
    if (typeof window.homeView === "function") {
      var _hv = window.homeView;
      window.homeView = function () {
        var h = _hv.apply(this, arguments);
        if (typeof h !== "string" || h.indexOf("panggilOjek") >= 0) return h;
        var tombol = '<button class="btn y" style="width:100%;margin:12px 0 4px" onclick="panggilOjek()">🏍️ Cari ojek sekarang</button>';
        var r = /<div class="sb"[^>]*>[\s\S]*?<\/div>/;
        return r.test(h) ? h.replace(r, function (m) { return m + tombol; }) : tombol + h;
      };
      try { render(); } catch (_) {}
    }

    window.__ojekPanggil = { kandidat: kandidat, D: D, tarifSaran: tarifSaran, buatPesanan: buatPesanan };
  } catch (e) { console.warn("patch-ojek-panggil", e); }
})();
