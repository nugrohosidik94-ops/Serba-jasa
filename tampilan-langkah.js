/* Penanda 5 langkah dan perapian tampilan pesanan. Tidak mengubah logika. */
(function(){
  function bar(o){
    var n=o.st==="menunggu"?2:o.st==="diterima"?(o.pay==="lunas"?4:3):o.st==="selesai"?5:0;
    if(!n)return "";
    return '<div class="sj-langkah">'+["Pesan","Tunggu","Bayar","Kerja","Selesai"].map(function(t,i){
      return '<span class="'+(i+1<n?"sudah":i+1===n?"sekarang":"")+'">'+t+'</span>';
    }).join("")+'</div>';
  }
  /* tombol kembar (teks dan aksi sama): sisakan yang terakhir */
  function satu(h){
    var t=document.createElement("template");t.innerHTML=h;var ada={};
    Array.prototype.slice.call(t.content.querySelectorAll("button[onclick]")).reverse().forEach(function(e){
      var k=e.getAttribute("onclick")+"|"+e.textContent.trim();
      if(!ada[k]){ada[k]=1;return;}
      var p=e.parentNode;e.remove();
      if(p&&p.classList&&p.classList.contains("row")&&!p.children.length&&!p.textContent.trim())p.remove();
    });
    return t.innerHTML;
  }
  function pasang(f){return function(o){return satu(f(o)).replace('<div class="in">','<div class="in">'+bar(o));};}
  if(typeof oRapiC==="function")oRapiC=pasang(oRapiC);
  if(typeof oRapi==="function")oRapi=pasang(oRapi);
  /* buang diagram tiga ikon (digantikan penanda langkah); pesan status tetap */
  if(typeof alur==="function"){var a=alur;alur=function(o,m){
    var h=a(o,m),t=document.createElement("template");t.innerHTML=h;
    Array.prototype.slice.call(t.content.children).forEach(function(e){
      var s=e.textContent;
      if(e.style.display==="flex"&&s.indexOf("Pencari")>-1&&s.indexOf("Penyedia")>-1)e.remove();
    });
    return t.innerHTML;
  };}
  /* tanpa gambar QRIS, tombolnya hanya transfer bank */
  if(typeof bayarUI==="function"){var b=bayarUI;bayarUI=function(o){
    var h=b(o);
    return typeof CFG!=="undefined"&&!CFG.qris?h.replace("QRIS / rekening pribadi","Transfer bank"):h;
  };}
  /* --- halaman bayar ringkas (pemesan) --- */
  window.SJCARA=false;
  if(typeof bayarUI==="function"){var bu=bayarUI;bayarUI=function(o){
    /* di kartu daftar, cukup tombol "Bayar sekarang"; rincian ada di halaman Pembayaran */
    if(!S.bayar&&o.st==="diterima"&&(o.pay||"belum").match(/^(belum|ditolak)$/))return "";
    return bu(o);
  };}
  function el(h){var t=document.createElement("template");t.innerHTML=h;return t.content;}
  if(typeof bayarPage==="function"){var bp=bayarPage;bayarPage=function(o){
    var asli=bp(o);
    try{
      var p=o.pay||"belum";
      if(p!=="belum"&&p!=="ditolak"){
        /* sudah bayar: tidak ada tombol bayar lagi, cukup tanda centang */
        if(p!=="diperiksa"&&p!=="lunas")return bar(o)+asli;
        return '<div class="sj-bayar sj-sudah"><button class="back" onclick="tutupBayar()">‹ Kembali</button>'+bar(o)+
          '<div class="sj-centang">✓</div><h2>'+(p==="lunas"?"Pembayaran lunas":"Laporan pembayaran terkirim")+'</h2><p class="mute">'+
          (p==="lunas"?"Dana ditahan admin sampai pekerjaan selesai.":"Admin sedang memeriksa. Jangan transfer lagi.")+
          '</p><div class="card"><div class="in"><div class="row"><b>'+esc(o.jn)+'</b><b class="price">'+rp(Math.max(0,o.h-(Number(o.pot)||0)))+'</b></div></div></div></div>';
      }
      var r=document.createElement("div");r.className="sj-bayar";r.innerHTML=asli;
      var h2=r.querySelector("h2");if(h2)h2.remove();
      var kembali=r.querySelector(".back");
      var ringkas=r.querySelector(".card");
      var total=ringkas&&ringkas.querySelector(".in>.row:last-child .price");
      if(ringkas&&total){
        var potongan=ringkas.textContent.indexOf("Potongan")>-1?"<div class=mute>Sudah dipotong diskon langganan</div>":"";
        var atas=el('<div class="sj-total"><div></div><b></b>'+potongan+'<button class="sj-link">Lihat detail pesanan</button></div>').firstChild;
        atas.children[0].textContent=o.jn;atas.children[1].textContent=total.textContent;
        atas.querySelector("button").setAttribute("onclick","OPEN['"+o.id+"']=true;tutupBayar()");
        ringkas.replaceWith(atas);
      }
      if(kembali)kembali.insertAdjacentHTML("afterend",bar(o));
      if(r.querySelector('[onclick^="bayarOnline"],.hs'))
        r.insertAdjacentHTML("beforeend",'<button class="sj-link sj-ganti" onclick="SJCARA=!SJCARA;render()">'+(SJCARA?"Tutup pilihan cara bayar":"Ganti cara bayar")+'</button>');
      if(SJCARA){r.classList.add("sj-buka");
        /* memilih salah satu cara langsung menutup daftar pilihan */
        r.querySelectorAll('[onclick^="PS="]').forEach(function(x){x.setAttribute("onclick","SJCARA=false;"+x.getAttribute("onclick"));});}
      /* tombol utama: unggah atau kirim bukti, dipindah apa adanya */
      var bawah=document.createElement("div");bawah.className="sj-bawah";
      var kirim=r.querySelector('[onclick^="kirimBukti"]'),unggah=r.querySelector("label.btn");
      var lapor=r.querySelector('[onclick^="lapTransfer"]');if(lapor)bawah.appendChild(lapor);
      if(kirim){bawah.appendChild(kirim);var g=r.querySelector('[onclick^="BPP=null"]');if(g)bawah.appendChild(g);}
      else if(unggah)bawah.appendChild(unggah);
      /* kontak dan bantuan: salinan tombol yang sama dari kartu pesanan */
      var kontak=document.createElement("div");kontak.className="sj-kontak";
      var bantu=el('<details class="sj-bantu"><summary>Bantuan</summary><div></div></details>').firstChild;
      if(typeof aksi==="function")el(aksi(o,"c")).querySelectorAll("button[onclick],a.btn").forEach(function(x){
        var t=x.textContent,oc=x.getAttribute("onclick");
        var k=/Chat|Peta|Telepon/.test(t)?kontak:/Laporkan|Batalkan/.test(t)?bantu.lastChild:null;
        if(!k||Array.prototype.some.call(k.children,function(y){return y.textContent===t;}))return;
        var c=x.cloneNode(true);
        if(oc&&!/Telepon/.test(t))c.setAttribute("onclick","S.bayar=null;"+oc);
        k.appendChild(c);
      });
      if(kontak.children.length)r.appendChild(kontak);
      if(bawah.children.length)r.appendChild(bawah);
      if(bantu.lastChild.children.length)r.appendChild(bantu);
      return r.outerHTML;
    }catch(e){console.error(e);return asli;}
  };}
  /* --- halaman tahap Tunggu, Kerja, Selesai (pemesan) --- */
  window.SJID=null;
  if(typeof oRapiC==="function"&&typeof view==="function"){
    var kartu=oRapiC;
    var perluBayar=function(o){return o.st==="diterima"&&/^(belum|ditolak)$/.test(o.pay||"belum");};
    var berTahap=function(o){return /^(menunggu|diterima|selesai)$/.test(o.st)&&!perluBayar(o);};
    window.bukaTahap=function(id){SJID=String(id);render();window.scrollTo(0,0);};
    window.tutupTahap=function(){SJID=null;render();};
    window.tahapLengkap=function(id){SJID=null;OPEN[id]=true;render();};
    oRapiC=function(o){
      var h=kartu(o);if(!berTahap(o))return h;
      var t=document.createElement("template");t.innerHTML=h;
      var b=t.content.querySelector('button[onclick^="togDetail("],button[onclick^="OPEN["]');
      if(!b||OPEN[o.id])return h;
      b.setAttribute("onclick","bukaTahap('"+o.id+"')");b.textContent="Lihat pesanan";
      return t.innerHTML;
    };
    var halaman=function(o){
      var lama=OPEN[o.id],h;OPEN[o.id]=true;try{h=kartu(o);}finally{OPEN[o.id]=lama;}
      var d=document.createElement("div");d.innerHTML=h;
      var p=o.pay||"belum",ok=o.kc>0||(typeof konfOk==="function"&&konfOk(o));
      var judul=o.st==="menunggu"?"Menunggu penyedia":o.st==="selesai"?(ok?"Pesanan selesai":"Periksa hasil pekerjaan"):p==="lunas"?"Sedang dikerjakan":"Pembayaran diperiksa";
      var ket=o.st==="menunggu"?"Penyedia akan menjawab pesanan Anda.":o.st==="selesai"?(ok?"Terima kasih.":"Konfirmasi jika pekerjaan sudah sesuai."):p==="lunas"?"Pembayaran lunas. Dana ditahan admin.":"Admin sedang memeriksa bukti transfer.";
      var r=document.createElement("div");r.className="sj-bayar sj-tahap";
      r.innerHTML='<button class="back" onclick="tutupTahap()">‹ Kembali</button>'+bar(o)+
        '<div class="card"><div class="in"><h2></h2><div class="mute"></div></div></div>'+
        '<div class="card"><div class="in"><b></b><div></div><div class="row"><span>Total</span><b class="price"></b></div></div></div>';
      r.querySelector("h2").textContent=judul;r.querySelector(".mute").textContent=ket;
      var info=r.querySelectorAll(".card .in")[1];
      info.children[0].textContent=o.jn;info.children[1].textContent=o.alamat||"";
      info.querySelector(".price").textContent=rp(o.h);
      /* hitung mundur dan blok berisi isian (tawar-menawar) dipindah utuh */
      var waktu=Array.prototype.filter.call(d.querySelectorAll("div"),function(e){return /Sisa waktu/.test(e.textContent);}).pop();
      if(waktu)r.querySelector(".card .in").appendChild(waktu);
      Array.prototype.slice.call(d.querySelectorAll(".card .card")).forEach(function(c){if(c.querySelector("button,input,textarea,select"))r.appendChild(c);});
      var kontak=document.createElement("div");kontak.className="sj-kontak";
      var bawah=document.createElement("div");bawah.className="sj-bawah";
      var lain=document.createElement("details");lain.className="sj-bantu";lain.innerHTML="<summary>Bantuan dan lainnya</summary><div></div>";
      d.querySelectorAll("button[onclick],a.btn,label.btn").forEach(function(x){
        var oc=x.getAttribute("onclick")||"",s=x.textContent;
        if(/^(togDetail|OPEN\[)/.test(oc))return;
        var k=/Chat|Peta|Telepon|Lacak/.test(s)?kontak:/^konfSelesai/.test(oc)?bawah:lain.lastChild;
        if(oc&&/^(bukaChatO|openOmap|S\.)|ubahO/.test(oc))x.setAttribute("onclick","SJID=null;"+oc);
        k.appendChild(x);
      });
      if(kontak.children.length)r.appendChild(kontak);
      if(bawah.children.length)r.appendChild(bawah);
      if(lain.lastChild.children.length)r.appendChild(lain);
      r.insertAdjacentHTML("beforeend",'<button class="sj-link sj-ganti" onclick="tahapLengkap(\''+o.id+'\')">Tampilan lengkap</button>');
      return r.outerHTML;
    };
    var v=view;view=function(){
      if(SJID&&U&&UD&&UD.role!=="admin"&&!UD.blok&&!S.bayar){
        var o=OM.find(function(x){return String(x.id)===SJID;});
        if(o&&berTahap(o)){try{return (typeof bannerV==="function"?bannerV():"")+halaman(o);}catch(e){console.error(e);}}
        SJID=null;
      }
      return v();
    };
    if(typeof go==="function"){var g=go;go=function(x){SJID=null;g(x);};}
    if(typeof setRole==="function"){var sr=setRole;setRole=function(x){SJID=null;sr(x);};}
    window.sjHalaman=halaman;
  }
  /* --- keterangan pesanan masuk untuk penyedia: di Beranda dan tab Pesanan --- */
  function kartuMasuk(){
    if(S.role!=="p"||typeof OI==="undefined")return "";
    var urut={menunggu:0,diterima:1,selesai:2};
    var a=OI.filter(function(o){return o.st==="menunggu"||o.st==="diterima"||(o.st==="selesai"&&!o.cair&&!(o.kc>0)&&!(typeof konfOk==="function"&&konfOk(o)));})
      .sort(function(x,y){return urut[x.st]-urut[y.st];});
    var buka='<div class="ord sj-masuk" onclick="go(\'masuk\')"><div class="row"><span class="mute">Pesanan masuk'+(a.length>1?" ("+a.length+")":"")+'</span>';
    if(!a.length)return buka+'<span class="tg">Lihat</span></div><div class="mute" style="margin-top:4px">Belum ada pesanan pelanggan yang berjalan.</div></div>';
    var o=a[0];
    var lb=o.st==="menunggu"?"Perlu dijawab":o.st==="selesai"?"Menunggu konfirmasi":o.pay==="lunas"?"Sudah dibayar, kerjakan":"Menunggu pembayaran";
    return buka+'<span class="tg">'+lb+'</span></div><div style="font-weight:700;margin:4px 0 8px">'+esc(o.jn||"Pesanan")+(o.cn?" · "+esc(o.cn):"")+'</div>'+bar(o)+'</div>';
  }
  function berjalan(o){return o.st==="menunggu"||o.st==="diterima"||(o.st==="selesai"&&!o.cair&&!(o.kc>0)&&!(typeof konfOk==="function"&&konfOk(o)));}
  if(typeof homeView==="function"){var hv=homeView;homeView=function(){
    var h=hv.apply(this,arguments);
    try{var k=kartuMasuk().replace("go('masuk')","go('pesanan')"),i=h.indexOf('<div class="jam">');
      return !k?h:i<0?k+h:h.slice(0,i)+k+h.slice(i);}catch(e){console.error(e);return h;}
  };}
  /* tab Pesanan penyedia: pesanan pelanggan yang berjalan; pesanan buatan sendiri tetap ada di bawahnya */
  if(typeof view==="function"){var vp=view;view=function(){
    var h=vp.apply(this,arguments);
    try{
      if(typeof h!=="string"||S.role!=="p"||S.tab!=="pesanan"||h.indexOf("<h2>Pesanan saya</h2>")<0)return h;
      var urut={menunggu:0,diterima:1,selesai:2},a=OI.filter(berjalan).sort(function(x,y){return urut[x.st]-urut[y.st];});
      var atas=(typeof bannerV==="function"?bannerV():"")+"<h2>Pesanan berjalan</h2>"+
        (a.map(function(o){return oRapi(o);}).join("")||'<p class="mute">Belum ada pesanan pelanggan yang berjalan.</p>');
      return OM.length?atas+'<details class="sj-bantu"'+(OM.some(berjalan)?" open":"")+'><summary>Pesanan yang saya buat ('+OM.length+')</summary>'+h+'</details>':atas;
    }catch(e){console.error(e);return h;}
  };}
  /* di bawah saldo: riwayat saja */
  if(typeof masukBaru==="function"){masukBaru=function(){
    var g={selesai:OI.filter(function(o){return o.st==="selesai"&&!berjalan(o);}),lain:OI.filter(function(o){return o.st==="ditolak"||o.st==="dibatalkan";})};
    var f=S.mf==="lain"?"lain":"selesai",n=OI.filter(berjalan).length;
    return saldoUI()+"<h2>Riwayat pesanan</h2>"+
      (n?'<button class="btn s y" onclick="go(\'pesanan\')">Lihat pesanan berjalan ('+n+')</button>':"")+
      '<div class="hs" style="margin:10px 0">'+[["selesai","Selesai"],["lain","Dibatalkan / ditolak"]].map(function(x){return '<button class="chip '+(f===x[0]?"on":"")+'" onclick="S.mf=\''+x[0]+'\';render()">'+x[1]+" ("+g[x[0]].length+")</button>";}).join("")+"</div>"+
      (g[f].map(function(o){return oRapi(o);}).join("")||'<p class="mute">Belum ada riwayat di bagian ini.</p>');
  };}
  /* tombol bayar: sekali tekan terkunci dengan putaran sampai proses selesai */
  ["kirimBukti","bayarSaldo","bayarOnline","lapTransfer"].forEach(function(nama){
    var asal=window[nama];if(typeof asal!=="function")return;
    var sibuk=false;
    window[nama]=async function(){
      if(sibuk)return;sibuk=true;
      var e=window.event,t=e&&e.target&&e.target.closest?e.target.closest("button"):null;
      if(t){t.disabled=true;t.classList.add("sj-sibuk");}
      try{return await asal.apply(this,arguments);}
      finally{sibuk=false;if(t){t.disabled=false;t.classList.remove("sj-sibuk");}}
    };
  });
  if(typeof render==="function")render();
})();
