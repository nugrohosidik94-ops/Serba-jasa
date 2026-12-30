/* Kantor 3D sebagai beranda portal admin. Pasang di admin.html setelah patch lain. Butuh kantor-3d.html di folder yang sama.
   Riwayat Kembali: S.kt (1 = Kantor tampil) dan S.kd (kedalaman halaman Kantor) ikut dicatat oleh riwayat di admin.html. */
/* Layar penuh khusus portal admin (HP layar sentuh): aktif pada ketukan, bar Android tersembunyi. */
window.sjPenuh=function(){try{var d=document,el=d.documentElement;if(d.fullscreenElement||!el.requestFullscreen||!matchMedia("(pointer: coarse)").matches)return;var p=el.requestFullscreen({navigationUI:"hide"});if(p&&p.catch)p.catch(function(){})}catch(e){}};
document.addEventListener("pointerup",window.sjPenuh,true);
(function(){"use strict";
if(!window.SJ_ADMIN)return;
var bingkai,sudah=false,kdLama=0;
var JUDUL={dash:"Statistik dashboard",pengguna:"Kelola pengguna",penyedia:"Verifikasi & penyedia",apesanan:"Pesanan & Lacak",ajasa:"Kelola jasa",chatmon:"Pantau chat",refund:"Refund & pesanan macet",trx:"Pembayaran & komisi",lapkeu:"Laporan keuangan",inbox:"Customer Service",laporan:"Pengaduan",ulasan:"Ulasan & rating",tindakan:"Pusat tindakan",giveaway:"Give away",notif:"Notifikasi",aktivitas:"Aktivitas terbaru",setelan:"Pengaturan aplikasi",profil:"Akun",pp:"Profil penyedia"};
function admin(){try{return !!(U&&UD&&UD.role==="admin")}catch(e){return false}}
function angka(){
 function n(f){try{return f()||0}catch(e){return 0}} /* tiap angka dihitung sendiri: satu gagal tidak menghapus yang lain */
 function tunggu(a){return a.filter(function(x){return x.st==="menunggu"}).length}
 return{verif:n(function(){return UAL.filter(function(u){return u.ktp==="menunggu"}).length+UAL.filter(function(u){return u.penyedia==="menunggu"}).length}),
 bayar:n(function(){return OA.filter(function(o){return pay(o)==="diperiksa"}).length})+n(function(){return tunggu(ISI)})+n(function(){return tunggu(TP)}),
 dana:n(function(){return OA.filter(siapDiteruskan).length}),
 lapor:n(function(){return LA.filter(function(l){return l.st==="baru"}).length}),
 refund:n(function(){return window.sjRefund()}),
 cs:n(function(){return window.sjCs()}),
 hadiah:n(function(){return window.sjKlaim()})}}
function pesan(d){if(bingkai&&bingkai.contentWindow)bingkai.contentWindow.postMessage(d,location.origin)}
function kirim(){var a=angka();if(a)pesan({sj:"angka",angka:a})}
function tampil(ya){bingkai.style.display=ya?"block":"none";if(ya)kirim()}

/* kembali ke Kantor: halaman admin di belakangnya disetel ke keadaan dasar, TANPA mencatat riwayat dulu */
var goAsli=window.go;
function keDasar(){window.sjDiam=true;try{S.pw=null;S.trk=null;S.form=null;S.prov=null;S.stv=null;goAsli("dash");S.kt=1}finally{window.sjDiam=false}}
function halaman(h){keDasar();tampil(true);pesan({sj:"halaman",h:h})} /* riwayat dicatat saat Kantor menjawab */
/* membuka fitur: semua perubahan digabung menjadi SATU langkah riwayat */
function fitur(f){window.sjMulai();window.sjDiam=true;try{S.kt=0;S.stv=null;S.trk=null;S.pw=null;S.form=null;f()}finally{window.sjDiam=false}render();window.scrollTo(0,0)}
window.go=function(t){
 if(sudah&&admin()){if(t==="menu"){halaman("beranda");return}
  S.stv=null;if(S.kt!==0&&t!=="dash")S.kt=0} /* mis. notifikasi diketuk saat Kantor tampil */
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
 bingkai.style.cssText="position:fixed;inset:0;width:100%;height:100%;border:0;z-index:8000;background:#f7f2e7";
 bingkai.onload=kirim;
 document.body.appendChild(bingkai);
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
 "@media screen{body.sj-k #m .sj-lama,body.sj-stat #m .ah{display:none!important}}@media print{body.sj-k #m .sj-daftar{display:none!important}}body.sj-stat #m .sg{margin-top:4px!important}"+
 "body.sj-k #m .act{border:1px solid #d9bd72!important;border-radius:14px!important;box-shadow:none!important}"+
 "body.sj-k #m input:not([type=checkbox]):not([type=radio]):not([type=file]),body.sj-k #m select,body.sj-k #m textarea{border:1px solid #d9bd72!important;border-radius:14px!important}"+
 ".sj-daftar{margin-top:10px}"+
 ".sj-baris{display:flex;align-items:center;gap:12px;width:100%;box-sizing:border-box;text-align:left;padding:14px;margin-bottom:8px;border:1px solid #d9bd72;border-radius:14px;background:var(--card);color:var(--ink);font:inherit;cursor:pointer}"+
 ".sj-baris s{flex:none;display:grid;place-items:center;width:42px;height:42px;box-sizing:border-box;border-radius:50%;background:#14213d;color:#f0d37a;border:2px solid #d8b75a;text-decoration:none}.sj-baris s svg{width:22px;height:22px}"+
 ".sj-baris span{flex:1;min-width:0}.sj-baris b{display:block;font-size:16px}.sj-baris small{display:block;font-size:13px;color:var(--mute);line-height:1.4}"+
 ".sj-baris u{text-decoration:none;font-size:22px;color:var(--mute)}.sj-baris em{font-style:normal;font-size:12px;font-weight:700;background:#dc2626;color:#fff;border-radius:99px;padding:2px 8px}"+
 "html body.sj-k nav#n{border:1px solid #d8b75a!important;border-radius:22px!important;align-items:stretch!important}"+
 "html body.sj-k nav#n button,html body.sj-k nav#n button:nth-child(3){flex:1!important;margin:0!important;padding:6px 2px!important;background:transparent!important;box-shadow:none!important;border:0!important;border-radius:16px!important;color:#5d737b!important;transform:none!important}"+
 "html body.sj-k nav#n button:before,html body.sj-k nav#n button:after{display:none!important}"+
 "html body.sj-k nav#n button span,html body.sj-k nav#n button:nth-child(3) span{display:block!important;width:auto!important;height:24px!important;margin:0 auto!important;padding:0!important;background:none!important;border:0!important;box-shadow:none!important;color:inherit!important;transform:none!important}"+
 "html body.sj-k nav#n button span svg,html body.sj-k nav#n button:nth-child(3) span svg{width:22px!important;height:22px!important;fill:currentColor}"+
 "html body.sj-k nav#n button.on,html body.sj-k nav#n button.on:nth-child(3){background:#14213d!important;color:#f0d37a!important;box-shadow:inset 0 0 0 1.5px #d8b75a!important}"+
 "html body.sj-k nav#n button.on *{color:#f0d37a!important}";
document.head.appendChild(st);

/* ---------- Statistik dashboard: daftar bergaya menu Kantor; tiap baris membuka satu bagian ---------- */
var svg=function(p){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">'+p+'</svg>'};
var IKON={angka:svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M16 5a3.2 3.2 0 0 1 0 6.2M18 14.5c2.3.8 3.5 2.7 3.5 5.5"/>'),
 grafik:svg('<path d="M4 20h16M7 20v-7M12 20V5M17 20v-10"/>'),
 uang:svg('<path d="M9 7 7 3h10l-2 4M9 7h6c3.5 3 5 6 5 9 0 3.5-2.5 5-8 5s-8-1.5-8-5c0-3 1.5-6 5-9z"/>'),
 aktivitas:svg('<path d="M13 2 5 13.5h6L10 22l9-12h-6z"/>'),
 tindakan:svg('<path d="M12 3 22 20H2zM12 9.5v5M12 17.5v.1"/>'),
 analisis:svg('<circle cx="11" cy="11" r="7"/><path d="m16 16 5 5M8.5 13v-2M11 13V8.5M13.5 13v-3.500"/>')};
var BAGIAN={angka:"Ringkasan angka",grafik:"Grafik transaksi",uang:"Ringkasan keuangan",analisis:"Analisis & peringkat"};
window.sjStat=function(k){
 if(k==="aktivitas"||k==="tindakan"){window.go(k);return}
 S.stv=k;render();window.scrollTo(0,0)};
function kelompok(m){ /* menandai tiap bagian dashboard lama; tidak ada yang dihapus */
 var kini="",out=[];
 [].forEach.call(m.children,function(e){
  if(e.classList.contains("sj-daftar")||e.classList.contains("sj-kmb"))return;
  var g="";
  if(e.classList.contains("sg"))g="angka";
  else if(e.classList.contains("tw"))g="uang";
  else if(e.classList.contains("pn"))g=e.querySelector(".sg2")?"grafik":"sembunyi"; /* menu, aksi cepat, perlu tindakan: ada di daftar */
  else if(e.classList.contains("al")||e.classList.contains("ah"))g="sembunyi";
  else{if(e.querySelector&&e.textContent.indexOf("Insight pintar")>=0)kini="analisis";g=kini||"sembunyi"}
  out.push([e,g])});
 return out}
function statistik(m){
 var v=BAGIAN[S.stv]?S.stv:null;
 kelompok(m).forEach(function(x){x[0].classList.toggle("sj-lama",x[1]!==v)});
 [].forEach.call(m.querySelectorAll(".tw>.pn"),function(p){p.classList.toggle("sj-lama",/Aktivitas Terbaru/.test((p.querySelector(".pt")||p).textContent))});
 if(!v&&!m.querySelector(".sj-daftar")){
  var n=[].map.call(m.querySelectorAll(".sg .sc"),function(c){return c.querySelector(".v").textContent+" "+c.querySelector(".l").textContent.toLowerCase()}).join(" · ");
  var c=angka()||{},perlu=(c.verif||0)+(c.bayar||0)+(c.dana||0)+(c.lapor||0);
  var baris=[["angka","Ringkasan angka",n,0],["grafik","Grafik transaksi","Omzet dan jumlah pesanan 7, 30, 90 hari",0],["uang","Ringkasan keuangan","Omzet bulan ini, komisi, saldo tersedia",0],
   ["aktivitas","Aktivitas terbaru","Pendaftaran, transaksi, pengaduan, saldo",0],["tindakan","Perlu tindakan","Semua yang menunggu keputusan admin",perlu],["analisis","Analisis & peringkat","Insight, kategori, penyedia teratas",0]];
  var d=document.createElement("div");d.className="sj-daftar";
  d.innerHTML=baris.map(function(b){return '<button class="sj-baris" onclick="sjStat(\''+b[0]+'\')"><s>'+IKON[b[0]]+'</s><span><b>'+b[1]+'</b><small>'+esc(b[2])+'</small></span>'+(b[3]?'<em>'+b[3]+'</em>':'')+'<u>›</u></button>'}).join("");
  m.appendChild(d)}
 if(!m.querySelector(".sj-kmb")){var t=document.createElement("button");t.className="back sj-kmb";t.textContent="‹ Kembali";t.onclick=function(){window.sjBack()};m.insertBefore(t,m.firstChild)}
}
/* ---------- Halaman panjang dirapikan: tiap bagian menjadi satu baris menu. Isi hanya disembunyikan sementara, tidak dihapus. ---------- */
var HAL={penyedia:1,refund:1,trx:1,lapkeu:1,laporan:1,ulasan:1,giveaway:1,setelan:1};
/* urutan baris dan keterangan singkat */
var URUT={trx:["Isi saldo perlu diperiksa","Pembayaran perlu diperiksa","Siap diteruskan ke dompet penyedia","Penarikan saldo pengguna","Saldo admin & laporan","Sisa saldo akun dihapus","Rekening pribadi admin","Rekening pencairan","PIN penarikan","Pengaturan pembayaran","Dompet pengguna","Riwayat pembayaran lunas"]};
var KET={"Permintaan refund":"Setujui atau tolak pengembalian dana","Dibayar tapi belum selesai > 3 hari":"Pesanan berbayar yang tertahan","Menunggu respons penyedia > 48 jam":"Pesanan yang belum dijawab penyedia","Klaim hadiah":"Proses hadiah yang diajukan","Peringkat poin penyedia":"Poin dan omzet penyedia","Syarat dan ketentuan":"Ubah teks aturan hadiah","Tampilan":"Otomatis, terang, atau gelap","Keamanan akun":"Kata sandi dan verifikasi email","Informasi":"Aplikasi, kebijakan, dukungan","Status pesanan":"Jumlah pesanan per status","Status pembayaran":"Jumlah pembayaran per status","Omzet per kategori":"Kategori dengan omzet terbesar","Transaksi terbaru":"10 pesanan terakhir pada periode","Statistik cepat":"Jasa, pesanan aktif, komisi, dompet","Kategori terpopuler":"Kategori paling banyak dipesan","Penyedia teratas":"Peringkat rating penyedia","Distribusi bintang":"Sebaran nilai ulasan","Jasa berperingkat tertinggi":"Jasa dengan rating terbaik","Isi saldo perlu diperiksa":"Periksa bukti isi saldo pengguna","Pembayaran perlu diperiksa":"Setujui atau tolak pembayaran","Siap diteruskan ke dompet penyedia":"Dana pekerjaan yang sudah selesai","Penarikan saldo pengguna":"Permintaan tarik saldo","Saldo admin & laporan":"Komisi, dana tertahan, tarik saldo, laporan","Sisa saldo akun dihapus":"Saldo yang dialihkan ke admin","Rekening pribadi admin":"Tujuan penarikan saldo admin","Rekening pencairan":"Tujuan penarikan saldo admin","PIN penarikan":"PIN 6 angka untuk tarik saldo","Pengaturan pembayaran":"QRIS, rekening, dan komisi","Pembayaran & komisi":"QRIS, rekening, dan komisi","Dompet pengguna":"Aktifkan atau matikan dompet","Riwayat pembayaran lunas":"Daftar lunas dan unduh CSV","KTP menunggu":"Setujui atau tolak KTP","Pengajuan penyedia":"Permintaan menjadi penyedia","Penyedia aktif":"Daftar dan cabut status penyedia","Daftar pengaduan":"Tinjau dan selesaikan laporan","Moderasi ulasan":"Periksa dan hapus ulasan","Unduh & cetak":"Berkas CSV dan cetak PDF","Ringkasan periode":"Insight, transaksi, omzet, komisi"};
function teks(e){return e.textContent.replace(/\s+/g," ").trim()}
function judulBagian(h){var t=teks(h),n=t.match(/\((\d+)\)\s*$/);return{k:t.replace(/\s*\([^)]*\)\s*$/,""),n:n?+n[1]:0}}
function bagi(m){
 var tab=S.tab,anak=[].filter.call(m.children,function(e){return!e.classList.contains("sj-daftar")&&!e.classList.contains("sj-kmb")});
 var h2=anak.filter(function(e){return e.tagName==="H2"})[0];
 if(!HAL[tab]||S.pw||S.trk||(tab==="giveaway"&&!(h2&&teks(h2)==="Give Away")))return null;
 var bag=[],peta={},kini=null,lewatH2=false,isi=[];
 function buka(k,n){if(!peta[k]){peta[k]={k:k,n:n||0};bag.push(peta[k])}return peta[k]}
 anak.forEach(function(e){
  var g=null,t=teks(e);
  if(e.tagName==="H3"){var j=judulBagian(e);kini=buka(j.k,j.n)}
  if(tab==="trx"){
   if(e.classList.contains("card")&&t.indexOf("Dompet pengguna")>=0&&!kini)g=buka("Dompet pengguna");
   else if(t.indexOf("Dana payment gateway")>=0||t.indexOf("Unduh laporan saldo platform")>=0)g=buka("Saldo admin & laporan")}
  if(tab==="laporan"&&lewatH2&&!kini&&e.tagName!=="H3"){kini=buka("Daftar pengaduan",(LA||[]).filter(function(l){return l.st==="baru"}).length)}
  if(tab==="lapkeu"&&lewatH2&&!kini&&!e.classList.contains("hs"))g=buka("Ringkasan periode");
  if(e===h2)lewatH2=true;
  if(!g)g=kini;
  /* tetap terlihat di setiap bagian: tombol Kembali, pilihan periode laporan, tombol Keluar */
  var selalu=e.classList.contains("back")||(tab==="lapkeu"&&!kini&&e.classList.contains("hs"));
  var keluar=e.tagName==="BUTTON"&&t==="Keluar";
  isi.push({e:e,g:g?g.k:null,selalu:selalu,keluar:keluar})});
 if(bag.length<2)return null;
 var u=URUT[tab];if(u)bag.sort(function(a,b){var x=u.indexOf(a.k),y=u.indexOf(b.k);return(x<0?99:x)-(y<0?99:y)});
 return{bag:bag,isi:isi}}
function rapi(m){
 var r=bagi(m),lama=m.querySelector(".sj-daftar");
 if(!r){if(lama&&S.tab!=="dash")lama.remove();return null}
 var v=null;r.bag.forEach(function(b){if(S.stv==="s:"+b.k)v=b});
 r.isi.forEach(function(x){
  var sembunyi=x.selalu?false:v?x.g!==v.k:(x.g!==null||x.e.tagName==="H2")&&!x.keluar;
  x.e.classList.toggle("sj-lama",sembunyi)});
 var html=r.bag.map(function(b,i){return baris(i,IKON[ikonBagian(b.k)],b.k,KET[b.k]||"Ketuk untuk membuka",b.n)}).join("");
 var d=lama||document.createElement("div");d.className="sj-daftar";
 if(d.sjHtml!==html){d.innerHTML=d.sjHtml=html;[].forEach.call(d.children,function(x,i){x.onclick=function(){bukaBagian(r.bag[i].k)}})}
 if(!lama){var kel=r.isi.filter(function(x){return x.keluar})[0];m.insertBefore(d,kel?kel.e:null)}
 d.classList.toggle("sj-lama",!!v);
 return v?v.k:null}
function ikonBagian(k){return /Saldo|saldo|Rekening|Pembayaran|Dompet|dompet|PIN|Omzet|komisi/.test(k)?"uang":/KTP|Penyedia|penyedia|Pengajuan/.test(k)?"angka":/Refund|Menunggu|Dibayar|pengaduan|Klaim/.test(k)?"tindakan":/Status|Statistik|Kategori|Ringkasan|Distribusi/.test(k)?"grafik":"aktivitas"}
function baris(i,ik,judul,ket,n){return '<button class="sj-baris"><s>'+ik+'</s><span><b>'+esc(judul)+'</b><small>'+esc(ket)+'</small></span>'+(n?'<em>'+n+'</em>':'')+'<u>›</u></button>'}
function bukaBagian(k){S.stv="s:"+k;render();window.scrollTo(0,0)}
var GRID='<svg viewBox="0 0 24 24" fill="currentColor"><rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/></svg>';

var _r=window.render;
/* Kantor dipasang SEBELUM halaman admin pertama digambar, supaya dashboard lama tidak sempat tampil */
function mulai(){if(!sudah&&admin()){sudah=true;try{pasang()}catch(e){sudah=false;console.error(e)}}}
window.render=function(){mulai();_r.apply(this,arguments);try{
 var ya=sudah&&admin(),kantor=ya&&S.kt!==0,stat=ya&&!kantor&&S.tab==="dash"&&!S.trk&&!S.pw;
 document.body.classList.toggle("sj-k",ya);document.body.classList.toggle("sj-stat",stat);
 if(!ya)return;
 if((S.kd||0)<kdLama)pesan({sj:"dalam",n:S.kd||0}); /* mundur: Kantor ikut mundur satu langkah */
 kdLama=S.kd||0;
 if((bingkai.style.display!=="none")!==kantor)tampil(kantor);
 var m=document.getElementById("m"),b=document.querySelector("header b"),j=S.pw?"Ubah kata sandi":JUDUL[S.tab];
 if(b&&j){b.textContent=j;var k=document.createElement("small");k.textContent="Serba Jasa, portal pengelola";b.appendChild(k)}
 [].forEach.call(m.querySelectorAll(".back"),function(x){if(/Dashboard|‹ Menu/.test(x.textContent))x.textContent="‹ Kembali"});
 var ms=document.querySelector("#n button:nth-child(3) span");if(ms)ms.innerHTML=GRID;
 if(stat){statistik(m);if(BAGIAN[S.stv]&&b)b.firstChild.textContent=BAGIAN[S.stv]}
 else if(!kantor){var bg=rapi(m);if(bg&&b)b.firstChild.textContent=bg}
}catch(e){console.error(e)}};

var mm=document.getElementById("m");
if(mm)new MutationObserver(function(){if(sudah&&admin()&&S.kt===0&&S.tab!=="dash")rapi(mm)}).observe(mm,{childList:true});

setInterval(function(){
 if(admin()){if(!sudah)render();else if(bingkai.style.display!=="none")kirim()}
 else if(sudah){sudah=false;bingkai.remove();document.body.classList.remove("sj-k","sj-stat")}},1500);
})();
