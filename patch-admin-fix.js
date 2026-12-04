/* ===== patch-admin-fix.js =====
   1) Admin bisa mengetik nama pengguna lalu memperbaiki akunnya (chat CS, Menu, beranda dasbor)
   2) Notifikasi gaya WhatsApp: banner turun dari atas layar + suara + getar + notifikasi sistem
   Pasang di admin.html, sebelum </body>, SETELAH script lain:
   <script src="patch-admin-fix.js"></script>
*/
(function(){
if(!window.SJ_ADMIN)return;
var T=function(f){try{return f()}catch(e){console.error(e)}};
var isAdm=function(){return typeof U!=="undefined"&&U&&typeof UD!=="undefined"&&UD&&UD.role==="admin"};
var $id=function(i){return document.getElementById(i)};

/* ---------- CSS ---------- */
var st=document.createElement("style");st.textContent=`
.fxs>div{max-height:92vh;overflow:auto}
.fx-bar{display:flex;gap:8px;flex-wrap:wrap;margin:6px 0 10px}
.fx-f label{display:block;font-size:12px;color:var(--mute);margin-top:6px}
.fx-f input,.fx-f select{margin:3px 0 4px}
.fx-sec{font-weight:800;margin:14px 0 4px;font-size:14px}
.wa-ban{position:fixed;left:8px;right:8px;top:calc(8px + env(safe-area-inset-top,0px));max-width:464px;margin:0 auto;z-index:100000;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:16px;box-shadow:0 10px 30px rgba(0,0,0,.28);padding:10px 12px;display:flex;gap:10px;align-items:center;transform:translateY(-140%);transition:transform .35s cubic-bezier(.2,.9,.3,1.2);cursor:pointer;touch-action:pan-y}
.wa-ban.on{transform:none}
.wa-ban .wa-ic{width:42px;height:42px;border-radius:12px;background:#fff;display:grid;place-items:center;flex:none;overflow:hidden}
.wa-ban .wa-ic img{width:100%;height:100%;object-fit:contain}
.wa-ban .wa-tx{flex:1;min-width:0;line-height:1.25}
.wa-ban .wa-tx b{display:block;font-size:14px}
.wa-ban .wa-tx span{display:block;font-size:13px;color:var(--mute);overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.wa-ban small{font-size:11px;color:var(--mute);align-self:flex-start}
`;document.head.appendChild(st);

/* ---------- PERBAIKI AKUN ---------- */
var FX={uid:null,pf:{}};
var bn=function(v){return String(v==null?"":v)};
function cari(q){q=(q||"").toLowerCase().trim();
 return UAL.filter(function(u){return u.role!=="admin"&&(!q||(bn(u.nama)+" "+bn(u.email)+" "+bn(u.hp)).toLowerCase().indexOf(q)>=0)})
  .sort(function(a,b){return bn(a.nama).localeCompare(bn(b.nama))}).slice(0,8)}
function listHtml(q){return cari(q).map(function(u){
 return '<div class="card tap" onclick="fixPilih(\''+esc(u.id)+'\')"><div class="in row"><div style="min-width:0"><b>'+esc(u.nama)+'</b><div class="mute" style="overflow:hidden;text-overflow:ellipsis">'+esc(u.email)+' · '+esc(u.hp||"")+'</div></div><span class="tag'+(u.blok?'" style="background:#c0392b;color:#fff':'')+'">'+(u.blok?"Diblokir":"KTP "+esc(u.ktp))+'</span></div></div>'}).join("")||'<p class="mute">Pengguna tidak ditemukan.</p>'}
function sheet(){var o=$id("fixov");if(!o){o=document.createElement("div");o.id="fixov";o.className="pg-sh fxs";o.onclick=function(e){if(e.target===o)fixClose()};document.body.appendChild(o)}return o}
window.fixClose=function(){var o=$id("fixov");if(o)o.remove();FX.uid=null};
window.fixAkun=function(uid){FX.uid=uid||null;FX.pf={};draw();if(FX.uid)muatPf()};
window.fixPilih=function(uid){FX.uid=uid;FX.pf={};draw();muatPf()};
window.fixCari=function(v){var l=$id("fxl");if(l)l.innerHTML=listHtml(v)};
window.fixGanti=function(){FX.uid=null;draw()};
function muatPf(){var id=FX.uid;db.doc("profil/"+id).get().then(function(s){if(FX.uid!==id)return;FX.pf=s.exists?s.data():{};
 [["fx_al","alamat"],["fx_bio","bio"],["fx_dom","dom"]].forEach(function(p){var e=$id(p[0]);if(e&&!e.value)e.value=FX.pf[p[1]]||""})}).catch(function(){})}
function draw(){var o=sheet(),h='<div><div class="row"><h3 style="margin:0">🛠️ Perbaiki akun</h3><button class="btn s o" onclick="fixClose()">✕</button></div>';
 if(!FX.uid)h+='<p class="mute">Ketik nama, email, atau nomor HP pengguna, lalu pilih akunnya.</p><input id="fxq" placeholder="Ketik nama pengguna..." oninput="fixCari(this.value)" autocomplete="off"><div id="fxl">'+listHtml("")+'</div>';
 else h+=form();
 o.innerHTML=h+'</div>';var q=$id("fxq");if(q)q.focus()}
function inp(id,l,v,ph,type){return '<label>'+l+'</label><input id="'+id+'" '+(type?'type="'+type+'" ':'')+'value="'+esc(bn(v))+'" placeholder="'+esc(ph||l)+'" maxlength="120">'}
function sel(id,l,cur,opts){return '<label>'+l+'</label><select id="'+id+'">'+opts.map(function(o){return '<option'+(o===cur?' selected':'')+'>'+o+'</option>'}).join("")+'</select>'}
function form(){var u=UAL.find(function(x){return x.id===FX.uid});
 if(!u)return '<p class="mute">Akun tidak ditemukan.</p><button class="btn o" onclick="fixGanti()">Pilih pengguna lain</button>';
 var r=bn(u.rek).split("|").map(function(s){return s.trim()});
 return '<div class="card" style="margin-top:10px"><div class="in row"><div style="min-width:0"><b>'+esc(u.nama)+'</b><div class="mute">'+esc(u.email)+'</div><div class="mute">Bergabung '+(u.at?new Date(u.at).toLocaleDateString("id-ID"):"-")+'</div></div><button class="btn s o" onclick="fixGanti()">Ganti</button></div></div>'
 +'<div class="fx-f"><div class="fx-sec">Data diri</div>'+inp("fx_nama","Nama akun",u.nama)+inp("fx_namaKtp","Nama sesuai KTP",u.namaKtp||"")+inp("fx_hp","Nomor HP",u.hp,"08xxxxxxxxxx","tel")
 +inp("fx_al","Alamat","")+inp("fx_dom","Domisili (kota)","")+inp("fx_bio","Bio","")
 +'<div class="fx-sec">Status akun</div>'+sel("fx_ktp","Status KTP",u.ktp,["menunggu","disetujui","ditolak"])+sel("fx_pen","Status penyedia",u.penyedia,["tidak","menunggu","disetujui","ditolak"])
 +'<label style="display:flex;gap:8px;align-items:center;margin-top:8px"><input type="checkbox" id="fx_blok" style="width:auto;margin:0"'+(u.blok?" checked":"")+'> Akun diblokir</label>'
 +'<div class="fx-sec">Rekening pencairan</div>'+inp("fx_rb","Nama bank",r[0]||"")+inp("fx_rn","Nomor rekening",r[1]||"")+inp("fx_ra","Atas nama rekening",r[2]||"")+inp("fx_nr","Izin nama rekening berbeda dari KTP (opsional)",u.namaRek||"")+'</div>'
 +'<button class="btn y" style="margin-top:12px" onclick="fixSimpan()">💾 Simpan perbaikan</button>'
 +'<div class="fx-sec">Tindakan lain</div><div class="row" style="justify-content:flex-start;gap:8px;flex-wrap:wrap"><button class="btn s o" onclick="fixReset()">📧 Kirim reset sandi</button><button class="btn s o" onclick="resetPin(\''+esc(u.id)+'\')">🔢 Reset PIN</button><button class="btn s o" onclick="fixSaldo()">👛 Koreksi saldo</button><button class="btn s o" onclick="S.prov=\''+esc(u.id)+'\';S.tab=\'pp\';fixClose();render()">👁 Profil</button></div>'
 +'<p class="mute" style="margin-top:10px">Email login tidak bisa diubah dari sini (dikelola Firebase Auth). Jika pengguna salah email, minta ia mendaftar ulang atau ubah lewat Firebase Console.</p>'}
window.fixSimpan=async function(){var u=UAL.find(function(x){return x.id===FX.uid});if(!u)return;var g=function(i){return $id(i)},v=function(i){return g(i).value.trim().replace(/\s+/g," ")},up={},FV=firebase.firestore.FieldValue;
 var nama=v("fx_nama");if(nama.length<3||nama.length>60){toast("Nama harus 3 sampai 60 huruf");return}
 if(nama!==bn(u.nama))up.nama=nama;
 var nk=v("fx_namaKtp");if(nk&&nk!==bn(u.namaKtp))up.namaKtp=nk;
 var hp=v("fx_hp");if(hp.replace(/\D/g,"").length<8){toast("Nomor HP tidak valid");return}if(hp!==bn(u.hp))up.hp=hp;
 var ktp=g("fx_ktp").value;if(ktp!==u.ktp){up.ktp=ktp;if(ktp==="disetujui"){up.ktpAlasan=FV.delete();up.ktpPerbaiki=FV.delete()}}
 var pen=g("fx_pen").value;if(pen!==u.penyedia)up.penyedia=pen;
 var bl=g("fx_blok").checked;if(bl!==!!u.blok)up.blok=bl;
 var b=v("fx_rb"),n=v("fx_rn"),a=v("fx_ra"),rs=(b||n||a)?[b,n,a].join(" | "):"";
 if(rs!==bn(u.rek)){if(b&&typeof bankOkC==="function"&&!bankOkC(b)&&!confirm("Nama bank tidak ada di daftar bank resmi. Tetap simpan?"))return;up.rek=rs}
 var nr=v("fx_nr");if(nr!==bn(u.namaRek)){up.namaRek=nr;up.namaRekOleh=U.uid;up.namaRekAt=Date.now()}
 var pf={alamat:v("fx_al"),dom:v("fx_dom"),bio:v("fx_bio")},pfUp=pf.alamat!==bn(FX.pf.alamat)||pf.dom!==bn(FX.pf.dom)||pf.bio!==bn(FX.pf.bio);
 if(!Object.keys(up).length&&!pfUp){toast("Tidak ada perubahan");return}
 if(!confirm("Simpan perbaikan untuk "+u.nama+"?"))return;
 try{
  if(Object.keys(up).length){up.diperbaikiAdmin=U.uid;up.diperbaikiAt=Date.now();await db.doc("users/"+u.id).update(up)}
  if(pfUp||up.nama){try{var d=Object.assign({},pf);d.nama=up.nama||u.nama;await db.doc("profil/"+u.id).set(d,{merge:true});FX.pf=Object.assign({},FX.pf,pf)}catch(e){toast("Data akun tersimpan, tetapi profil publik ditolak aturan Firestore")}}
  if(up.nama){J.filter(function(j){return j.uid===u.id}).forEach(function(j){db.doc("jasa/"+j.id).update({p:up.nama}).catch(function(){})})}
  var ch=Object.keys(up).filter(function(k){return k!=="diperbaikiAdmin"&&k!=="diperbaikiAt"});
  db.doc("audit/"+Date.now()).set({by:U.uid,uid:u.id,diff:ch.join(","),at:Date.now()}).catch(function(){});
  toast("Perbaikan tersimpan ✓");draw();muatPf()
 }catch(e){toast(err(e))}};
window.fixReset=async function(){var u=UAL.find(function(x){return x.id===FX.uid});if(!u)return;if(!confirm("Kirim tautan reset sandi ke "+u.email+"?"))return;
 try{await auth.sendPasswordResetEmail(u.email);toast("Tautan reset dikirim ✓")}catch(e){toast(err(e))}};
window.fixSaldo=async function(){toast("Koreksi saldo sudah dinonaktifkan");return;var u=UAL.find(function(x){return x.id===FX.uid});if(!u)return;
 var s=prompt("Koreksi saldo dompet "+u.nama+".\nIsi nominal: positif untuk menambah, negatif untuk mengurangi (contoh 50000 atau -50000).","");if(s===null)return;
 var d=Math.round(+s);if(!d||isNaN(d)){toast("Nominal tidak valid");return}
 var al=prompt("Alasan koreksi (wajib, tercatat di mutasi)","");if(!al||al.trim().length<5){toast("Alasan minimal 5 huruf");return}
 if(!confirm("Koreksi saldo "+u.nama+" sebesar "+rp(d)+"?"))return;
 var now=Date.now(),mid="k_"+now;
 try{await db.runTransaction(async function(t){var r=db.doc("dompet/"+u.id),sn=await t.get(r),cur=sn.exists?(sn.data().s||0):0;if(cur+d<0)throw new Error("Saldo tidak boleh negatif");
  t.set(db.doc("mutasi/"+mid),{uid:u.id,j:"koreksi",d:d,k:"Koreksi admin: "+al.trim().slice(0,80),ref:"",at:now});
  if(sn.exists)t.update(r,{s:cur+d,lm:mid,at:now});else t.set(r,{s:d,lm:mid,at:now})});toast("Saldo dikoreksi ✓")}catch(e){toast(err(e))}};

/* ---------- Titik masuk: chat CS, Menu, beranda dasbor ---------- */
function inject(){var m=$id("m");if(!m||!isAdm())return;
 var bk=m.querySelector(".back");
 if(bk&&/Inbox/i.test(bk.textContent)&&!m.querySelector("[data-fx]")){
  var tx=m.textContent.toLowerCase(),hit=UAL.find(function(u){return u.role!=="admin"&&u.email&&tx.indexOf(u.email.toLowerCase())>=0});
  var b=document.createElement("div");b.className="fx-bar";b.setAttribute("data-fx","1");
  b.innerHTML='<button class="btn s y" onclick="fixAkun('+(hit?"'"+esc(hit.id)+"'":"")+')">🛠️ Perbaiki akun'+(hit?" "+esc(hit.nama):"")+'</button><button class="btn s o" onclick="fixAkun()">🔎 Ketik nama pengguna</button>';
  bk.insertAdjacentElement("afterend",b)}
 if(S.tab==="menu"&&!m.querySelector("[data-fx]")){var hs=[].slice.call(m.querySelectorAll("h3")).filter(function(h){return h.textContent.trim()==="Pengelolaan"})[0];
  if(hs){var r=document.createElement("div");r.className="mr";r.setAttribute("data-fx","1");r.onclick=function(){fixAkun()};
   r.innerHTML='<div class="ci" style="background:#0ea5e9;color:#fff;width:46px;height:46px;border-radius:50%;display:grid;place-items:center;font-size:22px;flex:none">🛠️</div><div class="tx"><b>Perbaiki Akun Pengguna</b><small>Ketik nama pengguna, lalu perbaiki data, status, rekening, saldo</small></div><span class="chv">›</span>';
   hs.insertAdjacentElement("afterend",r)}}
 if(S.tab==="dash"){var q=m.querySelector(".xq");if(q&&!q.querySelector("[data-fx]")){var bt=document.createElement("button");bt.setAttribute("data-fx","1");bt.textContent="🛠️ Perbaiki akun";bt.onclick=function(){fixAkun()};q.insertBefore(bt,q.firstChild)}}}

/* ---------- NOTIFIKASI GAYA WHATSAPP ---------- */
var seen=null,okAt=0,askd=false;
function beep(){T(function(){var c=new(window.AudioContext||window.webkitAudioContext)(),o=c.createOscillator(),g=c.createGain();o.type="sine";o.frequency.value=920;g.gain.value=.12;o.connect(g);g.connect(c.destination);o.start();setTimeout(function(){o.frequency.value=1180},110);setTimeout(function(){o.stop();c.close()},240)})}
function banner(x){var b=document.createElement("div");b.className="wa-ban";
 b.innerHTML='<div class="wa-ic"><img src="logo.png" alt=""></div><div class="wa-tx"><b>SERBA JASA</b><span>'+esc(x[0]+" "+x[1])+'</span></div><small>sekarang</small>';
 var y0=null,done=function(){b.classList.remove("on");setTimeout(function(){b.remove()},400)};
 b.onclick=function(){done();T(function(){NL=notifs();markSeen();go(x[3]&&x[3]!=="masuk"&&x[3]!=="pesanan"?x[3]:"notif")})};
 b.addEventListener("touchstart",function(e){y0=e.touches[0].clientY},{passive:true});
 b.addEventListener("touchmove",function(e){if(y0!==null&&y0-e.touches[0].clientY>25){y0=null;done()}},{passive:true});
 document.body.appendChild(b);requestAnimationFrame(function(){requestAnimationFrame(function(){b.classList.add("on")})});
 setTimeout(done,6500)}
function sistem(x,i){if(!("Notification" in window)||Notification.permission!=="granted"||!document.hidden||!navigator.serviceWorker)return;
 navigator.serviceWorker.ready.then(function(r){return r.showNotification("SERBA JASA",{body:x[0]+" "+x[1],icon:"ikon-ungu-192.png",badge:"ikon-ungu-192.png",tag:"sj-"+i,renotify:true,vibrate:[200,100,200]})}).catch(function(){})}
function cek(){if(!isAdm()){seen=null;return}
 var n=T(function(){return notifs()})||[],keys=n.map(function(x){return x[1]});
 if(Date.now()<okAt||seen===null){seen=keys;if(seen===null||okAt===0)okAt=okAt||Date.now()+4000;return}
 var fresh=n.filter(function(x){return seen.indexOf(x[1])<0});seen=keys;
 fresh.slice(0,2).forEach(function(x,i){setTimeout(function(){banner(x);sistem(x,i);beep();T(function(){navigator.vibrate&&navigator.vibrate([150,80,150])})},i*900)});
 T(function(){if(navigator.setAppBadge)n.length?navigator.setAppBadge(n.length):navigator.clearAppBadge()})}
document.addEventListener("click",function(){if(askd||!isAdm())return;askd=true;if("Notification" in window&&Notification.permission==="default")Notification.requestPermission()},{once:false});
auth.onAuthStateChanged(function(){seen=null;okAt=0});

var _r=render;
render=function(){_r();T(inject);T(cek)};
setInterval(function(){T(inject);T(cek)},1500);
T(function(){render()});
})();
