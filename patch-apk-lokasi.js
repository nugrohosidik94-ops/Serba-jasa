/* SERBA JASA - lokasi penyedia tetap terkirim saat HP terkunci (hanya di APK Android).
   Pelacakan web yang lama tetap berjalan; ini hanya menambah tombol untuk layanan lokasi Android. */
(function(){
"use strict";
try{
 if(document.referrer.indexOf("android-app://id.serbajasa.app")===0)sessionStorage.setItem("sjApk","1");
 if(sessionStorage.getItem("sjApk")!=="1")return;
}catch(e){return}
if(typeof mulaiLive!=="function"||typeof stopLive!=="function")return;
var W="https://serba-jasa-push.nugrohosidik94.workers.dev",sesi=0,_mulai=mulaiLive,_stop=stopLive;
function panggil(jalur,oid){
 return U.getIdToken().then(function(t){
  return fetch(W+jalur,{method:"POST",headers:{Authorization:"Bearer "+t,"Content-Type":"application/json"},body:JSON.stringify({oid:oid})});
 }).then(function(r){return r.json()});
}
function tutup(){var e=document.getElementById("sjlk");if(e)e.remove()}
function tombol(k){
 tutup();
 var d=document.createElement("div");d.id="sjlk";
 d.style.cssText="position:fixed;left:10px;right:10px;bottom:84px;z-index:9995;max-width:540px;margin:0 auto;display:flex;gap:8px";
 var a=document.createElement("a");a.className="btn y";a.style.cssText="flex:1;text-align:center;text-decoration:none";
 a.textContent="🔒 Tetap lacak saat HP terkunci";
 a.href="intent://lacak?k="+encodeURIComponent(k)+"#Intent;scheme=serbajasa;package=id.serbajasa.app;end";
 a.onclick=function(){setTimeout(tutup,500)};
 var x=document.createElement("button");x.className="btn o";x.textContent="✕";x.onclick=tutup;
 d.appendChild(a);d.appendChild(x);document.body.appendChild(d);
}
mulaiLive=function(id){
 var h=_mulai.apply(this,arguments),ini=++sesi,oid=String(id);
 if(typeof WK!=="undefined"&&WK===oid)panggil("/lacak/mulai",oid).then(function(j){if(ini===sesi&&j.k)tombol(j.k)}).catch(function(e){console.warn("lacak",e)});
 return h;
};
stopLive=function(del){
 var oid=typeof WK!=="undefined"?WK:null;
 if(del){sesi++;tutup();if(oid)panggil("/lacak/henti",oid).catch(function(){})}
 return _stop.apply(this,arguments);
};
})();
