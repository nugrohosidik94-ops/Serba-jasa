/* patch-chat.js: Pantau chat pesanan (admin, baca saja) + Customer Service (pengguna <-> admin).
   Pasang SETELAH patch-refund.js, di index.html dan admin.html. */
(function(){
"use strict";
var T=function(f){try{return f()}catch(e){console.error(e)}};
var isAdm=function(){return !!(U&&UD&&UD.role==="admin")};
var E=function(s){return esc(s==null?"":s)};
var tm=function(t){return new Date(t).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"})};
var agoC=function(t){var s=Math.max(1,Math.round((Date.now()-t)/1000));return s<60?s+" dtk lalu":s<3600?Math.round(s/60)+" mnt lalu":s<86400?Math.round(s/3600)+" jam lalu":Math.round(s/86400)+" hari lalu"};
var CSD=null,CSL=[],CML=[],CMF={},MSG=[],CMQ="",CMK="",CMFLT="",CSFLT="buka",CSQ="",lastMark=0;
var u1=null,k1="",u2=[],k2="",u3=[],k3="",u4=null,k4="";
var RT=null,RTA={},CSS_=[],lastTyp=0,lastSig="";
var fresh=function(t,ms){return !!t&&Date.now()-t<(ms||60000)};
var CAN=[["Mohon tunggu","Terima kasih sudah menghubungi SERBA JASA. Kami cek dulu ya, mohon tunggu sebentar."],["Minta detail","Boleh dijelaskan lebih detail kendalanya, dan sebutkan ID pesanan jika ada?"],["Selesai","Kendala Anda sudah kami tangani. Jika masih ada yang perlu dibantu, silakan balas pesan ini."]];
var unA=function(t){return t.lu===t.uid&&t.at>(t.ra||0)};
var unU=function(){return !!(CSD&&CSD.lu&&U&&CSD.lu!==U.uid&&CSD.at>(CSD.ru||0))};
window.sjCs=function(){return csUnreadAdm()}; /* dipakai lencana menu Kantor */
var csUnreadAdm=function(){return CSL.filter(function(t){return t.st!=="tutup"&&unA(t)}).length};

/* ---------- Listener realtime (diatur otomatis dari state) ---------- */
function refresh(){var l=document.getElementById("cml"),i=document.getElementById("csl");
 if(l&&S.tab==="chatmon"&&!S.room)l.innerHTML=cmList();else if(i&&S.tab==="inbox"&&!S.room)i.innerHTML=inboxList();else soft()}
function markRead(){T(function(){var rm=S.room?String(S.room):"";if(rm.indexOf("cs:")!==0||!U||!UD)return;
 var uid=rm.slice(3),adm=isAdm(),t=adm?CSL.find(function(x){return x.id===uid}):CSD;if(!t||!t.lu)return;
 var un=adm?unA(t):(t.lu!==U.uid&&t.at>(t.ru||0));if(!un||lastMark===t.at)return;lastMark=t.at;
 var v=Math.max(Date.now(),t.at);db.doc("cs/"+uid).update(adm?{ra:v}:{ru:v}).catch(function(){lastMark=0})})}
function sync(){T(function(){
 var ok=!!(U&&UD),adm=ok&&UD.role==="admin",a=!ok?"":adm?"a":"u:"+U.uid;
 if(a!==k1){if(u1)u1();u1=null;k1=a;CSD=null;CSL=[];
  if(a==="a")u1=db.collection("cs").orderBy("at","desc").limit(100).onSnapshot(function(s){CSL=s.docs.map(function(d){return Object.assign({},d.data(),{id:d.id})});refresh();markRead()},function(){});
  else if(a)u1=db.doc("cs/"+U.uid).onSnapshot(function(s){CSD=s.exists?s.data():null;refresh();markRead()},function(){});
  if(a)pulse()}
 var rm=ok&&S.room?String(S.room):"",b=/^c[sm]:/.test(rm)?rm:"";
 if(b!==k2){u2.forEach(function(f){f()});u2=[];k2=b;MSG=[];RT=null;CSS_=[];
  if(b){var col=(b.indexOf("cs:")===0?"cs/":"chats/")+b.slice(3)+"/pesan";
   u2.push(db.collection(col).orderBy("at").limitToLast(200).onSnapshot(function(s){if(String(S.room)!==b)return;MSG=s.docs.map(function(d){return d.data()});var m=document.getElementById("msgs");if(m)m.innerHTML=msgsHtml();markRead()},function(e){toast(err(e))}));
   if(b.indexOf("cs:")===0&&!adm){
    u2.push(db.doc("csrt/"+U.uid).onSnapshot(function(s){RT=s.exists?s.data():null;updRt()},function(){}));
    u2.push(db.collection("csstatus").onSnapshot(function(s){CSS_=s.docs.map(function(d){return d.data()});updRt()},function(){}))}
   if(b.indexOf("cs:")===0)pulse()}}
 var d4=adm&&(S.tab==="inbox"||/^cs:/.test(rm))?"1":"";
 if(d4!==k4){if(u4)u4();u4=null;k4=d4;RTA={};
  if(d4)u4=db.collection("csrt").where("uo",">",Date.now()-864e5).onSnapshot(function(s){RTA={};s.docs.forEach(function(x){RTA[x.id]=x.data()});updRt()},function(){})}
 var c=adm&&(S.tab==="chatmon"||/^cm:/.test(rm))?"1":"";
 if(c!==k3){u3.forEach(function(f){f()});u3=[];k3=c;CML=[];CMF={};
  if(c){u3.push(db.collection("chats").orderBy("at","desc").limit(150).onSnapshot(function(s){CML=s.docs.map(function(d){return Object.assign({},d.data(),{id:d.id})});refresh()},function(e){toast(err(e))}));
   u3.push(db.collection("chatflag").onSnapshot(function(s){CMF={};s.docs.forEach(function(d){CMF[d.id]=d.data()});refresh()},function(){}))}}
})}

/* ---------- Realtime: online + sedang mengetik ---------- */
function pulse(){T(function(){if(!U||!UD||document.hidden)return;var now=Date.now(),rm=S.room?String(S.room):"",adm=isAdm();
 if(adm)db.doc("csstatus/"+U.uid).set({on:true,at:now}).catch(function(){});
 if(rm.indexOf("cs:")===0)db.doc("csrt/"+rm.slice(3)).set(adm?{mo:now}:{uo:now},{merge:true}).catch(function(){})})}
function away(){T(function(){if(isAdm())db.doc("csstatus/"+U.uid).set({on:false,at:Date.now()}).catch(function(){})})}
function updRt(){T(function(){var rm=S.room?String(S.room):"",el=document.getElementById("rts");
 if(el&&rm.indexOf("cs:")===0&&U&&UD){var uid=rm.slice(3),adm=isAdm(),t=(adm?CSL.find(function(x){return x.id===uid}):CSD)||{},r=(adm?RTA[uid]:RT)||{},h;
  if(adm){var ty=fresh(r.ut,6000)&&!(t.lu===t.uid&&t.at>=r.ut);
   h=ty?'<span style="color:#16a34a">● sedang mengetik…</span>':fresh(r.uo,45000)?'<span style="color:#16a34a">● Online</span>':"○ Offline"+(r.uo?" · aktif "+agoC(r.uo):"")}
  else{var ty2=fresh(r.mt,6000)&&!(t.lu&&t.lu!==U.uid&&t.at>=r.mt),on=CSS_.some(function(x){return x.on&&fresh(x.at,70000)})||fresh(r.mo,45000);
   h=ty2?'<span style="color:#16a34a">● Admin sedang mengetik…</span>':on?'<span style="color:#16a34a">● CS online</span>':"○ CS offline · pesan tetap terkirim"}
  if(el.dataset.h!==h){el.dataset.h=h;el.innerHTML=h}}
 if(isAdm()&&S.tab==="inbox"&&!S.room){var sg=CSL.map(function(t){return t.id+(fresh((RTA[t.id]||{}).uo,45000)?1:0)}).join(","),l=document.getElementById("csl");if(l&&sg!==lastSig){lastSig=sg;l.innerHTML=inboxList()}}})}
setInterval(pulse,20000);setInterval(updRt,2000);
document.addEventListener("visibilitychange",function(){document.hidden?away():pulse()});
window.addEventListener("pagehide",away);

/* ---------- Tampilan pesan ---------- */
function msgsHtml(){var rm=String(S.room||""),cm=rm.indexOf("cm:")===0,q=CMK.toLowerCase(),ch=cm?CML.find(function(x){return x.id===rm.slice(3)}):null;
 var rows=MSG.filter(function(m){return !cm||!q||String(m.t||"").toLowerCase().indexOf(q)>=0});
 if(!rows.length)return `<p class="mute">${cm&&q?"Tidak ada pesan yang cocok.":"Belum ada pesan."}</p>`;
 return rows.map(function(m){var mine=cm?!!(ch&&m.u===ch.pen):m.u===U.uid,who="";
  if(cm)who=ch?(m.u===ch.cus?ch.cn:m.u===ch.pen?ch.pn:"Admin"):"";else if(!isAdm()&&m.u!==U.uid)who="Customer Service";
  return `<div class="bub${mine?" me":""}">${who?`<div style="font-size:11px;opacity:.75;margin-bottom:2px">${E(who)}</div>`:""}${m.f&&IMG.test(m.f)?`<img alt="Foto" src="${m.f}" style="max-width:100%;border-radius:8px;display:block;margin-bottom:4px">`:""}${E(m.t)}<div style="font-size:10px;opacity:.65;margin-top:2px;text-align:right">${tm(m.at)}</div></div>`}).join("")}
function composer(){return `<div class="row" style="gap:6px"><label class="btn s o" style="cursor:pointer;flex:none">📎<input type="file" accept="image/*" style="display:none" onchange="CSX.foto(this)"></label><input id="cm" value="${E(CSX.t)}" oninput="CSX.inp(this.value)" maxlength="500" placeholder="Tulis pesan..." style="margin:0" onkeydown="if(event.key==='Enter')CSX.kirim()"><button class="btn s y" onclick="CSX.kirim()">Kirim</button></div><p class="mute" id="cf">${CSX.f?"📎 Foto siap dikirim":""}</p>`}

/* ---------- Admin: pantau chat pesanan (baca saja) ---------- */
function cmList(){var q=CMQ.toLowerCase(),a=CML.filter(function(c){return(!CMFLT||CMF[c.id])&&(!q||[c.id,c.cn,c.pn,c.jn,c.last].join(" ").toLowerCase().indexOf(q)>=0)});
 return a.map(function(c){var o=OA.find(function(x){return String(x.id)===c.id}),s=o?(ST[o.st]||[o.st])[0]:"";
  return `<div class="card tap" onclick="CSX.openCm('${E(c.id)}')"><div class="in"><div class="row"><b>${E(c.cn)} → ${E(c.pn)}</b>${CMF[c.id]?`<span class="tag" style="background:#dc2626;color:#fff">🚩</span>`:""}</div><div class="mute">${E(c.jn)}${s?" · "+E(s):""}</div><div class="mute" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${E(c.last||"Belum ada pesan")}</div><div class="mute">${c.at?agoC(c.at):""} · #${E(c.id)}</div></div></div>`}).join("")||`<p class="mute">Tidak ada chat.</p>`}
function cmView(){var n=Object.keys(CMF).length,ch=[["","Semua ("+CML.length+")"],["1","Ditandai ("+n+")"]].map(function(x){return `<button class="chip ${CMFLT===x[0]?"on":""}" onclick="CSX.cf('${x[0]}')">${x[1]}</button>`}).join("");
 return `<button class="back" onclick="go('menu')">‹ Menu</button><h2>Pantau Chat Pemesanan</h2><p class="mute">Mode baca saja. Setiap chat yang Anda buka dicatat di log akses.</p><input id="cmq" placeholder="Cari nama, jasa, ID pesanan, atau isi terakhir" value="${E(CMQ)}" oninput="CSX.cs(this.value)"><div class="hs" style="margin:6px 0">${ch}</div><div id="cml">${cmList()}</div>`}
function cmRoom(id){var c=CML.find(function(x){return x.id===id}),o=OA.find(function(x){return String(x.id)===id}),f=CMF[id],s=o?(ST[o.st]||[o.st])[0]:"";
 return `<button class="back" onclick="CSX.close()">‹ Daftar chat</button><h2>${c?E(c.cn)+" → "+E(c.pn):"Memuat..."}</h2><p class="mute">${c?E(c.jn):""}${o?" · Pesanan "+E(s)+" · 💳 "+E(pay(o)):""} · #${E(id)}</p>${f?`<div class="mute" style="color:#dc2626">🚩 Ditandai oleh ${E(f.bn)}: ${E(f.ket||"-")}</div>`:""}<div class="row" style="justify-content:flex-start;gap:6px;margin:4px 0"><button class="btn s ${f?"o":"y"}" onclick="CSX.flag('${E(id)}')">${f?"Lepas tanda":"🚩 Tandai bermasalah"}</button><input placeholder="Cari kata di chat ini" value="${E(CMK)}" oninput="CSX.cq(this.value)" style="margin:0;flex:1"></div><div id="msgs" style="margin:10px 0 14px">${msgsHtml()}</div><p class="mute" style="text-align:center;margin:0">👁 Mode pantau: hanya baca. Akses Anda dicatat.</p>`}

/* ---------- Customer Service ---------- */
function inboxList(){var q=CSQ.toLowerCase(),F={buka:function(t){return t.st!=="tutup"},baru:unA,tutup:function(t){return t.st==="tutup"}}[CSFLT]||function(){return true};
 var a=CSL.filter(function(t){return F(t)&&(!q||((t.nama||"")+" "+(t.last||"")).toLowerCase().indexOf(q)>=0)});
 return a.map(function(t){return `<div class="card tap" onclick="CSX.openCs('${E(t.id)}')"><div class="in row" style="gap:10px;justify-content:flex-start"><span style="position:relative;display:inline-block;flex:none">${av(t.id,t.nama,40)}${fresh((RTA[t.id]||{}).uo,45000)?`<i style="position:absolute;right:0;bottom:0;width:11px;height:11px;border-radius:50%;background:#22c55e;border:2px solid var(--card)"></i>`:""}</span><div style="min-width:0;flex:1"><div class="row"><b>${E(t.nama)}</b><span class="mute">${agoC(t.at)}</span></div><div class="mute" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${t.lu===t.id?"":"Anda: "}${E(t.last)}</div></div>${unA(t)?`<span class="tag">Baru</span>`:""}${t.st==="tutup"?`<span class="tag" style="background:#94a3b8;color:#fff">Tutup</span>`:""}</div></div>`}).join("")||`<p class="mute">Tidak ada percakapan.</p>`}
function inboxView(){var c=function(f){return CSL.filter(f).length},
 ch=[["buka","Terbuka",c(function(t){return t.st!=="tutup"})],["baru","Belum dibaca",c(unA)],["tutup","Ditutup",c(function(t){return t.st==="tutup"})],["","Semua",CSL.length]].map(function(x){return `<button class="chip ${CSFLT===x[0]?"on":""}" onclick="CSX.sf('${x[0]}')">${x[1]} (${x[2]})</button>`}).join("");
 return `<button class="back" onclick="go('menu')">‹ Menu</button><h2>Inbox Customer Service</h2><p class="mute">Chat dari pencari dan penyedia jasa yang menghubungi CS.</p><input id="csq" placeholder="Cari nama atau pesan" value="${E(CSQ)}" oninput="CSX.sq(this.value)"><div class="hs" style="margin:6px 0">${ch}</div><div id="csl">${inboxList()}</div>`}
function csRoom(uid){var adm=isAdm(),t=adm?CSL.find(function(x){return x.id===uid}):CSD,closed=!!(t&&t.st==="tutup"),head;
 if(adm){var u=UAL.find(function(x){return x.id===uid})||{};
  var act=closed?`<button class="chip" onclick="CSX.setSt('${E(uid)}','buka')">↺ Buka kembali</button>`:`<button class="chip" onclick="CSX.setSt('${E(uid)}','tutup')">✔ Tutup tiket</button>`;
  var can=CAN.map(function(x,i){return `<button class="chip" onclick="CSX.q(${i})">${E(x[0])}</button>`}).join("");
  head=`<button class="back" onclick="CSX.close()">‹ Inbox</button><h2>${E((t&&t.nama)||u.nama||"Pengguna")}</h2><p class="mute">${E(u.email||"")} · ${E(u.hp||"")} · KTP ${E(u.ktp||"-")} · ${closed?"Tiket ditutup":"Tiket terbuka"}<br><span id="rts"></span></p><div class="hs" style="margin:4px 0">${act}${can}</div>`}
 else head=`<button class="back" onclick="CSX.close()">‹ Kembali</button><h2>Customer Service</h2><p class="mute">Tim SERBA JASA siap membantu. Balasan biasanya dalam 1×24 jam.${closed?" Tiket sebelumnya ditutup. Kirim pesan untuk membuka kembali.":""}<br><span id="rts"></span></p>`;
 return head+`<div id="msgs" style="margin:10px 0 14px">${msgsHtml()}</div>`+composer()}
function csCard(){return `<div class="card tap" style="border-color:#2563eb;border-width:2px" onclick="CSX.open()"><div class="in row"><div><b>💬 Customer Service</b><div class="mute">${E((CSD&&CSD.last)||"Ada kendala? Hubungi tim kami")}</div></div>${unU()?`<span class="tag">Baru</span>`:""}</div></div>`}

/* ---------- Aksi ---------- */
var CSX=window.CSX={t:"",f:"",
 inp:function(v){CSX.t=v;var rm=String(S.room||"");if(rm.indexOf("cs:")!==0||!v||Date.now()-lastTyp<3000)return;lastTyp=Date.now();var n=lastTyp;db.doc("csrt/"+rm.slice(3)).set(isAdm()?{mt:n,mo:n}:{ut:n,uo:n},{merge:true}).catch(function(){})},
 open:function(){T(function(){closeRoom()});CSX.t="";CSX.f="";lastMark=0;S.room="cs:"+U.uid;render()},
 openCs:function(uid){T(function(){closeRoom()});CSX.t="";CSX.f="";lastMark=0;S.room="cs:"+uid;render()},
 openCm:function(id){T(function(){closeRoom()});CMK="";S.room="cm:"+id;
  db.collection("auditchat").doc(String(Date.now())).set({uid:U.uid,nama:UD.nama,cid:id,at:Date.now()}).catch(function(){});render()},
 close:function(){S.room=null;render()},
 cf:function(v){CMFLT=v;render()},
 cs:function(v){CMQ=v;var l=document.getElementById("cml");if(l)l.innerHTML=cmList()},
 cq:function(v){CMK=v;var m=document.getElementById("msgs");if(m)m.innerHTML=msgsHtml()},
 sf:function(v){CSFLT=v;render()},
 sq:function(v){CSQ=v;var l=document.getElementById("csl");if(l)l.innerHTML=inboxList()},
 q:function(i){CSX.t=CAN[i][1];var el=document.getElementById("cm");if(el){el.value=CSX.t;el.focus()}},
 foto:async function(el){var f=el.files[0];if(!f)return;try{CSX.f=await kecilJ(f);var c=document.getElementById("cf");if(c)c.textContent="📎 Foto siap dikirim"}catch(e){toast("Foto gagal dibaca")}},
 kirim:async function(){var rm=String(S.room||"");if(rm.indexOf("cs:")!==0)return;
  var uid=rm.slice(3),adm=isAdm(),t=(CSX.t||"").trim(),f=CSX.f||"";if(!t&&!f)return;
  var now=Date.now(),tr=db.doc("cs/"+uid),b=db.batch(),last=(t||"📷 Foto").slice(0,80);
  b.set(tr.collection("pesan").doc(String(now)),{u:U.uid,t:t,f:f,at:now});
  if(adm)b.update(tr,{last:last,at:now,lu:U.uid,ra:now});
  else if(CSD)b.update(tr,{last:last,at:now,lu:U.uid,st:"buka",ru:now});
  else b.set(tr,{uid:U.uid,nama:UD.nama,last:last,at:now,lu:U.uid,st:"buka",ru:now,ra:0});
  try{await b.commit();CSX.t="";CSX.f="";var i=document.getElementById("cm");if(i)i.value="";var c=document.getElementById("cf");if(c)c.textContent=""}catch(e){toast(err(e))}},
 setSt:async function(uid,st){try{await db.doc("cs/"+uid).update({st:st,ra:Date.now()});toast(st==="tutup"?"Tiket ditutup":"Tiket dibuka kembali");render()}catch(e){toast(err(e))}},
 flag:async function(id){try{
   if(CMF[id]){await db.doc("chatflag/"+id).delete();toast("Tanda dilepas")}
   else{var k=prompt("Alasan menandai (mis. transaksi di luar aplikasi, penipuan, kata kasar)");if(k===null)return;
    await db.doc("chatflag/"+id).set({cid:id,ket:k.trim().slice(0,200),by:U.uid,bn:UD.nama,at:Date.now()});toast("Chat ditandai 🚩")}
   render()}catch(e){toast(err(e))}}
};

/* ---------- Sambungan ke aplikasi ---------- */
var mrow=function(tab,ic,bg,t,d,b){return `<div class="mr" onclick="go('${tab}')"><div class="ci" style="background:${bg}">${ic}</div><div class="tx"><b>${t}</b><small>${d}</small></div>${b?`<span class="bd2">${b}</span>`:""}<span class="chv">›</span></div>`};
var _av=admView;
admView=function(){if(!(S.trk||S.pw)){if(S.tab==="chatmon")return cmView();if(S.tab==="inbox")return inboxView()}
 var h=_av();if(typeof h!=="string")return h;
 if(S.tab==="menu")h=h.replace("<h3>Pengelolaan</h3>","<h3>Pengelolaan</h3>"+mrow("inbox","💬","#16a34a","Inbox Customer Service","Balas chat pengguna, tutup tiket",csUnreadAdm())+mrow("chatmon","👁️","#0ea5e9","Pantau Chat Pemesanan","Baca chat pencari dan penyedia, tandai chat bermasalah",0));
 if(S.tab==="dash"){var q=`<button onclick="go('apesanan')">📦 Pesanan &amp; Lacak</button>`;h=h.replace(q,q+`<button onclick="go('inbox')">💬 Inbox CS${csUnreadAdm()?" ("+csUnreadAdm()+")":""}</button><button onclick="go('chatmon')">👁 Pantau chat</button>`)}
 return h};
var _cl=chatList;
chatList=function(){var h=_cl();return U&&UD&&UD.role!=="admin"?h.replace("<br>","<br>"+csCard()):h};
var _pv=profilView;
profilView=function(){var h=_pv();if(typeof h!=="string"||!U||!UD||UD.role==="admin")return h;
 var row=`<div class="pg-row" onclick="CSX.open()"><span class="pg-ic" style="--c:#16a34a"><svg viewBox="0 0 24 24" fill="#fff"><path d="M4 4h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H9l-5 4V5a1 1 0 0 1 1-1z"/></svg></span><div class="pg-t"><b>Hubungi Customer Service</b><small>Chat langsung dengan admin${unU()?" · ada balasan baru":""}</small></div><i class="pg-ch">›</i></div>`,
  card='<div class="pg-card">';
 h=h.replace(card+`<div class="pg-row" onclick='pgGo("bantuan")'>`,function(m){return card+row+m.slice(card.length)});
 h=h.replace(/<div class="pg-card"><div class="pg-row" onclick='location\.href="mailto:serbajasaa/,function(m){return card+row+m.slice(card.length)});
 return h};
var _nf=notifs;
notifs=function(){var n=_nf();T(function(){if(!U||!UD)return;
 if(isAdm()){var c=csUnreadAdm();if(c)n.push(["💬",c+" chat Customer Service belum dibalas","a","inbox"])}
 else if(unU())n.push(["💬","Balasan baru dari Customer Service","*","cs"])});return n};
var _g=go;
go=function(t){if(t==="cs"){_g("chat");CSX.open();return}_g(t)};
var _v=view;
view=function(){if(U&&UD){var rm=S.room?String(S.room):"";
 if(rm.indexOf("cs:")===0)return csRoom(rm.slice(3));
 if(rm.indexOf("cm:")===0&&isAdm())return cmRoom(rm.slice(3));
 if(UD.blok&&UD.role!=="admin")return _v()+`<button class="btn y" style="margin-top:10px" onclick="CSX.open()">💬 Hubungi Customer Service</button>`}
 return _v()};
var _r=render;
render=function(){_r();T(function(){sync();var rm=S.room?String(S.room):"";
 if(/^c[sm]:/.test(rm))document.body.classList.remove("pgx");
 if(isAdm()&&(S.tab==="chatmon"||S.tab==="inbox")){var nb=document.querySelectorAll("#n button");if(nb[2])nb[2].classList.add("on")}updRt()})};
render();
})();
