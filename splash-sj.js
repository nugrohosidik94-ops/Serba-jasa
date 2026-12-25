/* SERBA JASA - Splash pembuka beranimasi.
   File mandiri: menyuntikkan CSS + HTML sendiri, tidak mengubah kode aplikasi.
   Semua nama diawali "sps-" supaya tidak bentrok dengan style yang sudah ada. */
(function () {
  "use strict";
  if (window.__spsLoaded) return;
  window.__spsLoaded = true;

  var MIN_MS = 3600;   // minimal tampil (agar animasi sempat terlihat)
  var MAX_MS = 9000;   // pengaman: pasti tertutup walau koneksi lambat
  var start = Date.now(), closed = false, loaded = false;

  var css = '' +
  '#sps{position:fixed;inset:0;z-index:100000;overflow:hidden;display:flex;flex-direction:column;align-items:center;' +
  'background:linear-gradient(180deg,#1d6bff 0%,#4aa3ff 35%,#bfe0ff 62%,#eaf4ff 72%);' +
  'transition:opacity .7s ease,transform .7s ease,visibility .7s;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}' +
  '#sps.sps-out{opacity:0;transform:scale(1.06);visibility:hidden;pointer-events:none}' +
  '#sps *{box-sizing:border-box}' +
  '.sps-wave{position:absolute;left:-20%;width:140%;border-radius:50%;pointer-events:none}' +
  '.sps-wave.t2{top:-24vh;height:40vh;background:#ffc400;transform:rotate(-8deg) translateY(6px);z-index:0;animation:spsSway 7s ease-in-out infinite .4s}' +
  '.sps-wave.t1{top:-28vh;height:42vh;background:#0a3fc4;transform:rotate(-8deg);z-index:1;animation:spsSway 7s ease-in-out infinite}' +
  '.sps-wave.b1{bottom:-22vh;height:38vh;background:#ffc400;z-index:1;animation:spsSway 8s ease-in-out infinite reverse}' +
  '.sps-wave.b2{bottom:-27vh;height:40vh;background:linear-gradient(180deg,#1747d1,#0a2fa0);z-index:2;animation:spsSway 8s ease-in-out infinite}' +
  '@keyframes spsSway{0%,100%{translate:0 0}50%{translate:2% 10px}}' +
  '.sps-sun{position:absolute;left:-60px;top:16vh;width:190px;height:190px;border-radius:50%;z-index:1;' +
  'background:radial-gradient(circle,#fff 0%,#fff6c2 25%,rgba(255,236,140,.55) 45%,rgba(255,236,140,0) 70%);animation:spsPulse 3.5s ease-in-out infinite}' +
  '@keyframes spsPulse{0%,100%{transform:scale(1);opacity:.9}50%{transform:scale(1.25);opacity:1}}' +
  '.sps-cloud{position:absolute;background:#fff;border-radius:60px;opacity:.9;filter:blur(1px);z-index:1}' +
  '.sps-cloud::before,.sps-cloud::after{content:"";position:absolute;background:#fff;border-radius:50%}' +
  '.sps-cloud.c1{width:130px;height:36px;right:-150px;top:22vh;animation:spsDrift 16s linear infinite}' +
  '.sps-cloud.c1::before{width:60px;height:60px;left:20px;top:-28px}.sps-cloud.c1::after{width:46px;height:46px;left:68px;top:-20px}' +
  '.sps-cloud.c2{width:100px;height:28px;right:-130px;top:40vh;animation:spsDrift 22s linear infinite 3s;opacity:.75}' +
  '.sps-cloud.c2::before{width:46px;height:46px;left:16px;top:-22px}.sps-cloud.c2::after{width:36px;height:36px;left:52px;top:-14px}' +
  '@keyframes spsDrift{to{transform:translateX(-140vw)}}' +
  '.sps-city{position:absolute;left:0;right:0;bottom:23vh;height:30vh;z-index:1;display:flex;align-items:flex-end;justify-content:space-between;padding:0 2%;animation:spsRise 1.2s cubic-bezier(.2,.8,.2,1) both .3s}' +
  '.sps-city i{display:block;width:9%;border-radius:4px 4px 0 0;background-image:repeating-linear-gradient(0deg,rgba(255,255,255,.35) 0 3px,transparent 3px 12px),linear-gradient(180deg,#8fc3ff,#4b8fe8)}' +
  '.sps-city i:nth-child(1){height:45%}.sps-city i:nth-child(2){height:70%}.sps-city i:nth-child(3){height:55%}.sps-city i:nth-child(4){height:38%}' +
  '.sps-city i:nth-child(5){height:48%}.sps-city i:nth-child(6){height:62%}.sps-city i:nth-child(7){height:100%;width:11%}.sps-city i:nth-child(8){height:52%}' +
  '@keyframes spsRise{from{transform:translateY(60px);opacity:0}to{transform:none;opacity:1}}' +
  '.sps-content{position:relative;z-index:5;width:100%;max-width:480px;height:100%;display:flex;flex-direction:column;align-items:center;padding:max(7vh,env(safe-area-inset-top)) 20px max(2vh,env(safe-area-inset-bottom))}' +
  '.sps-logo{width:min(36vw,150px);aspect-ratio:1;border-radius:28px;background:#fff;display:grid;place-items:center;flex:none;' +
  'box-shadow:0 0 0 6px rgba(255,255,255,.35),0 14px 40px rgba(10,47,160,.35);animation:spsPop .9s cubic-bezier(.2,1.4,.4,1) both,spsFloat 4s ease-in-out infinite 1s}' +
  '.sps-logo img,.sps-logo svg{width:84%;height:84%;object-fit:contain}' +
  '@keyframes spsPop{from{transform:scale(.2) rotate(-12deg);opacity:0}to{transform:none;opacity:1}}' +
  '@keyframes spsFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}' +
  '.sps-title{margin:14px 0 0;font-size:clamp(34px,11vw,52px);font-weight:900;font-style:italic;letter-spacing:-1px;line-height:1;white-space:nowrap}' +
  '.sps-title span{display:inline-block;opacity:0;transform:translateY(30px);animation:spsLetter .6s cubic-bezier(.2,1.3,.4,1) forwards;text-shadow:0 3px 0 rgba(255,255,255,.6),0 6px 14px rgba(10,47,160,.35)}' +
  '.sps-title .a{color:#0a2fa0}.sps-title .b{color:#ffc400}' +
  '@keyframes spsLetter{to{opacity:1;transform:none}}' +
  '.sps-tag{margin:10px 0 0;font-size:clamp(13px,4vw,18px);font-weight:700;color:#0a2fa0;opacity:0;animation:spsFade .8s ease forwards 1.5s;position:relative;padding-bottom:10px}' +
  '.sps-tag::after{content:"";position:absolute;left:10%;right:10%;bottom:0;height:4px;border-radius:4px;background:linear-gradient(90deg,transparent,#ffc400,transparent);transform:scaleX(0);animation:spsLine .8s ease forwards 1.9s}' +
  '@keyframes spsFade{to{opacity:1}}@keyframes spsLine{to{transform:scaleX(1)}}' +
  '.sps-stage{position:relative;width:100%;flex:1;min-height:0;margin-top:8px}' +
  '.sps-phone{position:absolute;left:4%;top:2%;width:52%;max-width:230px;aspect-ratio:9/17;background:linear-gradient(145deg,#1b3b9a,#0b1f66);border-radius:26px;padding:7px;' +
  'box-shadow:0 18px 40px rgba(10,47,160,.45);transform-origin:bottom left;transform:perspective(700px) rotateY(14deg) rotateZ(-6deg);' +
  'animation:spsPhoneIn 1s cubic-bezier(.2,.9,.3,1) both 1.1s,spsPhoneFloat 5s ease-in-out infinite 2.2s}' +
  '@keyframes spsPhoneIn{from{opacity:0;transform:perspective(700px) rotateY(14deg) rotateZ(-6deg) translateY(120px)}to{opacity:1}}' +
  '@keyframes spsPhoneFloat{0%,100%{translate:0 0}50%{translate:0 -8px}}' +
  '.sps-screen{width:100%;height:100%;background:#fff;border-radius:20px;padding:10px 8px;overflow:hidden}' +
  '.sps-sh{display:flex;align-items:center;gap:6px;font-weight:800;font-size:11px;color:#0a2fa0;margin-bottom:7px}.sps-sh svg{width:20px;height:20px}' +
  '.sps-search{display:flex;align-items:center;gap:5px;background:#eef3ff;border-radius:12px;padding:6px 8px;font-size:8.5px;color:#6b7aa6;margin-bottom:8px}.sps-search svg{width:11px;height:11px;flex:none}' +
  '.sps-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:5px}' +
  '.sps-tile{background:#f5f8ff;border-radius:10px;padding:7px 2px;text-align:center;font-size:7px;font-weight:700;color:#0a2fa0;opacity:0;transform:scale(.4);animation:spsTile .5s cubic-bezier(.2,1.5,.4,1) forwards}' +
  '.sps-tile svg{width:20px;height:20px;display:block;margin:0 auto 3px}' +
  '.sps-tile:nth-child(1){animation-delay:2s}.sps-tile:nth-child(2){animation-delay:2.15s}.sps-tile:nth-child(3){animation-delay:2.3s}' +
  '.sps-tile:nth-child(4){animation-delay:2.45s}.sps-tile:nth-child(5){animation-delay:2.6s}.sps-tile:nth-child(6){animation-delay:2.75s}' +
  '@keyframes spsTile{to{opacity:1;transform:none}}' +
  '.sps-slogan{position:absolute;right:0;top:4%;width:44%;font-style:italic;font-weight:800;color:#0a2fa0;font-size:clamp(12px,3.9vw,18px);line-height:1.25;opacity:0;transform:translateX(40px);animation:spsSlide .9s ease forwards 2.2s}' +
  '@keyframes spsSlide{to{opacity:1;transform:none}}' +
  '.sps-pin{position:absolute;right:6%;top:34%;width:26%;max-width:110px;opacity:0;animation:spsDrop .9s cubic-bezier(.3,1.6,.5,1) forwards 2.5s}' +
  '.sps-pin svg{width:100%;display:block;filter:drop-shadow(0 10px 10px rgba(10,47,160,.4));animation:spsBob 2s ease-in-out infinite 3.4s}' +
  '@keyframes spsDrop{from{opacity:0;transform:translateY(-120px)}to{opacity:1;transform:none}}' +
  '@keyframes spsBob{0%,100%{transform:translateY(0)}50%{transform:translateY(-10px)}}' +
  '.sps-rip{position:absolute;right:calc(6% - 12px);top:calc(34% + 26vw);width:calc(26% + 24px);max-width:134px;aspect-ratio:3/1;border:3px solid rgba(40,120,255,.7);border-radius:50%;opacity:0;animation:spsRip 2s ease-out infinite 3.3s}' +
  '.sps-rip.r2{animation-delay:4.1s}' +
  '@keyframes spsRip{0%{transform:scale(.3);opacity:.9}100%{transform:scale(1.4);opacity:0}}' +
  '.sps-feats{position:relative;width:100%;background:#fff;border-radius:26px;padding:12px 6px;display:grid;grid-template-columns:repeat(4,1fr);box-shadow:0 10px 30px rgba(10,47,160,.25);opacity:0;transform:translateY(60px);animation:spsUp .8s cubic-bezier(.2,1,.3,1) forwards 2.9s}' +
  '@keyframes spsUp{to{opacity:1;transform:none}}' +
  '.sps-f{text-align:center;font-size:clamp(9px,2.9vw,12px);font-weight:800;color:#0a2fa0;line-height:1.15;border-right:1px solid #dbe4f7;padding:0 2px}.sps-f:last-child{border:0}' +
  '.sps-f svg{width:26px;height:26px;display:block;margin:0 auto 4px}' +
  '.sps-load{margin-top:auto;padding-top:14px;text-align:center;color:#fff;z-index:5}' +
  '.sps-ring{width:54px;height:54px;margin:0 auto 8px;border-radius:50%;border:6px solid rgba(255,255,255,.25);border-top-color:#ffc400;border-right-color:#ffc400;animation:spsSpin 1s linear infinite}' +
  '@keyframes spsSpin{to{transform:rotate(360deg)}}' +
  '.sps-load b{display:block;font-size:clamp(16px,5vw,22px)}.sps-load b i{font-style:normal;display:inline-block;animation:spsDot 1.2s infinite}' +
  '.sps-load b i:nth-child(2){animation-delay:.2s}.sps-load b i:nth-child(3){animation-delay:.4s}' +
  '@keyframes spsDot{0%,80%,100%{opacity:.2}40%{opacity:1}}' +
  '.sps-load em{font-size:13px;opacity:.9}' +
  '.sps-bar{width:60%;max-width:220px;height:5px;border-radius:5px;background:rgba(255,255,255,.25);margin:8px auto 0;overflow:hidden}' +
  '.sps-bar u{display:block;height:100%;width:0;background:#ffc400;border-radius:5px;animation:spsBar 3.4s ease-out forwards}' +
  '@keyframes spsBar{to{width:92%}}' +
  '#sps.sps-done .sps-bar u{width:100%;animation:none;transition:width .3s}' +
  '.sps-cta{display:none;width:100%;max-width:340px;margin:0 auto;padding-bottom:6px;flex-direction:column;gap:10px}' +
  '#sps.sps-ready .sps-ld{display:none}' +
  '#sps.sps-ready .sps-cta{display:flex;animation:spsUp .6s cubic-bezier(.2,1,.3,1) both}' +
  '.sps-cta button{width:100%;border:0;border-radius:99px;padding:15px 16px;font:800 17px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;cursor:pointer;-webkit-tap-highlight-color:transparent}' +
  '.sps-b1{background:#ffc400;color:#0a2fa0;box-shadow:0 8px 20px rgba(0,0,0,.25)}' +
  '.sps-b2{background:rgba(255,255,255,.14);color:#fff;border:2px solid #fff!important}' +
  '.sps-cta button:active{transform:scale(.97)}' +
       'body:has(#sps) #n{visibility:hidden}' +
  '@media (prefers-reduced-motion:reduce){#sps *{animation-duration:.01s!important;animation-delay:0s!important}}';

  var LOGO_SVG = '<svg viewBox="0 0 100 100" fill="none"><path d="M18 52 50 24l32 28" stroke="#0a2fa0" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><path d="M26 50v30h48V50" stroke="#0a2fa0" stroke-width="7" stroke-linejoin="round"/><circle cx="50" cy="52" r="10" fill="#ffc400"/><path d="M44 58l12-12" stroke="#0a2fa0" stroke-width="5" stroke-linecap="round"/></svg>';
  var MINI_SVG = '<svg viewBox="0 0 100 100" fill="none"><path d="M18 52 50 24l32 28" stroke="#0a2fa0" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/><path d="M26 50v30h48V50" stroke="#0a2fa0" stroke-width="9" stroke-linejoin="round"/></svg>';

  var html = '' +
  '<div id="sps" aria-label="Memuat Serba Jasa">' +
    '<div class="sps-wave t2"></div><div class="sps-wave t1"></div><div class="sps-sun"></div>' +
    '<div class="sps-cloud c1"></div><div class="sps-cloud c2"></div>' +
    '<div class="sps-city"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>' +
    '<div class="sps-wave b1"></div><div class="sps-wave b2"></div>' +
    '<div class="sps-content">' +
      '<div class="sps-logo"><img src="logo.png" alt="" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'block\'">' +
        '<span style="display:none;width:84%;height:84%">' + LOGO_SVG + '</span></div>' +
      '<h1 class="sps-title" id="spsTitle"></h1>' +
      '<p class="sps-tag">Cari Jasa. Pesan Mudah. Selesai.</p>' +
      '<div class="sps-stage">' +
        '<div class="sps-phone"><div class="sps-screen">' +
          '<div class="sps-sh">' + MINI_SVG + 'Serba Jasa</div>' +
          '<div class="sps-search"><svg viewBox="0 0 24 24" fill="none" stroke="#6b7aa6" stroke-width="2.5" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>Cari jasa apa hari ini?</div>' +
          '<div class="sps-grid">' +
            '<div class="sps-tile"><svg viewBox="0 0 24 24" fill="#2b6cf0"><path d="M22 7l-4 4-3-3 4-4a6 6 0 0 0-8 7L3 18l3 3 7-8a6 6 0 0 0 9-6z"/></svg>Servis &amp; Perbaikan</div>' +
            '<div class="sps-tile"><svg viewBox="0 0 24 24" fill="#ffb800"><path d="M14 2l3 3-5 5 3 3 5-5 3 3-9 9H8l-5-5 11-11z"/></svg>Kebersihan</div>' +
            '<div class="sps-tile"><svg viewBox="0 0 24 24" fill="#2b6cf0"><path d="M5 11l2-5h10l2 5 2 1v6h-2a2 2 0 0 1-4 0H9a2 2 0 0 1-4 0H3v-6l2-1z"/></svg>Transportasi</div>' +
            '<div class="sps-tile"><svg viewBox="0 0 24 24" fill="#ef4136"><rect x="3" y="3" width="15" height="6" rx="1"/><rect x="10" y="11" width="3" height="10" rx="1"/></svg>Renovasi</div>' +
            '<div class="sps-tile"><svg viewBox="0 0 24 24" fill="#1b3b9a"><rect x="4" y="5" width="16" height="11" rx="1"/><rect x="2" y="18" width="20" height="2" rx="1"/></svg>IT &amp; Digital</div>' +
            '<div class="sps-tile"><svg viewBox="0 0 24 24" fill="#2b6cf0"><circle cx="5" cy="12" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="19" cy="12" r="2.2"/></svg>Lainnya</div>' +
          '</div>' +
        '</div></div>' +
        '<div class="sps-slogan">Lebih Mudah,<br>Lebih Aman,<br>Lebih Terpercaya</div>' +
        '<div class="sps-rip"></div><div class="sps-rip r2"></div>' +
        '<div class="sps-pin"><svg viewBox="0 0 60 80"><defs><linearGradient id="spsg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4aa3ff"/><stop offset="1" stop-color="#0a2fa0"/></linearGradient></defs><path d="M30 2C15 2 4 13 4 27c0 19 26 49 26 49s26-30 26-49C56 13 45 2 30 2z" fill="url(#spsg)"/><circle cx="30" cy="27" r="11" fill="#fff"/></svg></div>' +
      '</div>' +
      '<div class="sps-feats">' +
        '<div class="sps-f"><svg viewBox="0 0 24 24" fill="#1b3b9a"><path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5l8-3z"/><path d="M8 12l3 3 5-6" stroke="#fff" stroke-width="2" fill="none"/></svg>Transaksi<br>Aman</div>' +
        '<div class="sps-f"><svg viewBox="0 0 24 24" fill="#ffb800"><path d="M12 2l3 7 7 .6-5.3 4.7 1.7 7.2L12 17.8 5.6 21.5l1.7-7.2L2 9.6 9 9z"/></svg>Rating<br>Terpercaya</div>' +
        '<div class="sps-f"><svg viewBox="0 0 24 24" fill="#2b6cf0"><path d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7z"/><circle cx="12" cy="9" r="2.6" fill="#fff"/></svg>Jangkauan<br>Luas</div>' +
        '<div class="sps-f"><svg viewBox="0 0 24 24" fill="#1b3b9a"><path d="M2 11l5-4 5 2 5-2 5 4-5 6-3-1-2 2-3-2-4 1z"/></svg>Dukungan<br>Penuh</div>' +
      '</div>' +
      '<div class="sps-load">' +
        '<div class="sps-ld"><div class="sps-ring"></div><b>Memuat aplikasi<i>.</i><i>.</i><i>.</i></b><em>Mohon tunggu sebentar</em><div class="sps-bar"><u></u></div></div>' +
        '<div class="sps-cta"><button type="button" class="sps-b1" id="spsMasuk">Masuk</button><button type="button" class="sps-b2" id="spsDaftar">Daftar Akun</button></div>' +
      '</div>' +
    '</div>' +
  '</div>';

  /* ---- suntik CSS + HTML paling awal ---- */
  var st = document.createElement("style");
  st.id = "sps-css";
  st.textContent = css;
  document.head.appendChild(st);
  document.body.insertAdjacentHTML("afterbegin", html);

  var el = document.getElementById("sps");
  var prevOv = document.documentElement.style.overflow;
  document.documentElement.style.overflow = "hidden";

  /* huruf judul muncul satu-satu */
  var t = document.getElementById("spsTitle"), s = "SERBA JASA";
  for (var i = 0; i < s.length; i++) {
    var sp = document.createElement("span");
    sp.className = i < 5 ? "a" : "b";
    sp.innerHTML = s.charAt(i) === " " ? "&nbsp;" : s.charAt(i);
    sp.style.animationDelay = (0.5 + i * 0.07) + "s";
    t.appendChild(sp);
  }

  /* ---- penutupan ---- */
  function appReady() {
    try { return typeof READY === "undefined" ? true : READY === true; } catch (e) { return true; }
  }
  function close() {
    if (closed || !el) return;
    closed = true;
    el.classList.add("sps-done");
    setTimeout(function () {
      el.classList.add("sps-out");
      document.documentElement.style.overflow = prevOv;
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 800);
    }, 300);
  }
  function loggedIn() {
    try { return typeof U !== "undefined" && !!U; } catch (e) { return false; }
  }
  var cta = false;
  function go(mode) {
    try { if (typeof ganti === "function") ganti(mode); } catch (e) { console.error(e); }
    close();
  }
  function showCta() {
    if (cta) return;
    cta = true;
    el.classList.add("sps-ready");
    document.getElementById("spsMasuk").addEventListener("click", function () { go("masuk"); });
    document.getElementById("spsDaftar").addEventListener("click", function () { go("daftar"); });
  }
  function check() {
    if (closed || cta) return;
    var age = Date.now() - start;
    if (age >= MAX_MS) { close(); return; }
    if (loaded && age >= MIN_MS && appReady()) {
      /* sudah login atau portal admin: langsung masuk. Belum login: tampilkan tombol Masuk / Daftar Akun */
      if (loggedIn() || window.SJ_ADMIN) close(); else showCta();
    }
  }
  if (document.readyState === "complete") loaded = true;
  else window.addEventListener("load", function () { loaded = true; });
  var iv = setInterval(function () { check(); if (closed) clearInterval(iv); }, 150);

  window.SPS_close = close; // opsional: bisa dipanggil manual
})();
