/* Kantor 3D sebagai beranda portal admin. Pasang di admin.html setelah patch lain. Butuh kantor-3d.html di folder yang sama.
   Riwayat Kembali: S.kt (1 = Kantor tampil) dan S.kd (kedalaman halaman Kantor) ikut dicatat oleh riwayat di admin.html. */
(function(){"use strict";
if(!window.SJ_ADMIN)return;
var bingkai,tombol,sudah=false,kdLama=0;
var JUDUL={dash:"Statistik dashboard",pengguna:"Kelola pengguna",penyedia:"Verifikasi & penyedia",apesanan:"Pesanan & Lacak",ajasa:"Kelola jasa",chatmon:"Pantau chat",refund:"Refund & pesanan macet",trx:"Pembayaran & komisi",lapkeu:"Laporan keuangan",inbox:"Customer Service",laporan:"Pengaduan",ulasan:"Ulasan & rating",tindakan:"Pusat tindakan",giveaway:"Give away",notif:"Notifikasi",aktivitas:"Aktivitas terbaru",setelan:"Pengaturan aplikasi",profil:"Akun",pp:"Profil penyedia"};
function admin(){try{return !!(U&&UD&&UD.role==="admin")}catch(e){return false}}
function angka(){try{
 return{verif:UAL.filter(function(u){return u.ktp==="menunggu"}).length+UAL.filter(function(u){return u.penyedia==="menunggu"}).length,
 bayar:OA.filter(function(o){return pay(o)==="diperiksa"}).length,
 dana:OA.filter(siapDiteruskan).length,
 lapor:LA.filter(function(l){return l.st==="baru"}).length}}catch(e){return null}}
function pesan(d){if(bingkai&&bingkai.contentWindow)bingkai.contentWindow.postMessage(d,location.origin)}
function kirim(){var a=angka();if(a)pesan({sj:"angka",angka:a})}
function tampil(ya){bingkai.style.display=ya?"block":"none";tombol.style.display=ya?"none":"block";if(ya)kirim()}

/* kembali ke Kantor: halaman admin di belakangnya disetel ke keadaan dasar, TANPA mencatat riwayat dulu */
var goAsli=window.go;
function keDasar(){window.sjDiam=true;try{S.pw=null;S.trk=null;S.form=null;S.prov=null;goAsli("dash");S.kt=1}finally{window.sjDiam=false}}
function halaman(h){keDasar();tampil(true);pesan({sj:"halaman",h:h})} /* riwayat dicatat saat Kantor menjawab */
function keKantor(){keDasar();render()}
/* membuka fitur: semua perubahan digabung menjadi SATU langkah riwayat */
function fitur(f){window.sjMulai();window.sjDiam=true;try{S.kt=0;S.trk=null;S.pw=null;S.form=null;f()}finally{window.sjDiam=false}render();window.scrollTo(0,0)}
window.go=function(t){
 if(sudah&&admin()){if(t==="menu"){halaman("beranda");return}
  if(S.kt!==0&&t!=="dash")S.kt=0} /* mis. notifikasi diketuk saat Kantor tampil */
 return goAsli.apply(this,arguments)};

/* menu bawah dan tombol Dashboard/Menu membuka halaman bergaya Kantor 3D */
document.addEventListener("click",function(e){
 if(!sudah||!admin()||!e.target.closest||e.defaultPrevented)return; /* tombol Kembali sudah ditangani riwayat */
 var h=null,b=e.target.closest("#n button");
 if(b)h=["dasbor","laporan","beranda","tindakan","akun"][[].indexOf.call(b.parentNode.querySelectorAll("button"),b)];
 else{var k=e.target.closest("[onclick]"),o=k?k.getAttribute("onclick"):"";
  if(/^go\(.dash.\)$/.test(o))h="dasbor";else if(/^go\(.menu.\)$/.test(o))h="beranda"}
 if(!h)return;e.preventDefault();e.stopImmediatePropagation();window.sjMulai();halaman(h)},true);

function buka(aksi){
 var j=aksi.split(":"),jenis=j[0],n=j[1];
 /* aksi langsung: dijalankan di tempat, tetap di daftar menu */
 if(jenis==="fn")window[n]();
 else if(jenis==="sj")SJ[n]();
 else if(jenis==="fix"){window.sjMulai();fixAkun()}
 else if(jenis==="keluar"){if(confirm("Keluar dari akun admin?"))auth.signOut()}
 else if(jenis==="go")fitur(function(){go(n)});
 else if(jenis==="pg")fitur(function(){go("profil");pgGo(n)});
 else if(jenis==="sandi")fitur(function(){go("profil");S.pw=true})}

function pasang(){
 S.kt=1;S.kd=0;kdLama=0;
 bingkai=document.createElement("iframe");bingkai.src="kantor-3d.html";bingkai.title="Kantor 3D Serba Jasa";
 /* z-index di bawah jendela verifikasi 2 langkah dan jendela admin lain */
 bingkai.style.cssText="position:fixed;inset:0;width:100%;height:100%;border:0;z-index:8000;background:#bfe3ff";
 bingkai.onload=kirim;
 tombol=document.createElement("button");tombol.textContent="🏢 Kantor";
 tombol.style.cssText="display:none;position:fixed;right:12px;bottom:calc(84px + env(safe-area-inset-bottom,0px));z-index:7999;border:0;border-radius:24px;padding:12px 16px;background:#0b2a6f;color:#fff;font-weight:700;box-shadow:0 4px 12px #0005";
 tombol.onclick=function(){window.sjMulai();keKantor()};
 document.body.appendChild(bingkai);document.body.appendChild(tombol);
}
addEventListener("message",function(e){
 if(e.origin!==location.origin||!bingkai||e.source!==bingkai.contentWindow||!e.data||!admin())return;
 var d=e.data;
 if(d.sj==="buka")buka(d.aksi);
 else if(d.sj==="maju"){window.sjMulai();S.kd=kdLama=d.n;render()}
 else if(d.sj==="tetap")render();
 else if(d.sj==="mundur")window.sjBack();
 else if(d.sj==="siap")kirim()});

/* ---------- Tampilan halaman fitur: seragam dengan daftar menu Kantor ---------- */
var st=document.createElement("style");st.textContent=
 ".toast{z-index:9000!important}#fixov{z-index:8500!important}"+
 "body.sj-k header{padding-top:18px!important;padding-bottom:18px!important}"+
 "body.sj-k header img.logo{width:54px!important;height:54px!important;border-radius:50%!important;background:#fff;object-fit:contain}"+
 "body.sj-k header b{font-family:Georgia,'Noto Serif',serif;font-size:21px;line-height:1.2}body.sj-k header b i{font-style:normal}"+
 "body.sj-k header b small{font-family:system-ui,sans-serif;font-weight:400}"+
 "body.sj-k #m .card,body.sj-k #m .pn,body.sj-k #m .mr{border:1px solid #d9bd72!important;border-radius:18px!important;box-shadow:none!important}"+
 "body.sj-stat #m .ah,body.sj-stat #m .sj-lama{display:none!important}body.sj-stat #m .sg{margin-top:4px!important}";
document.head.appendChild(st);

var _r=window.render;
window.render=function(){_r.apply(this,arguments);try{
 var ya=sudah&&admin(),kantor=ya&&S.kt!==0,stat=ya&&!kantor&&S.tab==="dash"&&!S.trk&&!S.pw;
 document.body.classList.toggle("sj-k",ya);document.body.classList.toggle("sj-stat",stat);
 if(!ya)return;
 if((S.kd||0)<kdLama)pesan({sj:"dalam",n:S.kd||0}); /* mundur: Kantor ikut mundur satu langkah */
 kdLama=S.kd||0;
 if((bingkai.style.display!=="none")!==kantor)tampil(kantor);
 var m=document.getElementById("m"),b=document.querySelector("header b"),j=S.pw?"Ubah kata sandi":JUDUL[S.tab];
 if(b&&j){b.textContent=j;var k=document.createElement("small");k.textContent="Serba Jasa, portal pengelola";b.appendChild(k)}
 [].forEach.call(m.querySelectorAll(".back"),function(x){if(/Dashboard|‹ Menu/.test(x.textContent))x.textContent="‹ Kembali"});
 if(stat){
  [].forEach.call(m.querySelectorAll(".pn"),function(p){if(p.querySelector(".mg,.xq"))p.classList.add("sj-lama")}); /* menu ganda: sudah ada di daftar Kantor */
  if(!m.querySelector(".sj-kmb")){var t=document.createElement("button");t.className="back sj-kmb";t.textContent="‹ Kembali";t.onclick=function(){window.sjBack()};m.insertBefore(t,m.firstChild)}}
}catch(e){console.error(e)}};

setInterval(function(){
 if(admin()){if(!sudah){sudah=true;pasang();render()}else if(bingkai.style.display!=="none")kirim()}
 else if(sudah){sudah=false;bingkai.remove();tombol.remove();document.body.classList.remove("sj-k","sj-stat")}},1500);
})();
