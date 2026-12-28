// SERBA JASA - Worker notifikasi push (serba-jasa-push) v4
// Perubahan keamanan dibanding v3:
//  - Notifikasi hanya boleh dikirim ke pengguna yang punya pesanan bersama pengirim.
//  - toUid/token divalidasi; jumlah token per akun dibatasi (10); isi pesan dibersihkan.
//  - Pembatasan laju per pengirim; ukuran permintaan dibatasi.
//  - Respons /send tidak lagi membocorkan jumlah token orang lain; galat server tidak dibocorkan.
//  - Token login: algoritma RS256 wajib, iat diperiksa; kunci JWKS dan token akses di-cache.
// Rahasia yang dibutuhkan: FIREBASE_SERVICE_ACCOUNT (JSON akun layanan, secret).

const PROJECT = "serba-jasa";
const ORIGIN = "https://serba-jasa.web.app";
const APP = ORIGIN + "/";
const FS = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const MAX_TOKEN_PER_AKUN = 10;
const MAX_BODY = 4000;

const TEMPLATES = {
pesanan_baru: "Pesanan baru masuk",
pesanan_diterima: "Pesanan Anda diterima",
pesanan_ditolak: "Pesanan Anda ditolak",
pesanan_selesai: "Pekerjaan selesai",
pembayaran: "Status pembayaran diperbarui",
chat: "Pesan baru"
};

const cors = {
"Access-Control-Allow-Origin": ORIGIN,
"Access-Control-Allow-Headers": "Authorization, Content-Type",
"Access-Control-Allow-Methods": "POST, OPTIONS",
"Vary": "Origin"
};

const enc = new TextEncoder();
const dec = new TextDecoder();
const RE_UID = /^[A-Za-z0-9_-]{6,128}$/;
const RE_FCM = /^[A-Za-z0-9_:.\-]{20,400}$/;

function fromB64u(s) {
s = s.replace(/-/g, "+").replace(/_/g, "/");
while (s.length % 4) s += "=";
return Uint8Array.from(atob(s), c => c.charCodeAt(0));
}
function toB64u(buf) {
let bin = "";
new Uint8Array(buf).forEach(b => (bin += String.fromCharCode(b)));
return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function json(o, s = 200) {
return new Response(JSON.stringify(o), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
}

// ---------- Pembatasan laju (per isolate, upaya terbaik) ----------
const RL = new Map();
function batas(kunci, maks, detik) {
const now = Date.now();
if (RL.size > 5000) for (const [k, v] of RL) if (now - v.t0 > 120000) RL.delete(k);
const e = RL.get(kunci);
if (!e || now - e.t0 > detik * 1000) { RL.set(kunci, { t0: now, n: 1 }); return true; }
e.n++;
return e.n <= maks;
}

// ---------- Verifikasi token login Firebase ----------
let JW = null, JWT0 = 0;
async function ambilJwks(paksa) {
const now = Date.now();
if (!paksa && JW && now - JWT0 < 3600000) return JW;
const r = await fetch("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com");
if (!r.ok) throw new Error("jwks " + r.status);
JW = await r.json();
JWT0 = now;
return JW;
}

async function verifyUser(token) {
if (!token || token.length > 4000) return null;
const parts = token.split(".");
if (parts.length !== 3) return null;
const [h, p, s] = parts;
let header, payload;
try {
header = JSON.parse(dec.decode(fromB64u(h)));
payload = JSON.parse(dec.decode(fromB64u(p)));
} catch (e) { return null; }
const now = Math.floor(Date.now() / 1000);
if (header.alg !== "RS256" || !header.kid) return null;
if (
payload.aud !== PROJECT ||
payload.iss !== "https://securetoken.google.com/" + PROJECT ||
typeof payload.sub !== "string" || !payload.sub || payload.sub.length > 128 ||
typeof payload.exp !== "number" || payload.exp < now ||
(typeof payload.iat === "number" && payload.iat > now + 300)
) return null;
let jwks = await ambilJwks(false);
let jwk = jwks.keys.find(k => k.kid === header.kid);
// Kunci Google berganti berkala: muat ulang bila kid belum dikenal, tapi paling sering 1x/menit
// supaya penyerang tidak bisa memaksa panggilan ke Google di setiap permintaan.
if (!jwk && Date.now() - JWT0 > 60000) { jwks = await ambilJwks(true); jwk = jwks.keys.find(k => k.kid === header.kid); }
if (!jwk) return null;
const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
let ok = false;
try { ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, fromB64u(s), enc.encode(h + "." + p)); } catch (e) { return null; }
return ok ? payload.sub : null;
}

// ---------- Token akses akun layanan (di-cache) ----------
let AT = null, AT_EXP = 0, AT_WHO = "";
async function getAccessToken(sa) {
const now = Math.floor(Date.now() / 1000);
if (AT && AT_WHO === sa.client_email && now < AT_EXP - 300) return AT;
const head = toB64u(enc.encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
const claim = toB64u(enc.encode(JSON.stringify({
iss: sa.client_email,
scope: "https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.messaging",
aud: "https://oauth2.googleapis.com/token",
iat: now,
exp: now + 3600
})));
const pem = sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s/g, "");
const key = await crypto.subtle.importKey(
"pkcs8", Uint8Array.from(atob(pem), c => c.charCodeAt(0)),
{ name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]
);
const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, enc.encode(head + "." + claim));
const r = await fetch("https://oauth2.googleapis.com/token", {
method: "POST",
headers: { "Content-Type": "application/x-www-form-urlencoded" },
body: "grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=" + head + "." + claim + "." + toB64u(sig)
});
const j = await r.json();
if (!j.access_token) throw new Error("token akses gagal");
AT = j.access_token; AT_WHO = sa.client_email; AT_EXP = now + (j.expires_in || 3600);
return AT;
}

