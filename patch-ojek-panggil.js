/* SERBA JASA - Ojek (v2, aplikasi terbuka). Idempotent. Muat paling akhir.
   Pencari: tombol "Cari ojek terdekat" ada di halaman kategori Ojek (bukan di beranda).
   Alur: SATU peta untuk titik jemput dan tujuan (ketuk peta, geser penanda, atau ketik dan pilih saran lokasi/jalan
   terdekat) -> daftar ojek beserta harga penyedia -> klik salah satu -> baru muncul kolom tawar harga (opsional)
   -> pesanan dibuat dengan alur pesanan yang sudah ada (penyedia terima/tolak/tawar balik, chat, bayar, dst).
   Tidak ada tarif tawaran di awal lagi. Tidak butuh perubahan firestore.rules (memakai koleksi pesanan yang sama).
   Peta: Leaflet + OpenStreetMap. Saran lokasi: Photon (cadangan Nominatim), keduanya dari OpenStreetMap.
   Sisi driver "permintaan siaran" (ojekreq) dipakai Delivery (patch-kategori.js): setelah toko menerima pesanan makanan,
   permintaan antar makanan dikirim ke ojek terdekat; yang menerima pertama mendapat pekerjaan, lalu pesanan ongkir dibuat. */
(function () {
  "use strict";
  try {
    if (window.__ojekPanggil) return;
    var DRIVER_SIARAN = true;     /* driver ojek menerima permintaan antar makanan dari Delivery (cn diawali "Makanan: ") */
    var FAKTOR = 1.3;                                  /* jarak jalan = jarak garis lurus x faktor */
    var R1 = 1, R2 = 3, TUNDA2 = 15000;                /* (alur lama) radius km dan tunda ring kedua */
    var TTL_REQ = 180000, TTL_LIHAT = 90000;
    var q = function (s) { return document.querySelector(s); };
    var b3 = function (x) { return Math.round(x * 1000) / 1000; };
    var depan = function (s) { return String(s || "").trim().split(/\s+/)[0].slice(0, 30); };

    /* harga penyedia untuk satu perjalanan: tarif dasar (minimum) + tarif per km x jarak, dibulatkan 500 */
    function harga(j, jarak) {
      var dasar = Math.round(+j.h || 0), perkm = +j.bkm || 0;
      var v = Math.round((dasar + perkm * (jarak || 0)) / 500) * 500;
      return Math.max(dasar, v);
    }
    /* deskripsi ojek disimpan "Motor · AB 1234 XY · ..." oleh patch-ojek-tarif.js */
    function kendaraan(j) {
      var s = String(j.deskripsi || "").split(" · ");
      return /^(Motor|Mobil)$/i.test(s[0] || "") ? (s[0] + (s[1] ? " · " + s[1] : "")) : "";
    }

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

    /* ======================= SISI DRIVER (alur siaran lama, dimatikan) ======================= */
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
      var mk = String(k.r.cn || "").indexOf("Makanan: ") === 0;
      b.innerHTML = (mk
        ? '<b>🍽️ Antar makanan</b><div style="margin:6px 0">Ambil di toko <b>' + fk(k.d) + "</b> dari Anda · antar ± " + fk(k.r.km) + " · pemesan " + esc(String(k.r.cn).slice(9) || "Pencari")
        : '<b>🏍️ Permintaan ojek</b><div style="margin:6px 0">' + esc(k.r.cn || "Pencari") + " · <b>" + fk(k.d) + "</b> dari Anda · perjalanan ± " + fk(k.r.km)) +
        "<br>" + (mk ? "Ongkos tetap" : "Tarif") + " <b>" + rp(k.r.h) + '</b></div><div style="display:flex;gap:8px"><button class="btn y" id="pjb_ok" style="flex:1">Terima</button><button class="btn o" id="pjb_no" style="flex:1">Abaikan</button></div>';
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
      /* dibaca sebelum update: setelah diambil, permintaan hilang dari daftar */
      var mk = !!D.req[id] && String(D.req[id].cn || "").indexOf("Makanan: ") === 0;
      try {
        await db.doc("ojekreq/" + id).update({ st: "diambil", drv: U.uid, jid: String(j.id), dn: depan(UD.nama) });
        toast(mk ? "Antaran Anda terima. Menyiapkan pesanan..." : "Permintaan Anda terima. Menunggu pencari mengonfirmasi...");
        if (mk) jadiAntar(id, 0);
        pantau(id);
      } catch (e) { toast("Permintaan sudah diambil driver lain atau dibatalkan"); }
    }
    /* antar makanan: pesanan ongkir dibuat server, tidak menunggu HP pembeli */
    function jadiAntar(id, n) {
      U.getIdToken().then(function (tk) {
        return fetch("https://serba-jasa-push.nugrohosidik94.workers.dev/antar/jadi", {
          method: "POST", headers: { Authorization: "Bearer " + tk, "Content-Type": "application/json" }, body: JSON.stringify({ rid: id }) });
      }).then(function (r) { if (!r.ok) throw new Error("jadi " + r.status); })
        .catch(function () { if (n < 3) setTimeout(function () { jadiAntar(id, n + 1); }, 4000); });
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
        if (!DRIVER_SIARAN) { if (D.on) henti(); return; }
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

    /* ======================= PENCARI: PETA, SARAN LOKASI ======================= */
    var P = null;          /* state layar "Cari ojek" yang sedang terbuka */
    var cache = {};

    function gaya() {
      if (q("#pjstyle")) return;
      var s = document.createElement("style");
      s.id = "pjstyle";
      s.textContent =
        "#pjk .pjw{position:relative;margin-bottom:8px}#pjk .pjw input{margin:0}" +
        "#pjk input.pjon{border-color:#194ac8!important;box-shadow:0 0 0 2px rgba(25,74,200,.25)}" +
        "#pjk .pjs{position:absolute;left:0;right:0;top:100%;margin-top:4px;z-index:1200;background:var(--card,#fff);color:var(--ink,#111);border:1px solid var(--line,#d5ddef);border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.2);max-height:260px;overflow:auto;display:none}" +
        "#pjk .pjs.on{display:block}" +
        "#pjk .pjs .it{padding:10px 12px;border-bottom:1px solid var(--line,#e5eaf5);cursor:pointer}#pjk .pjs .it:last-child{border-bottom:0}" +
        "#pjk .pjs .it b{display:block;font-size:14px}#pjk .pjs .it span{font-size:12px;opacity:.7}" +
        "#pjk .pjs .kosong{padding:10px 12px;font-size:13px;opacity:.7}" +
        "#pjk .pjm{display:flex;gap:8px;margin:2px 0 8px;align-items:center}#pjk .pjm .mute{flex:0 0 auto}";
      document.head.appendChild(s);
    }

    async function ambil(url) {
      var c = new AbortController(), t = setTimeout(function () { c.abort(); }, 8000);
      try {
        var r = await fetch(url, { signal: c.signal });
        if (!r.ok) throw new Error("HTTP " + r.status);
        return await r.json();
      } finally { clearTimeout(t); }
    }
    function dariPhoton(js) {
      return ((js && js.features) || []).map(function (f) {
        var p = f.properties || {}, c = (f.geometry && f.geometry.coordinates) || [];
        if (c.length < 2 || (p.countrycode && String(p.countrycode).toUpperCase() !== "ID")) return null;
        var jalan = p.street ? p.street + (p.housenumber ? " " + p.housenumber : "") : "";
        var nama = p.name || jalan || p.district || p.locality || p.city || "";
        if (!nama) return null;
        var sub = [];
        if (jalan && jalan !== nama) sub.push(jalan);
        [p.district || p.locality, p.city || p.county, p.state].forEach(function (x) { if (x && x !== nama && sub.indexOf(x) < 0) sub.push(x); });
        return { nama: nama, sub: sub.slice(0, 3).join(", "), la: +c[1], lo: +c[0] };
      }).filter(Boolean);
    }
    function dariNominatim(arr) {
      return (arr || []).map(function (x) {
        var a = x.address || {}, nama = x.name || a.road || String(x.display_name || "").split(",")[0];
        if (!nama || !isFinite(+x.lat) || !isFinite(+x.lon)) return null;
        var sub = [];
        if (a.road && a.road !== nama) sub.push(a.road);
        [a.suburb || a.village || a.neighbourhood, a.city || a.town || a.county, a.state].forEach(function (s) { if (s && s !== nama && sub.indexOf(s) < 0) sub.push(s); });
        return { nama: nama, sub: sub.slice(0, 3).join(", "), la: +x.lat, lo: +x.lon };
      }).filter(Boolean);
    }
    function biasTitik() {
      if (P && P.pick) return P.pick;
      if (typeof UP !== "undefined" && UP) return { la: UP.la, lo: UP.lo };
      if (P && P.map) { var c = P.map.getCenter(); return { la: c.lat, lo: c.lng }; }
      return { la: -7.48, lo: 110.22 };
    }
    /* saran tempat dan jalan, diurutkan dari yang paling dekat dengan titik jemput/lokasi Anda */
    async function cariTempat(teks, b) {
      var key = teks.toLowerCase() + "|" + b.la.toFixed(2) + "," + b.lo.toFixed(2);
      if (cache[key]) return cache[key];
      var hasil = [];
      try { hasil = dariPhoton(await ambil("https://photon.komoot.io/api/?q=" + encodeURIComponent(teks) + "&lat=" + b.la + "&lon=" + b.lo + "&limit=10")); } catch (_) {}
      if (!hasil.length) {
        try {
          var dl = 0.5;
          hasil = dariNominatim(await ambil("https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=10&countrycodes=id&viewbox=" +
            (b.lo - dl) + "," + (b.la + dl) + "," + (b.lo + dl) + "," + (b.la - dl) + "&q=" + encodeURIComponent(teks)));
        } catch (_) {}
      }
      var ada = {};
      hasil = hasil.filter(function (r) {
        var k = r.nama + "|" + r.la.toFixed(4) + "|" + r.lo.toFixed(4);
        if (ada[k]) return false; ada[k] = 1;
        r.d = km(b.la, b.lo, r.la, r.lo);
        return true;
      }).sort(function (x, y) { return x.d - y.d; }).slice(0, 6);
      if (hasil.length) cache[key] = hasil;
      return hasil;
    }
    async function alamatDari(la, lo) {
      try {
        var r = dariPhoton(await ambil("https://photon.komoot.io/reverse?lat=" + la + "&lon=" + lo + "&limit=1"))[0];
        if (r) return (r.sub ? r.nama + ", " + r.sub : r.nama).slice(0, 100);
      } catch (_) {}
      try {
        var n = await ambil("https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&lat=" + la + "&lon=" + lo);
        if (n && n.display_name) return String(n.display_name).split(",").slice(0, 3).join(",").trim().slice(0, 100);
      } catch (_) {}
      return "";
    }

    /* ---------- peta tunggal ---------- */
    function inputDari(w) { return q(w === "p" ? "#pja" : "#pjx"); }
    function isi(w, teks) { var e = inputDari(w); if (e) e.value = teks; }
    function mode(w) {
      if (!P) return;
      P.mode = w;
      var a = q("#pja"), t = q("#pjx"), cp = q("#pjmp"), ct = q("#pjmt"), h = q("#pjhint");
      if (a) a.classList.toggle("pjon", w === "p");
      if (t) t.classList.toggle("pjon", w === "t");
      if (cp) cp.classList.toggle("on", w === "p");
      if (ct) ct.classList.toggle("on", w === "t");
      if (h) h.textContent = w === "p" ? "Ketuk peta untuk menandai titik jemput." : "Ketuk peta untuk menandai titik tujuan.";
    }
    function garis() {
      if (!P || !P.map) return;
      if (P.line) { P.map.removeLayer(P.line); P.line = null; }
      if (P.pick && P.tuj) P.line = L.polyline([[P.pick.la, P.pick.lo], [P.tuj.la, P.tuj.lo]], { color: "#194ac8", weight: 4, dashArray: "6 8" }).addTo(P.map);
    }
    function info() {
      var e = q("#pjinfo"); if (!e || !P) return;
      if (!P.pick) { e.textContent = "Tandai titik jemput dulu."; return; }
      if (!P.tuj) { e.textContent = "Sekarang cari atau ketuk peta untuk titik tujuan."; return; }
      P.km = km(P.pick.la, P.pick.lo, P.tuj.la, P.tuj.lo) * FAKTOR;
      e.innerHTML = "Jarak perjalanan ± <b>" + fk(P.km) + "</b>";
    }
    /* w: "p" jemput, "t" tujuan. o.teks: teks alamat yang sudah ada; o.rev: cari alamat dari koordinat;
       o.pindah: geser peta ke titik ini */
    function setTitik(w, la, lo, o) {
      if (!P || !P.map) return;
      o = o || {};
      P[w === "p" ? "pick" : "tuj"] = { la: la, lo: lo };
      var mk = P.mk[w];
      if (!mk) {
        mk = P.mk[w] = L.marker([la, lo], { draggable: true, icon: ikon(w === "p" ? "📍" : "🏁") }).addTo(P.map);
        mk.on("dragend", function (e) { var p = e.target.getLatLng(); setTitik(w, p.lat, p.lng, { rev: true }); });
      } else mk.setLatLng([la, lo]);
      var tok = P.tok[w] = (P.tok[w] || 0) + 1;
      if (o.teks != null) isi(w, o.teks);
      else if (o.rev) {
        isi(w, "Mencari alamat...");
        alamatDari(la, lo).then(function (a) {
          if (!P || P.tok[w] !== tok) return;
          isi(w, a || "Titik di peta");
        });
      }
      garis();
      if (o.pindah) {
        var lain = w === "p" ? P.tuj : P.pick;
        if (lain) P.map.fitBounds([[la, lo], [lain.la, lain.lo]], { padding: [50, 50], maxZoom: 17 });
        else P.map.setView([la, lo], 16);
      }
      info();
      if (w === "p" && !P.tuj) { mode("t"); }
    }
    function buatPeta(awal) {
      var el = q("#pjm");
      if (typeof L === "undefined") { el.innerHTML = '<p class="mute" style="padding:12px">Peta gagal dimuat. Periksa koneksi internet.</p>'; return null; }
      var m = L.map(el).setView(awal || [-7.48, 110.22], awal ? 15 : 13);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(m);
      m.on("click", function (e) { setTitik(P.mode === "t" ? "t" : "p", e.latlng.lat, e.latlng.lng, { rev: true }); });
      setTimeout(function () { try { m.invalidateSize(); } catch (_) {} }, 250);
      return m;
    }

    /* ---------- saran saat mengetik ---------- */
    function tutupSaran() { ["a", "t"].forEach(function (x) { var s = q("#pjs_" + x); if (s) { s.classList.remove("on"); s.innerHTML = ""; } }); }
    function pasangKetik(w) {
      var inp = inputDari(w), box = q("#pjs_" + (w === "p" ? "a" : "t"));
      var timer = null, urut = 0;
      inp.addEventListener("focus", function () { mode(w); });
      inp.addEventListener("input", function () {
        mode(w);
        clearTimeout(timer);
        var v = inp.value.trim();
        if (v.length < 3) { tutupSaran(); return; }
        timer = setTimeout(async function () {
          var n = ++urut;
          box.innerHTML = '<div class="kosong">Mencari lokasi terdekat...</div>'; box.classList.add("on");
          var r = [];
          try { r = await cariTempat(v, biasTitik()); } catch (_) {}
          if (!P || n !== urut || document.activeElement !== inp) return;
          if (!r.length) { box.innerHTML = '<div class="kosong">Lokasi tidak ditemukan. Coba nama jalan atau tempat lain, atau ketuk peta.</div>'; return; }
          box.innerHTML = r.map(function (x, i) {
            return '<div class="it" data-i="' + i + '"><b>' + esc(x.nama) + "</b><span>" + esc(x.sub) + (x.sub ? " · " : "") + fk(x.d) + "</span></div>";
          }).join("");
          box._r = r;
        }, 350);
      });
      inp.addEventListener("blur", function () { setTimeout(function () { box.classList.remove("on"); }, 250); });
      box.addEventListener("pointerdown", function (e) {
        var it = e.target.closest && e.target.closest(".it");
        if (!it || !box._r) return;
        e.preventDefault();
        var x = box._r[+it.dataset.i];
        if (!x) return;
        box.classList.remove("on");
        inp.blur();
        setTitik(w, x.la, x.lo, { teks: (x.sub ? x.nama + ", " + x.sub : x.nama).slice(0, 100), pindah: true });
        mode(w === "p" && !P.tuj ? "t" : w);
      });
    }

    function tutupPanggil() {
      if (!P) return;
      var p = P; P = null;
      if (p.unL) p.unL();
      try { if (p.map) p.map.remove(); } catch (_) {}
      var o = q("#pjk"); if (o) o.remove();
    }

    window.panggilOjek = function () {
      if (typeof U === "undefined" || !U || !UD) { toast("Masuk dulu untuk mencari ojek"); return; }
      if (q("#pjk")) return;
      gaya();
      P = { pick: null, tuj: null, km: 0, mode: "t", mk: {}, tok: {}, libur: {}, step: 1, line: null };
      var o = document.createElement("div");
      o.id = "pjk";
      o.style.cssText = "position:fixed;inset:0;z-index:9999;background:rgba(10,20,45,.55);overflow:auto";
      o.innerHTML = '<div style="background:var(--bg,#f2f6fe);color:var(--ink,#111);margin:0 auto;max-width:560px;min-height:100%;padding:16px">' +
        '<div class="row"><h2 style="margin:0">Cari ojek</h2><button class="btn s o" id="pjk_x">Tutup</button></div>' +
        '<div id="pjk_b">' +
        '<label class="mute">Titik jemput</label><div class="pjw"><input id="pja" maxlength="100" autocomplete="off" placeholder="Ketik lokasi atau nama jalan jemput"><div class="pjs" id="pjs_a"></div></div>' +
        '<label class="mute">Titik tujuan</label><div class="pjw"><input id="pjx" maxlength="100" autocomplete="off" placeholder="Ketik tempat atau nama jalan tujuan"><div class="pjs" id="pjs_t"></div></div>' +
        '<div class="pjm"><span class="mute">Ketuk peta untuk:</span><button class="chip" id="pjmp">📍 Jemput</button><button class="chip on" id="pjmt">🏁 Tujuan</button><button class="btn s o" id="pjk_gps" style="margin-left:auto">📍 Lokasi saya</button></div>' +
        '<div id="pjm" style="height:300px;border-radius:12px"></div>' +
        '<div class="mute" id="pjhint" style="margin:6px 0 0">Ketuk peta untuk menandai titik tujuan.</div>' +
        '<div class="mute" id="pjinfo" style="margin:6px 0"></div>' +
        '<button class="btn y" id="pjgo" style="width:100%;margin-top:4px">Lihat ojek dan harga</button></div>' +
        '<div id="pjk_l" style="display:none"></div></div>';
      document.body.appendChild(o);
      q("#pjk_x").onclick = tutupPanggil;
      var awal = (typeof UP !== "undefined" && UP) ? [UP.la, UP.lo] : null;
      P.map = buatPeta(awal);
      if (P.map) {
        P.unL = db.collection("libur").onSnapshot(function (s) {
          if (!P) return; P.libur = {}; s.docs.forEach(function (d) { P.libur[d.id] = 1; }); if (P.step === 2) daftar();
        }, function () {});
        pasangKetik("p"); pasangKetik("t");
        q("#pjmp").onclick = function () { mode("p"); };
        q("#pjmt").onclick = function () { mode("t"); };
        var gps = function () {
          if (!navigator.geolocation) { toast("Perangkat tidak mendukung lokasi"); return; }
          navigator.geolocation.getCurrentPosition(function (p) { setTitik("p", p.coords.latitude, p.coords.longitude, { rev: true, pindah: true }); },
            function (e) { toast(e.code === 1 ? "Izin lokasi ditolak. Aktifkan izin lokasi atau ketik lokasi jemput." : "Lokasi tidak tersedia. Ketik lokasi jemput."); },
            { enableHighAccuracy: true, timeout: 15000 });
        };
        q("#pjk_gps").onclick = gps;
        if (awal) setTitik("p", awal[0], awal[1], { rev: true }); else gps();
      }
      q("#pjgo").onclick = lihatOjek;
      mode("t"); info();
    };

    /* ======================= PENCARI: DAFTAR OJEK DAN HARGA ======================= */
    function ringkasan() {
      return '<div class="card"><div class="in"><div class="mute">Jemput</div><div>' + esc(q("#pja").value.trim() || "Titik di peta") +
        '</div><div class="mute" style="margin-top:6px">Tujuan</div><div>' + esc(q("#pjx").value.trim() || "Titik di peta") +
        '</div><div class="mute" style="margin-top:6px">Jarak perjalanan ± <b>' + fk(P.km) + "</b></div></div></div>";
    }
    function lihatOjek() {
      if (!P) return;
      if (!P.pick) { toast("Tandai titik jemput"); return; }
      if (!P.tuj) { toast("Tandai titik tujuan"); return; }
      if (q("#pja").value.trim().length < 3 || q("#pjx").value.trim().length < 3) { toast("Isi alamat jemput dan tujuan"); return; }
      info();
      P.jemputTxt = q("#pja").value.trim(); P.tujTxt = q("#pjx").value.trim();
      q("#pjk_b").style.display = "none";
      q("#pjk_l").style.display = "";
      P.step = 2; daftar();
      var o = q("#pjk"); if (o) o.scrollTop = 0;
    }
    function kembaliPeta() {
      if (!P) return;
      P.step = 1;
      q("#pjk_l").style.display = "none"; q("#pjk_l").innerHTML = "";
      q("#pjk_b").style.display = "";
      try { P.map.invalidateSize(); } catch (_) {}
    }
    function daftarOjek() {
      var pk = P.pick;
      return J.filter(function (j) { return j.k === "Ojek" && j.uid !== U.uid && !P.libur[j.uid]; }).map(function (j) {
        return { j: j, d: (j.la && j.lo) ? km(pk.la, pk.lo, j.la, j.lo) : null, h: harga(j, P.km) };
      }).sort(function (a, b) { return a.d == null ? (b.d == null ? a.h - b.h : 1) : b.d == null ? -1 : a.d - b.d; });
    }
    function daftar() {
      var l = q("#pjk_l"); if (!l || !P) return;
      var L2 = daftarOjek(), h = '<button class="back" id="pjk_kb">‹ Ubah lokasi</button><h3 style="margin:8px 0">Pilih ojek</h3>' + ringkasan();
      if (!L2.length) h += '<p class="mute">Belum ada ojek yang tersedia saat ini. Coba lagi nanti.</p>';
      else {
        h += '<p class="mute" style="margin:8px 0">Harga sudah dihitung untuk perjalanan ini. Ketuk ojek untuk memesan' + "; kolom tawar harga muncul di langkah berikutnya.</p>";
        h += L2.map(function (x, i) {
          var j = x.j, kd = kendaraan(j);
          return '<div class="card tap" data-id="' + esc(String(j.id)) + '"><div class="in"><div class="row"><b>' + esc(j.n) + '</b><span class="price">' + rp(x.h) + "</span></div>" +
            '<div class="mute" style="margin-top:4px">' + esc(j.p || "") + (kd ? " · " + esc(kd) : "") + (j.r ? " · ⭐ " + j.r : " · Baru") + "</div>" +
            '<div class="mute" style="margin-top:2px">' + (x.d != null ? "📍 " + fk(x.d) + " dari titik jemput" : "Lokasi ojek belum ditandai") +
            (j.nego !== false ? " · 🤝 Bisa nego" : " · 🔒 Harga pas") + (i === 0 && x.d != null ? ' · <b style="color:#194ac8">Terdekat</b>' : "") + "</div></div></div>";
        }).join("");
      }
      l.innerHTML = h;
      q("#pjk_kb").onclick = kembaliPeta;
      Array.prototype.forEach.call(l.querySelectorAll(".card.tap"), function (c) { c.onclick = function () { pilih(c.dataset.id); }; });
    }
    function cariJasa(id) { return J.find(function (x) { return String(x.id) === String(id); }); }
    function pilih(id) {
      var j = cariJasa(id); if (!j || !P) return;
      var h = harga(j, P.km), nego = j.nego !== false, kd = kendaraan(j), l = q("#pjk_l");
      P.step = 3;
      l.innerHTML = '<button class="back" id="pjk_kb">‹ Pilih ojek lain</button><h3 style="margin:8px 0">Pesan ojek</h3>' + ringkasan() +
        '<div class="card"><div class="in"><div class="row"><b>' + esc(j.n) + '</b><span class="price">' + rp(h) + "</span></div>" +
        '<div class="mute" style="margin-top:4px">' + esc(j.p || "") + (kd ? " · " + esc(kd) : "") + (j.r ? " · ⭐ " + j.r : "") + "</div>" +
        '<div class="mute" style="margin-top:4px">Tarif dasar ' + rp(j.h) + (j.bkm ? " + " + rp(j.bkm) + "/km" : "") + "</div></div></div>" +
        (nego
          ? '<label class="mute">Mau menawar harga? (boleh dikosongkan)</label><input id="pjt" type="number" inputmode="numeric" placeholder="Tawaran Anda, mis. ' + Math.max(1000, h - 2000) + '">' +
            '<div class="mute" style="margin:-4px 0 8px">Kosongkan untuk memakai harga ' + rp(h) + ". Ojek bisa menerima, menolak, atau menawar balik.</div>"
          : '<div class="mute" style="margin:0 0 8px">🔒 Harga pas, ditetapkan penyedia.</div>') +
        '<input id="pjn" maxlength="100" placeholder="Catatan untuk ojek (opsional), mis. depan toko">' +
        '<button class="btn y" id="pjok" style="width:100%;margin-top:4px">Pesan ojek ini</button>';
      q("#pjk_kb").onclick = function () { P.step = 2; daftar(); };
      q("#pjok").onclick = function () { pesan(id, h); };
      var o = q("#pjk"); if (o) o.scrollTop = 0;
    }
    async function pesan(id, hs) {
      var j = cariJasa(id); if (!j || !P) return;
      var btn = q("#pjok"); if (btn && btn.disabled) return;
      if (P.libur[j.uid]) { toast("Ojek ini sedang libur. Pilih ojek lain."); P.step = 2; daftar(); return; }
      var t = q("#pjt"), tw = t && t.value.trim() !== "" ? Math.round(+t.value) : 0, h = hs;
      if (t && t.value.trim() !== "") {
        if (!(tw >= 1000 && tw <= 1000000)) { toast("Isi tawaran yang valid, atau kosongkan"); return; }
        h = tw;
      }
      if (j.nego === false) h = hs;
      var cat = (q("#pjn") ? q("#pjn").value.trim() : ""), pick = P.pick, tuj = P.tuj, jarak = +P.km.toFixed(1);
      var id2 = Date.now(), n = new Date(), p2 = function (x) { return String(x).padStart(2, "0"); };
      if (btn) { btn.disabled = true; btn.textContent = "Mengirim..."; }
      try {
        await db.doc("pesanan/" + id2).set({
          id: id2, jid: String(j.id), jn: j.n, h: h, pen: j.uid, pn: j.p, cus: U.uid, cn: UD.nama, hp: UD.hp || "",
          alamat: ("Jemput: " + P.jemputTxt + " → Tujuan: " + P.tujTxt).slice(0, 200),
          jadwal: hariIni() + " " + p2(n.getHours()) + ":" + p2(n.getMinutes()),
          catatan: ("Ojek | Jarak ±" + fk(jarak) + " | Tujuan peta: " + tuj.la.toFixed(5) + "," + tuj.lo.toFixed(5) + (cat ? " | " + cat : "")).slice(0, 200),
          st: "menunggu", at: id2, la: pick.la, lo: pick.lo, ob: "c", nh: [{ b: "c", h: h, t: id2 }]
        });
      } catch (e) { if (btn) { btn.disabled = false; btn.textContent = "Pesan ojek ini"; } toast(err(e)); return; }
      tutupPanggil();
      if (typeof S !== "undefined") { if (S.role !== "c" && typeof setRole === "function") setRole("c"); S.tab = "pesanan"; S.det = null; S.cat = null; }
      toast("Pesanan ojek dikirim ke " + (j.p || "penyedia") + ". Menunggu konfirmasi.");
      if (typeof render === "function") render();
    }

    /* ======================= TOMBOL DI HALAMAN KATEGORI OJEK ======================= */
    function tombolOjek() {
      var ic = (typeof IK !== "undefined" && IK && IK.Ojek) || "🏍️";
      return '<button class="btn y" style="width:100%;margin:12px 0 4px" onclick="panggilOjek()">' + ic + ' Cari ojek terdekat</button>' +
        '<div class="mute" style="margin-bottom:6px">Pilih jemput dan tujuan di peta, lihat harga tiap ojek, lalu pesan.</div>';
    }
    if (typeof katView === "function") {
      var _kv = katView;
      katView = function () {
        var h = _kv.apply(this, arguments);
        if (typeof S === "undefined" || S.cat !== "Ojek" || typeof h !== "string" || h.indexOf("panggilOjek") >= 0) return h;
        var i = h.indexOf("<h3>");
        return i >= 0 ? h.slice(0, i) + tombolOjek() + h.slice(i) : h + tombolOjek();
      };
    }
    if (typeof cariView === "function") {
      var _cv = cariView;
      cariView = function () {
        var h = _cv.apply(this, arguments);
        if (typeof S === "undefined" || S.kat !== "Ojek" || typeof h !== "string" || h.indexOf("panggilOjek") >= 0) return h;
        var i = h.indexOf('<div id="res">');
        return i >= 0 ? h.slice(0, i) + tombolOjek() + h.slice(i) : h;
      };
    }
    try { if (typeof render === "function") render(); } catch (_) {}

    window.__ojekPanggil = { kandidat: kandidat, D: D, harga: harga, kendaraan: kendaraan, dariPhoton: dariPhoton, dariNominatim: dariNominatim,
      cariTempat: cariTempat, alamatDari: alamatDari, ikon: ikon, FAKTOR: FAKTOR };
  } catch (e) { console.warn("patch-ojek-panggil", e); }
})();
