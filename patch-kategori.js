/* SERBA JASA - Cari terdekat di semua kategori + Delivery gaya GoFood. Idempotent. Muat SETELAH patch-ojek-panggil.js.
   1) Tombol "Cari ... terdekat" di dalam tiap kategori jasa (Ojek tetap memakai alur jemput-tujuan miliknya):
      pilih lokasi (satu peta + saran lokasi/jalan terdekat) -> daftar jasa diurutkan dari yang terdekat.
   2) Delivery: daftar toko/resto dengan jarak dan ongkir, halaman toko berisi menu, keranjang, alamat antar di peta,
      lalu pesanan dibuat lewat alur pesanan yang sudah ada (terima/tolak, chat, bayar dana ditahan, konfirmasi selesai).
      Jasa Delivery lama tanpa menu (kurir antar barang, katering, dll) tetap tampil dan tetap memakai formulir lama.
   Pengantaran (dipilih toko di Kelola menu): "Ojek Serba Jasa" = setelah toko menerima, permintaan antar makanan dikirim ke
   penyedia ojek terdekat (koleksi ojekreq yang sudah ada), yang menerima pertama mendapat pesanan ongkir sendiri;
   "Antar sendiri" = ongkir ikut di pesanan toko.
   Penyedia mengisi menu lewat Jasa saya -> Kelola menu. Menu disimpan di koleksi baru "menu" (lihat rules-menu.txt).
   Harga jasa Delivery: "harga mulai" = ongkir dasar, "tarif per km" = ongkir per km. Tidak mengubah field jasa/pesanan. */