// ---------- Firestore ----------
const hdr = at => ({ Authorization: "Bearer " + at, "Content-Type": "application/json" });

function fsCommit(at, uid, tr) {
return fetch(FS + ":commit", {
method: "POST",
headers: hdr(at),
body: JSON.stringify({
writes: [{ transform: { document: `projects/${PROJECT}/databases/(default)/documents/users/${encodeURIComponent(uid)}`, fieldTransforms: [tr] } }]
})
});
}

async function ambilToken(at, uid) {
const r = await fetch(`${FS}/users/${encodeURIComponent(uid)}`, { headers: { Authorization: "Bearer " + at } });
if (!r.ok) return [];
const doc = await r.json();
return (doc.fields?.fcmTokens?.arrayValue?.values || []).map(v => v.stringValue).filter(Boolean);
}

const eq = (f, v) => ({ fieldFilter: { field: { fieldPath: f }, op: "EQUAL", value: { stringValue: v } } });
async function adaPesanan(at, cus, pen) {
const r = await fetch(FS + ":runQuery", {
method: "POST",
headers: hdr(at),
body: JSON.stringify({
structuredQuery: {
from: [{ collectionId: "pesanan" }],
where: { compositeFilter: { op: "AND", filters: [eq("cus", cus), eq("pen", pen)] } },
limit: 1
}
})
});
if (!r.ok) throw new Error("runQuery " + r.status);
const j = await r.json();
return Array.isArray(j) && j.some(x => x && x.document);
}
// Ada pesanan antara dua pengguna (arah mana pun)?
async function berhubungan(at, a, b) {
return (await adaPesanan(at, a, b)) || (await adaPesanan(at, b, a));
}

// ---------- FCM ----------
async function kirimPush(at, toUid, tokens, title, body, tag, ttl) {
const out = [];
for (const t of tokens.slice(-MAX_TOKEN_PER_AKUN)) {
const r = await fetch(`https://fcm.googleapis.com/v1/projects/${PROJECT}/messages:send`, {
method: "POST",
headers: hdr(at),
body: JSON.stringify({
message: {
token: t,
notification: { title: String(title), body: String(body || "").slice(0, 100) },
data: {
title: String(title),
body: String(body || "").slice(0, 100),
url: APP,
tag: String(tag || "sj"),
ts: String(Date.now())
},
android: { priority: "HIGH" },
webpush: {
headers: { Urgency: "high", TTL: String(ttl || 86400) },
notification: {
icon: APP + "ikon-ungu-192.png",
badge: APP + "ikon-ungu-192.png",
tag: String(tag || "sj"),
renotify: true,
vibrate: [200, 100, 200]
},
fcm_options: { link: APP }
}
}
})
});
const txt = await r.text();
console.log("FCM", r.status);
if (r.ok) out.push({ ok: true });
else {
out.push({ ok: false, status: r.status, err: txt.slice(0, 200) });
if (r.status === 404 || txt.includes("UNREGISTERED"))
await fsCommit(at, toUid, { fieldPath: "fcmTokens", removeAllFromArray: { values: [{ stringValue: t }] } });
}
}
return out;
}

const bersih = s => String(s == null ? "" : s).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 100);

