/* Keamanan sesi portal admin: sesi hanya selama tab terbuka, keluar otomatis bila tidak aktif 15 menit.
   (Timer ini satu-satunya pengatur sesi; patch-admin-security.js tidak lagi punya timer sendiri.) */
(function(){
if(!window.SJ_ADMIN||typeof firebase==="undefined")return;
var IDLE=15*60*1000,last=Date.now(),a=firebase.auth();
try{a.setPersistence(firebase.auth.Auth.Persistence.SESSION).catch(function(){})}catch(e){}
a.onAuthStateChanged(function(u){if(u)last=Date.now()});
["click","keydown","touchstart","scroll"].forEach(function(n){document.addEventListener(n,function(){last=Date.now()},{passive:true,capture:true})});
function cek(){if(a.currentUser&&Date.now()-last>IDLE){a.signOut().then(function(){try{toastL("Sesi admin berakhir karena tidak aktif 15 menit. Masuk lagi.")}catch(e){}})}}
setInterval(cek,15000);
document.addEventListener("visibilitychange",function(){if(!document.hidden)cek()});
})();
