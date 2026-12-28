/* SERBA JASA - perbaikan tombol kembali dan tombol Menu tengah. Muat PALING AKHIR di index.html */
(function(){
"use strict";
if(window.SJ_ADMIN)return;
var ulang;
/* Satu-satunya pengatur riwayat: setiap layar dicatat, Kembali mundur satu layar. */
var K=["role","tab","det","form","room","cat","sub","rev","lap","pw","prov","loc","omap","bayar","trk","lapa","ep","lb","dp","isiv","ls","set"];
var OV=".sjov,#pjk,.sjk-ov,#sjmenu,.sjsheet,.pg-sh,.ad-sheet,#hpsov,#tlkov";
var ST=[],lock=false,abaikan=false,dariMenu=false;

/* ---------- Riwayat halaman ---------- */
function snap(){var o={};K.forEach(function(k){o[k]=S[k]});o.sj=window.SJID||null;return o}
function sig(o){return JSON.stringify(K.concat("sj").map(function(k){var v=o[k];if(!v)return 0;return typeof v==="object"?(v.id||v.uid||v.n||v.jid||1):v}))}
function scroller(){return document.querySelector("main")}
function catat(){
 if(lock)return;
 if(!U||!UD){ST=[];return}
 var s=snap(),k=sig(s),n=ST.length;
 if(n&&ST[n-1].k===k){ST[n-1].s=s;return}
 /* layar ditutup dari dalam aplikasi (mis. setelah Simpan): mundur, bukan menambah langkah */
 if(!dariMenu&&n>1&&ST[n-2].k===k){ST.pop();return}
 ST.push({s:s,k:k,sc:0});if(ST.length>40)ST.shift()}
var _r=render;
render=function(){_r();try{catat()}catch(e){console.error(e)}};
document.addEventListener("scroll",function(e){var m=scroller(),n=ST.length;if(n&&m&&e.target===m&&ST[n-1].k===sig(snap()))ST[n-1].sc=m.scrollTop},true);

function terlihat(e){return e.getClientRects().length>0&&getComputedStyle(e).visibility!=="hidden"}
function tombolKembali(akar){
 var t=[].slice.call(akar.querySelectorAll("button")).filter(function(e){
  return terlihat(e)&&(/^‹/.test(e.textContent.trim())||/^(Kembali|Tutup)$/.test(e.textContent.trim())||e.getAttribute("aria-label")==="Kembali")});
 return t[0]}
function lapisan(){var a=[].slice.call(document.querySelectorAll(OV)).filter(terlihat);return a[a.length-1]}
function klik(b){lolos=true;try{b.click()}finally{lolos=false}}
var lolos=false;

function pulihkan(t){
 var p=t.s;
 lock=true;
 try{
  try{if(S.room)closeRoom()}catch(e){}
  try{if(S.trk)closeTrk()}catch(e){}
  try{if(S.omap)closeOmap()}catch(e){}
  try{PIN=null}catch(e){}
  K.forEach(function(k){S[k]=p[k]});
  S.room=S.trk=S.omap=null;
  window.SJID=p.sj||null;
  /* layar chat / peta / lacak dibuka ulang agar datanya tersambung lagi */
  if(p.room)openRoom(p.room);
  if(p.trk)openTrk(p.trk);
  if(p.omap)openOmap(p.omap);
  render();
 }finally{lock=false}
 t.s=snap();t.k=sig(t.s);
 var m=scroller();if(m)m.scrollTop=t.sc||0}

/* Mundur satu langkah. false = sudah di beranda */
function mundur(){
 /* layar verifikasi keamanan tidak boleh dilewati, panggilan aktif tidak ditutup */
 if([].some.call(document.querySelectorAll("#v2l,#sjtel"),terlihat))return true;
 var ov=lapisan();
 if(ov){var x=tombolKembali(ov);if(x)klik(x);else ov.remove();return true}
 var b;
 if(U&&UD&&ST.length>1){ST.pop();pulihkan(ST[ST.length-1]);return true}
 b=tombolKembali(document);
 if(b){klik(b);return true}
 if(!U||!UD)return false;
 var awal=NAV[S.role][0][0];
 if(S.tab!==awal||S.det){go(awal);return true}
 return false}

/* Riwayat browser dibuat saat layar disentuh (tanpa sentuhan bisa dilompati Android) */
function dalam(){return(history.state&&history.state.sjb)||0}
function perlu(){return Math.max(1,ST.length)+(lapisan()?1:0)}
function selaraskan(){var i=dalam(),n=perlu();while(i<n){i++;history.pushState({sjb:i},"")}}
function mundurSatu(){if(dalam())history.back();else mundur()}
window.sjBack=mundurSatu;

/* semua tombol ‹ Kembali di aplikasi = tombol Kembali HP */
window.addEventListener("click",function(e){
 if(!e.target.closest)return;
 dariMenu=!!e.target.closest("#n,#sjn2,#sjmenu,.sjsheet");
 setTimeout(selaraskan,0);
 if(lolos||!U||!UD)return;
 var b=e.target.closest(".back,.pg-bar button,.ga-bar button");
 if(!b||b.closest(OV)||ST.length<2)return;
 e.preventDefault();e.stopImmediatePropagation();mundurSatu()},true);

window.addEventListener("popstate",function(){
 if(abaikan){abaikan=false;return}
 dariMenu=false;
 var ada=false;try{ada=mundur()}catch(e){console.error(e)}
 var i=dalam();
 if(ada){if(!i)history.pushState({sjb:1},"");return}
 toast("Tekan sekali lagi untuk keluar");
 if(i){abaikan=true;history.go(-i)}
 /* lewat 2 detik tanpa tekan lagi: pasang ulang */
 clearTimeout(ulang);ulang=setTimeout(selaraskan,2000);
});

/* setelah pesanan terkirim, Kembali tidak membuka lagi form yang sudah dikirim */
if(typeof kirimPesanan==="function"){
 var _kp=kirimPesanan;
 kirimPesanan=async function(){
  var f=S.form;
  var h=await _kp.apply(this,arguments);
  if(f&&!S.form){var akhir=ST.pop();ST=ST.filter(function(t){return !t.s.form});if(akhir)ST.push(akhir)}
  return h}}

/* ---------- Tombol Menu tengah ---------- */
function bukaMenu(){
 var lama=document.getElementById("sjmenu");if(lama){lama.remove();return}
 var p=S.role==="p",all=NAV[S.role].slice();
 if(p&&!all.some(function(x){return x[0]==="tambah"}))all.push(["tambah","➕","Tambah jasa"]);
 var utama=p?["home","pesanan","chat","profil"]:["home","cari","chat","profil"];
 var o=document.createElement("div");o.id="sjmenu";
 o.style.cssText="position:fixed;top:0;left:0;right:0;bottom:0;z-index:2147483000;background:rgba(5,14,39,.55);display:flex;align-items:flex-end;justify-content:center";
 var box=document.createElement("div");
 box.style.cssText="background:var(--card,#fff);width:100%;max-width:480px;border-radius:24px 24px 0 0;padding:18px 14px calc(24px + env(safe-area-inset-bottom,0px));display:grid;grid-template-columns:repeat(3,1fr);gap:10px";
 all.filter(function(x){return utama.indexOf(x[0])<0}).forEach(function(x){
  var b=document.createElement("button");b.type="button";
  b.style.cssText="border:1px solid var(--line,#dce5f7);background:none;color:var(--ink,#14213d);border-radius:18px;padding:16px 4px;font:600 13px system-ui,sans-serif";
  b.innerHTML='<div style="font-size:26px;color:#2563eb;margin-bottom:6px">'+x[1]+"</div>"+x[2];
  /* angka pesanan baru pada "Masuk", supaya angka di tombol Menu jelas asalnya */
  var n=0;try{if(x[0]==="masuk"&&p)n=OI.filter(function(o){return o.st==="menunggu"}).length}catch(e){}
  if(n){b.style.position="relative";b.style.borderColor="#ef4444";b.innerHTML+='<div style="color:#ef4444;font-size:11px;margin-top:3px">'+n+' pesanan baru</div>'+
   '<span style="position:absolute;top:8px;right:12px;min-width:20px;height:20px;border-radius:10px;background:#ef4444;color:#fff;font:700 12px/20px sans-serif;padding:0 3px">'+n+"</span>"}
  b.onclick=function(){o.remove();dariMenu=true;go(x[0])};box.appendChild(b)});
 o.appendChild(box);o.onclick=function(e){if(e.target===o)o.remove()};
 document.body.appendChild(o)}
window.addEventListener("click",function(e){
 var b=e.target.closest&&e.target.closest("#sjn2 button[data-k=menu],#n button.mid");
 if(!b||!U||!UD)return;
 e.preventDefault();e.stopImmediatePropagation();setTimeout(selaraskan,0);
 try{bukaMenu()}catch(x){toast("Menu gagal: "+x.message)}
},true);
render();
})();