// ---------- Panggil ojek ----------
const RADIUS_KM = 5, MAKS_OJEK = 15, UMUR_REQ = 180000;
const nilai = v => Number(v?.doubleValue ?? v?.integerValue ?? NaN);
function jarakKm(a, b, c, d) {
const r = Math.PI / 180;
const x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2;
return 12742 * Math.asin(Math.sqrt(x));
}
async function panggilOjek(at, uid, rid, kecuali) {
const rq = await fetch(`${FS}/ojekreq/${rid}`, { headers: hdr(at) });
if (!rq.ok) return { sent: 0 };
const f = (await rq.json()).fields || {};
// Hanya pembuat permintaan yang masih aktif yang boleh memanggil
if ((!kecuali && f.cus?.stringValue !== uid) || f.st?.stringValue !== "cari" || Date.now() - nilai(f.at) > UMUR_REQ) return { sent: 0 };

const q = await fetch(FS + ":runQuery", {
method: "POST", headers: hdr(at),
body: JSON.stringify({ structuredQuery: { from: [{ collectionId: "jasa" }], where: eq("k", "Ojek"), limit: 200 } })
});
if (!q.ok) throw new Error("runQuery jasa " + q.status);
const dekat = new Map();
for (const x of await q.json()) {
const j = x.document?.fields;
const p = j?.uid?.stringValue;
if (!p || p === uid || (kecuali && kecuali.includes(p)) || j.nego?.booleanValue === false) continue;
const d = jarakKm(nilai(f.la), nilai(f.lo), nilai(j.la), nilai(j.lo));
const jarak = Number.isFinite(d) ? d : RADIUS_KM; // ojek tanpa titik lokasi tetap dipanggil, urutan terakhir
if (jarak > RADIUS_KM) continue;
if (!dekat.has(p) || jarak < dekat.get(p)) dekat.set(p, jarak);
}
const calon = [...dekat].sort((a, b) => a[1] - b[1]).slice(0, MAKS_OJEK).map(x => x[0]);
if (!calon.length) return { sent: 0 };

// Satu permintaan untuk semua token dan status libur (hemat kuota paket gratis)
const base = `projects/${PROJECT}/databases/(default)/documents/`;
const bg = await fetch(FS + ":batchGet", {
method: "POST", headers: hdr(at),
body: JSON.stringify({ documents: calon.flatMap(p => [base + "users/" + p, base + "libur/" + p]) })
});
if (!bg.ok) throw new Error("batchGet " + bg.status);
const token = {}, libur = new Set();
for (const x of await bg.json()) {
if (!x.found) continue;
const [kol, id] = x.found.name.slice(x.found.name.indexOf("/documents/") + 11).split("/");
if (kol === "libur") libur.add(id);
else token[id] = (x.found.fields?.fcmTokens?.arrayValue?.values || []).map(v => v.stringValue).filter(Boolean).slice(-2);
}
const hasil = await Promise.all(calon.filter(p => !libur.has(p) && token[p]?.length).map(p =>
kirimPush(at, p, token[p], "Ada antaran makanan", "Buka sekarang untuk menerima. Berlaku 3 menit.", "ojek", 180)));
const sent = hasil.flat().filter(x => x.ok).length;
console.log("ojek", calon.length, "terkirim", sent);
return { sent };
}

