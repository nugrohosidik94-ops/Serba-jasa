/* Penerima push notifikasi (saat aplikasi tertutup atau layar terkunci) */
importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js","https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js");
firebase.initializeApp({apiKey:"AIzaSyAcp03rTmdn-lcvqtd6OG0lD2mI1C6BlHA",authDomain:"serba-jasa.firebaseapp.com",projectId:"serba-jasa",messagingSenderId:"949487663228",appId:"1:949487663228:web:7f33f574afca4a576b71f9"});
firebase.messaging();
