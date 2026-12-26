/* SERBA JASA - form "Pesan jasa" ringkas. Muat PALING AKHIR.
   Hanya mengubah tampilan: id isian (oa, otj, ot, oj, oc, obr, opn) dan data pesanan tetap sama. */
(function () {
  "use strict";
  if (window.__formRingkas || typeof formView !== "function" || typeof kirimPesanan !== "function") return;
  window.__formRingkas = true;

  var draf = {}, untuk = null, jadwalkan = false;
  var ID = ["oa", "otj", "ot", "oj", "oc", "obr", "opn", "oh"];
  var dua = function (n) { return (n < 10 ? "0" : "") + n; };

  var st = document.createElement("style");
  st.textContent =
    ".sjf input{margin:0 0 8px!important}.sjf .card{margin-bottom:10px}" +
    ".sjf #mp{height:180px!important}.sjf .dua{display:flex;gap:8px}.sjf .dua input{flex:1;min-width:0}" +
    ".sjf .pil{display:flex;gap:8px;margin:0 0 8px}.sjf .pil .chip{flex:1}" +
    ".sjf details{margin:0 0 8px}.sjf summary{cursor:pointer;font-weight:600;padding:6px 0;color:#1d4ed8}";
  document.head.appendChild(st);

  var _fv = formView;
  formView = function (j) {
    if (j && j.k === "Ojek") {
      if (!O || O.id !== j.id) { buang(); bangun(j); }
      return '<div id="sjo-slot"></div>';
    }
    var h = _fv.apply(this, arguments);
    if (!j) return h;
    if (untuk !== j.id) { untuk = j.id; draf = {}; jadwalkan = false; }
    var w = document.createElement("div");
    w.className = "sjf";
    w.innerHTML = h;
    var $w = function (s) { return w.querySelector(s); };
    var ojek = j.k === "Ojek";

    /* label di atas kolom alamat dijadikan teks di dalam kolom */
    var isi = { oa: ojek ? "📍 Jemput di mana?" : j.k === "Delivery" ? "📍 Ambil di mana?" : "📍 Alamat lengkap",
      otj: ojek ? "🏁 Mau ke mana?" : "🏁 Antar ke mana?", obr: "📦 Barang yang diantar",
      opn: "👤 Nama dan HP penerima", oc: ojek ? "Contoh: tunggu di depan Indomaret, saya pakai jaket hitam" : j.k === "Delivery" ? "Contoh: titip ke satpam, jangan sampai terbalik" : "Contoh: rumah pagar biru, samping masjid" };
    Object.keys(isi).forEach(function (id) {
      var e = $w("#" + id);
      if (!e) return;
      var l = e.previousElementSibling;
      if (l && l.tagName === "LABEL") l.remove();
      e.setAttribute("placeholder", isi[id]);
      e.setAttribute("aria-label", isi[id].replace(/^\S+ /, ""));
    });

    /* jadwal: "Sekarang" atau pilih waktu. Ojek selalu sekarang. */
    var t = $w("#ot"), jm = $w("#oj");
    if (t && jm) {
      [t, jm].forEach(function (e) {
        var l = e.previousElementSibling;
        if (l && l.tagName === "LABEL") l.remove();
      });
      var blok = document.createElement("div");
      t.parentNode.insertBefore(blok, t);
      t.setAttribute("aria-label", "Tanggal");
      jm.setAttribute("aria-label", "Jam");
      blok.innerHTML = ojek ? "" :
        '<div class="pil"><button type="button" class="chip' + (jadwalkan ? "" : " on") + '" data-w="0">⚡ Secepatnya</button>' +
        '<button type="button" class="chip' + (jadwalkan ? " on" : "") + '" data-w="1">📅 Jadwalkan</button></div>';
      var baris = document.createElement("div");
      baris.className = "dua";
      if (ojek || !jadwalkan) baris.style.display = "none";
      baris.appendChild(t);
      baris.appendChild(jm);
      blok.appendChild(baris);
    }

    /* catatan disembunyikan sampai dibutuhkan */
    var c = $w("#oc");
    if (c) {
      var d = document.createElement("details");
      if (draf.oc) d.setAttribute("open", "");
      d.innerHTML = "<summary>+ Catatan (opsional)</summary>";
      c.parentNode.insertBefore(d, c);
      d.appendChild(c);
    }

    var mp = $w("#mp");
    if (mp && mp.previousElementSibling && mp.previousElementSibling.tagName === "LABEL")
      mp.previousElementSibling.textContent = ojek ? "Tandai titik jemput di peta" : "Tandai lokasi di peta";

    var kirim = $w('button[onclick="kirimPesanan()"]');
    if (kirim) {
      kirim.textContent = "Pesan sekarang";
      kirim.style.width = "100%";
      var ket = kirim.nextElementSibling;
      if (ket && ket.tagName === "P") ket.textContent = "Bayar lewat aplikasi setelah penyedia menerima.";
    }

    /* kartu harga: judul dan penjelasan panjang dibuang, tinggal isian tawaran */
    var oh = $w("#oh");
    if (oh) {
      var isiKartu = oh.parentNode;
      [isiKartu.querySelector(":scope > b"), isiKartu.querySelector(":scope > .mute:not(#jk):not(label)")].forEach(function (x) { if (x) x.remove(); });
    }

    /* isian tidak hilang saat layar digambar ulang */
    ID.forEach(function (id) {
      var e = $w("#" + id);
      if (e && draf[id]) e.setAttribute("value", draf[id]);
    });
    return w.outerHTML;
  };

  function simpanDraf(e) {
    var x = e.target;
    if (S.form && x && ID.indexOf(x.id) >= 0) draf[x.id] = x.value;
  }
  document.addEventListener("input", simpanDraf, true);
  document.addEventListener("change", simpanDraf, true);

  document.addEventListener("click", function (e) {
    if (e.target.closest && e.target.closest(".sjf #jk a")) setTimeout(function () { var x = document.querySelector("#oh"); if (x) draf.oh = x.value; }, 0);
  });

  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest(".sjf .pil button");
    if (!b) return;
    jadwalkan = b.getAttribute("data-w") === "1";
    b.parentNode.querySelectorAll("button").forEach(function (x) { x.classList.toggle("on", x === b); });
    b.parentNode.nextElementSibling.style.display = jadwalkan ? "" : "none";
  });

  var _kp = kirimPesanan;
  kirimPesanan = async function () {
    var j = jb(S.form);
    if (j && j.k !== "Ojek" && !jadwalkan) {
      var t = document.querySelector("#ot"), w = document.querySelector("#oj"), n = new Date();
      if (t && w) { t.value = hariIni(); w.value = dua(n.getHours()) + ":" + dua(n.getMinutes()); }
    }
    var h = await _kp.apply(this, arguments);
    if (!S.form) { draf = {}; untuk = null; jadwalkan = false; }
    return h;
  };

  /* ===================== FORM OJEK: jemput otomatis, pilih tujuan, tarif tampil dulu ===================== */
  var O = null; /* keadaan form ojek yang sedang terbuka */
  var API = function () { return window.__ojekPanggil || {}; };
  var q = function (s) { return O && O.el.querySelector(s); };

  var so = document.createElement("style");
  so.textContent =
    ".sjo .atas{display:flex;align-items:center;gap:12px;margin:0 0 8px}.sjo .atas .back{padding:0;margin:0;font-size:28px;line-height:1}.sjo .atas b{font-size:17px}" +
    ".sjo .ttk{border:1px solid var(--line,#dce5f7);background:var(--card,#fff);border-radius:16px;overflow:hidden}" +
    ".sjo .brs{display:flex;align-items:center;gap:10px;padding:0 10px}.sjo .brs+.sug+.brs{border-top:1px solid var(--line,#dce5f7)}" +
    ".sjo .brs i{width:12px;height:12px;flex:none;border-radius:50%;background:#1d4ed8}.sjo .brs i.t{border-radius:2px;background:#f59e0b}" +
    ".sjo .brs input{flex:1;min-width:0;border:0!important;background:none!important;box-shadow:none!important;margin:0!important;padding:13px 0!important}" +
    ".sjo .brs.on{background:rgba(29,78,216,.07)}.sjo .brs button{border:0;background:none;color:#1d4ed8;font:inherit;font-weight:700;font-size:13px;flex:none}" +
    ".sjo .sug div{padding:9px 14px;border-top:1px solid var(--line,#dce5f7);cursor:pointer;font-size:13px}.sjo .sug b{display:block;font-size:14px}" +
    ".sjo .cpt{display:flex;gap:8px;margin:8px 0 0;flex-wrap:wrap}" +
    ".sjo .petaw{position:relative;margin:8px 0;isolation:isolate}.sjo #sjom{height:clamp(170px,30vh,260px);border-radius:14px}" +
    ".sjo .pin{position:absolute;left:50%;top:50%;width:26px;height:26px;margin:-31px 0 0 -13px;border:4px solid #fff;border-radius:50% 50% 50% 0;transform:rotate(-45deg);box-shadow:0 3px 8px rgba(0,0,0,.35);z-index:1000;pointer-events:none}" +
    ".sjo #oc{margin:0 0 8px!important}.sjo .tarif{display:flex;justify-content:space-between;align-items:center;gap:8px}.sjo .tarif b{font-size:20px;color:#1d4ed8}" +
    ".sjo .tw{display:block;margin:4px 0 0 auto;border:0;background:none;color:#1d4ed8;font:inherit;font-weight:700}.sjo #sjoh{margin:4px 0 0!important}" +
    ".sjo .btn.y{width:100%;margin-top:8px}.sjo .btn.y:disabled{opacity:.5}";
  document.head.appendChild(so);

  var kunci = function () { return "sj_tempat_" + (U && U.uid); };
  function tempat() { try { return JSON.parse(localStorage.getItem(kunci())) || {}; } catch (_) { return {}; } }
  function ingat(nama, t) { try { var x = tempat(); x[nama] = t; localStorage.setItem(kunci(), JSON.stringify(x)); } catch (_) {} }
  var titikTeks = function (t) { return "Titik peta " + t.la.toFixed(5) + "," + t.lo.toFixed(5); };

  function tarif(j) {
    if (!O.pick || !O.tuj) return null;
    var jarak = km(O.pick.la, O.pick.lo, O.tuj.la, O.tuj.lo) * (API().FAKTOR || 1.3);
    var h = j.h;
    if (j.nego !== false) {
      h = API().harga ? API().harga(j, jarak) : Math.max(j.h, Math.round((j.h + (+j.bkm || 0) * jarak) / 500) * 500);
    }
    return { km: jarak, h: h };
  }
  function tawaran() { var e = q("#sjoh"); return e && e.style.display !== "none" && e.value.trim() !== "" ? Math.round(+e.value) : 0; }

  function segar() {
    if (!O) return;
    var j = jb(O.id); if (!j) return;
    var t = tarif(j), nego = j.nego !== false, tw = tawaran(), akhir = t ? (tw > 0 ? tw : t.h) : 0;
    q("#sjo-rp").textContent = t ? rp(t.h) : "Pilih tujuan dulu";
    q("#sjo-km").textContent = t ? "Jarak ± " + fk(t.km) + (nego ? "" : " · harga pas") : "";
    q("#sjo-tw").style.display = t && nego ? "" : "none";
    var b = q("#sjo-kirim");
    if (!b.classList.contains("morph")) { b.disabled = !t; b.textContent = t ? "Pesan sekarang · " + rp(akhir) : "Pesan sekarang"; }
    q("#oh").value = akhir || "";
    q("#sjo-pa").classList.toggle("on", O.aktif === "pick");
    q("#sjo-pt").classList.toggle("on", O.aktif === "tuj");
    var x = tempat();
    q("#sjo-rumah").textContent = x.rumah ? "🏠 Rumah" : "+ Simpan sebagai Rumah";
    q("#sjo-rumah").style.display = x.rumah || O.tuj ? "" : "none";
    q("#sjo-akhir").style.display = x.akhir ? "" : "none";
    q("#sjo-ganti").style.display = x.rumah && O.tuj && km(x.rumah.la, x.rumah.lo, O.tuj.la, O.tuj.lo) > 0.05 ? "" : "none";
    gambarPeta();
  }

  /* titik yang sedang dipilih = pin tengah; titik lainnya = penanda biasa */
  function gambarPeta() {
    var m = O.map; if (!m) return;
    O.lapis.clearLayers();
    var lain = O.aktif === "tuj" ? O.pick : O.tuj;
    if (lain) L.circleMarker([lain.la, lain.lo], { radius: 8, color: "#fff", weight: 3, fillOpacity: 1, fillColor: O.aktif === "tuj" ? "#1d4ed8" : "#f59e0b" }).addTo(O.lapis);
    if (O.pick && O.tuj) L.polyline([[O.pick.la, O.pick.lo], [O.tuj.la, O.tuj.lo]], { color: "#1d4ed8", weight: 3, dashArray: "6 8" }).addTo(O.lapis);
    q(".pin").style.background = O.aktif === "tuj" ? "#f59e0b" : "#1d4ed8";
  }

  function set(w, la, lo, teks, geser) {
    if (!O) return;
    var t = O[w] = { la: la, lo: lo }, inp = q(w === "pick" ? "#oa" : "#otj"), ini = O;
    var n = O.urut[w] = (O.urut[w] || 0) + 1;
    if (teks) inp.value = teks.slice(0, inp.maxLength);
    else {
      inp.value = titikTeks(t).slice(0, inp.maxLength);
      if (API().alamatDari) API().alamatDari(la, lo).then(function (a) { if (a && O === ini && O.urut[w] === n) inp.value = a.slice(0, inp.maxLength); });
    }
    if (geser && O.map) O.map.setView([la, lo], 16);
    segar();
  }

  function gps(paksa) {
    var ini = O;
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(function (p) {
      if (O !== ini || (!paksa && O.pick)) return;
      var diTujuan = O.aktif === "tuj" && O.tuj;
      set("pick", p.coords.latitude, p.coords.longitude, "", !diTujuan);
      if (!paksa) { O.aktif = "tuj"; segar(); }
    }, function () { if (O === ini && (paksa || !O.pick)) toast("Lokasi tidak terbaca. Ketik titik jemput atau geser peta."); },
    { enableHighAccuracy: true, timeout: 15000 });
  }

  function saran(w) {
    var inp = q(w === "pick" ? "#oa" : "#otj"), box = q(w === "pick" ? "#sjo-sa" : "#sjo-st"), timer, n = 0, ini = O;
    inp.addEventListener("focus", function () { O.aktif = w; if (O[w] && O.map) O.map.setView([O[w].la, O[w].lo], 16); segar(); });
    inp.addEventListener("input", function () {
      clearTimeout(timer);
      O[w] = null; O.urut[w] = (O.urut[w] || 0) + 1; box.innerHTML = ""; segar();
      var v = inp.value.trim(), urut = ++n;
      if (v.length < 3 || !API().cariTempat) return;
      timer = setTimeout(function () {
        var c = O && O.map ? O.map.getCenter() : null, dekat = (O && O.pick) || (c ? { la: c.lat, lo: c.lng } : { la: -7.7, lo: 110.6 });
        box.innerHTML = "<div>Mencari lokasi...</div>";
        API().cariTempat(v, dekat).then(function (r) {
          if (O !== ini || urut !== n) return;
          box.innerHTML = "";
          if (!r.length) { box.innerHTML = "<div>Tidak ditemukan. Coba nama lain atau geser peta.</div>"; return; }
          r.slice(0, 4).forEach(function (x) {
            var d = document.createElement("div");
            d.innerHTML = "<b>" + esc(x.nama) + "</b>" + esc(x.sub) + (x.sub ? " · " : "") + fk(x.d);
            d.addEventListener("click", function () { n++; box.innerHTML = ""; inp.blur(); set(w, x.la, x.lo, x.sub ? x.nama + ", " + x.sub : x.nama, true); });
            box.appendChild(d);
          });
        }).catch(function () { if (O === ini && urut === n) box.innerHTML = "<div>Pencarian gagal. Geser peta saja.</div>"; });
      }, 350);
    });
    inp.addEventListener("blur", function () { setTimeout(function () { n++; box.innerHTML = ""; }, 250); });
  }

  function bangun(j) {
    var el = document.createElement("div");
    el.className = "sjo";
    el.innerHTML =
      '<div class="atas"><button class="back" aria-label="Kembali" onclick="S.form=null;render()">‹</button><b>' + esc(j.n) + "</b></div>" +
      '<div class="ttk"><div class="brs" id="sjo-pa"><i></i><input id="oa" maxlength="100" autocomplete="off" placeholder="Jemput di mana?" aria-label="Titik jemput"><button type="button" id="sjo-gps">◎ Lokasi saya</button></div><div class="sug" id="sjo-sa"></div>' +
      '<div class="brs" id="sjo-pt"><i class="t"></i><input id="otj" maxlength="80" autocomplete="off" placeholder="Mau ke mana?" aria-label="Tujuan"></div><div class="sug" id="sjo-st"></div></div>' +
      '<div class="cpt"><button type="button" class="chip" id="sjo-rumah"></button><button type="button" class="chip" id="sjo-akhir">🕘 Tujuan terakhir</button><button type="button" class="chip" id="sjo-ganti">Jadikan ini Rumah</button></div>' +
      '<div class="petaw"><div id="sjom"></div><div class="pin"></div></div>' +
      '<input id="oc" maxlength="80" placeholder="Ciri-ciri Anda, mis. baju merah, depan Indomaret" aria-label="Catatan">' +
      '<div class="card"><div class="in"><div class="tarif"><span>Tarif<div class="mute" id="sjo-km"></div></span><b id="sjo-rp"></b></div></div></div>' +
      '<button type="button" class="tw" id="sjo-tw">Tawar harga</button>' +
      '<input id="sjoh" type="number" inputmode="numeric" placeholder="Tawaran Anda (Rp)" style="display:none">' +
      '<div style="display:none"><input id="ot" type="date"><input id="oj" type="time"><input id="oh"></div>' +
      '<button class="btn y" id="sjo-kirim" onclick="kirimPesanan()">Pesan sekarang</button>';
    O = { id: j.id, el: el, map: null, pick: null, tuj: null, aktif: "pick", urut: {} };
    saran("pick"); saran("tuj");
    q("#sjo-gps").onclick = function () { gps(true); };
    q("#sjo-tw").onclick = function () { var e = q("#sjoh"); e.style.display = e.style.display === "none" ? "" : "none"; segar(); if (e.style.display !== "none") e.focus(); };
    q("#sjoh").oninput = segar;
    function pakai(t) { O.aktif = "tuj"; set("tuj", t.la, t.lo, t.teks, true); }
    q("#sjo-rumah").onclick = function () {
      var x = tempat();
      if (x.rumah) return pakai(x.rumah);
      ingat("rumah", { la: O.tuj.la, lo: O.tuj.lo, teks: q("#otj").value }); toast("Rumah tersimpan di HP ini"); segar();
    };
    q("#sjo-ganti").onclick = function () { ingat("rumah", { la: O.tuj.la, lo: O.tuj.lo, teks: q("#otj").value }); toast("Rumah diperbarui"); segar(); };
    q("#sjo-akhir").onclick = function () { var x = tempat(); if (x.akhir) pakai(x.akhir); };
    var awal = typeof PIN !== "undefined" && PIN ? PIN : null; /* "Pesan lagi" membawa titik jemput lama */
    segar();
    if (awal) { set("pick", awal.la, awal.lo, "", false); O.aktif = "tuj"; segar(); } else gps(false);
  }

  function pasangPeta() {
    if (O.map) { O.map.invalidateSize(); return; }
    var box = q("#sjom");
    if (typeof L === "undefined") { box.innerHTML = '<p class="mute" style="padding:12px">Peta gagal dimuat. Periksa koneksi internet.</p>'; q(".pin").style.display = "none"; return; }
    var j = jb(O.id), t = O[O.aktif] || O.pick || (j && j.la ? { la: j.la, lo: j.lo } : { la: -7.7, lo: 110.6 });
    var m = O.map = L.map(box).setView([t.la, t.lo], 15);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(m);
    O.lapis = L.layerGroup().addTo(m);
    m.on("dragend", function () { var c = m.getCenter(); set(O.aktif, c.lat, c.lng, "", false); });
    m.on("click", function (e) { set(O.aktif, e.latlng.lat, e.latlng.lng, "", true); });
    gambarPeta();
    setTimeout(function () { if (O && O.map === m) m.invalidateSize(); }, 250);
  }

  function buang() { if (!O) return; if (O.map) O.map.remove(); O = null; }
  var LAYAR = ["role", "tab", "det", "form", "room", "cat", "sub", "rev", "lap", "pw", "prov", "loc", "omap", "bayar", "trk", "lapa", "ep", "lb", "dp", "isiv", "ls", "set"];
  var tanda = function () { return LAYAR.map(function (k) { return S[k] ? String(S[k].id || S[k]) : ""; }).join("|"); };
  var _render = render;
  render = function () {
    /* data baru dari server tidak menggambar ulang form ojek, agar ketikan dan peta tidak hilang */
    if (O && S.form === O.id && O.tanda === tanda() && O.el.isConnected && U && UD && jb(O.id)) return;
    var h = _render.apply(this, arguments);
    var slot = document.querySelector("#sjo-slot");
    if (slot && O) { slot.replaceWith(O.el); O.tanda = tanda(); pasangPeta(); }
    else if (!S.form) buang();
    return h;
  };

  var _kirim = kirimPesanan;
  kirimPesanan = async function () {
    var j = O && jb(S.form);
    if (!j || j.k !== "Ojek" || S.form !== O.id) return _kirim.apply(this, arguments);
    var t = tarif(j);
    if (!O.pick || !t) { toast("Pilih titik jemput dan tujuan dulu"); return; }
    var tw = j.nego !== false ? tawaran() : 0;
    if (tawaran() && j.nego !== false && !(tw >= 1000 && tw <= 1000000)) { toast("Isi tawaran yang valid, atau kosongkan"); return; }
    var ini = O, tujuan = { la: O.tuj.la, lo: O.tuj.lo, teks: q("#otj").value };
    var c = q("#oc"), ciri = c.value.trim();
    try { if ((await db.doc("libur/" + j.uid).get()).exists) { toast("Penyedia sedang libur"); return; } } catch (_) {}
    if (O !== ini) return;
    PIN = { la: O.pick.la, lo: O.pick.lo };
    q("#oh").value = tw || t.h;
    c.value = ((ciri ? ciri + " | " : "") + "Jarak ±" + fk(t.km) + " | Tujuan peta: " + tujuan.la.toFixed(5) + "," + tujuan.lo.toFixed(5)).slice(0, 200);
    try { return await _kirim.apply(this, arguments); }
    finally {
      if (!S.form) ingat("akhir", tujuan);
      else c.value = ciri;
    }
  };
})();