// ---------- Antar makanan: ojek dicari dari pihak toko (v11) ----------
// Pencari membayar lunas -> toko memanggil /antar/cari. Ojek menerima -> /antar/jadi membuat pesanan ongkir.
const DOC = `projects/${PROJECT}/databases/(default)/documents/`;
const teks = v => String(v?.stringValue ?? "");
const S_ = v => ({ stringValue: String(v) });
const I_ = v => ({ integerValue: String(Math.round(v)) });
const D_ = v => ({ doubleValue: Number(v) });
async function ambilDoc(at, path) {
const r = await fetch(`${FS}/${path}`, { headers: hdr(at) });
if (r.status === 404) return null;
if (!r.ok) throw new Error("get " + r.status);
return r.json();
}
async function tulis(at, writes) {
const r = await fetch(FS + ":commit", { method: "POST", headers: hdr(at), body: JSON.stringify({ writes }) });
return r.ok;
}
const wib = () => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 16).replace("T", " ");
function infoAntar(catatan) {
const m = catatan.startsWith("Pesanan: ") && /Ongkir Rp([\d.]+) \(ojek, ([\d,]+) km\)/.exec(catatan);
if (!m) return null;
const h = parseInt(m[1].replace(/\./g, ""), 10), km = parseFloat(m[2].replace(",", "."));
return h >= 1000 && h <= 1000000 && km >= 0 && km <= 200 ? { h, km } : null;
}
// Ada pesanan ongkir aktif untuk pesanan makanan ini (termasuk yang dibuat aplikasi versi lama)?
async function ongkirAktif(at, cus, oid) {
const r = await fetch(FS + ":runQuery", {
method: "POST", headers: hdr(at),
body: JSON.stringify({ structuredQuery: { from: [{ collectionId: "pesanan" }], where: eq("cus", cus), limit: 300 } })
});
if (!r.ok) throw new Error("runQuery " + r.status);
return (await r.json()).some(x => {
const f = x.document?.fields;
return f && teks(f.catatan).startsWith(`Antar makanan #${oid} |`) && !["ditolak", "dibatalkan", "kedaluwarsa"].includes(teks(f.st));
});
}
const BATAL = ["ditolak", "dibatalkan", "kedaluwarsa"];
// Pembayaran lunas (makanan + ongkir) milik pesanan ini. Hanya Worker yang menulis koleksi gwtrx.
async function trxOjek(at, oid) {
const r = await fetch(FS + ":runQuery", {
method: "POST", headers: hdr(at),
body: JSON.stringify({ structuredQuery: { from: [{ collectionId: "gwtrx" }], where: eq("oid", oid), limit: 50 } })
});
if (!r.ok) throw new Error("runQuery " + r.status);
const d = (await r.json()).map(x => x.document).find(d => d && teks(d.fields.st) === "lunas" && d.fields.ojk?.booleanValue);
return d || null;
}
async function batalAntar(at, uid, oid) {
const od = await ambilDoc(at, "pesanan/" + oid);
const o = od?.fields;
if (!o || uid !== teks(o.pen)) return { status: "selesai" };
const kunci = await ambilDoc(at, "antarkunci/" + oid);
if (!kunci) return { status: "selesai" };
const rid = teks(kunci.fields.rid);
const rq = await ambilDoc(at, "ojekreq/" + rid);
if (rq && teks(rq.fields.st) === "cari") {
// updateTime: kalau ojek menerima pada saat yang sama, pembatalan tidak menimpa
await tulis(at, [{ update: { name: DOC + "ojekreq/" + rid, fields: { st: S_("batal") } },
updateMask: { fieldPaths: ["st"] }, currentDocument: { updateTime: rq.updateTime } }]);
}
return cariAntar(at, uid, oid, false);
}
async function buatOngkir(at, rid, rq) {
const f = rq.fields, oid = teks(f.oid), drv = teks(f.drv), jid = teks(f.jid);
if (!/^[A-Za-z0-9_-]{1,40}$/.test(jid)) return { status: "cari" };
const [od, jd] = await Promise.all([ambilDoc(at, "pesanan/" + oid), ambilDoc(at, "jasa/" + jid)]);
const o = od?.fields, j = jd?.fields;
if (!o || teks(o.st) !== "diterima") return { status: "selesai" };
// ongkir hanya berasal dari pembayaran pencari yang sudah lunas
const trx = await trxOjek(at, oid);
if (teks(o.pay) !== "lunas" || !trx) return { status: "belumbayar" };
if (trx.fields.sendiri?.booleanValue) return { status: "selesai" };
const lamaRid = teks(trx.fields.oid2);
if (lamaRid && lamaRid !== rid) {
const x = await ambilDoc(at, "pesanan/" + lamaRid);
if (x && !BATAL.includes(teks(x.fields.st))) return { status: "dibuat" };
}
// jasa yang dipakai harus benar milik ojek yang menerima
if (!j || teks(j.uid) !== drv || teks(j.k) !== "Ojek") return { status: "habis" };
const cus = teks(o.cus);
const [td, cd] = await Promise.all([ambilDoc(at, "jasa/" + teks(o.jid)), ambilDoc(at, "users/" + cus)]);
const toko = td?.fields || {}, u = cd?.fields || {};
const info = infoAntar(teks(o.catatan));
if (!info) return { status: "selesai" };
const ong = nilai(trx.fields.ong);
const cfg = await ambilDoc(at, "config/bayar");
const persen = nilai(cfg?.fields?.persen);
const kom = Math.round(ong * (Number.isFinite(persen) ? persen : 10) / 100);
const namaToko = teks(toko.n) || teks(o.jn), alamatToko = teks(toko.l);
const tujuan = teks(o.alamat).replace(/^Antar ke: /, "").split(" | Catatan:")[0];
const ringkas = teks(o.catatan).slice(9).split(" | Ongkir")[0];
const id = Number(rid);
const fields = {
id: I_(id), jid: S_(jid), jn: S_(teks(j.n)), h: I_(ong), pen: S_(drv), pn: S_(teks(j.p)), cus: S_(cus),
cn: S_(teks(u.nama) || teks(o.cn)), hp: S_(teks(u.hp) || teks(o.hp)),
alamat: S_((("Ambil: " + namaToko + (alamatToko ? ", " + alamatToko : "")).slice(0, Math.max(60, 190 - tujuan.length)) + " → Antar: " + tujuan).slice(0, 200)),
jadwal: S_(wib()),
catatan: S_(("Antar makanan #" + oid + " | " + namaToko + " | " + ringkas).slice(0, 200)),
st: S_("diterima"), ta: I_(Date.now()), pay: S_("lunas"), tp: I_(Date.now()), via: S_("gateway"), lp: { booleanValue: true },
kom: I_(kom), net: I_(ong - kom), pot: I_(0), at: I_(id), la: D_(nilai(f.la)), lo: D_(nilai(f.lo)), ob: S_("c"),
nh: { arrayValue: { values: [{ mapValue: { fields: { b: S_("c"), h: I_(ong), t: I_(id) } } }] } }
};
// satu commit: pesanan ongkir dibuat sekali (exists:false) dan dicatat di transaksi pembayaran
const ok = await tulis(at, [
{ update: { name: DOC + "pesanan/" + rid, fields }, currentDocument: { exists: false } },
{ update: { name: trx.name, fields: { oid2: S_(rid) } }, updateMask: { fieldPaths: ["oid2"] }, currentDocument: { updateTime: trx.updateTime } }
]);
if (!ok) return (await ambilDoc(at, "pesanan/" + rid)) ? { status: "dibuat", dn: teks(f.dn) } : { status: "cari" };
const tokens = await ambilToken(at, cus);
if (tokens.length) await kirimPush(at, cus, tokens.slice(-3), "Ojek ditemukan", bersih((teks(f.dn) || "Ojek") + " akan mengantar pesanan Anda."), "diterima");
return { status: "dibuat", dn: teks(f.dn) };
}
const JEDA_CARI = 60000;
async function cariAntar(at, uid, oid, ulang) {
const od = await ambilDoc(at, "pesanan/" + oid);
const o = od?.fields;
if (!o) return { status: "selesai" };
const cus = teks(o.cus), pen = teks(o.pen);
if (uid !== pen) return { status: "selesai" }; // hanya toko yang mencari ojek
const info = infoAntar(teks(o.catatan));
if (teks(o.st) !== "diterima" || !info) return { status: "selesai" };
const trx = await trxOjek(at, oid);
if (teks(o.pay) !== "lunas" || !trx) return { status: "belumbayar" };
if (trx.fields.sendiri?.booleanValue) return { status: "selesai" };
const kunci = await ambilDoc(at, "antarkunci/" + oid);
if (kunci) {
const rid = teks(kunci.fields.rid);
const [rq, pd] = await Promise.all([ambilDoc(at, "ojekreq/" + rid), ambilDoc(at, "pesanan/" + rid)]);
if (pd) {
if (!["ditolak", "dibatalkan", "kedaluwarsa"].includes(teks(pd.fields.st))) return { status: "dibuat", dn: teks(rq?.fields?.dn) };
} else if (rq) {
const st = teks(rq.fields.st);
if (st === "diambil") return buatOngkir(at, rid, rq);
if (st === "cari" && Date.now() - nilai(rq.fields.at) <= UMUR_REQ) return { status: "cari" };
}
if (!ulang) return { status: "habis" };
// jeda antar pencarian satu pesanan, agar ojek tidak dibanjiri notifikasi
if (Date.now() - nilai(kunci.fields.at) < JEDA_CARI) return { status: "habis" };
}
if (await ongkirAktif(at, cus, oid)) return { status: "dibuat" };
const [td, cd] = await Promise.all([ambilDoc(at, "jasa/" + teks(o.jid)), ambilDoc(at, "users/" + cus)]);
const t = td?.fields;
const b3 = x => Math.round(x * 1000) / 1000;
if (!t || !Number.isFinite(nilai(t.la)) || !Number.isFinite(nilai(t.lo))) return { status: "nolokasi" };
const now = Date.now(), rid = String(now);
const nama = teks(cd?.fields?.nama).trim().split(/\s+/)[0].slice(0, 14) || "Pembeli";
const ok = await tulis(at, [
{ update: { name: DOC + "antarkunci/" + oid, fields: { rid: S_(rid), at: I_(now) } },
currentDocument: kunci ? { updateTime: kunci.updateTime } : { exists: false } },
{ update: { name: DOC + "ojekreq/" + rid, fields: {
id: I_(now), oid: S_(oid), cus: S_(cus), cn: S_(("Makanan: " + nama).slice(0, 30)),
la: D_(b3(nilai(t.la))), lo: D_(b3(nilai(t.lo))), tla: D_(b3(nilai(o.la))), tlo: D_(b3(nilai(o.lo))),
km: D_(+info.km.toFixed(1)), h: I_(info.h), st: S_("cari"), at: I_(now)
} }, currentDocument: { exists: false } }
]);
if (!ok) return { status: "cari" }; // sudah dimulai oleh HP lain
await panggilOjek(at, uid, rid, [cus, pen]);
return { status: "cari" };
}
async function jadiAntar(at, uid, rid) {
const rq = await ambilDoc(at, "ojekreq/" + rid);
const f = rq?.fields;
if (!f || !f.oid || teks(f.st) !== "diambil" || teks(f.drv) !== uid) return { status: "selesai" };
const kunci = await ambilDoc(at, "antarkunci/" + teks(f.oid));
if (!kunci || teks(kunci.fields.rid) !== rid) return { status: "selesai" };
return buatOngkir(at, rid, rq);
}
export default {
async scheduled(event, env, ctx) { ctx.waitUntil(Promise.all([cekKedaluwarsa(env), cekBayar(env), cekLapor(env)])); },
async fetch(req, env, ctx) {
if (req.method === "OPTIONS") return new Response(null, { headers: cors });
if (req.method !== "POST") return new Response("Serba Jasa push aktif v13", { headers: cors });
try {
const len = Number(req.headers.get("Content-Length") || 0);
if (len > MAX_BODY) return json({ error: "terlalu besar" }, 413);

const path = new URL(req.url).pathname;
const auth = (req.headers.get("Authorization") || "").replace(/^Bearer /, "");
const uid = await verifyUser(auth);
if (!uid) return json({ error: "unauthorized" }, 401);

const raw = await req.text();
if (raw.length > MAX_BODY) return json({ error: "terlalu besar" }, 413);
let b = {};
try { b = raw ? JSON.parse(raw) : {}; } catch (e) { b = {}; }
if (!b || typeof b !== "object") b = {};

const sa = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);

if (path === "/register") {
if (!batas("reg:" + uid, 10, 60)) return json({ error: "terlalu sering" }, 429);
const t = String(b.token || "");
if (!RE_FCM.test(t)) return json({ error: "bad token" }, 400);
const at = await getAccessToken(sa);
const ada = await ambilToken(at, uid);
if (ada.includes(t)) return json({ ok: true });
if (ada.length >= MAX_TOKEN_PER_AKUN) {
const lama = ada.slice(0, ada.length - MAX_TOKEN_PER_AKUN + 1).map(x => ({ stringValue: x }));
await fsCommit(at, uid, { fieldPath: "fcmTokens", removeAllFromArray: { values: lama } });
}
const r = await fsCommit(at, uid, { fieldPath: "fcmTokens", appendMissingElements: { values: [{ stringValue: t }] } });
if (!r.ok) { console.error("register", r.status); return json({ ok: false }, 500); }
return json({ ok: true });
}

if (path === "/test") {
if (!batas("tes:" + uid, 6, 60)) return json({ error: "terlalu sering" }, 429);
const at = await getAccessToken(sa);
const tokens = await ambilToken(at, uid);
if (!tokens.length)
return json({ ok: false, tokens: 0, error: "Belum ada token di akun ini. Tekan Aktifkan dulu." });
const delay = Math.min(Math.max(+b.delay || 0, 0), 25);
const kerja = async () => {
if (delay) await new Promise(r => setTimeout(r, delay * 1000));
return kirimPush(at, uid, tokens, "Tes notifikasi", "Jika ini muncul di layar kunci, notifikasi berfungsi.", "tes");
};
if (delay > 0) {
ctx.waitUntil(kerja());
return json({ ok: true, tokens: tokens.length, delay });
}
const hasil = await kerja();
return json({ ok: hasil.some(x => x.ok), tokens: tokens.length, hasil });
}

// ---- Panggil ojek terdekat (Delivery), agar masuk walau HP terkunci ----
if (path === "/ojek") {
if (!batas("ojek:" + uid, 4, 60)) return json({ error: "terlalu sering" }, 429);
const rid = String(b.rid || "");
if (!/^\d{10,16}$/.test(rid)) return json({ error: "bad request" }, 400);
return json(await panggilOjek(await getAccessToken(sa), uid, rid));
}

// ---- Antar makanan (v9) ----
if (path === "/antar/cari") {
if (!batas("antar:" + uid, 30, 60)) return json({ error: "terlalu sering" }, 429);
const oid = String(b.oid || "");
if (!/^\d{10,16}$/.test(oid)) return json({ error: "bad request" }, 400);
return json(await cariAntar(await getAccessToken(sa), uid, oid, b.ulang === true));
}
if (path === "/antar/batal") {
if (!batas("batal:" + uid, 10, 60)) return json({ error: "terlalu sering" }, 429);
const oid = String(b.oid || "");
if (!/^\d{10,16}$/.test(oid)) return json({ error: "bad request" }, 400);
return json(await batalAntar(await getAccessToken(sa), uid, oid));
}
if (path === "/antar/jadi") {
if (!batas("jadi:" + uid, 10, 60)) return json({ error: "terlalu sering" }, 429);
const rid = String(b.rid || "");
if (!/^\d{10,16}$/.test(rid)) return json({ error: "bad request" }, 400);
return json(await jadiAntar(await getAccessToken(sa), uid, rid));
}
// ---- Kirim notifikasi ke pihak lain ----
if (!batas("kirim:" + uid, 20, 60)) return json({ error: "terlalu sering" }, 429);
const toUid = String(b.toUid || "");
const type = String(b.type || "");
const title = Object.prototype.hasOwnProperty.call(TEMPLATES, type) ? TEMPLATES[type] : null;
if (!title || !RE_UID.test(toUid) || toUid === uid) { console.log("tolak 400", type); return json({ error: "bad request" }, 400); }

const at = await getAccessToken(sa);
if (!(await berhubungan(at, uid, toUid))) { console.log("tolak 403 tidak ada pesanan", type); return json({ error: "forbidden" }, 403); }

const tokens = await ambilToken(at, toUid);
console.log("kirim", type, "token:", tokens.length);
const hasil = tokens.length
? await kirimPush(at, toUid, tokens, title, bersih(b.detail) || "Buka aplikasi untuk melihat", type)
: [];
return json({ sent: hasil.filter(x => x.ok).length });
} catch (e) {
console.error("push", String(e));
return json({ error: "server" }, 500);
}
}
};
// ---------- Batas waktu respons pesanan (dijalankan Cron Trigger) ----------
const MENIT = 60000, JAM = 3600000;
const angka = v => Number(v?.integerValue ?? v?.doubleValue ?? 0);

