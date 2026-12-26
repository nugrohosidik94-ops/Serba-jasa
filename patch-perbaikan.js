/* SERBA JASA - perbaikan tombol kembali dan tombol Menu tengah. Muat PALING AKHIR di index.html */
(function(){
"use strict";
if(window.SJ_ADMIN)return;
var SKIP=/^(q|orders|msg|oid)$/,ST=[],lock=false,abaikan=false;

/* ---------- Riwayat halaman ---------- */
function snap(){var o={};Object.keys(S).forEach(function(k){if(!SKIP.test(k))o[k]=S[k]});return o}
function sig(o){return JSON.stringify(Object.keys(o).sort().filter(function(k){return o[k]}).map(function(k){var v=o[k];return[k,typeof v==="object"?(v.id||v.uid||v.n||v.jid||1):v]}))}
function catat(){
 if(lock)return;
 if(!U||!UD){ST=[];return}
 var s=snap(),k=sig(s),n=ST.length;
 if(n&&ST[n-1].k===k)return;
 if(n>1&&ST[n-2].k===k){ST.pop();return}
 ST.push({s:s,k:k});if(ST.length>30)ST.shift()}
var _r=render;
render=function(){_r();try{catat()}catch(e){console.error(e)}};

function terlihat(e){return e.getClientRects().length>0&&getComputedStyle(e).visibility!=="hidden"}
/* Mundur satu langkah. false = sudah di beranda */
function mundur(){
 var ov=document.querySelector("#sjmenu,#sjm,.sjsheet,.pg-sh,.ad-sheet,#hpsov,#tlkov");
 if(ov){ov.remove();return true}
 var t=[].slice.call(document.querySelectorAll("button,a")).filter(function(e){
  return /^(‹\s*)?(Kembali|Tutup)$/.test(e.textContent.trim())&&terlihat(e)});
 if(t.length){t[t.length-1].click();return true}
 if(!U||!UD)return false;
 if(S.set){S.set=null;render();return true}
 if(ST.length>1){
  ST.pop();var p=ST[ST.length-1].s;
  lock=true;
  try{if(S.room)closeRoom()}catch(e){}
  try{if(S.trk)closeTrk()}catch(e){}
  try{if(S.omap)closeOmap()}catch(e){}
  Object.keys(S).forEach(function(k){if(!SKIP.test(k))S[k]=p[k]});
  S.room=S.trk=S.omap=S.loc=null;
  try{render()}finally{lock=false}
  ST[ST.length-1]={s:snap(),k:sig(snap())};
  return true}
 var awal=NAV[S.role][0][0];
 if(S.tab!==awal||S.det){go(awal);return true}
 return false}
window.sjBack=function(){mundur()};

/* Siapkan cadangan riwayat saat layar disentuh (Chrome mengabaikan riwayat yang dibuat tanpa sentuhan) */
function siapkan(){var i=(history.state&&history.state.sjb)||0;while(i<8){i++;history.pushState({sjb:i},"")}}
document.addEventListener("click",siapkan,true);
/* TES sementara: tampil sekali saat menu Profil ditekan */
var dites=false;document.addEventListener("click",function(e){
 if(dites||!e.target.closest||!e.target.closest('[data-k=profil],#n button[onclick*="profil"]'))return;
 dites=true;setTimeout(function(){toast("TES v4 aktif, riwayat: "+history.length)},600)},true);
window.addEventListener("popstate",function(){
 toast("TES: tombol kembali diterima"); // sementara
 if(abaikan){abaikan=false;return}
 var ada=false;try{ada=mundur()}catch(e){console.error(e)}
 if(ada)return;
 toast("Tekan sekali lagi untuk keluar");
 var i=(history.state&&history.state.sjb)||0;
 if(i){abaikan=true;history.go(-i)}
});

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
  b.onclick=function(){o.remove();go(x[0])};box.appendChild(b)});
 o.appendChild(box);o.onclick=function(e){if(e.target===o)o.remove()};
 document.body.appendChild(o)}
window.addEventListener("click",function(e){
 var b=e.target.closest&&e.target.closest("#sjn2 button[data-k=menu],#n button.mid");
 if(!b||!U||!UD)return;
 e.preventDefault();e.stopImmediatePropagation();siapkan();
 try{bukaMenu()}catch(x){toast("Menu gagal: "+x.message)}
},true);
render();
})();
