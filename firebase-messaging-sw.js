/* Tampilan notifikasi SERBA JASA: ikon kecil = siluet logo (badge-sj.png), tanpa gambar besar di kanan.
   Hanya mengubah OPSI TAMPILAN saat notifikasi ditampilkan; seluruh perilaku Firebase
   (penerimaan, notifikasi saat aplikasi terbuka/onMessage, klik notifikasi) tetap bawaan. */
(function () {
  try {
    var proto = self.ServiceWorkerRegistration && self.ServiceWorkerRegistration.prototype;
    if (!proto || !proto.showNotification) return;
    var asli = proto.showNotification;
    proto.showNotification = function (judul, opsi) {
      var o = Object.assign({}, opsi || {});
      o.icon = "kosong.png";
      o.badge = "badge-sj.png";
      return asli.call(this, judul, o);
    };
  } catch (e) {}
})();
/* Penerima push notifikasi (saat aplikasi tertutup atau layar terkunci) */
importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js","https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js");
firebase.initializeApp({apiKey:"AIzaSyAcp03rTmdn-lcvqtd6OG0lD2mI1C6BlHA",authDomain:"serba-jasa.firebaseapp.com",projectId:"serba-jasa",messagingSenderId:"949487663228",appId:"1:949487663228:web:7f33f574afca4a576b71f9"});
firebase.messaging();