// Aturan hitungnya sama dengan patch-kedaluwarsa.js di aplikasi (jadwal dianggap WIB)
function batasPesanan(f) {
if (f.ob?.stringValue === "p") return null; // sedang menunggu jawaban pencari
let mulai = angka(f.at);
for (const x of f.nh?.arrayValue?.values || []) {
const n = x.mapValue?.fields || {};
if (n.b?.stringValue === "c") mulai = angka(n.t);
}
if (!mulai) return null;
const sisa = Date.parse(String(f.jadwal?.stringValue || "").replace(" ", "T") + ":00+07:00") - mulai;
const lama = !(sisa >= 3 * JAM) ? 10 * MENIT : Math.min(sisa / 2, 24 * JAM);
return { akhir: Math.round(mulai + lama), lama };
}

// Tulis hanya bila pesanan belum berubah sejak dibaca (mencegah bentrok dengan tombol Terima)
async function ubahPesanan(at, doc, fields) {
const r = await fetch(FS + ":commit", {
method: "POST",
headers: hdr(at),
body: JSON.stringify({
writes: [{
update: { name: doc.name, fields },
updateMask: { fieldPaths: Object.keys(fields) },
currentDocument: { updateTime: doc.updateTime }
}]
})
});
return r.ok;
}

async function kabari(at, uid, judul, isi, tag) {
if (!uid) return;
const tokens = await ambilToken(at, uid);
if (tokens.length) await kirimPush(at, uid, tokens.slice(-3), judul, bersih(isi), tag);
}

