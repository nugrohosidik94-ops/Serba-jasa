/* SERBA JASA — kategori Ojek dan Delivery (pencari + penyedia). Idempotent. */
(function(){
try{
const baru=[["Ojek","🏍️"],["Delivery","📦"]];
if(typeof KAT!=="undefined"){
  baru.forEach(k=>{if(!KAT.some(x=>x[0]===k[0]))KAT.push([k[0],k[1]]);if(typeof IK!=="undefined")IK[k[0]]=k[1]});
  if(typeof WARNA!=="undefined"){const ex=[["#e3f1ff","#0b5cab"],["#fff1d6","#8a5600"]];let i=0;while(WARNA.length<KAT.length)WARNA.push(ex[i++%2])}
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
    return h.replace('<label class="mute">Tanggal</label>',ex+'<label class="mute">Tanggal</label>');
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