(function () {
  "use strict";
  try {
    if (window.__sjKat || window.SJ_ADMIN) return;
    var H = window.__ojekPanggil;
    if (!H || typeof KAT === "undefined" || typeof J === "undefined") return;
    window.__sjKat = true;

    var FAKTOR = H.FAKTOR || 1.3, MAXKM = 10, MAXTXT = 150, CATS = ["Makanan", "Minuman", "Camilan", "Lainnya"];
    var q = function (s) { return document.querySelector(s); };
    var pad = function (n) { return String(n).padStart(2, "0"); };
    var sid = function (x) { return String(x); };
    var cariJ = function (id) { return J.find(function (x) { return sid(x.id) === sid(id); }); };
    var dist = function (la, lo, j) { return j && j.la != null && j.lo != null ? km(la, lo, j.la, j.lo) : null; };
    var urutD = function (x, y) { return x == null ? (y == null ? 0 : 1) : y == null ? -1 : x - y; };

    /* ================= DATA: libur, menu, alamat antar, keranjang ================= */
    var LB = {}, MENU = {}, lbUn = null, mnUn = null;
    var CART = { jid: null, q: {}, note: "" };
    var DA = null, DF = { q: "", f: "dekat" };
    try {
      var s0 = JSON.parse(localStorage.getItem("sjDA") || "null");
      if (s0 && isFinite(s0.la) && isFinite(s0.lo) && s0.txt) DA = { la: +s0.la, lo: +s0.lo, txt: String(s0.txt).slice(0, 100), d: String(s0.d || "").slice(0, 80) };
    } catch (_) {}
    function simpanDA() { try { localStorage.setItem("sjDA", JSON.stringify(DA)); } catch (_) {} }

    function bersih(i) {
      if (!i || typeof i !== "object") return null;
      var id = String(i.id || "").replace(/[^a-z0-9]/gi, "").slice(0, 12), h = Math.round(+i.h);
      var n = String(i.n || "").trim().slice(0, 40);
      if (!id || !n || !(h > 0)) return null;
      return { id: id, n: n, h: h, k: CATS.indexOf(i.k) >= 0 ? i.k : "Lainnya", d: String(i.d || "").slice(0, 60), a: i.a === 0 ? 0 : 1 };
    }
    function menuDari(j) {
      var m = MENU[sid(j.id)];
      return m && m.uid === j.uid && m.items.length ? m : null;
    }
    function hasMenu(j) { return !!j && j.k === "Delivery" && !!menuDari(j); }
    function segar() {
      try {
        var a = document.activeElement;
        if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
        if (q("#sjc") || q("#sjm") || q("#sjp") || q("#sjn") || q("#pjk")) return;
        if (typeof S !== "undefined" && (S.cat === "Delivery" || S.det)) render();
      } catch (_) {}
    }
    if (typeof auth !== "undefined") {
      auth.onAuthStateChanged(function (u) {
        if (lbUn) { lbUn(); lbUn = null; } if (mnUn) { mnUn(); mnUn = null; }
        LB = {}; MENU = {}; CART = { jid: null, q: {}, note: "" };
        if (!u) return;
        lbUn = db.collection("libur").onSnapshot(function (s) { LB = {}; s.docs.forEach(function (d) { LB[d.id] = 1; }); }, function () {});
        mnUn = db.collection("menu").onSnapshot(function (s) {
          MENU = {};
          s.docs.forEach(function (d) {
            var x = d.data();
            if (x && Array.isArray(x.items)) MENU[d.id] = { uid: x.uid, ant: x.ant === "sendiri" ? "sendiri" : "ojek", items: x.items.slice(0, 60).map(bersih).filter(Boolean) };
          });
          segar();
        }, function (e) { console.warn("menu", e); });
      });
    }
    /* jasa Delivery yang punya menu = harga pas (total dihitung dari menu), jadi tombol tawar disembunyikan */
    var _rn = render;
    render = function () {
      try { J.forEach(function (j) { if (hasMenu(j)) { if (j._nego === undefined) j._nego = j.nego; j.nego = false; } }); } catch (_) {}
      return _rn.apply(this, arguments);
    };

    /* ================= TAMPILAN BERSAMA ================= */
    function gaya() {
      if (q("#sjstyle")) return;
      var s = document.createElement("style");
      s.id = "sjstyle";
      s.textContent =
        ".sjov{position:fixed;inset:0;z-index:9999;background:rgba(10,20,45,.55);overflow:auto}" +
        ".sjov>.sjw{background:var(--bg,#f2f6fe);color:var(--ink,#111);margin:0 auto;max-width:560px;min-height:100%;padding:16px}" +
        ".sjin{position:relative;margin-bottom:8px}.sjin input{margin:0}" +
        ".sjs{position:absolute;left:0;right:0;top:100%;margin-top:4px;z-index:1200;background:var(--card,#fff);color:var(--ink,#111);border:1px solid var(--line,#d5ddef);border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.2);max-height:260px;overflow:auto;display:none}" +
        ".sjs.on{display:block}.sjs .it{padding:10px 12px;border-bottom:1px solid var(--line,#e5eaf5);cursor:pointer}.sjs .it:last-child{border-bottom:0}" +
        ".sjs .it b{display:block;font-size:14px}.sjs .it span{font-size:12px;opacity:.7}.sjs .kosong{padding:10px 12px;font-size:13px;opacity:.7}" +
        ".sjm{display:flex;gap:8px;margin:2px 0 8px;align-items:center}" +
        ".sjqty{display:flex;align-items:center;gap:8px}.sjqty .chip{padding:6px 12px;font-size:16px;line-height:1}" +
        ".sjbar{position:sticky;bottom:68px;z-index:20;margin-top:12px;background:#194ac8;color:#fff;border-radius:14px;padding:12px 14px;display:none;align-items:center;justify-content:space-between;gap:10px;box-shadow:0 6px 20px rgba(0,0,0,.3);cursor:pointer}" +
        ".sjbar.on{display:flex}.sjbar b{color:#fff}";
      document.head.appendChild(s);
    }

    /* ---------- pemilih lokasi: satu peta + saran lokasi/jalan terdekat ---------- */
    function pilihLokasi(o) {
      if (q("#sjp")) return;
      gaya();
      var st = { la: null, lo: null, tok: 0, map: null, mk: null };
      var ov = document.createElement("div");
      ov.id = "sjp"; ov.className = "sjov";
      ov.innerHTML = '<div class="sjw"><div class="row"><h2 style="margin:0">' + esc(o.judul) + '</h2><button class="btn s o" id="sjp_x">Tutup</button></div>' +
        '<label class="mute">Ketik tempat atau nama jalan</label><div class="sjin"><input id="sjp_i" maxlength="100" autocomplete="off" placeholder="Mis. Jl. Rowo Jombor, Klaten"><div class="sjs" id="sjp_s"></div></div>' +
        '<div class="sjm"><span class="mute">Atau ketuk peta</span><button class="btn s o" id="sjp_gps" style="margin-left:auto">Lokasi saya</button></div>' +
        '<div id="sjp_m" style="height:320px;border-radius:12px"></div>' +
        '<div class="mute" id="sjp_t" style="margin:8px 0">Belum ada titik dipilih.</div>' +
        (o.detail ? '<div class="card" style="margin:0 0 10px"><div class="in"><label for="sjp_d"><b>Detail alamat / patokan *</b></label>' +
          '<textarea id="sjp_d" maxlength="80" rows="2" style="width:100%;box-sizing:border-box;margin:8px 0 4px;resize:none;padding:12px 14px;border:1px solid var(--line);border-radius:8px;background:var(--card);color:var(--ink);font:inherit" placeholder="Contoh: RT 02/RW 05, rumah cat hijau, sebelah mushola">' + esc((o.awal && o.awal.d) || "") + '</textarea>' +
          '<div class="mute" style="font-size:12px">Wajib diisi, maks. 80 huruf. Dilihat toko dan ojek.</div></div></div>' : "") +
        '<button class="btn y" id="sjp_ok" style="width:100%">' + esc(o.aksi) + "</button></div>";
      document.body.appendChild(ov);
      var inp = q("#sjp_i"), box = q("#sjp_s");
      var tutup = function () { try { if (st.map) st.map.remove(); } catch (_) {} ov.remove(); };

      function set(la, lo, x) {
        x = x || {};
        st.la = la; st.lo = lo;
        if (st.map) {
          if (!st.mk) {
            st.mk = L.marker([la, lo], { draggable: true, icon: H.ikon("📍") }).addTo(st.map);
            st.mk.on("dragend", function (e) { var p = e.target.getLatLng(); set(p.lat, p.lng, { rev: true }); });
          } else st.mk.setLatLng([la, lo]);
          if (x.pindah) st.map.setView([la, lo], 17);
        }
        var dt = o.detail && q("#sjp_d"), lm = o.awal;
        if (dt && lm && lm.d) {
          if (km(la, lo, lm.la, lm.lo) > 0.05) { if (dt.value === lm.d) dt.value = ""; }
          else if (!dt.value) dt.value = lm.d;
        }
        var tok = ++st.tok;
        if (x.teks != null) inp.value = x.teks;
        else if (x.rev) {
          inp.value = "Mencari alamat...";
          H.alamatDari(la, lo).then(function (a) { if (st.tok === tok && q("#sjp")) inp.value = a || "Titik di peta"; });
        }
        q("#sjp_t").textContent = "Titik dipilih ✓";
      }
      var awal = o.awal ? [o.awal.la, o.awal.lo] : ((typeof UP !== "undefined" && UP) ? [UP.la, UP.lo] : null);
      if (typeof L !== "undefined") {
        st.map = L.map(q("#sjp_m")).setView(awal || [-7.48, 110.22], awal ? 16 : 13);
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(st.map);
        st.map.on("click", function (e) { set(e.latlng.lat, e.latlng.lng, { rev: true }); });
        setTimeout(function () { try { st.map.invalidateSize(); } catch (_) {} }, 250);
      } else q("#sjp_m").innerHTML = '<p class="mute" style="padding:12px">Peta gagal dimuat. Anda masih bisa mengetik lokasi dan memilih dari saran.</p>';

      var gps = function (diam) {
        // diam = true: pencarian lokasi otomatis saat peta dibuka; jangan tampilkan galat (pengguna bisa mengetik atau mengetuk peta)
        if (!navigator.geolocation) { if (!diam) toast("Perangkat tidak mendukung lokasi"); return; }
        navigator.geolocation.getCurrentPosition(function (p) { set(p.coords.latitude, p.coords.longitude, { rev: true, pindah: true }); },
          function (e) { if (diam === true) return; toast(e.code === 1 ? "Izin lokasi ditolak. Aktifkan izin lokasi atau ketik lokasi." : "Lokasi tidak tersedia. Ketik lokasi Anda."); },
          { enableHighAccuracy: true, timeout: 15000 });
      };
      q("#sjp_x").onclick = tutup;
      q("#sjp_gps").onclick = function () { gps(false); };

      var timer = null, urut = 0;
      inp.addEventListener("input", function () {
        clearTimeout(timer);
        var v = inp.value.trim();
        if (v.length < 3) { box.classList.remove("on"); return; }
        timer = setTimeout(async function () {
          var n = ++urut;
          box.innerHTML = '<div class="kosong">Mencari lokasi terdekat...</div>'; box.classList.add("on");
          var bias = st.la != null ? { la: st.la, lo: st.lo } : awal ? { la: awal[0], lo: awal[1] } : st.map ? { la: st.map.getCenter().lat, lo: st.map.getCenter().lng } : { la: -7.48, lo: 110.22 };
          var r = [];
          try { r = await H.cariTempat(v, bias); } catch (_) {}
          if (n !== urut || !q("#sjp") || document.activeElement !== inp) return;
          if (!r.length) { box.innerHTML = '<div class="kosong">Lokasi tidak ditemukan. Coba nama jalan atau tempat lain, atau ketuk peta.</div>'; return; }
          box.innerHTML = r.map(function (x, i) {
            return '<div class="it" data-i="' + i + '"><b>' + esc(x.nama) + "</b><span>" + esc(x.sub) + (x.sub ? " · " : "") + fk(x.d) + "</span></div>";
          }).join("");
          box._r = r;
        }, 350);
      });
      inp.addEventListener("blur", function () { setTimeout(function () { box.classList.remove("on"); }, 250); });
      box.addEventListener("pointerdown", function (e) {
        var it = e.target.closest && e.target.closest(".it"), x = it && box._r && box._r[+it.dataset.i];
        if (!x) return;
        e.preventDefault();
        box.classList.remove("on"); inp.blur();
        set(x.la, x.lo, { teks: (x.sub ? x.nama + ", " + x.sub : x.nama).slice(0, 100), pindah: true });
      });
      q("#sjp_ok").onclick = function () {
        if (st.la == null) { toast("Pilih titik di peta atau dari saran lokasi"); return; }
        var t = inp.value.trim();
        if (!t || t === "Mencari alamat...") t = "Titik di peta";
        var lok = { la: st.la, lo: st.lo, txt: t.slice(0, 100) };
        if (o.detail) {
          var dt = q("#sjp_d");
          lok.d = dt.value.replace(/\|/g, "/").replace(/\s+/g, " ").trim().slice(0, 80);
          if (!lok.d) { toast("Isi detail alamat / patokan dulu"); dt.focus(); return; }
        }
        tutup();
        o.onPilih(lok);
      };
      if (o.awal) set(o.awal.la, o.awal.lo, { teks: o.awal.txt });
      else if (awal) set(awal[0], awal[1], { rev: true });
      else gps(true);
    }
    window.sjPilihLokasi = pilihLokasi;

    /* ================= 1) CARI TERDEKAT DI SEMUA KATEGORI ================= */
    var NL = null;
    function bukaTerdekat(kat) {
      pilihLokasi({
        judul: "Cari " + kat + " terdekat", aksi: "Tampilkan jasa terdekat", awal: NL,
        onPilih: function (l) { NL = l; tampilTerdekat(kat, l); }
      });
    }
    window.sjTerdekat = function () {
      var kat = (typeof S !== "undefined") ? (S.cat || S.kat) : "";
      if (!kat) return;
      if (typeof U === "undefined" || !U) { toast("Masuk dulu untuk mencari jasa terdekat"); return; }
      bukaTerdekat(kat);
    };
    function tampilTerdekat(kat, l) {
      gaya();
      var lama = q("#sjn"); if (lama) lama.remove();
      var rows = J.filter(function (j) { return j.k === kat && !(U && j.uid === U.uid) && !LB[j.uid]; })
        .map(function (j) { return { j: j, d: dist(l.la, l.lo, j) }; })
        .sort(function (a, b) { return urutD(a.d, b.d); });
      var ov = document.createElement("div");
      ov.id = "sjn"; ov.className = "sjov";
      ov.innerHTML = '<div class="sjw"><div class="row"><button class="back" id="sjn_u" style="padding:0">‹ Ubah lokasi</button><button class="btn s o" id="sjn_x">Tutup</button></div>' +
        '<h2 style="margin:6px 0 2px">' + esc(kat) + " terdekat</h2>" +
        '<div class="mute" style="margin-bottom:10px">Dari: ' + esc(l.txt) + " · " + rows.length + " jasa, diurutkan dari yang terdekat</div>" +
        (rows.length ? rows.map(function (x, i) {
          var j = x.j;
          return '<div class="card tap" data-id="' + esc(sid(j.id)) + '">' + imgJ(j, 90) + '<div class="in"><div class="row"><b>' + esc(j.n) + "</b>" +
            (i === 0 && x.d != null ? '<span class="tag">Terdekat</span>' : "") + '</div><div class="mute" style="margin-top:4px">' + esc(j.p || "") +
            (j.r ? " · ⭐ " + j.r : " · Baru") + '</div><div class="row" style="margin-top:4px"><span class="mute">' +
            (x.d != null ? "📍 " + fk(x.d) + " dari lokasi Anda" : "Lokasi belum ditandai") + (j.nego !== false ? " · 🤝 Nego" : "") +
            '</span><span class="price">Mulai ' + rp(j.h) + "</span></div></div></div>";
        }).join("") : '<p class="mute">Belum ada jasa ' + esc(kat) + " yang tersedia saat ini.</p>") + "</div>";
      document.body.appendChild(ov);
      q("#sjn_x").onclick = function () { ov.remove(); };
      q("#sjn_u").onclick = function () { ov.remove(); bukaTerdekat(kat); };
      Array.prototype.forEach.call(ov.querySelectorAll(".card.tap"), function (c) {
        c.onclick = function () { var j = cariJ(c.dataset.id); ov.remove(); if (j) { S.det = j.id; render(); } };
      });
    }
    function tombolTerdekat(kat) {
      return '<button class="btn y" style="width:100%;margin:12px 0 4px" onclick="sjTerdekat()">📍 Cari ' + esc(kat) + ' terdekat</button>' +
        '<div class="mute" style="margin-bottom:6px">Pilih lokasi Anda di peta, lihat jasa terdekat beserta harganya.</div>';
    }

    /* ================= 2) DELIVERY GAYA GOFOOD ================= */
    function dAddr() {
      if (!DA && typeof UP !== "undefined" && UP) DA = { la: UP.la, lo: UP.lo, txt: "Lokasi saya" };
      return DA;
    }
    /* Tarif ongkir TETAP aplikasi (sama untuk semua toko dan ojek). Ubah angka di sini bila perlu. */
    var TARIF = { dasar: 8000, kmDasar: 3, perKm: 2500, bulat: 500 };
    function ongkir(j, d) {
      var jr = d == null ? 0 : d * FAKTOR, lebih = Math.max(0, jr - TARIF.kmDasar);
      return Math.round((TARIF.dasar + lebih * TARIF.perKm) / TARIF.bulat) * TARIF.bulat;
    }
    var eta = function (d) { return Math.max(15, Math.round((10 + d * 3) / 5) * 5); };

    window.sjDAlamat = function () {
      if (typeof U === "undefined" || !U) { toast("Masuk dulu untuk memesan"); return; }
      pilihLokasi({
        judul: "Alamat antar", aksi: "Pakai alamat ini", awal: DA, detail: true,
        onPilih: function (l) { DA = l; simpanDA(); if (q("#sjc")) renderKeranjang(); else render(); }
      });
    };

    /* ---------- beranda Delivery ---------- */
    function tokoList() {
      var a = dAddr(), t = DF.q.trim().toLowerCase(), toko = [], lain = [];
      J.filter(function (j) { return j.k === "Delivery" && !(U && j.uid === U.uid); }).forEach(function (j) {
        var m = menuDari(j), d = a ? dist(a.la, a.lo, j) : null;
        var teks = [j.n, j.p, j.l, j.deskripsi].concat(m ? m.items.map(function (i) { return i.n; }) : []).join(" ").toLowerCase();
        if (t && teks.indexOf(t) < 0) return;
        (m ? toko : lain).push({ j: j, m: m, d: d, tutup: !!LB[j.uid], jauh: d != null && d > MAXKM, og: ongkir(j, d) });
      });
      toko.sort(function (x, y) {
        var r = (+x.tutup) - (+y.tutup) || (+x.jauh) - (+y.jauh);
        if (r) return r;
        if (DF.f === "ongkir") return x.og - y.og || urutD(x.d, y.d);
        if (DF.f === "rating") return (y.j.r || 0) - (x.j.r || 0) || urutD(x.d, y.d);
        return urutD(x.d, y.d);
      });
      var h = a ? "" : '<div class="nt">Pilih alamat antar dulu agar jarak dan ongkir bisa dihitung.</div>';
      if (toko.length) {
        h += "<h3>Toko dan resto</h3>" + toko.map(function (x) {
          var j = x.j, nm = x.m.items.slice(0, 3).map(function (i) { return esc(i.n); }).join(" · ");
          return '<div class="card tap" style="' + (x.tutup || x.jauh ? "opacity:.6" : "") + '" onclick="S.det=' + j.id + ';render()">' + imgJ(j, 110) +
            '<div class="in"><div class="row"><b>' + esc(j.n) + '</b><span class="mute">' + (j.r ? "⭐ " + j.r : "Baru") + "</span></div>" +
            '<div class="mute" style="margin:3px 0;font-size:12px">' + nm + (x.m.items.length > 3 ? " · dan " + (x.m.items.length - 3) + " lainnya" : "") + "</div>" +
            '<div class="row"><span class="mute">' + (x.d != null ? "📍 " + fk(x.d) + " · ± " + eta(x.d) + " mnt" : "📍 Jarak belum diketahui") + '</span><span class="price" style="font-size:13px">Ongkir ' + rp(x.og) + "</span></div>" +
            (x.tutup ? '<div class="tag" style="margin-top:6px;background:#e5e7eb;color:#555">Sedang tutup</div>' : x.jauh ? '<div class="tag" style="margin-top:6px;background:#e5e7eb;color:#555">Di luar jangkauan (maks ' + MAXKM + " km)</div>" : "") +
            "</div></div>";
        }).join("");
      }
      if (!toko.length) h += '<p class="mute">' + (t ? "Toko atau menu tidak ditemukan." : "Belum ada warung atau toko yang buka di Food & Drink.") + "</p>";
      return h;
    }
    function chips() {
      return [["dekat", "Terdekat"], ["ongkir", "Ongkir termurah"], ["rating", "Rating tertinggi"]].map(function (c) {
        return '<button class="chip ' + (DF.f === c[0] ? "on" : "") + '" onclick="sjDF(\'' + c[0] + "')\">" + c[1] + "</button>";
      }).join("");
    }
    window.sjDQ = function (v) { DF.q = String(v || "").slice(0, 40); var e = q("#dl"); if (e) e.innerHTML = tokoList(); };
    window.sjDF = function (f) { DF.f = f; var e = q("#dl"), c = q("#dc"); if (e) e.innerHTML = tokoList(); if (c) c.innerHTML = chips(); };
    function deliveryHome() {
      var a = dAddr();
      return '<button class="back" onclick="S.cat=null;render()">‹ Kembali</button>' +
        '<div class="hero2" style="padding:16px"><h2 style="margin:0">Food &amp; Drink</h2><div style="opacity:.9;font-size:13px;margin-top:4px">Pilih toko → pilih menu → pesan. Ojek dicarikan otomatis.</div></div>' +
        '<div class="card" style="margin-top:12px"><div class="in row"><div style="min-width:0"><div class="mute">Antar ke</div><b style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' +
        (a ? esc(a.txt) : "Belum dipilih") + '</b></div><button class="btn s o" onclick="sjDAlamat()">' + (a ? "Ubah" : "Pilih alamat") + "</button></div></div>" +
        '<input id="dq" placeholder="Cari toko atau menu, mis. nasi goreng" value="' + esc(DF.q) + '" oninput="sjDQ(this.value)">' +
        '<div class="hs" id="dc" style="margin-bottom:8px">' + chips() + '</div><div id="dl">' + tokoList() + "</div>";
    }

    /* ---------- keranjang ---------- */
    function cartItems() {
      var j = CART.jid && cariJ(CART.jid), m = j && menuDari(j);
      if (!m) return [];
      return m.items.filter(function (i) { return CART.q[i.id] > 0 && i.a !== 0; }).map(function (i) { return { it: i, qty: CART.q[i.id] }; });
    }
    function cartTotal() { var s = 0, n = 0; cartItems().forEach(function (c) { s += c.it.h * c.qty; n += c.qty; }); return { sub: s, n: n }; }
    function cartText() { return cartItems().map(function (c) { return c.qty + " " + c.it.n; }).join(", "); }
    function ctl(jid, it, aktif) {
      if (it.a === 0) return '<span class="tag" style="background:#e5e7eb;color:#555">Habis</span>';
      if (!aktif) return "";
      var n = (CART.jid === sid(jid) && CART.q[it.id]) || 0;
      return n > 0
        ? '<div class="sjqty"><button class="chip" onclick="sjQ(\'' + jid + "','" + it.id + '\',-1)">−</button><b>' + n + '</b><button class="chip" onclick="sjQ(\'' + jid + "','" + it.id + "',1)\">+</button></div>"
        : '<button class="btn s y" onclick="sjQ(\'' + jid + "','" + it.id + "',1)\">+ Tambah</button>";
    }
    function barHtml() {
      var t = cartTotal();
      return '<span>🛒 <b>' + t.n + "</b> item · <b>" + rp(t.sub) + '</b></span><span><b>Lihat keranjang ›</b></span>';
    }
    function updBar() {
      var b = q("#cbar"); if (!b) return;
      var t = cartTotal(), j = cariJ(b.dataset.jid);
      b.classList.toggle("on", t.n > 0 && CART.jid === sid(b.dataset.jid) && !!j);
      b.innerHTML = barHtml();
    }
    window.sjQ = function (jid, iid, dl) {
      var j = cariJ(jid), m = j && menuDari(j);
      if (!m || (U && j.uid === U.uid)) return;
      if (LB[j.uid]) { toast("Toko sedang tutup"); return; }
      if (CART.jid !== sid(jid)) {
        if (dl > 0 && cartTotal().n > 0 && !confirm("Keranjang dari toko lain akan dikosongkan. Lanjutkan?")) return;
        CART = { jid: sid(jid), q: {}, note: "" };
      }
      var it = m.items.find(function (i) { return i.id === iid; });
      if (!it || it.a === 0) return;
      var cur = CART.q[iid] || 0, nv = Math.max(0, Math.min(20, cur + dl));
      if (nv === cur) return;
      if (nv) CART.q[iid] = nv; else delete CART.q[iid];
      if (dl > 0 && cartText().length > MAXTXT) {
        if (cur) CART.q[iid] = cur; else delete CART.q[iid];
        toast("Pesanan terlalu panjang. Kurangi item atau pisahkan jadi dua pesanan.");
        return;
      }
      var c = q("#ctl_" + iid); if (c) c.innerHTML = ctl(jid, it, true);
      updBar();
      if (q("#sjc")) renderKeranjang();
    };

    /* ---------- halaman toko ---------- */
    function tokoView(j) {
      gaya();
      var m = menuDari(j), a = dAddr(), d = a ? dist(a.la, a.lo, j) : null, og = ongkir(j, d);
      var tutup = !!LB[j.uid], milik = !!(U && j.uid === U.uid), jauh = d != null && d > MAXKM, aktif = !tutup && !milik && j._nego !== false;
      var h = '<button class="back" onclick="S.det=null;render()">‹ Kembali</button><div class="card">' + imgJ(j, 160) + '<div class="in">' +
        '<div class="row"><h2 style="margin:0">' + esc(j.n) + '</h2><span class="tag ' + (tutup ? "" : "ok") + '">' + (tutup ? "Tutup" : "Buka") + "</span></div>" +
        '<div class="mute" style="margin-top:4px">' + (j.r ? "⭐ " + j.r : "Baru") + " · 📍 " + esc(j.l) + "</div>" +
        '<div class="mute" style="margin-top:4px">' + (d != null ? "Jarak " + fk(d) + " · ± " + eta(d) + " mnt · " : "") + "Ongkir <b>" + rp(og) + "</b>" + (d == null ? " (dasar)" : "") + "</div>" +
        '<div class="mute" style="margin-top:2px;font-size:12px">' + (m.ant === "sendiri" ? "Diantar oleh toko" : "🏍️ Diantar ojek Serba Jasa, ongkir dibayar ke ojek") + "</div>" +
        (j.deskripsi ? '<div style="margin-top:6px;font-size:14px">' + esc(j.deskripsi) + "</div>" : "") +
        '<div class="row" style="margin-top:8px"><div style="min-width:0"><div class="mute" style="font-size:12px">Antar ke</div><b style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + (a ? esc(a.txt) : "Belum dipilih") +
        '</b></div><button class="btn s o" onclick="sjDAlamat()">' + (a ? "Ubah" : "Pilih alamat") + "</button></div></div></div>";
      if (milik) h += '<div class="nt">Ini toko Anda. Kelola menu lewat Jasa saya.</div>';
      else if (j._nego === false) h += '<div class="nt">Toko ini belum bisa menerima pesanan menu online (penyedia mengatur harga pas).</div>';
      else if (tutup) h += '<div class="nt">Toko sedang tutup, pesanan belum bisa dibuat.</div>';
      else if (jauh) h += '<div class="nt">Alamat antar di luar jangkauan toko ini (maks ' + MAXKM + " km).</div>";
      CATS.forEach(function (k) {
        var its = m.items.filter(function (i) { return i.k === k; });
        if (!its.length) return;
        h += "<h3>" + k + "</h3>" + its.map(function (i) {
          return '<div class="card" style="margin-bottom:8px"><div class="in row" style="align-items:flex-start"><div style="min-width:0;flex:1"><b>' + esc(i.n) + "</b>" +
            (i.d ? '<div class="mute" style="font-size:12px">' + esc(i.d) + "</div>" : "") + '<div class="price" style="margin-top:4px">' + rp(i.h) +
            '</div></div><div id="ctl_' + i.id + '" style="flex:none">' + ctl(j.id, i, aktif) + "</div></div></div>";
        }).join("");
      });
      var t = cartTotal();
      return h + '<div id="cbar" class="sjbar ' + (t.n > 0 && CART.jid === sid(j.id) ? "on" : "") + '" data-jid="' + esc(sid(j.id)) + '" onclick="sjKeranjang()">' + barHtml() + "</div>";
    }

    /* ---------- checkout ---------- */
    window.sjKeranjang = function () {
      if (typeof U === "undefined" || !U || !UD) { toast("Masuk dulu untuk memesan"); return; }
      if (q("#sjc")) return;
      gaya();
      var ov = document.createElement("div");
      ov.id = "sjc"; ov.className = "sjov";
      document.body.appendChild(ov);
      renderKeranjang();
    };
    function renderKeranjang() {
      var ov = q("#sjc"); if (!ov) return;
      var j = CART.jid && cariJ(CART.jid), items = cartItems(), t = cartTotal();
      if (!j || !items.length) { ov.remove(); updBar(); return; }
      var a = dAddr(), d = a ? dist(a.la, a.lo, j) : null, og = ongkir(j, d), ojek = menuDari(j).ant !== "sendiri";
      ov.innerHTML = '<div class="sjw"><div class="row"><button class="back" id="sjc_b" style="padding:0">‹ Kembali ke menu</button><button class="btn s o" id="sjc_k">Kosongkan</button></div>' +
        '<h2 style="margin:6px 0 2px">Keranjang</h2><div class="mute" style="margin-bottom:10px">' + esc(j.n) + "</div>" +
        items.map(function (c) {
          return '<div class="card" style="margin-bottom:8px"><div class="in row"><div style="min-width:0;flex:1"><b>' + esc(c.it.n) + '</b><div class="mute">' + rp(c.it.h) +
            '</div></div><div class="sjqty"><button class="chip" onclick="sjQ(\'' + j.id + "','" + c.it.id + '\',-1)">−</button><b>' + c.qty +
            '</b><button class="chip" onclick="sjQ(\'' + j.id + "','" + c.it.id + "',1)\">+</button></div></div></div>";
        }).join("") +
        '<div class="card"><div class="in row"><div style="min-width:0"><div class="mute">Antar ke</div><b style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' +
        (a ? esc(a.txt) : "Belum dipilih") + '</b>' + (a ? '<div class="mute" style="font-size:12px;overflow-wrap:anywhere">' + (a.d ? "Patokan: " + esc(a.d) : "Detail alamat / patokan belum diisi") + "</div>" : "") +
        '</div><button class="btn s o" onclick="sjDAlamat()">' + (a ? "Ubah" : "Pilih alamat") + "</button></div></div>" +
        '<input id="sjc_n" maxlength="60" placeholder="Catatan untuk toko (opsional), mis. tanpa pedas" value="' + esc(CART.note || "") + '">' +
        '<div class="card"><div class="in"><div class="row"><span>Makanan</span><b>' + rp(t.sub) + '</b></div><div class="row" style="margin-top:4px"><span>Ongkir' + (ojek ? " ojek" : "") +
        (d != null ? " (" + fk(d) + ")" : "") + "</span><b>" + rp(og) + '</b></div><div class="row" style="margin-top:8px;font-size:17px"><b>Total</b><b class="price">' + rp(t.sub + og) + "</b></div></div></div>" +
        '<div class="mute" style="margin-bottom:8px">' + (ojek
          ? "Total di atas sudah termasuk ongkir tetap. Bayar sekali setelah toko dan ojek menerima pesanan. Dana ditahan sampai makanan sampai dan Anda memberi kode serah-terima ke ojek."
          : "Bayar setelah toko menerima pesanan. Dana ditahan sampai Anda mengonfirmasi pesanan sudah sampai.") + "</div>" +
        '<button class="btn y" id="sjc_ok" style="width:100%">Pesan sekarang · ' + rp(t.sub + og) + "</button></div>";
      q("#sjc_b").onclick = function () { ov.remove(); updBar(); };
      q("#sjc_k").onclick = function () { CART = { jid: null, q: {}, note: "" }; ov.remove(); if (typeof render === "function") render(); };
      q("#sjc_n").oninput = function (e) { CART.note = e.target.value; };
      q("#sjc_ok").onclick = function () { pesanDelivery(j, items, t, a, d, og, ojek); };
    }
    async function pesanDelivery(j, items, t, a, d, og, ojek) {
      var btn = q("#sjc_ok");
      if (btn && btn.disabled) return;
      if (!a) { toast("Pilih alamat antar dulu"); return; }
      if (!a.d) { toast("Isi detail alamat / patokan dulu"); sjDAlamat(); return; }
      if (LB[j.uid]) { toast("Toko sedang tutup"); return; }
      if (d != null && d > MAXKM) { toast("Alamat antar di luar jangkauan toko (maks " + MAXKM + " km)"); return; }
      if (!hasMenu(j)) { toast("Menu toko sudah berubah. Buka toko lagi."); return; }
      if (j._nego === false) { toast("Toko ini belum bisa menerima pesanan menu online"); return; }
      var note = String(CART.note || "").trim().slice(0, 60), total = ojek ? t.sub : t.sub + og;
      if (ojek && (j.la == null || j.lo == null || d == null)) { toast("Toko belum menandai lokasi, belum bisa diantar ojek"); return; }
      if (ojek && og < 1000) { toast("Ongkir toko belum diatur"); return; }
      if (!(total >= 1000 && total <= 1000000)) { toast("Total pesanan harus antara Rp1.000 dan Rp1.000.000"); return; }
      var catatan = ("Pesanan: " + cartText() + " | Ongkir " + rp(og) + (ojek ? " (ojek, " + (d * FAKTOR).toFixed(1).replace(".", ",") + " km)" : "")).slice(0, 200);
      var ctt = note ? " | Catatan: " + note : "";
      var alamat = ("Antar ke: " + (a.d + " · " + a.txt).slice(0, 190 - ctt.length) + ctt).slice(0, 200);
      var id = Date.now(), n = new Date();
      if (btn) { btn.disabled = true; btn.textContent = "Mengirim..."; }
      try {
        await db.doc("pesanan/" + id).set({
          id: id, jid: sid(j.id), jn: j.n, h: total, pen: j.uid, pn: j.p, cus: U.uid, cn: UD.nama, hp: UD.hp || "",
          alamat: alamat, jadwal: hariIni() + " " + pad(n.getHours()) + ":" + pad(n.getMinutes()), catatan: catatan,
          st: "menunggu", at: id, la: a.la, lo: a.lo, ob: "c", nh: [{ b: "c", h: total, t: id }]
        });
      } catch (e) { if (btn) { btn.disabled = false; btn.textContent = "Pesan sekarang · " + rp(total); } toast(err(e)); return; }
      CART = { jid: null, q: {}, note: "" };
      var ov = q("#sjc"); if (ov) ov.remove();
      if (typeof S !== "undefined") { if (S.role !== "c" && typeof setRole === "function") setRole("c"); S.tab = "pesanan"; S.det = null; S.cat = null; }
      toast("Pesanan dikirim ke " + (j.n || "toko") + ". " + (ojek ? "Ojek pengantar dicarikan setelah toko menerima." : "Menunggu konfirmasi."));
      render();
    }

    /* ---------- penyedia: kelola menu ---------- */
    var idBaru = function () { return Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36); };
    window.kelolaMenu = function (jid) {
      var j = cariJ(jid);
      if (!j || !U || j.uid !== U.uid || q("#sjm")) return;
      gaya();
      var cur = ((MENU[sid(jid)] && MENU[sid(jid)].items) || []).map(function (i) { return Object.assign({}, i); }), ed = null, sibuk = false;
      var ant = (MENU[sid(jid)] && MENU[sid(jid)].ant) === "sendiri" ? "sendiri" : "ojek";
      var ov = document.createElement("div");
      ov.id = "sjm"; ov.className = "sjov";
      document.body.appendChild(ov);
      async function simpan(baru) {
        if (sibuk) return false;
        sibuk = true;
        try { await db.doc("menu/" + sid(jid)).set({ uid: U.uid, items: baru, ant: ant, at: Date.now() }); cur = baru; sibuk = false; return true; }
        catch (e) { sibuk = false; toast(err(e)); return false; }
      }
      function gambar() {
        var e = ed !== null && cur.find(function (i) { return i.id === ed; });
        ov.innerHTML = '<div class="sjw"><div class="row"><h2 style="margin:0">Menu ' + esc(j.n) + '</h2><button class="btn s o" id="sjm_x">Tutup</button></div>' +
          (j._nego === false ? '<div class="nt">Jasa ini diatur "harga pas". Aturan sistem hanya menerima pesanan menu jika "bisa nego" aktif, jadi pesanan makanan akan ditolak. Buat ulang jasa Food & Drink dengan "bisa nego" dicentang.</div>' : "") +
          (j.la ? "" : '<div class="nt">Lokasi toko belum ditandai, jadi jarak dan ongkir tidak bisa dihitung. Tandai lewat tombol Atur lokasi di Jasa saya.</div>') +
          '<div class="mute" style="margin:6px 0">Ongkir mengikuti tarif jasa: dasar ' + rp(j.h) + (j.bkm ? " + " + rp(j.bkm) + "/km" : "") + ". Buka atau tutup toko lewat tombol Libur di Beranda.</div>" +
          '<div class="mute" style="margin:6px 0' + (ant === "sendiri" ? ";display:none" : "") + '">🏍️ Terima pesanan di tab Pesanan masuk, ojek lalu dicarikan otomatis.</div>' +
          '<div' + (ant === "sendiri" ? "" : ' style="display:none"') + '><label class="mute">Pengantaran</label><select id="sjm_a"><option value="ojek"' + (ant === "ojek" ? " selected" : "") + '>Ojek Serba Jasa (driver dicarikan otomatis)</option><option value="sendiri"' + (ant === "sendiri" ? " selected" : "") + ">Antar sendiri (ongkir masuk ke toko)</option></select></div>" +
          '<div class="card"><div class="in"><b>' + (e ? "Ubah menu" : "Tambah menu") + "</b>" +
          '<input id="sjm_n" maxlength="40" placeholder="Nama menu, mis. Nasi goreng spesial" value="' + (e ? esc(e.n) : "") + '" style="margin-top:8px">' +
          '<input id="sjm_h" type="number" inputmode="numeric" placeholder="Harga (Rp)" value="' + (e ? e.h : "") + '">' +
          '<select id="sjm_k">' + CATS.map(function (k) { return "<option" + (e && e.k === k ? " selected" : "") + ">" + k + "</option>"; }).join("") + "</select>" +
          '<input id="sjm_d" maxlength="60" placeholder="Keterangan singkat (opsional)" value="' + (e ? esc(e.d) : "") + '">' +
          '<div class="row" style="gap:8px"><button class="btn y" id="sjm_s">' + (e ? "Simpan perubahan" : "Tambah ke menu") + "</button>" + (e ? '<button class="btn o" id="sjm_c">Batal</button>' : "") + "</div></div></div>" +
          "<h3>" + cur.length + " menu</h3>" +
          (cur.length ? cur.map(function (i) {
            return '<div class="card" style="margin-bottom:8px"><div class="in"><div class="row"><b>' + esc(i.n) + '</b><span class="price">' + rp(i.h) + "</span></div>" +
              '<div class="mute" style="font-size:12px">' + i.k + (i.d ? " · " + esc(i.d) : "") + (i.a === 0 ? " · HABIS" : "") + "</div>" +
              '<div class="row" style="margin-top:8px;justify-content:flex-start;gap:8px"><button class="btn s o" data-a="tgl" data-i="' + i.id + '">' + (i.a === 0 ? "Tersedia lagi" : "Tandai habis") +
              '</button><button class="btn s o" data-a="ubah" data-i="' + i.id + '">Ubah</button><button class="btn s o" data-a="hapus" data-i="' + i.id + '">Hapus</button></div></div></div>';
          }).join("") : '<p class="mute">Belum ada menu. Tambahkan menu pertama di atas. Toko baru tampil bergaya Food & Drink setelah punya menu.</p>') + "</div>";
        q("#sjm_x").onclick = function () { ov.remove(); };
        q("#sjm_a").onchange = async function (e) {
          var lama = ant; ant = e.target.value === "sendiri" ? "sendiri" : "ojek";
          if (await simpan(cur)) toast(ant === "ojek" ? "Pengantaran: ojek Serba Jasa" : "Pengantaran: antar sendiri"); else { ant = lama; gambar(); }
        };
        q("#sjm_s").onclick = async function () {
          var n = q("#sjm_n").value.trim(), h = Math.round(+q("#sjm_h").value), k = q("#sjm_k").value, d = q("#sjm_d").value.trim().slice(0, 60);
          if (n.length < 2) { toast("Isi nama menu"); return; }
          if (!(h >= 500 && h <= 500000)) { toast("Harga menu harus antara Rp500 dan Rp500.000"); return; }
          var baru;
          if (ed !== null) baru = cur.map(function (i) { return i.id === ed ? { id: i.id, n: n, h: h, k: k, d: d, a: i.a } : i; });
          else { if (cur.length >= 60) { toast("Maksimal 60 menu"); return; } baru = cur.concat([{ id: idBaru(), n: n, h: h, k: k, d: d, a: 1 }]); }
          if (await simpan(baru)) { ed = null; toast("Menu tersimpan"); gambar(); }
        };
        var bc = q("#sjm_c"); if (bc) bc.onclick = function () { ed = null; gambar(); };
        Array.prototype.forEach.call(ov.querySelectorAll("button[data-a]"), function (b) {
          b.onclick = async function () {
            var id = b.dataset.i, a = b.dataset.a;
            if (a === "ubah") { ed = id; gambar(); ov.scrollTop = 0; return; }
            if (a === "hapus") { if (!confirm("Hapus menu ini?")) return; if (await simpan(cur.filter(function (i) { return i.id !== id; }))) { if (ed === id) ed = null; gambar(); } return; }
            if (await simpan(cur.map(function (i) { return i.id === id ? Object.assign({}, i, { a: i.a === 0 ? 1 : 0 }) : i; }))) gambar();
          };
        });
      }
      gambar();
    };


    /* ---------- Delivery + ojek: cari driver setelah toko menerima ---------- */
    var ANT = {}, ANT_TTL = 170000;
    function infoAntar(o) {
      var c = String((o && o.catatan) || "");
      var m = c.indexOf("Pesanan: ") === 0 && /Ongkir Rp([\d.]+) \(ojek, ([\d,]+) km\)/.exec(c);
      if (!m) return null;
      var h = parseInt(m[1].replace(/\./g, ""), 10), k = parseFloat(m[2].replace(",", "."));
      return h >= 1000 && h <= 1000000 && isFinite(k) && k >= 0 && k <= 200 ? { h: h, km: k } : null;
    }
    function driverSudahAda(o) {
      return (typeof OM !== "undefined" && OM ? OM : []).some(function (x) {
        return x.catatan && String(x.catatan).indexOf("Antar makanan #" + o.id) === 0 && x.st !== "ditolak" && x.st !== "dibatalkan";
      });
    }
    function tutupSheet() { var e = q("#sjo"); if (e) e.remove(); }
    function tampilSheet(html) {
      gaya();
      var e = q("#sjo");
      if (!e) {
        e = document.createElement("div");
        e.id = "sjo";
        e.style.cssText = "position:fixed;left:10px;right:10px;bottom:78px;z-index:9990;max-width:540px;margin:0 auto;background:var(--card,#fff);color:var(--ink,#111);border:2px solid #194ac8;border-radius:14px;padding:12px;box-shadow:0 8px 28px rgba(0,0,0,.35)";
        document.body.appendChild(e);
      }
      e.innerHTML = html;
      return e;
    }
    function lupaSimpan(id) { try { localStorage.removeItem("sjAntar" + id); } catch (_) {} }
    async function buatPesananAntar(r, o, j) {
      var jd = cariJ(r.jid);
      if (!jd) { var d0 = await db.doc("jasa/" + r.jid).get(); jd = d0.exists ? d0.data() : null; }
      if (!jd) throw new Error("Jasa ojek tidak ditemukan");
      var id = r.id, n = new Date();
      var tujuan = String(o.alamat || "").replace(/^Antar ke: /, "").split(" | Catatan:")[0];
      var ringkas = String(o.catatan || "").slice(9).split(" | Ongkir")[0];
      await db.doc("pesanan/" + id).set({
        id: id, jid: sid(jd.id), jn: jd.n, h: r.h, pen: r.drv, pn: jd.p, cus: U.uid, cn: UD.nama, hp: UD.hp || "",
        alamat: (("Ambil: " + j.n + (j.l ? ", " + j.l : "")).slice(0, Math.max(60, 190 - tujuan.length)) + " → Antar: " + tujuan).slice(0, 200),
        jadwal: hariIni() + " " + pad(n.getHours()) + ":" + pad(n.getMinutes()),
        catatan: ("Antar makanan #" + o.id + " | " + j.n + " | " + ringkas).slice(0, 200),
        st: "menunggu", at: id, la: r.la, lo: r.lo, ob: "c", nh: [{ b: "c", h: r.h, t: id }]
      });
    }
    async function mulaiAntar(o) {
      var inf = infoAntar(o), j = cariJ(o.jid);
      if (!inf || !j || j.la == null || j.lo == null) return;
      var st = ANT[o.id] = { rid: null, un: null, timer: null, selesai: false };
      var rid = null;
      try { var sv = JSON.parse(localStorage.getItem("sjAntar" + o.id) || "null"); if (sv && Date.now() - sv.at < ANT_TTL) rid = String(sv.rid); } catch (_) {}
      if (!rid) {
        var b3 = function (x) { return Math.round(x * 1000) / 1000; }, t0 = Date.now();
        rid = String(t0);
        var first = String((UD && UD.nama) || "").trim().split(/\s+/)[0].slice(0, 14) || "Pencari";
        try {
          await db.doc("ojekreq/" + rid).set({
            id: t0, cus: U.uid, cn: ("Makanan: " + first).slice(0, 30), la: b3(j.la), lo: b3(j.lo), tla: b3(o.la), tlo: b3(o.lo),
            km: +inf.km.toFixed(1), h: inf.h, st: "cari", at: t0
          });
        } catch (e) {
          st.selesai = true;
          tutupSheet();
          toast(e && e.code === "permission-denied" ? "Ojek pengantar belum bisa dicari. Pastikan KTP akun Anda sudah disetujui." : err(e));
          return;
        }
        try { localStorage.setItem("sjAntar" + o.id, JSON.stringify({ rid: rid, at: t0 })); } catch (_) {}
        /* kirim notifikasi ke ojek terdekat agar masuk walau HP mereka terkunci */
        U.getIdToken().then(function (tk) {
          return fetch("https://serba-jasa-push.nugrohosidik94.workers.dev/ojek", {
            method: "POST", headers: { Authorization: "Bearer " + tk, "Content-Type": "application/json" }, body: JSON.stringify({ rid: rid })
          });
        }).catch(function (e) { console.warn("panggil ojek", e); });
      }
      st.rid = rid;
      var cari = function () {
        var e = tampilSheet('<b>🏍️ Mencari ojek pengantar...</b><div class="mute" style="margin:6px 0">Pesanan dari ' + esc(j.n) + " · ongkos " + rp(inf.h) + " · ± " + fk(inf.km) +
          '. Jangan tutup aplikasi sampai ada ojek yang menerima.</div><button class="btn o" id="sjo_b" style="width:100%">Batalkan pencarian</button>');
        q("#sjo_b").onclick = function () { selesaiCari(true); };
      };
      var gagal = function () {
        var e = tampilSheet('<b>Belum ada ojek yang menerima</b><div class="mute" style="margin:6px 0">Pesanan dari ' + esc(j.n) + ' tetap berjalan. Coba cari ojek lagi.</div><div class="row" style="gap:8px"><button class="btn y" id="sjo_r" style="flex:1">Cari lagi</button><button class="btn o" id="sjo_t" style="flex:1">Tutup</button></div>');
        q("#sjo_r").onclick = function () { delete ANT[o.id]; lupaSimpan(o.id); tutupSheet(); cekAntar(); };
        q("#sjo_t").onclick = tutupSheet;
      };
      var selesaiCari = function (batal) {
        st.selesai = true;
        if (st.timer) clearTimeout(st.timer);
        if (st.un) { st.un(); st.un = null; }
        if (batal) db.doc("ojekreq/" + rid).update({ st: "batal" }).catch(function () {});
        lupaSimpan(o.id);
        if (batal) { gagal(); } else tutupSheet();
      };
      cari();
      st.timer = setTimeout(function () { if (!st.selesai) selesaiCari(true); }, ANT_TTL);
      st.un = db.doc("ojekreq/" + rid).onSnapshot(async function (s) {
        var r = s.data();
        if (!r || st.selesai) return;
        if (r.st === "batal") { selesaiCari(false); gagal(); return; }
        if (r.st !== "diambil") return;
        selesaiCari(false);
        try {
          await buatPesananAntar(r, o, j);
          toast("Ojek pengantar ditemukan: " + (r.dn || "driver") + ". Bayar ongkir di tab Pesanan.");
        } catch (e) { toast(err(e)); }
      }, function () {});
    }
    function cekAntar() {
      if (typeof U === "undefined" || !U || !UD || typeof OM === "undefined" || !OM) return;
      OM.forEach(function (o) {
        if (o.st !== "diterima" || ANT[o.id] || !infoAntar(o) || driverSudahAda(o)) return;
        mulaiAntar(o);
      });
    }
    setInterval(function () { try { cekAntar(); } catch (e) { console.warn("antar", e); } }, 4000);

    /* ================= PENYAMBUNG KE TAMPILAN YANG ADA ================= */
    var _kv = katView;
    katView = function () {
      if (typeof S !== "undefined" && S.cat === "Delivery") return deliveryHome();
      var h = _kv.apply(this, arguments);
      if (typeof S === "undefined" || !S.cat || S.cat === "Ojek" || typeof h !== "string" || h.indexOf("sjTerdekat") >= 0) return h;
      var i = h.indexOf("<h3>"), b = tombolTerdekat(S.cat);
      return i >= 0 ? h.slice(0, i) + b + h.slice(i) : h + b;
    };
    if (typeof cariView === "function") {
      var _cv = cariView;
      cariView = function () {
        var h = _cv.apply(this, arguments);
        if (typeof S === "undefined" || !S.kat || S.kat === "Ojek" || typeof h !== "string" || h.indexOf("sjTerdekat") >= 0) return h;
        var i = h.indexOf('<div id="res">');
        if (i < 0) return h;
        var b = S.kat === "Delivery"
          ? '<button class="btn y" style="width:100%;margin:12px 0 4px" onclick="S.kat=\'\';S.cat=\'Delivery\';render()">Buka Food &amp; Drink: toko dan menu</button>'
          : tombolTerdekat(S.kat);
        return h.slice(0, i) + b + h.slice(i);
      };
    }
    var _dv = detailView;
    detailView = function (j) {
      if (hasMenu(j)) return tokoView(j);
      var h = _dv.apply(this, arguments);
      return j && j.k === "Delivery" ? '<div class="nt">Toko ini belum mengisi menu, jadi belum bisa dipesan.</div>' + h : h;
    };
    var _ps = pesan;
    pesan = function (id) {
      var j = cariJ(id);
      if (hasMenu(j)) { if (typeof S !== "undefined") { S.form = null; S.det = j.id; } render(); return; }
      if (j && j.k === "Delivery") { toast("Toko ini belum mengisi menu, belum bisa dipesan"); return; }
      return _ps.apply(this, arguments);
    };
    var _js = jasaSaya;
    jasaSaya = function () {
      var h = _js.apply(this, arguments);
      if (typeof h !== "string" || !U) return h;
      J.filter(function (j) { return j.uid === U.uid && j.k === "Delivery"; }).forEach(function (j) {
        var a = '<button class="btn s o" onclick="bukaLoc(' + j.id + ')">';
        h = h.split(a).join('<button class="btn s y" onclick="kelolaMenu(' + j.id + ')">Toko saya · Kelola menu</button>' + a);
        if (!hasMenu(j)) h = '<div class="nt"><b>' + esc(j.n) + '</b> belum tampil ke pembeli. Ketuk "Kelola menu" lalu isi minimal satu menu.</div>' + h;
      });
      return h;
    };
    ["card", "card2"].forEach(function (nm) {
      var f = window[nm];
      if (typeof f !== "function") return;
      window[nm] = function (j) {
        var h = f.apply(this, arguments);
        return typeof h === "string" && hasMenu(j) ? h.replace("Mulai Rp", "Ongkir mulai Rp") : h;
      };
    });

    /* form "Tambah jasa": label khusus Delivery */
    var teksDel = {
      fn: "Nama warung atau toko, mis. Warung Bu Sri",
      fl: "Alamat warung atau toko",
      fd: "Jualan apa? mis. nasi goreng, es teh",
      fh: "Ongkir dasar / minimum (Rp)",
      fb: "Ongkir per km (Rp)"
    };
    function terapDel() {
      var k = q("#fk"), del = !!k && k.value === "Delivery", blok = q("#dlx");
      Object.keys(teksDel).forEach(function (id) {
        var e = q("#" + id); if (!e) return;
        if (del) { if (e.dataset.adel === undefined) e.dataset.adel = e.getAttribute("placeholder") || ""; e.setAttribute("placeholder", teksDel[id]); }
        else if (e.dataset.adel !== undefined && e.getAttribute("placeholder") === teksDel[id]) e.setAttribute("placeholder", e.dataset.adel);
      });
      var fh = q("#fh"), fb = q("#fb"), fng = q("#fng");
      [fh, fb].forEach(function (e) { if (e) e.style.display = del ? "none" : ""; });
      if (fng && fng.parentNode) fng.parentNode.style.display = del ? "none" : "";
      if (del) { if (fh) fh.value = TARIF.dasar; if (fb) fb.value = TARIF.perKm; if (fng) fng.checked = true; }
      else if (k && k.dataset.wasdel) { if (fh) fh.value = ""; if (fb) fb.value = ""; }
      if (k) k.dataset.wasdel = del ? "1" : "";
      var bs = q('button[onclick="simpanJasa()"]');
      if (bs) { if (del) { bs.textContent = "Daftar toko, lalu isi menu"; } else if (bs.textContent === "Daftar toko, lalu isi menu") bs.textContent = "Simpan jasa"; }
      if (del && !blok) {
        var fl = q("#fl");
        if (fl) fl.insertAdjacentHTML("beforebegin", '<div id="dlx" class="mute" style="margin:0 0 10px"><b>Khusus pemilik warung atau toko.</b><br>1. Isi nama, alamat, dan tandai lokasi di peta<br>2. Isi menu dan harga<br>3. Terima pesanan, ojek dicarikan otomatis</div>');
      } else if (!del && blok) blok.remove();
    }
    document.addEventListener("change", function (e) { if (e.target && e.target.id === "fk") terapDel(); });
    document.addEventListener("focusin", function (e) { if (e.target && e.target.id === "fk") labelAntar(); });
    if (typeof tambahView === "function") {
      var _tv = tambahView;
      tambahView = function () { setTimeout(terapDel, 0); return _tv.apply(this, arguments); };
    }

    /* setelah daftar toko, langsung buka isian menu */
    if (typeof simpanJasa === "function") {
      var _sj = simpanJasa;
      simpanJasa = async function () {
        var k = q("#fk"), toko = !!k && k.value === "Delivery";
        if (toko && typeof PIN !== "undefined" && !PIN) { toast("Tandai lokasi toko di peta dulu"); return; }
        var lama = {}; J.forEach(function (j) { lama[sid(j.id)] = 1; });
        var r = await _sj.apply(this, arguments);
        if (toko) setTimeout(function () {
          var baru = J.find(function (j) { return !lama[sid(j.id)] && U && j.uid === U.uid && j.k === "Delivery"; });
          if (baru) kelolaMenu(baru.id);
        }, 600);
        return r;
      };
    }

    /* label tampilan saja: kategori "Delivery" tampil sebagai "Food & Drink" + sub "Pesan Antar" (nilai tersimpan tetap Delivery) */
    function labelAntar() {
      try {
        document.querySelectorAll("button.kat, button.kt, button.chip").forEach(function (b) {
          for (var n = b.firstChild; n; n = n.nextSibling) {
            if (n.nodeType === 3 && /(^|\s)Delivery\s*$/.test(n.nodeValue)) {
              n.nodeValue = n.nodeValue.replace(/Delivery(\s*)$/, "Food & Drink$1");
              if (!b.classList.contains("chip") && !b.querySelector(".sjsub")) b.insertAdjacentHTML("beforeend", '<small class="sjsub" style="display:block;font-size:11px;opacity:.75">Pesan Antar</small>');
              break;
            }
          }
        });
        document.querySelectorAll("#fk option, .tag, .mute, b").forEach(function (e) {
          if (e.children.length === 0 && e.textContent.trim() === "Delivery") {
            if (e.tagName === "OPTION") e.value = "Delivery";
            e.textContent = "Food & Drink";
          }
        });
      } catch (_) {}
    }
    var _rl = render;
    render = function () { var r = _rl.apply(this, arguments); setTimeout(labelAntar, 0); return r; };
    setTimeout(labelAntar, 0);
    try {
      var _mo = new MutationObserver(function () { _mo.disconnect(); labelAntar(); _mo.observe(document.body, { childList: true, subtree: true }); });
      _mo.observe(document.body, { childList: true, subtree: true });
    } catch (_) {}

    window.__sjKat = { infoAntar: infoAntar, hasMenu: hasMenu, ongkir: ongkir, bersih: bersih, tokoList: tokoList, cartText: cartText, MENU: function () { return MENU; } };
    try { render(); } catch (_) {}
  } catch (e) { console.warn("patch-kategori", e); }
})();