async function cekKedaluwarsa(env) {
const at = await getAccessToken(JSON.parse(env.FIREBASE_SERVICE_ACCOUNT));
const r = await fetch(FS + ":runQuery", {
method: "POST",
headers: hdr(at),
body: JSON.stringify({
structuredQuery: { from: [{ collectionId: "pesanan" }], where: eq("st", "menunggu"), limit: 100 }
})
});
if (!r.ok) throw new Error("runQuery " + r.status);
const now = Date.now();
const tugas = [];
for (const x of await r.json()) {
const doc = x.document;
if (!doc) continue;
const b = batasPesanan(doc.fields);
if (!b) continue;
const sisa = b.akhir - now;
let tahap = 0;
if (sisa <= 0) tahap = 100;
else if (sisa <= b.lama * 0.2 && angka(doc.fields.r20) !== b.akhir) tahap = 20;
else if (sisa <= b.lama * 0.5 && sisa > b.lama * 0.2 && angka(doc.fields.r50) !== b.akhir) tahap = 50;
if (tahap) tugas.push({ doc, b, tahap });
}
// Maksimal 4 per putaran agar tetap dalam batas paket gratis; sisanya di putaran berikutnya
tugas.sort((a, b) => a.b.akhir - b.b.akhir);
for (const { doc, b, tahap } of tugas.slice(0, 4)) {
const f = doc.fields, jn = f.jn?.stringValue || "Pesanan";
const pen = f.pen?.stringValue, cus = f.cus?.stringValue;
if (tahap === 100) {
const ok = await ubahPesanan(at, doc, { st: { stringValue: "kedaluwarsa" }, kdAt: { integerValue: String(now) } });
if (!ok) continue;
await catatPenalti(at, pen, now);
await kabari(at, cus, "Pesanan kedaluwarsa", jn + ": belum dijawab. Buka untuk pesan ulang.", "kedaluwarsa");
await kabari(at, pen, "Pesanan terlewat", jn + ": waktu respons sudah habis.", "kedaluwarsa");
} else {
const ok = await ubahPesanan(at, doc, { ["r" + tahap]: { integerValue: String(b.akhir) } });
if (!ok) continue;
const menit = Math.max(1, Math.round((b.akhir - now) / MENIT));
await kabari(at, pen, "Segera jawab pesanan", jn + ": sisa sekitar " + menit + " menit.", "pengingat");
}
}
}
async function catatPenalti(at, pen, now) {
const r = await fetch(FS + ":runQuery", {
method: "POST", headers: hdr(at),
body: JSON.stringify({ structuredQuery: {
from: [{ collectionId: "pesanan" }],
where: { compositeFilter: { op: "AND", filters: [eq("pen", pen), eq("st", "kedaluwarsa")] } },
limit: 100
} })
});
if (!r.ok) return;
const n = (await r.json()).filter(x => x.document && angka(x.document.fields.kdAt) > now - 30 * 24 * JAM).length;
await fetch(FS + ":commit", {
method: "POST", headers: hdr(at),
body: JSON.stringify({ writes: [{ update: {
name: `projects/${PROJECT}/databases/(default)/documents/penalti/${pen}`,
fields: { n: { integerValue: String(n) }, sampai: { integerValue: String(n >= 3 ? now + 7 * 24 * JAM : 0) } }
} }] })
});
}

