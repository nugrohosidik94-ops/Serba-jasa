/* SERBA JASA - menu bawah pengguna bergaya menu admin. Pasang paling akhir di index.html
   Perbaikan: menu memakai elemen sendiri dan hanya digambar ulang bila isinya berubah, agar ketukan tidak hilang. */
(function(){
"use strict";
if(window.SJ_ADMIN)return;
var st=document.createElement("style");
st.textContent=`
body nav#n.sjh{display:none!important}
body nav#sjn2.sjn{position:sticky!important;bottom:8px!important;margin:0 8px 8px!important;overflow:visible!important;display:flex;
 background:var(--card)!important;border:0!important;border-radius:30px;box-shadow:0 8px 26px rgba(15,40,120,.22);z-index:80;
 padding:5px 5px calc(5px + env(safe-area-inset-bottom,0px))!important;touch-action:manipulation}
body.inchat.kb nav#sjn2{display:none!important}
body nav#sjn2.sjn button{position:relative;flex:1 1 0!important;min-width:0!important;border:0;background:none;border-radius:22px;
 color:var(--mute);font:inherit;font-size:10.5px;font-weight:600;padding:6px 2px 4px!important;cursor:pointer}
body nav#sjn2.sjn button::before,body nav#sjn2.sjn button::after{display:none!important}
body nav#sjn2.sjn button span{display:block;font-size:0}
body nav#sjn2.sjn svg{width:23px;height:23px;display:block;margin:0 auto 2px}
body nav#sjn2.sjn button.on{background:#1d4ed8;color:#fff;box-shadow:0 5px 12px rgba(29,78,216,.4)}
body nav#sjn2.sjn button.mid{flex:0 0 66px!important;margin-top:-26px;background:none;box-shadow:none;color:var(--mute)}
body nav#sjn2.sjn button.mid span{width:54px;height:54px;margin:0 auto 2px;border-radius:50%;background:#1d4ed8;color:#fff;display:grid;place-items:center;
 border:4px solid var(--card);box-shadow:0 0 0 5px rgba(37,99,235,.15),0 8px 16px rgba(29,78,216,.4)}
body nav#sjn2.sjn button.mid svg{width:27px;height:27px;margin:0}
body nav#sjn2.sjn button.mid.on{color:#1d4ed8}
body nav#sjn2.sjn i{position:absolute;top:0;left:50%;margin-left:6px;min-width:16px;height:16px;border-radius:8px;background:#ef4444;color:#fff;font:700 10px/16px sans-serif;padding:0 3px}
.sjsheet{position:fixed;inset:0;z-index:99;background:rgba(5,14,39,.5);display:flex;align-items:flex-end;justify-content:center}
.sjsheet>div{background:var(--card);color:var(--ink);width:100%;max-width:480px;border-radius:24px 24px 0 0;
 padding:18px 14px calc(18px + env(safe-area-inset-bottom,0px));display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.sjsheet button{position:relative;border:1px solid var(--line);background:none;color:inherit;border-radius:18px;padding:14px 4px;font:inherit;font-size:12.5px;font-weight:600;cursor:pointer}
.sjsheet svg{width:28px;height:28px;display:block;margin:0 auto 6px;color:#2563eb}
.sjsheet i{position:absolute;top:6px;right:12px;min-width:18px;height:18px;border-radius:9px;background:#ef4444;color:#fff;font:700 11px/18px sans-serif}`;
document.head.appendChild(st);

var P={home:'M3 11 12 3l9 8M5 10v10h5v-6h4v6h5V10',cari:'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M16 16l5 5',
pesanan:'M9 4H6v17h12V4h-3M9 2.5h6v3H9zM9 11h6M9 15h6',chat:'M4 4h16v12H9l-5 4z',
profil:'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8M4 21c0-4 3.6-6 8-6s8 2 8 6',masuk:'M4 13l3-8h10l3 8v7H4zM4 13h5l1 3h4l1-3h5',
jasa:'M4 8h16v12H4zM9 8V4h6v4M4 13h16',tambah:'M12 5v14M5 12h14',menu:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z'};
function ic(k,f){return P[k]?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="'+P[k]+'"/></svg>':'<b style="font-size:20px;display:block">'+f+'</b>'}
function jumlah(k){try{
 if(k==="masuk")return S.role==="p"?OI.filter(function(o){return o.st==="menunggu"}).length:0;
 if(k==="chat")return rooms().filter(unread).length;}catch(e){}return 0}
function badge(n){return n?"<i>"+n+"</i>":""}

function lembar(items){
 if(document.querySelector(".sjsheet"))return;
 var o=document.createElement("div");o.className="ad-sheet sjsheet";var box=document.createElement("div");o.appendChild(box);
 items.forEach(function(x){var b=document.createElement("button");b.innerHTML=ic(x[0],x[1])+x[2]+badge(jumlah(x[0]));
  b.onclick=function(){o.remove();go(x[0])};box.appendChild(b)});
 o.onclick=function(e){if(e.target===o)o.remove()};document.body.appendChild(o)}

var sisa=[],terakhir="";
function gambar(){
 var n=document.getElementById("n");if(!n)return;
 var m=document.getElementById("sjn2");
 if(!m){m=document.createElement("nav");m.id="sjn2";m.className="sjn";n.parentNode.insertBefore(m,n.nextSibling);
  m.addEventListener("click",function(e){var b=e.target.closest("button");if(!b)return;var k=b.getAttribute("data-k");
   if(k==="menu")lembar(sisa);else go(k)})}
 if(!U||!UD||S.role==="a"||UD.role==="admin"){n.classList.remove("sjh");m.style.display="none";return}
 n.classList.add("sjh");m.style.display="";
 var all=NAV[S.role].slice(),p=S.role==="p";
 if(p&&!all.some(function(x){return x[0]==="tambah"}))all.push(["tambah","➕","Tambah jasa"]);
 function get(k){return all.filter(function(x){return x[0]===k})[0]}
 var utama=(p?["home","pesanan","menu","chat","profil"]:["home","cari","pesanan","chat","profil"]);
 sisa=all.filter(function(x){return utama.indexOf(x[0])<0});
 var html=utama.map(function(k,i){
  var x=k==="menu"?["menu","▦","Menu"]:get(k);if(!x)return"";
  var on=!S.det&&(k==="menu"?sisa.some(function(s){return s[0]===S.tab}):S.tab===k);
  var jml=k==="menu"?sisa.reduce(function(a,s){return a+jumlah(s[0])},0):jumlah(k);
  return '<button type="button" data-k="'+k+'" class="'+(i===2?"mid ":"")+(on?"on":"")+'"><span>'+ic(k,x[1])+"</span>"+x[2]+badge(jml)+"</button>"}).join("");
 if(html!==terakhir){terakhir=html;m.innerHTML=html}}

var _r=render;
render=function(){_r();try{gambar()}catch(e){console.error(e)}};
render();
})();
