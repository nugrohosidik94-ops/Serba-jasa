/* SERBA JASA — kategori Ojek dan Delivery (pencari + penyedia). Idempotent. */
(function(){
try{
const baru=[["Ojek","🏍️"],["Delivery","📦"]];
if(typeof KAT!=="undefined"){
  const svg=p=>`<svg class="i" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const ikon={Ojek:svg('<circle cx="5.5" cy="16.5" r="3"/><circle cx="18.5" cy="16.5" r="3"/><path d="M5.5 16.5l3-6h5l2.5 6M8.5 10.5L7.5 8H5M13.5 10.5L15 7h3M11 13h3"/>'),Delivery:svg('<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>')};
  baru.forEach(k=>{const ic=ikon[k[0]]||k[1];let e=KAT.find(x=>x[0]===k[0]);if(!e){e=[k[0],ic];KAT.push(e)}else e[1]=ic;if(typeof IK!=="undefined")IK[k[0]]=ic});
  if(typeof WARNA!=="undefined"){const ex=[["#e3f1ff","#0b5cab"],["#fff1d6","#8a5600"]];let i=0;while(WARNA.length<KAT.length)WARNA.push(ex[i++%2])}
  /* Kategori "Jasa khusus lainnya" dihapus dari daftar. Jasa lama tidak dihapus dari database:
     "Makanan & Dapur" dialihkan ke Delivery, sisanya tetap muncul di pencarian "Semua". */
  const gk="Jasa khusus lainnya",ig=KAT.findIndex(x=>x[0]===gk);
  if(ig>=0)KAT.splice(ig,1);
  if(typeof IK!=="undefined")delete IK[gk];
  if(window.OLDK){Object.keys(OLDK).forEach(o=>{if(OLDK[o]===gk){if(o==="Makanan & Dapur")OLDK[o]="Delivery";else delete OLDK[o]}})}
  /* Ikon Acara, hiburan & dokumentasi (sebelumnya emoji yang dihapus pengubah ikon, jadi kosong) */
  const acara=svg('<path d="M4 20l4-12 8 8z"/><path d="M13 4v2M19 8h2M16.5 5.5L18 4M20 14l-1.5-.5M10.5 4.5L10 3"/>');
  KAT.forEach(k=>{if(/^Acara/.test(k[0])){k[1]=acara;if(typeof IK!=="undefined"){IK[k[0]]=acara;IK["Acara & Hiburan"]=acara}}});
}
const isO=k=>k==="Ojek",isD=k=>k==="Delivery",isT=k=>isO(k)||isD(k);
if(typeof formView==="function"){
  const _fv=formView;
  formView=function(j){
    let h=_fv(j);
    if(!j||!isT(j.k))return h;
    const D=isD(j.k);
    h=h.replace('<label class="mute">Alamat lengkap</label>',`<label class="mute">${D?"Alamat pengambilan barang":"Titik jemput"}</label>`);
    h=h.replace('placeholder="Jalan, nomor, kecamatan"',`placeholder="${D?"Alamat pengambilan barang":"Alamat penjemputan"}"`);
    let ex=`<label class="mute">${D?"Alamat tujuan pengantaran":"Tujuan"}</label><input id="otj" maxlength="80" placeholder="${D?"Alamat penerima":"Alamat tujuan"}">`;
    if(D)ex+=`<label class="mute">Barang yang diantar</label><input id="obr" maxlength="60" placeholder="Contoh: paket dokumen, makanan"><label class="mute">Nama dan HP penerima</label><input id="opn" maxlength="60" placeholder="Contoh: Budi 0812xxxx">`;
    h=h.replace('<label class="mute">Tanggal</label>',ex+'<label class="mute">Tanggal</label>');
    /* Ojek: jadwal disembunyikan */
    if(!D)h=h.replace(/<label class="mute">Tanggal<\/label>[\s\S]*?<input id="oj"[^>]*>/,b=>'<div style="display:none">'+b+'</div>');
    return h;
  };
}
if(typeof kirimPesanan==="function"){
  const _kp=kirimPesanan;
  kirimPesanan=async function(){
    const j=typeof jb==="function"?jb(S.form):null;
    if(!j||!isT(j.k))return _kp();
    const q=s=>{const e=document.querySelector(s);return e?e.value.trim():""};
    const a=document.querySelector("#oa"),c=document.querySelector("#oc"),tj=q("#otj");
    if(!a||!c)return _kp();
    if(tj.length<3){toast(isD(j.k)?"Isi alamat tujuan pengantaran":"Isi alamat tujuan");return}
    if(isD(j.k)&&(q("#obr").length<2||q("#opn").length<3)){toast("Isi barang dan data penerima");return}
    /* Ojek: jadwal = waktu saat memesan */
    if(isO(j.k)){const t=document.querySelector("#ot"),w=document.querySelector("#oj"),n=new Date(),p=x=>String(x).padStart(2,"0");if(t&&w){t.value=hariIni();w.value=p(n.getHours())+":"+p(n.getMinutes())}}
    const oa=a.value,oc=c.value;
    a.value=("Jemput: "+oa.trim()+" → Tujuan: "+tj).slice(0,200);
    c.value=(isD(j.k)?("Barang: "+q("#obr")+" | Penerima: "+q("#opn")+(oc.trim()?" | "+oc.trim():"")):oc).slice(0,200);
    try{await _kp()}finally{
      const a2=document.querySelector("#oa"),c2=document.querySelector("#oc");
      if(a2&&S.form){a2.value=oa}if(c2&&S.form){c2.value=oc}
    }
  };
}
}catch(e){console.warn("patch-ojek-delivery",e)}
})();