// ---------- Batas waktu bayar 10 menit (dijalankan Cron Trigger) ----------
const BAYAR_MULAI = Date.parse("2026-12-28T13:00:00+07:00"); // pesanan yang diterima sebelum ini tidak terkena aturan
const BAYAR_LAMA = 10 * MENIT, BAYAR_JEDA = MENIT; // jeda 1 menit untuk notifikasi Midtrans yang terlambat
async function cekBayar(env) {
const at = await getAccessToken(JSON.parse(env.FIREBASE_SERVICE_ACCOUNT));
const now = Date.now();
const r = await fetch(FS + ":runQuery", {
method: "POST", headers: hdr(at),
body: JSON.stringify({ structuredQuery: { from: [{ collectionId: "pesanan" }], where: { fieldFilter: {
field: { fieldPath: "ta" }, op: "GREATER_THAN",
value: { integerValue: String(Math.max(BAYAR_MULAI, now - 48 * JAM)) } } }, limit: 300 } })
});
if (!r.ok) throw new Error("runQuery " + r.status);
let n = 0;
for (const x of await r.json()) {
const doc = x.document;
if (!doc || n >= 3) continue; // sisanya di putaran berikutnya
const f = doc.fields, pay = teks(f.pay) || "belum";
if (teks(f.st) !== "diterima" || (pay !== "belum" && pay !== "ditolak")) continue;
// bukti ditolak admin: pencari mendapat 10 menit baru
if (pay === "ditolak" && !(angka(f.tl) > angka(f.tb))) { await ubahPesanan(at, doc, { tl: { integerValue: String(now) } }); continue; }
const mulai = pay === "ditolak" ? angka(f.tl) : angka(f.ta);
if (now < mulai + BAYAR_LAMA + BAYAR_JEDA) continue;
const ok = await ubahPesanan(at, doc, { st: { stringValue: "dibatalkan" }, bb: { integerValue: String(now) } });
if (!ok) continue;
n++;
const cus = teks(f.cus), jn = teks(f.jn) || "Pesanan";
await catatSanksi(at, cus, now);
await kabari(at, cus, "Pesanan dibatalkan", jn + ": tidak dibayar dalam 10 menit.", "batalbayar");
await kabari(at, teks(f.pen), "Pesanan dibatalkan", jn + ": pencari tidak membayar. Jangan dikerjakan.", "batalbayar");
}
}
// 3 kali tidak bayar dalam 30 hari = tidak bisa memesan 24 jam
async function catatSanksi(at, cus, now) {
const r = await fetch(FS + ":runQuery", {
method: "POST", headers: hdr(at),
body: JSON.stringify({ structuredQuery: {
from: [{ collectionId: "pesanan" }],
where: { compositeFilter: { op: "AND", filters: [eq("cus", cus), eq("st", "dibatalkan")] } },
limit: 300
} })
});
if (!r.ok) return;
const n = (await r.json()).filter(x => x.document && angka(x.document.fields.bb) > now - 30 * 24 * JAM).length;
await tulis(at, [{ update: {
name: `projects/${PROJECT}/databases/(default)/documents/sanksi/${cus}`,
fields: { n: { integerValue: String(n) }, sampai: { integerValue: String(n >= 3 ? now + 24 * JAM : 0) } }
} }]);
}

