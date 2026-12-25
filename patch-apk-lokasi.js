/* SERBA JASA - lokasi penyedia tetap terkirim saat HP terkunci (hanya berlaku di APK) */
(function(){
"use strict";
var C=window.Capacitor;
if(!C||!C.isNativePlatform||!C.isNativePlatform())return;
var idPantau=null,sesi=0,stopWeb=stopLive;
function lepas(id){C.nativePromise("BackgroundGeolocation","removeWatcher",{id:id}).catch(function(){})}

stopLive=function(del){
 sesi++;
 if(idPantau){lepas(idPantau);idPantau=null}
 stopWeb(del);
};

mulaiLive=async function(id){
 var o=OI.find(function(x){return String(x.id)===String(id)});if(!o)return;
 stopLive(false);
 var ini=sesi;WK=String(o.id);WLO=0;WJ=0;
 try{await C.nativePromise("LocalNotifications","requestPermissions",{})}catch(e){}
 if(ini!==sesi)return;
 var wid=C.nativeCallback("BackgroundGeolocation","addWatcher",
  {backgroundTitle:"SERBA JASA",backgroundMessage:"Lokasi sedang dibagikan untuk pesanan aktif",requestPermissions:true,stale:false,distanceFilter:10},
  function(p,err){
   if(ini!==sesi)return;
   if(err){toast(err.code==="NOT_AUTHORIZED"?"Izin lokasi ditolak":"Lokasi belum terbaca");return}
   if(!p)return;
   LP={la:p.latitude,lo:p.longitude};
   if(S.omap&&MP)liveUpd();
   var t=Date.now();if(t-WLO<8000)return;WLO=t;
   db.doc("live/"+o.id).set({pen:U.uid,cus:o.cus,la:LP.la,lo:LP.lo,at:t}).catch(function(){});
   if(t-WJ>14000){WJ=t;db.doc("live/"+o.id+"/jejak/"+t).set({pen:U.uid,la:LP.la,lo:LP.lo,at:t}).catch(function(){})}
  });
 Promise.resolve(wid).then(function(w){if(ini===sesi)idPantau=w;else lepas(w)});
 toast("Berbagi lokasi aktif");render();
};
})();
