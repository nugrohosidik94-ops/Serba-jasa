/* giveaway.js - Fitur Give Away SERBA JASA (sisi pencari dan penyedia).
   Pasang di index.html SETELAH patch-libur.js:  <script src="giveaway.js"></script>
   Tidak menghapus fitur lain. Menggantikan dua kartu "Untuk pencari / Untuk penyedia" di beranda dengan kartu Give Away ringkas.
   Poin: penyedia, tiap Rp100.000 nilai order selesai per hari (WIB) = 1 poin, sisa hangus.
   Tingkat: 150 (jaket atau kaos), 1.500 (kulkas, mesin cuci, atau TV), 15.000 (motor matic). */
(function () {
  "use strict";
  var T = function (f) { try { return f(); } catch (e) { console.error(e); } };
  var PER = 100000;
  var TIERS = [
    { n: 1, poin: 150, judul: "Jaket atau kaos", opsi: ["Jaket", "Kaos"] },
    { n: 2, poin: 1500, judul: "Kulkas, mesin cuci, atau TV", opsi: ["Kulkas", "Mesin cuci", "TV"] },
    { n: 3, poin: 15000, judul: "Motor matic", opsi: ["Motor matic"] }
  ];
  var STAT = { diajukan: "Diajukan", diproses: "Diproses", dikirim: "Dikirim", selesai: "Selesai", ditolak: "Ditolak" };
  var TNC = [
    "Program Give Away SERBA JASA khusus untuk penyedia jasa yang KTP-nya sudah terverifikasi dan pengajuan penyedianya sudah disetujui admin.",
    "Poin dihitung dari total nilai order yang selesai dalam satu hari (pukul 00.00 sampai 23.59 WIB). Tiap kelipatan Rp100.000 pada hari itu sama dengan 1 poin. Sisa di bawah Rp100.000 pada hari itu hangus dan tidak dibawa ke hari berikutnya.",
    "Order dihitung setelah selesai, dibayar lewat aplikasi, dikonfirmasi, dan dananya sudah masuk ke dompet penyedia. Order yang dibatalkan, di-refund, atau masih dalam pengaduan tidak dihitung.",
    "Order antar akun yang sama atau antar akun milik satu orang, serta transaksi yang direkayasa, tidak dihitung. Admin berhak membatalkan poin dan hadiah, serta memblokir akun, jika ditemukan kecurangan.",
    "Tingkat hadiah: 150 poin mendapat jaket atau kaos SERBA JASA (pilih satu), 1.500 poin mendapat kulkas, mesin cuci, atau TV (pilih satu), dan 15.000 poin mendapat motor matic.",
    "Poin tidak berkurang saat hadiah diklaim. Tiap tingkat hanya dapat diklaim satu kali untuk setiap akun, dan hadiah tidak dapat ditukar dengan uang.",
    "Klaim akan diverifikasi admin sebelum hadiah diproses. Merek, tipe, dan warna hadiah ditentukan SERBA JASA. Gambar hadiah di aplikasi hanya ilustrasi.",
    "Biaya pengiriman hadiah, pengurusan dokumen kendaraan, dan pajak hadiah yang berlaku mengikuti ketentuan yang diumumkan admin.",
    "SERBA JASA dapat mengubah atau menghentikan program dengan pemberitahuan di aplikasi. Poin yang sudah dicapai sebelum perubahan tetap dapat diklaim."
  ];
  var CARA = [
    "Selesaikan order lewat aplikasi dan pastikan pencari jasa mengonfirmasi pekerjaan selesai.",
    "Setelah dana masuk ke dompet Anda, nilai order itu dihitung untuk hari tersebut.",
    "Tiap total Rp100.000 dalam satu hari menjadi 1 poin. Contoh: Rp350.000 dalam sehari menjadi 3 poin, sisa Rp50.000 hangus.",
    "Saat poin mencapai tingkat hadiah, tombol Klaim muncul di halaman Give Away."
  ];

  var GC = [], CFGG = { aktif: true, tnc: "" }, unsub = [], uidAktif = null, ERR = false, DR = {};

  function esc2(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function rpf(n) { return "Rp" + Number(n || 0).toLocaleString("id-ID"); }
  function nf(n) { return Number(n || 0).toLocaleString("id-ID"); }
  function dk(ms) { return new Date(ms + 25200000).toISOString().slice(0, 10); }
  function tglf(k) { var p = k.split("-"); return p[2] + "/" + p[1] + "/" + p[0]; }
  function wkt(o) { return +(o.tc || o.ts || o.at || 0); }
  function sah(o, uid) {
    return !!o && o.pen === uid && o.cus !== o.pen && o.st === "selesai" && o.pay === "lunas" &&
      (o.cair === "saldo" || o.cair === "dicairkan") && +o.h > 0;
  }
  /* Dipakai juga oleh admin (patch-admin-giveaway.js) lewat salinan fungsi yang sama */
  function hitung(orders, uid) {
    var per = {}, poin = 0, k;
    (orders || []).forEach(function (o) {
      if (!sah(o, uid)) return;
      k = dk(wkt(o)); per[k] = (per[k] || 0) + (+o.h || 0);
    });
    var hari = Object.keys(per).sort().reverse().map(function (d) { var p = Math.floor(per[d] / PER); poin += p; return { d: d, omzet: per[d], poin: p }; });
    var td = dk(Date.now()), t = per[td] || 0;
    return { poin: poin, hari: hari, hariIni: { omzet: t, poin: Math.floor(t / PER) } };
  }

  function penyedia() { return !!(UD && UD.penyedia === "disetujui"); }
  function dataSaya() { return penyedia() ? hitung(typeof OI !== "undefined" ? OI : [], U.uid) : { poin: 0, hari: [], hariIni: { omzet: 0, poin: 0 } }; }
  function klaimTier(n) { for (var i = 0; i < GC.length; i++) if (GC[i].tier === n) return GC[i]; return null; }
  function berikut(poin) { for (var i = 0; i < TIERS.length; i++) if (poin < TIERS[i].poin) return TIERS[i]; return null; }

  /* ---------- listener Firestore ---------- */
  function henti() { unsub.forEach(function (f) { T(f); }); unsub = []; GC = []; uidAktif = null; ERR = false; }
  function mulai(u) {
    if (uidAktif === u.uid) return;
    henti(); uidAktif = u.uid;
    try {
      unsub.push(db.collection("giveaway").where("uid", "==", u.uid).onSnapshot(function (s) {
        GC = s.docs.map(function (d) { var x = d.data(); x.id = d.id; return x; }); ERR = false; T(render);
      }, function () { ERR = true; }));
      unsub.push(db.doc("giveaway_cfg/main").onSnapshot(function (s) {
        var d = s.exists ? s.data() : {}; CFGG = { aktif: d.aktif !== false, tnc: d.tnc || "" }; T(render);
      }, function () { }));
    } catch (e) { console.error(e); }
  }
  T(function () {
    firebase.auth().onAuthStateChanged(function (u) { if (u) mulai(u); else henti(); });
  });

  /* ---------- gaya dan gambar ---------- */
  function css() {
    if (document.getElementById("ga-css")) return;
    var s = document.createElement("style"); s.id = "ga-css";
    s.textContent = "@keyframes gabob{from{transform:translateY(0) rotate(-4deg)}to{transform:translateY(-9px) rotate(4deg)}}" +
      "@keyframes gatw{from{opacity:.25}to{opacity:1}}" +
      ".ga-bl{animation:gabob 2.6s ease-in-out infinite alternate;transform-origin:50% 100%}.ga-bl2{animation-duration:3.3s;animation-delay:-1.1s}.ga-bl3{animation-duration:2.9s;animation-delay:-2s}" +
      ".ga-cf{animation:gatw 1.4s ease-in-out infinite alternate}.ga-cf2{animation-duration:2s;animation-delay:-.8s}" +
      "@media (prefers-reduced-motion:reduce){.ga-bl,.ga-cf{animation:none}}" +
      ".ga-pg{background:#F5F8FF;color:#1A2340;margin:0;padding:0 0 18px;border-radius:14px}.ga-pg *{box-sizing:border-box}" +
      ".ga-bar{display:flex;align-items:center;gap:12px;padding:12px 14px;background:#fff;border-bottom:.5px solid #E1E6F2;font-size:16px;font-weight:500;border-radius:14px 14px 0 0}" +
      ".ga-bar button{background:none;border:0;font-size:22px;line-height:1;padding:0 6px 0 0;color:#1A2340;cursor:pointer}" +
      ".ga-b{display:inline-block;font:500 14px system-ui,sans-serif;border:0;border-radius:10px;padding:10px 14px;cursor:pointer}" +
      ".ga-o{background:#F5880A;color:#fff}.ga-l{background:#fff;color:#1646C4;border:1px solid #1646C4}";
    document.head.appendChild(s);
  }
  var SV = {
    kulkas: '<svg viewBox="0 0 64 64" width="30" aria-label="Kulkas"><rect x="19" y="6" width="26" height="52" rx="3" fill="#EFEFEF" stroke="#878787" stroke-width="1.5"/><line x1="19" y1="24" x2="45" y2="24" stroke="#878787" stroke-width="1.5"/><rect x="39" y="12" width="2.5" height="8" rx="1" fill="#5E5E5E"/><rect x="39" y="29" width="2.5" height="14" rx="1" fill="#5E5E5E"/></svg>',
    cuci: '<svg viewBox="0 0 64 64" width="30" aria-label="Mesin cuci"><rect x="17" y="7" width="30" height="51" rx="3" fill="#EFEFEF" stroke="#878787" stroke-width="1.5"/><line x1="17" y1="19" x2="47" y2="19" stroke="#878787" stroke-width="1.2"/><circle cx="32" cy="39" r="12" fill="#B5D4F4" stroke="#878787" stroke-width="2"/><circle cx="32" cy="39" r="7" fill="#85B7EB"/></svg>',
    tv: '<svg viewBox="0 0 64 64" width="30" aria-label="TV"><rect x="6" y="16" width="52" height="29" rx="2" fill="#2C2C2C"/><rect x="9" y="19" width="46" height="23" fill="#378ADD"/><polygon points="9,42 28,26 38,34 44,29 55,38 55,42" fill="#85B7EB"/><rect x="28" y="45" width="8" height="4" fill="#5E5E5E"/><rect x="20" y="49" width="24" height="3" rx="1.5" fill="#5E5E5E"/></svg>',
    motor: '<svg viewBox="0 0 64 64" width="56" aria-label="Motor matic"><circle cx="14" cy="47" r="7.5" fill="#2C2C2C"/><circle cx="14" cy="47" r="3" fill="#B3B3B3"/><circle cx="50" cy="47" r="7.5" fill="#2C2C2C"/><circle cx="50" cy="47" r="3" fill="#B3B3B3"/><path d="M9 36 L32 33 L33 42 L15 45 Q9 44 9 36 Z" fill="#1B3FC0"/><path d="M10 33 Q12 29 22 29 L32 30 L32 33 L10 36 Z" fill="#2C2C2C"/><rect x="32" y="41" width="11" height="3" rx="1" fill="#444"/><path d="M40 41 L42 22 L47 22 L48 42 Z" fill="#1B3FC0"/><line x1="47" y1="24" x2="50" y2="47" stroke="#5E5E5E" stroke-width="2"/><line x1="42" y1="19" x2="49" y2="19" stroke="#2C2C2C" stroke-width="2.5" stroke-linecap="round"/></svg>'
  };
  function thumbs(n) {
    if (n === 1) return '<img src="ga-jaket.png" alt="Jaket" style="height:44px;width:auto"><img src="ga-kaos.png" alt="Kaos" style="height:44px;width:auto;margin-left:2px">';
    if (n === 2) return SV.kulkas + SV.cuci + SV.tv;
    return SV.motor;
  }

  /* ---------- kartu ringkas di beranda ---------- */
  function kartu() {
    css();
    var d = dataSaya(), pr = penyedia(), nx = berikut(d.poin);
    var pct = nx ? Math.min(100, Math.round(d.poin / nx.poin * 100)) : 100;
    var isi;
    if (pr) {
      isi = '<div style="display:flex;align-items:baseline;gap:6px;margin-top:6px"><span style="font-size:26px;font-weight:500;color:#fff">' + nf(d.poin) + '</span><span style="font-size:13px;color:#CFE0FF">poin</span></div>' +
        '<div style="height:8px;background:rgba(255,255,255,.25);border-radius:4px;overflow:hidden;margin-top:6px"><div style="width:' + pct + '%;height:100%;background:#FFC83D;border-radius:4px"></div></div>' +
        '<div style="font-size:12px;color:#CFE0FF;margin-top:6px">' + (nx ? nf(nx.poin - d.poin) + " poin lagi ke " + esc2(nx.judul.toLowerCase()) : "Semua tingkat hadiah sudah tercapai") + '</div>';
    } else {
      isi = '<div style="font-size:15px;font-weight:500;color:#fff;margin-top:8px">Jadi penyedia, raih hadiahnya</div>' +
        '<div style="font-size:12px;color:#CFE0FF;margin-top:4px">Jaket, kaos, kulkas, mesin cuci, TV, sampai motor matic.</div>';
    }
    return '<!--Kenapa lewat SERBA JASA--><div class="ga-kartu" onclick="GA.buka()" style="background:#1B3FC0;border-radius:14px;padding:12px 14px;position:relative;overflow:hidden;margin:10px 0;cursor:pointer">' +
      '<img src="ga-logo-putih.png" alt="" style="position:absolute;right:-18px;top:-26px;width:150px;opacity:.13;pointer-events:none">' +
      '<div style="position:relative"><div style="display:flex;align-items:center;justify-content:space-between"><span style="font-size:13px;color:#CFE0FF">Give Away</span>' +
      '<span style="font-size:12px;color:#fff;background:rgba(255,255,255,.2);padding:5px 10px;border-radius:12px">Lihat detail ›</span></div>' + isi + '</div></div>';
  }

  /* ---------- halaman detail ---------- */
  function poster(d, pr) {
    var nx = berikut(d.poin), pct = nx ? Math.min(100, Math.round(d.poin / nx.poin * 100)) : 100;
    var rays = "";
    [[240, 100, 235.2, 136.2], [221.2, 170, 199, 199], [170, 221.2, 136.2, 235.2], [100, 240, 63.8, 235.2], [30, 221.2, 1, 199], [-21.2, 170, -35.2, 136.2], [-40, 100, -35.2, 63.8], [-21.2, 30, 1, 1], [30, -21.2, 63.8, -35.2], [100, -40, 136.2, -35.2], [170, -21.2, 199, 1], [221.2, 30, 235.2, 63.8]].forEach(function (p) { rays += '<polygon points="100,100 ' + p[0] + ',' + p[1] + ' ' + p[2] + ',' + p[3] + '"/>'; });
    var bl = function (c, cls, st, w, hl) { return '<svg class="ga-bl ' + cls + '" viewBox="0 0 30 64" width="' + w + '" aria-hidden="true" style="position:absolute;' + st + '"><path d="M15 42 Q17 54 14 62" fill="none" stroke="#B5D4F4" stroke-width=".8"/><ellipse cx="15" cy="17" rx="11" ry="15" fill="' + c + '"/><ellipse cx="11" cy="11" rx="2.6" ry="4.4" fill="' + hl + '" opacity=".55"/><path d="M12 31 L18 31 L15 35 Z" fill="' + c + '"/></svg>'; };
    var cf = function (st, cls) { return '<span class="ga-cf ' + (cls || "") + '" style="position:absolute;' + st + '"></span>'; };
    var left;
    if (pr) {
      left = '<div style="font-size:12px;color:#CFE0FF">Total poin Anda</div><div style="font-size:38px;font-weight:500;color:#fff;line-height:1.1">' + nf(d.poin) + '</div>' +
        '<div style="height:9px;background:rgba(255,255,255,.28);border-radius:5px;overflow:hidden;margin-top:8px"><div style="width:' + pct + '%;height:100%;background:#FFC83D;border-radius:5px"></div></div>' +
        '<div style="font-size:12px;color:#fff;margin-top:6px">' + (nx ? nf(nx.poin - d.poin) + " poin lagi ke hadiah berikutnya" : "Semua tingkat tercapai") + '</div>';
    } else {
      left = '<div style="font-size:15px;font-weight:500;color:#fff;line-height:1.3">Jadi penyedia jasa, kumpulkan poin, raih hadiahnya</div>' +
        '<div class="ga-b ga-o" style="margin-top:10px;padding:8px 12px;font-size:13px" onclick="GA.jadi()">Daftar jadi penyedia</div>';
    }
    return '<div style="background:#1B3FC0;border-radius:16px;position:relative;overflow:hidden;height:212px;margin:12px 12px 0">' +
      '<svg viewBox="0 0 200 200" width="340" aria-hidden="true" style="position:absolute;right:-140px;bottom:-150px;pointer-events:none"><g fill="#fff" opacity=".1">' + rays + '</g></svg>' +
      '<img src="ga-logo-putih.png" alt="" style="position:absolute;left:-30px;top:60px;width:210px;opacity:.09;pointer-events:none">' +
      '<svg viewBox="0 0 300 26" width="100%" preserveAspectRatio="none" aria-hidden="true" style="position:absolute;top:0;left:0;height:26px"><path d="M0 2 Q150 16 300 2" fill="none" stroke="#B5D4F4" stroke-width=".8"/><polygon points="9,3.5 29,3.5 19,19" fill="#FFC83D"/><polygon points="49,6 69,6 59,21.5" fill="#fff"/><polygon points="89,7.8 109,7.8 99,23.3" fill="#F5880A"/><polygon points="140,8.5 160,8.5 150,24" fill="#FFC83D"/><polygon points="191,7.8 211,7.8 201,23.3" fill="#fff"/><polygon points="231,6 251,6 241,21.5" fill="#F5880A"/><polygon points="271,3.5 291,3.5 281,19" fill="#FFC83D"/></svg>' +
      cf("top:40px;left:196px;width:8px;height:8px;border-radius:2px;background:#FFC83D;transform:rotate(20deg)") +
      cf("top:70px;left:214px;width:6px;height:10px;border-radius:2px;background:#fff;transform:rotate(-30deg)", "ga-cf2") +
      cf("top:100px;left:190px;width:6px;height:6px;border-radius:50%;background:#F5880A") +
      cf("top:140px;left:160px;width:7px;height:7px;border-radius:2px;background:#85B7EB;transform:rotate(45deg)", "ga-cf2") +
      cf("top:36px;right:14px;width:6px;height:6px;border-radius:50%;background:#fff") +
      cf("top:170px;left:14px;width:6px;height:10px;border-radius:2px;background:#FFC83D;transform:rotate(30deg)", "ga-cf2") +
      bl("#FFC83D", "", "left:186px;top:38px", 30, "#fff") + bl("#fff", "ga-bl2", "left:214px;top:74px", 26, "#85B7EB") + bl("#F5880A", "ga-bl3", "left:168px;top:92px", 24, "#fff") +
      '<img src="ga-moderator.png" alt="Moderator Give Away" style="position:absolute;right:10px;bottom:12px;width:92px;height:92px;border-radius:50%;border:3px solid #fff;object-fit:cover">' +
      '<div style="position:absolute;left:12px;top:30px"><svg viewBox="0 0 200 40" width="168" role="img" aria-label="Hadiah menanti"><polygon points="0,8 16,8 16,34 0,34 8,21" fill="#D69A00"/><polygon points="200,8 184,8 184,34 200,34 192,21" fill="#D69A00"/><polygon points="10,34 18,34 18,40 10,34" fill="#8A6200"/><polygon points="190,34 182,34 182,40 190,34" fill="#8A6200"/><rect x="10" y="4" width="180" height="30" fill="#FFC83D"/><text x="100" y="25" text-anchor="middle" font-size="16" font-weight="500" fill="#4A2A00">Hadiah menanti</text></svg></div>' +
      '<div style="position:absolute;left:16px;right:112px;top:82px">' + left + '</div></div>';
  }

  function barisTier(t, d, pr) {
    var c = klaimTier(t.n), cukup = pr && d.poin >= t.poin, st, aksi = "";
    var nx = berikut(d.poin), aktif = nx && nx.n === t.n;
    if (c) st = '<span style="font-size:12px;background:' + (c.st === "ditolak" ? "#FCEBEB;color:#A32D2D" : "#EAF3DE;color:#3B6D11") + ';padding:4px 10px;border-radius:8px">' + (c.st === "diajukan" ? "Diklaim" : (STAT[c.st] || c.st)) + '</span>';
    else if (cukup) st = '<span class="ga-b ga-o" style="padding:6px 12px;font-size:13px" onclick="event.stopPropagation();GA.klaim(' + t.n + ')">Klaim</span>';
    else if (aktif && pr) st = '<span style="font-size:12px;background:#FFC83D;color:#3A2200;padding:4px 10px;border-radius:8px;font-weight:500">' + Math.min(99, Math.floor(d.poin / t.poin * 100)) + '%</span>';
    else st = '<span style="font-size:12px;background:#EFEFEF;color:#5E5E5E;padding:4px 10px;border-radius:8px">Terkunci</span>';
    return '<div style="display:flex;align-items:center;gap:10px;padding:10px 12px;' + (t.n < 3 ? "border-bottom:.5px solid #E1E6F2;" : "") + (aktif && pr && !c ? "border-left:3px solid #FFC83D;background:#EEF3FF;" : "") + '">' +
      '<div style="display:flex;width:76px;flex-shrink:0;justify-content:center;align-items:center">' + thumbs(t.n) + '</div>' +
      '<div style="flex:1;min-width:0"><div style="font-size:14px;font-weight:500;line-height:1.25">' + esc2(t.judul) + '</div><div style="font-size:12px;color:#5B6585">' + nf(t.poin) + ' poin' + (t.n === 3 ? " · hadiah utama" : "") + '</div></div>' + st + '</div>';
  }

  function detail() {
    css();
    var pr = penyedia(), d = dataSaya();
    var btn = function (t, f, hl) { return '<div onclick="' + f + '" style="background:#fff;border:' + (hl ? "1px solid #1646C4;color:#1646C4;font-weight:500" : ".5px solid #D9E2F5") + ';font-size:13px;text-align:center;padding:10px 6px;border-radius:10px;cursor:pointer">' + t + '</div>'; };
    return '<div class="ga-pg"><div class="ga-bar"><button onclick="sjBack()" aria-label="Kembali">‹</button>Give Away</div>' +
      (CFGG.aktif ? "" : '<div style="margin:12px;padding:10px 12px;background:#FFF1C2;color:#7A4A00;border-radius:10px;font-size:13px">Program Give Away sedang dijeda. Poin Anda tetap tersimpan.</div>') +
      poster(d, pr) +
      '<div style="background:#fff;border:.5px solid #D9E2F5;border-radius:14px;overflow:hidden;margin:12px">' + TIERS.map(function (t) { return barisTier(t, d, pr); }).join("") + '</div>' +
      (pr ? '<div style="background:#fff;border:.5px solid #D9E2F5;border-radius:12px;padding:10px 14px;margin:0 12px 12px;display:flex;justify-content:space-between;gap:8px"><div><div style="font-size:12px;color:#5B6585">Hari ini</div><div style="font-size:15px;font-weight:500">' + rpf(d.hariIni.omzet) + '</div></div><div style="text-align:right"><div style="font-size:12px;color:#5B6585">Poin hari ini</div><div style="font-size:15px;font-weight:500;color:#3B6D11">+' + d.hariIni.poin + ' poin</div></div></div>' : "") +
      '<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:0 12px">' +
      btn("Syarat dan ketentuan", "GA.ke(\'gatnc\')", 1) + btn("Cara dapat poin", "GA.ke(\'gacara\')") + btn("Riwayat poin dan klaim", "GA.ke(\'gariwayat\')") + btn("Pertanyaan umum", "GA.ke(\'gatnc\')") + '</div></div>';
  }

  function halaman(judul, isi) {
    css();
    return '<div class="ga-pg"><div class="ga-bar"><button onclick="sjBack()" aria-label="Kembali">‹</button>' + judul + '</div><div style="padding:14px">' + isi + '</div></div>';
  }
  function tncHal() {
    var arr = CFGG.tnc ? CFGG.tnc.split(/\n+/).filter(Boolean) : TNC;
    return halaman("Syarat dan ketentuan", '<ol style="margin:0;padding-left:20px;font-size:14px;line-height:1.55;display:flex;flex-direction:column;gap:8px">' + arr.map(function (x) { return "<li>" + esc2(x) + "</li>"; }).join("") + '</ol>');
  }
  function caraHal() {
    return halaman("Cara dapat poin", '<ol style="margin:0;padding-left:20px;font-size:14px;line-height:1.55;display:flex;flex-direction:column;gap:8px">' + CARA.map(function (x) { return "<li>" + esc2(x) + "</li>"; }).join("") + '</ol>');
  }
  function riwayatHal() {
    var d = dataSaya();
    var h = '<div style="font-size:13px;font-weight:500;margin-bottom:6px">Klaim hadiah</div>';
    h += GC.length ? GC.slice().sort(function (a, b) { return a.tier - b.tier; }).map(function (c) {
      return '<div style="background:#fff;border:.5px solid #D9E2F5;border-radius:10px;padding:10px 12px;margin-bottom:8px"><div style="display:flex;justify-content:space-between;gap:8px"><b style="font-size:14px">' + esc2(c.hadiah) + (c.ukuran ? " · " + esc2(c.ukuran) : "") + '</b><span style="font-size:12px;color:#185FA5">' + esc2(STAT[c.st] || c.st) + '</span></div><div style="font-size:12px;color:#5B6585;margin-top:2px">Tingkat ' + c.tier + " · " + nf(c.poin) + ' poin · ' + new Date(c.at).toLocaleDateString("id-ID") + '</div>' + (c.cat ? '<div style="font-size:12px;margin-top:4px">Catatan admin: ' + esc2(c.cat) + '</div>' : "") + '</div>';
    }).join("") : '<p style="font-size:13px;color:#5B6585;margin:0 0 10px">Belum ada klaim.</p>';
    h += '<div style="font-size:13px;font-weight:500;margin:12px 0 6px">Poin harian</div>';
    h += d.hari.length ? '<div style="background:#fff;border:.5px solid #D9E2F5;border-radius:10px;overflow:hidden">' + d.hari.slice(0, 31).map(function (x) {
      return '<div style="display:flex;justify-content:space-between;padding:9px 12px;border-bottom:.5px solid #E1E6F2;font-size:13px"><span>' + tglf(x.d) + '</span><span style="color:#5B6585">' + rpf(x.omzet) + '</span><b style="color:' + (x.poin ? "#3B6D11" : "#5B6585") + '">+' + x.poin + '</b></div>';
    }).join("") + '</div>' : '<p style="font-size:13px;color:#5B6585;margin:0">Belum ada poin.</p>';
    return halaman("Riwayat poin dan klaim", h);
  }
  function klaimHal(n) {
    var t = TIERS[n - 1], d = dataSaya();
    if (!t) return detail();
    if (klaimTier(n)) return riwayatHal();
    if (!penyedia() || d.poin < t.poin) return halaman("Klaim hadiah", '<p style="font-size:14px">Poin Anda belum cukup untuk tingkat ini.</p>');
    DR = DR.n === n ? DR : { n: n, h: t.opsi.length === 1 ? t.opsi[0] : "", u: "", hp: (UD && UD.hp) || "", a: "", ok: false };
    var inp = 'style="width:100%;padding:10px;border:1px solid #D9E2F5;border-radius:10px;font-size:14px;background:#fff;color:#1A2340"';
    var h = '<div style="font-size:14px;font-weight:500;margin-bottom:8px">Pilih hadiah Anda</div><div style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px">' + t.opsi.map(function (o, i) {
      return '<label style="display:flex;align-items:center;gap:10px;background:#fff;border:1px solid ' + (DR.h === o ? "#1B3FC0" : "#D9E2F5") + ';border-radius:10px;padding:10px 12px;font-size:14px"><input type="radio" name="gah" ' + (DR.h === o ? "checked" : "") + ' onchange="GA.d(\'h\',' + JSON.stringify(o).replace(/"/g, "&quot;") + ');GA.ulang()"> ' + esc2(o) + '</label>';
    }).join("") + '</div>';
    if (n === 1) h += '<div style="font-size:14px;font-weight:500;margin-bottom:6px">Ukuran</div><select ' + inp + ' onchange="GA.d(\'u\',this.value)"><option value="">Pilih ukuran</option>' + ["S", "M", "L", "XL", "XXL"].map(function (x) { return '<option ' + (DR.u === x ? "selected" : "") + '>' + x + '</option>'; }).join("") + '</select><div style="height:12px"></div>';
    h += '<div style="font-size:14px;font-weight:500;margin-bottom:6px">Nomor HP aktif</div><input ' + inp + ' inputmode="tel" maxlength="16" value="' + esc2(DR.hp) + '" oninput="GA.d(\'hp\',this.value)"><div style="height:12px"></div>' +
      '<div style="font-size:14px;font-weight:500;margin-bottom:6px">Alamat pengiriman lengkap</div><textarea ' + inp + ' rows="3" maxlength="200" oninput="GA.d(\'a\',this.value)">' + esc2(DR.a) + '</textarea><div style="height:12px"></div>' +
      '<label style="display:flex;gap:8px;font-size:13px;line-height:1.4"><input type="checkbox" ' + (DR.ok ? "checked" : "") + ' onchange="GA.d(\'ok\',this.checked)"> <span>Saya sudah membaca dan setuju dengan <a href="javascript:void(0)" onclick="GA.ke(\'gatnc\')" style="color:#1646C4">syarat dan ketentuan</a>.</span></label>' +
      '<div class="ga-b ga-o" style="width:100%;text-align:center;margin-top:14px" onclick="GA.kirim(' + n + ')">Kirim klaim</div>';
    return halaman("Klaim: " + esc2(t.judul), h);
  }

  /* ---------- aksi ---------- */
  window.GA = {
    TIERS: TIERS,
    hitung: hitung,
    buka: function () { S.set = "ga"; render(); window.scrollTo(0, 0); },
    ke: function (s) { S.set = s; render(); window.scrollTo(0, 0); },
    klaim: function (n) { if (!CFGG.aktif) { toast("Program sedang dijeda"); return; } if (ERR) { toast("Fitur klaim belum aktif. Coba lagi nanti."); return; } DR = {}; S.set = "gaklaim" + n; render(); window.scrollTo(0, 0); },
    d: function (k, v) { DR[k] = v; },
    ulang: function () { render(); },
    jadi: function () { S.tab = "profil"; S.set = "peran"; render(); },
    kirim: async function (n) {
      var t = TIERS[n - 1], d = dataSaya(), hp = String(DR.hp || "").replace(/\s+/g, ""), al = String(DR.a || "").trim();
      if (!t || !penyedia() || !UD || UD.ktp !== "disetujui") { toast("Hanya penyedia terverifikasi yang dapat klaim"); return; }
      if (d.poin < t.poin) { toast("Poin belum cukup"); return; }
      if (klaimTier(n)) { toast("Tingkat ini sudah diklaim"); return; }
      if (!DR.h) { toast("Pilih hadiah dulu"); return; }
      if (n === 1 && !DR.u) { toast("Pilih ukuran dulu"); return; }
      if (!/^[0-9+]{9,16}$/.test(hp)) { toast("Nomor HP belum valid"); return; }
      if (al.length < 15) { toast("Alamat pengiriman terlalu singkat"); return; }
      if (!DR.ok) { toast("Centang persetujuan syarat dan ketentuan"); return; }
      try {
        await db.doc("giveaway/" + U.uid + "_" + n).set({ uid: U.uid, nama: UD.nama || "", hp: hp, tier: n, hadiah: DR.h, ukuran: n === 1 ? DR.u : "", alamat: al.slice(0, 200), poin: d.poin, st: "diajukan", at: Date.now() });
        DR = {}; toast("Klaim terkirim. Admin akan memverifikasi."); S.set = "gariwayat"; render();
      } catch (e) { toast(typeof err === "function" ? err(e) : "Gagal mengirim klaim"); }
    }
  };

  /* ---------- pasang ke aplikasi ---------- */
  T(function () {
    untungUI = function () {
      var fav = "";
      try {
        fav = FAV.map(function (u) {
          var j = J.find(function (x) { return x.uid === u; }), nm = (j && j.p) || (PUB[u] && PUB[u].pf && PUB[u].pf.nama) || "Penyedia";
          return '<div class="mini" style="flex:0 0 130px;background:linear-gradient(135deg,#be185d,#f472b6)" onclick="S.prov=\'' + esc(u) + '\';S.tab=\'pp\';render()">' + av(u, nm, 34) + '<b>' + esc(nm) + '</b><span>Langganan</span></div>';
        }).join("");
      } catch (e) { }
      return (fav ? '<h3>❤️ Langganan saya</h3><div class="hs">' + fav + '</div>' : "") + kartu();
    };
  });
  T(function () {
    var _hv = homeView;
    homeView = function () {
      if (U && UD && typeof S.set === "string" && S.set.indexOf("ga") === 0) {
        if (S.set === "gatnc") return tncHal();
        if (S.set === "gacara") return caraHal();
        if (S.set === "gariwayat") return riwayatHal();
        if (S.set.indexOf("gaklaim") === 0) return klaimHal(+S.set.slice(7));
        return detail();
      }
      return _hv();
    };
  });
  /* jika pengguna pindah tab, tutup halaman Give Away */
  T(function () {
    var _v = view;
    view = function () {
      if (U && UD && UD.role !== "admin" && S.tab !== "home" && typeof S.set === "string" && S.set.indexOf("ga") === 0) { S.set = null; }
      return _v();
    };
  });
  T(function () { if (U && UD) render(); });
})();