// SELESAI v12

// ---------- Laporan pembayaran ke admin, penyedia, dan pencari (Cron Trigger) ----------
async function cariDoc(at, koleksi, field, op, value, limit) {
const r = await fetch(FS + ":runQuery", {
method: "POST", headers: hdr(at),
body: JSON.stringify({ structuredQuery: { from: [{ collectionId: koleksi }],
where: { fieldFilter: { field: { fieldPath: field }, op, value } }, limit } })
});
if (!r.ok) throw new Error("runQuery " + r.status);
return (await r.json()).map(x => x.document).filter(Boolean);
}

// token admin disimpan admin.html di fcm/{uid}; hanya akun berperan admin yang dipakai
async function tokenAdmin(at) {
const r = await fetch(FS + "/fcm?pageSize=10", { headers: { Authorization: "Bearer " + at } });
if (!r.ok) return [];
const out = [];
for (const d of (await r.json()).documents || []) {
const u = await ambilDoc(at, "users/" + d.name.split("/").pop());
const t = teks(d.fields?.t);
if (t && teks(u?.fields?.role) === "admin") out.push(t);
}
return out;
}

async function cekLapor(env) {
const at = await getAccessToken(JSON.parse(env.FIREBASE_SERVICE_ACCOUNT));
const sejak = { integerValue: String(Date.now() - 30 * MENIT) };
let admin = null;
const keAdmin = async (judul, isi, tag) => {
if (!admin) admin = await tokenAdmin(at);
if (admin.length) await kirimPush(at, "admin", admin, judul, bersih(isi), tag);
};
const rupiah = f => "Rp" + (angka(f.h) - angka(f.pot)).toLocaleString("id-ID");
let n = 0;

// 1) pencari melapor sudah transfer (menunggu dicek admin)
for (const d of await cariDoc(at, "pesanan", "tb", "GREATER_THAN", sejak, 30)) {
const f = d.fields, id = d.name.split("/").pop();
if (n >= 4 || teks(f.pay) !== "diperiksa" || angka(f.nlb) === angka(f.tb)) continue;
if (!await ubahPesanan(at, d, { nlb: { integerValue: String(angka(f.tb)) } })) continue;
n++;
const jn = teks(f.jn) || "Pesanan";
await keAdmin("Laporan pembayaran", jn + " " + rupiah(f) + ": cek mutasi rekening.", "lapor" + id);
await kabari(at, teks(f.pen), "Pencari melapor sudah transfer", jn + ": tunggu admin, jangan dikerjakan dulu.", "lapor" + id);
}

// 2) pembayaran sudah lunas (otomatis Midtrans, saldo, atau disetujui admin)
for (const d of await cariDoc(at, "pesanan", "tp", "GREATER_THAN", sejak, 30)) {
const f = d.fields, id = d.name.split("/").pop(), via = teks(f.via);
if (n >= 4 || teks(f.pay) !== "lunas" || angka(f.nlp) === angka(f.tp)) continue;
if (!await ubahPesanan(at, d, { nlp: { integerValue: String(angka(f.tp)) } })) continue;
n++;
const jn = teks(f.jn) || "Pesanan";
if (via === "gateway" || !angka(f.tb)) await keAdmin("Pembayaran masuk", jn + " " + rupiah(f) + " lunas otomatis.", "lunas" + id);
{
await kabari(at, teks(f.pen), "Pembayaran lunas", jn + ": silakan dikerjakan.", "lunas" + id);
await kabari(at, teks(f.cus), "Pembayaran diterima", jn + " sudah lunas.", "lunas" + id);
}
}

// 3) uang masuk tetapi pesanan tidak bisa dilunasi otomatis
for (const d of await cariDoc(at, "gwtrx", "st", "EQUAL", { stringValue: "perlu-cek" }, 20)) {
if (n >= 5 || d.fields.nk?.booleanValue) continue;
if (!await ubahPesanan(at, d, { nk: { booleanValue: true } })) continue;
n++;
await keAdmin("Pembayaran perlu dicek", "Rp" + angka(d.fields.amt).toLocaleString("id-ID") + ": " + (teks(d.fields.cat) || "cek di admin"), "cek" + d.name.split("/").pop());
}
}