/* ---------- Lonceng notifikasi pengguna di kanan judul ---------- */
(function(){
"use strict";
if(window.SJ_ADMIN||window.__sjLonceng)return;
window.__sjLonceng=true;
var SVG='<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true"><path d="M12 2.5a6 6 0 0 0-6 6v4L4 16.5v1h16v-1L18 12.5v-4a6 6 0 0 0-6-6z"/><path d="M9.5 19.5a2.6 2.6 0 0 0 5 0z"/></svg>';
window.bel=function(){try{
 var hd=document.querySelector("header");if(!hd)return;var b=hd.querySelector(".sj-lonceng");
 if(!U||!UD){if(b)b.remove();return}
 if(!b){b=document.createElement("button");b.type="button";b.className="sj-lonceng";b.setAttribute("aria-label","Notifikasi");
  b.style.cssText="margin-left:auto;position:relative;flex:none;background:none;border:0;color:#fff;padding:6px;cursor:pointer;line-height:0";
  b.onclick=function(){if(U&&UD){NL=notifs();markSeen();go("notif")}};hd.appendChild(b)}
 var n=notifs().length;
 b.innerHTML=SVG+(n?'<span style="position:absolute;top:0;right:0;min-width:16px;height:16px;border-radius:8px;background:#ef4444;color:#fff;font:700 10px/16px sans-serif;padding:0 3px">'+n+"</span>":"")
}catch(e){console.warn("lonceng",e)}};
try{window.bel()}catch(e){}
})();
