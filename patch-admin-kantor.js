/* Kantor 3D sebagai beranda portal admin. Pasang di admin.html PALING AKHIR. Butuh kantor-3d.html di folder yang sama. */
(function(){"use strict";
if(!window.SJ_ADMIN)return;
var bingkai,tombol,sudah=false;
function admin(){try{return !!(U&&UD&&UD.role==="admin")}catch(e){return false}}
function angka(){try{
 return{verif:UAL.filter(function(u){return u.ktp==="menunggu"}).length+UAL.filter(function(u){return u.penyedia==="menunggu"}).length,
 bayar:OA.filter(function(o){return pay(o)==="diperiksa"}).length,
 dana:OA.filter(siapDiteruskan).length,
 lapor:LA.filter(function(l){return l.st==="baru"}).length}}catch(e){return null}}
function kirim(){var a=angka();if(a&&bingkai&&bingkai.contentWindow)bingkai.contentWindow.postMessage({sj:"angka",angka:a},location.origin)}
function tampil(ya){bingkai.style.display=ya?"block":"none";tombol.style.display=ya?"none":"block";if(ya)kirim()}
/* menu bawah dan tombol kembali ke Dashboard/Menu membuka halaman bergaya Kantor 3D */
function halaman(h){tampil(true);bingkai.contentWindow.postMessage({sj:"halaman",h:h},location.origin)}
document.addEventListener("click",function(e){
 if(!sudah||!admin()||!e.target.closest)return;
 var h=null,b=e.target.closest("#n button");
 if(b)h=["dasbor","laporan","beranda","tindakan","akun"][[].indexOf.call(b.parentNode.querySelectorAll("button"),b)];
 else{var k=e.target.closest("[onclick]"),o=k?k.getAttribute("onclick"):"";
  if(/^go\(.dash.\)$/.test(o))h="dasbor";else if(/^go\(.menu.\)$/.test(o))h="beranda"}
 if(!h)return;e.preventDefault();e.stopImmediatePropagation();halaman(h)},true);
function pasang(){
 bingkai=document.createElement("iframe");bingkai.src="kantor-3d.html";bingkai.title="Kantor 3D Serba Jasa";
 /* z-index di bawah jendela verifikasi 2 langkah dan jendela admin lain */
 bingkai.style.cssText="position:fixed;inset:0;width:100%;height:100%;border:0;z-index:8000;background:#bfe3ff";
 bingkai.onload=kirim;
 tombol=document.createElement("button");tombol.textContent="🏢 Kantor";
 tombol.style.cssText="position:fixed;right:12px;bottom:calc(84px + env(safe-area-inset-bottom,0px));z-index:7999;border:0;border-radius:24px;padding:12px 16px;background:#0b2a6f;color:#fff;font-weight:700;box-shadow:0 4px 12px #0005";
 tombol.onclick=function(){tampil(true)};
 document.body.appendChild(bingkai);document.body.appendChild(tombol);
}
function buka(aksi){tampil(false);S.trk=null;S.pw=null;S.form=null;
 var j=aksi.split(":"),jenis=j[0],n=j[1];
 if(jenis==="go")go(n);
 else if(jenis==="pg"){go("profil");pgGo(n)}
 else if(jenis==="fix"){go("dash");fixAkun()}
 else if(jenis==="fn"){go("trx");window[n]()}
 else if(jenis==="sj"){go("menu");SJ[n]()}
 else if(jenis==="sandi"){go("profil");S.pw=true;render()}
 else if(jenis==="keluar"){if(confirm("Keluar dari akun admin?"))auth.signOut()}}
addEventListener("message",function(e){
 if(e.origin!==location.origin||!bingkai||e.source!==bingkai.contentWindow||!e.data||!admin())return;
 if(e.data.sj==="buka")buka(e.data.aksi);
 if(e.data.sj==="siap")kirim()});
setInterval(function(){
 if(admin()){if(!sudah){sudah=true;pasang()}else if(bingkai.style.display!=="none")kirim()}
 else if(sudah){sudah=false;bingkai.remove();tombol.remove()}},1500);
})();
