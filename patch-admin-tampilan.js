/* Gaya halaman admin disamakan dengan menu Kantor 3D. Hanya CSS: tidak menghapus atau menyembunyikan apa pun. */
(function(){"use strict";
if(!window.SJ_ADMIN)return;
var TEMA={gading:["#f7f2e7","#fffdf8","#14213d","#6b6f80","#e8dfc9","#14213d","#c9a227","#28406f","#fff"],
emas:["#0f0f10","#1a1a1d","#f5efdc","#a8a294","#33302a","#8a6d12","#e6c55a","#0f0f10","#e6c55a"],
zamrud:["#eef6f2","#ffffff","#0f2e24","#5d766d","#d3e7de","#0f766e","#10b981","#064e3b","#fff"]};
var st=document.createElement("style");document.head.appendChild(st);var lama="";
function gaya(){
 var n="gading";try{n=localStorage.getItem("sjTema")||n}catch(e){}
 var r=document.documentElement,m=r.getAttribute("data-theme"),gelap=m==="dark"||(m!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);
 var t=TEMA[n]||TEMA.gading,kunci=n+gelap;if(kunci===lama&&st===document.head.lastElementChild)return;lama=kunci;
 /* mode gelap bawaan admin tetap dipakai, kecuali tema Hitam Emas */
 var warna=(!gelap||n==="emas")?"html:root{--bg:"+t[0]+"!important;--card:"+t[1]+"!important;--ink:"+t[2]+"!important;--mute:"+t[3]+"!important;--line:"+t[4]+"!important;--teal:"+t[5]+"!important}body{background:var(--bg)!important}":"";
 st.textContent=warna+
 "body header{background:linear-gradient(135deg,"+t[5]+","+t[7]+")!important;color:"+t[8]+"!important;border-bottom:3px solid "+t[6]+"!important;border-radius:0 0 24px 24px}"+
 "#m h3{font-size:14px;letter-spacing:.04em;text-transform:uppercase;color:var(--mute)}"+
 "#m .card,#m .pg-card{border-radius:16px!important;box-shadow:none!important;border:1px solid var(--line)!important}"+
 "#m .btn{border-radius:14px}"+
 "html body nav#n{background:var(--card)!important;border:1px solid "+t[6]+"!important;border-radius:22px!important}"+
 "html body nav#n button.on{background:"+t[5]+"!important;color:#fff!important;border-radius:16px!important}"+
 "html body nav#n button.on *{color:#fff!important}"+
 "html body nav#n button.on:nth-child(3){background:transparent!important;color:"+t[5]+"!important}html body nav#n button.on:nth-child(3) span+*,html body nav#n button.on:nth-child(3)>*:not(:first-child){color:var(--ink)!important}";
 /* halaman Pengaturan/Akun dan bilah atas ikut tema */
 st.textContent+=
 "html body .pg-bar{background:linear-gradient(135deg,"+t[5]+","+t[7]+")!important;color:"+t[8]+"!important;border-bottom:3px solid "+t[6]+";box-shadow:none!important}html body .pg-bar button{color:"+t[8]+"!important}"+
 "html body.adm::before,html body.pgx.adm::before{background:"+t[5]+"!important}"+
 "body.adm .pg-ic{background:"+t[5]+"!important;color:#f0d37a!important;box-shadow:inset 0 0 0 2px #d8b75a}"+
 "body.adm .pg-h,body.adm .pg-cam,body.adm .back,body.adm main a:not(.btn){color:var(--ink)!important}"+
 "body.adm .pg-btn,body.adm .pg-pill:not(.ok):not(.wr):not(.no){background:"+t[5]+"!important;color:#fff!important}"+
 "body.adm .pg-sw.on{background:"+t[5]+"!important}body.adm .pg-opt button.on{border-color:"+t[6]+"!important;color:var(--ink)!important;background:var(--card)!important}";
 var mc=document.querySelector('meta[name="theme-color"]');if(mc)mc.setAttribute("content",t[5]);
 if(st!==document.head.lastElementChild)document.head.appendChild(st)}
gaya();setInterval(gaya,1500);
})();
