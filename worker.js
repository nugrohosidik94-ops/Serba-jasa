// Worker pembayaran Serba Jasa (Cloudflare, tanpa paket Blaze). Satu berkas: helper Firestore REST + logika Midtrans.
// Helper untuk Worker pembayaran Serba Jasa: Firestore lewat REST (tanpa Firebase Admin SDK, jadi tidak butuh Blaze)
// dan verifikasi Firebase ID token. Hanya memakai WebCrypto bawaan Workers.

class HttpErr extends Error {
  constructor(status, msg, field) { super(msg); this.status = status; this.field = field; }
}

const te = new TextEncoder();
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64uText = (s) => b64u(te.encode(s));
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function sha512hex(text) {
  const d = await crypto.subtle.digest("SHA-512", te.encode(text));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

// PBKDF2-SHA256 (100.000 putaran = batas Workers). Mengembalikan hex.
async function pbkdf2hex(text, saltB64) {
  const salt = Uint8Array.from(atob(saltB64), (c) => c.charCodeAt(0));
  const k = await crypto.subtle.importKey("raw", te.encode(text), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({name: "PBKDF2", hash: "SHA-256", salt, iterations: 100000}, k, 256);
  return [...new Uint8Array(bits)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
const newSalt = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));

// ---------- Token akses Google dari service account ----------
let tokenCache = {tok: "", exp: 0};

async function signJwt(sa, scope, nowSec = Math.floor(Date.now() / 1000)) {
  const head = b64uText(JSON.stringify({alg: "RS256", typ: "JWT"}));
  const claim = b64uText(JSON.stringify({
    iss: sa.client_email, scope, aud: "https://oauth2.googleapis.com/token", iat: nowSec, exp: nowSec + 3600,
  }));
  const pem = sa.private_key.replace(/-----[A-Z ]+-----/g, "").replace(/\s+/g, "");
  const key = await crypto.subtle.importKey("pkcs8", Uint8Array.from(atob(pem), (c) => c.charCodeAt(0)),
    {name: "RSASSA-PKCS1-v1_5", hash: "SHA-256"}, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, te.encode(head + "." + claim));
  return head + "." + claim + "." + b64u(sig);
}

async function accessToken(env) {
  if (tokenCache.tok && Date.now() < tokenCache.exp - 60000) return tokenCache.tok;
  const sa = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
  const jwt = await signJwt(sa, "https://www.googleapis.com/auth/datastore");
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: {"Content-Type": "application/x-www-form-urlencoded"},
    body: "grant_type=" + encodeURIComponent("urn:ietf:params:oauth:grant-type:jwt-bearer") + "&assertion=" + jwt,
  });
  const j = await r.json();
  if (!r.ok || !j.access_token) throw new Error("Gagal mengambil token Google: " + (j.error_description || r.status));
  tokenCache = {tok: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000};
  return tokenCache.tok;
}

// ---------- Konversi nilai Firestore <-> JS ----------
function enc(v) {
  if (v === null || v === undefined) return {nullValue: null};
  if (typeof v === "boolean") return {booleanValue: v};
  if (typeof v === "number") return Number.isInteger(v) ? {integerValue: String(v)} : {doubleValue: v};
  if (typeof v === "string") return {stringValue: v};
  if (v instanceof Date) return {timestampValue: v.toISOString()};
  if (Array.isArray(v)) return {arrayValue: {values: v.map(enc)}};
  return {mapValue: {fields: encFields(v)}};
}
function encFields(o) {
  const f = {};
  for (const [k, x] of Object.entries(o)) if (x !== undefined) f[k] = enc(x);
  return f;
}
function dec(v) {
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return v.doubleValue;
  if ("stringValue" in v) return v.stringValue;
  if ("booleanValue" in v) return v.booleanValue;
  if ("timestampValue" in v) return Date.parse(v.timestampValue);
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(dec);
  if ("mapValue" in v) return decFields(v.mapValue.fields || {});
  return null;
}
function decFields(f) {
  const o = {};
  for (const [k, x] of Object.entries(f || {})) o[k] = dec(x);
  return o;
}

// ---------- Firestore REST ----------
const root = (env) => `projects/${env.FIREBASE_PROJECT}/databases/(default)/documents`;
const base = (env) => `https://firestore.googleapis.com/v1/${root(env)}`;
const idOf = (name) => name.split("/").pop();

async function api(env, path, body) {
  const r = await fetch(base(env) + path, {
    method: "POST",
    headers: {Authorization: "Bearer " + (await accessToken(env)), "Content-Type": "application/json"},
    body: JSON.stringify(body),
  });
  const txt = await r.text();
  let j; try { j = JSON.parse(txt); } catch (_) { j = {raw: txt}; }
  if (!r.ok) { const e = new Error("Firestore " + r.status + ": " + txt.slice(0, 300)); e.status = r.status; throw e; }
  return j;
}

const mapDoc = (d) => ({id: idOf(d.name), data: decFields(d.fields), updateTime: Date.parse(d.updateTime)});

async function getDoc(env, path) {
  const j = await api(env, ":batchGet", {documents: [`${root(env)}/${path}`]});
  const f = j[0] && j[0].found;
  return f ? mapDoc(f) : null;
}

// filters: [[field, "EQUAL" | "IN", nilai], ...]
async function query(env, collection, filters) {
  const ff = filters.map(([field, op, value]) => ({fieldFilter: {field: {fieldPath: field}, op, value: enc(value)}}));
  const where = ff.length === 1 ? ff[0] : {compositeFilter: {op: "AND", filters: ff}};
  const j = await api(env, ":runQuery", {structuredQuery: {from: [{collectionId: collection}], where}});
  return j.filter((x) => x.document).map((x) => mapDoc(x.document));
}

function writeUpdate(env, path, data, del = [], mustExist = false) {
  const keys = Object.keys(data).filter((k) => data[k] !== undefined);
  return {
    update: {name: `${root(env)}/${path}`, fields: encFields(data)},
    updateMask: {fieldPaths: [...keys, ...del]},
    ...(mustExist ? {currentDocument: {exists: true}} : {}),
  };
}
const writeSet = (env, path, data) => ({update: {name: `${root(env)}/${path}`, fields: encFields(data)}});

// Tulis langsung tanpa transaksi
const setDoc = (env, path, data) => api(env, ":commit", {writes: [writeSet(env, path, data)]});
const updateDoc = (env, path, data, del = []) => api(env, ":commit", {writes: [writeUpdate(env, path, data, del, true)]});

// Transaksi: fn(t) membaca lewat await t.get(path), menulis lewat t.update / t.set. Dicoba ulang jika bentrok.
async function runTx(env, fn) {
  for (let i = 0; i < 5; i++) {
    const {transaction} = await api(env, ":beginTransaction", {options: {readWrite: {}}});
    const writes = [];
    const t = {
      async get(path) {
        const j = await api(env, ":batchGet", {documents: [`${root(env)}/${path}`], transaction});
        const f = j[0] && j[0].found;
        return f ? mapDoc(f) : null;
      },
      update: (path, data, del = []) => writes.push(writeUpdate(env, path, data, del, true)),
      set: (path, data) => writes.push(writeSet(env, path, data)),
      delete: (path) => writes.push({delete: `${root(env)}/${path}`}),
    };
    try {
      await fn(t);
      await api(env, ":commit", {writes, transaction});
      return;
    } catch (e) {
      if ((e.status === 409 || e.status === 400 && /aborted|contention/i.test(e.message)) && i < 4) continue;
      throw e;
    }
  }
}

// ---------- Verifikasi Firebase ID token ----------
let jwks = {keys: [], exp: 0};

async function verifyIdTokenClaims(env, token) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3) throw new HttpErr(401, "Masuk dulu.");
  let head, claim;
  try {
    head = JSON.parse(new TextDecoder().decode(unb64u(parts[0])));
    claim = JSON.parse(new TextDecoder().decode(unb64u(parts[1])));
  } catch (_) { throw new HttpErr(401, "Token tidak valid."); }
  if (head.alg !== "RS256") throw new HttpErr(401, "Token tidak valid.");
  if (Date.now() > jwks.exp || !jwks.keys.some((k) => k.kid === head.kid)) {
    const r = await fetch("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com");
    const j = await r.json();
    jwks = {keys: j.keys || [], exp: Date.now() + 3600000};
  }
  const jwk = jwks.keys.find((k) => k.kid === head.kid);
  if (!jwk) throw new HttpErr(401, "Token tidak valid.");
  const key = await crypto.subtle.importKey("jwk", jwk, {name: "RSASSA-PKCS1-v1_5", hash: "SHA-256"}, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, unb64u(parts[2]), te.encode(parts[0] + "." + parts[1]));
  const now = Math.floor(Date.now() / 1000);
  if (!ok || claim.aud !== env.FIREBASE_PROJECT || claim.iss !== "https://securetoken.google.com/" + env.FIREBASE_PROJECT
    || !claim.sub || claim.exp < now || claim.iat > now + 300) throw new HttpErr(401, "Sesi tidak valid, masuk ulang.");
  return claim;
}

// ================= Logika pembayaran =================
// Payment gateway Midtrans Snap untuk Serba Jasa, versi Cloudflare Worker (tanpa paket Blaze).
// Port dari functions/index.js. Rahasia (Server Key, service account) hanya ada di secret Worker.

const prod = (env) => env.MIDTRANS_ENV === "production";
const SNAP = (env) => (prod(env) ? "https://app.midtrans.com" : "https://app.sandbox.midtrans.com");
const API = (env) => (prod(env) ? "https://api.midtrans.com" : "https://api.sandbox.midtrans.com");
const basic = (env) => "Basic " + btoa(env.MIDTRANS_SERVER_KEY + ":");

// ---------- CORS ----------
function corsHeaders(env, req) {
  const allow = (env.ALLOW_ORIGINS || "").split(",").map((x) => x.trim()).filter(Boolean);
  const o = req.headers.get("Origin") || "";
  return {
    "Access-Control-Allow-Origin": allow.includes(o) ? o : allow[0] || "",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}
const reply = (body, status, headers = {}) =>
  new Response(typeof body === "string" ? body : JSON.stringify(body), {status, headers: {"Content-Type": typeof body === "string" ? "text/plain" : "application/json", ...headers}});

// ---------- Hitung biaya (sama dengan hitung() di functions) ----------
async function hitung(env, o) {
  const cfg = ((await getDoc(env, "config/bayar")) || {}).data || {};
  const persen = cfg.persen ?? 10, PU = cfg.pu ?? 5, PD = cfg.pd ?? 2;
  const done = await query(env, "pesanan", [["pen", "EQUAL", o.pen], ["st", "EQUAL", "selesai"]]);
  const n = done.length, cut = n >= 30 ? 2 : n >= 10 ? 1 : 0, base = Math.max(0, persen - cut);
  const prevs = done.filter((d) => d.data.cus === o.cus && String(d.data.id) !== String(o.id) && d.data.at < o.at);
  const ul = prevs.length > 0;
  // Diskon pesan-ulang hanya jika ada pesanan selesai sebelumnya yang belum dipakai (penanda /pakai/{id}).
  let prev = null;
  if (ul) {
    const used = await Promise.all(prevs.map((d) => getDoc(env, "pakai/" + d.id)));
    const free = prevs.find((d, i) => !used[i]);
    prev = free ? free.id : null;
  }
  const gross = Math.round(o.h * (ul ? Math.min(base, PU) : base) / 100);
  const pot = prev ? Math.min(Math.round(o.h * PD / 100), gross) : 0;
  return {gross, pot, kom: gross - pot, net: o.h - gross, bayar: o.h - pot, prev};
}

// ---------- Batas waktu bayar 10 menit (harus sama dengan push-worker.js) ----------
const BAYAR_MULAI = Date.parse("2026-12-28T13:00:00+07:00"), BAYAR_MENIT = 10;
function batasBayar(o) {
  if (!(o.ta > BAYAR_MULAI)) return {unit: "hours", duration: 24}; // pesanan lama
  const mulai = o.pay === "ditolak" ? (o.tl || Date.now()) : o.ta;
  if (Date.now() >= mulai + BAYAR_MENIT * 60000) throw new HttpErr(409, "Waktu bayar 10 menit sudah habis. Silakan pesan ulang.");
  const start = new Date(mulai + 7 * 3600000).toISOString().slice(0, 19).replace("T", " ") + " +0700";
  return {start_time: start, unit: "minutes", duration: BAYAR_MENIT};
}

// ---------- POST /buat-transaksi ----------
async function buat(env, req) {
  if (!env.MIDTRANS_SERVER_KEY) throw new HttpErr(412, "Server Key Midtrans belum diatur.");
  if (!env.MIDTRANS_CLIENT_KEY) throw new HttpErr(412, "Client Key Midtrans belum diatur.");
  const m = /^Bearer (.+)$/.exec(req.headers.get("Authorization") || "");
  const uid = await verifyIdToken(env, m && m[1]);
  const body = await req.json().catch(() => ({}));
  const oid = String(body.oid || "");
  if (!/^[A-Za-z0-9_-]{1,60}$/.test(oid)) throw new HttpErr(400, "ID pesanan tidak valid.");
  const ps = await getDoc(env, "pesanan/" + oid);
  if (!ps) throw new HttpErr(404, "Pesanan tidak ditemukan.");
  const o = ps.data;
  if (o.cus !== uid) throw new HttpErr(403, "Bukan pesanan Anda.");
  if (o.st !== "diterima" || !["belum", "ditolak"].includes(o.pay || "belum"))
    throw new HttpErr(409, "Pesanan ini tidak bisa dibayar sekarang.");
  const u = ((await getDoc(env, "users/" + uid)) || {}).data || {};
  if (u.blok) throw new HttpErr(403, "Akun diblokir.");
  // [DELIVERY] makanan + ongkir ojek dibayar sekali lewat /antar/buat-transaksi (mencegah tagihan ganda)
  if (String(o.catatan || "").startsWith(ANTAR) || (String(o.catatan || "").startsWith("Pesanan: ") && await cariOjekAntar(env, uid, oid)))
    throw new HttpErr(409, "Pesanan Delivery dibayar sekali bersama ongkir. Gunakan tombol bayar di pesanan makanan.");
  if (ongkirCatatan(o)) throw new HttpErr(409, "Pesanan dengan ojek dibayar sekali beserta ongkir. Tutup lalu buka lagi aplikasi, kemudian bayar.");

  const batas = batasBayar(o);
  const r = await hitung(env, o);
  if (!Number.isInteger(r.bayar) || r.bayar < 1) throw new HttpErr(409, "Nominal pesanan tidak valid.");
  const out = (token, url) => ({token, url, clientKey: env.MIDTRANS_CLIENT_KEY, snapJs: SNAP(env) + "/snap/snap.js"});

  // Pakai ulang transaksi yang masih menunggu supaya pelanggan tidak punya dua tagihan aktif untuk satu pesanan.
  const lama = await query(env, "gwtrx", [["oid", "EQUAL", oid], ["st", "EQUAL", "menunggu"]]);
  const pakai = lama.find((x) => x.data.uid === uid && x.data.amt === r.bayar && x.data.tok && Date.now() - x.data.at < 23 * 3600000);
  if (pakai) return out(pakai.data.tok, pakai.data.url);

  const orderId = `SJ-${oid}-${Date.now()}`;
  const pm = (env.PAY_METHODS || "").split(",").map((x) => x.trim()).filter(Boolean);
  const res = await fetch(SNAP(env) + "/snap/v1/transactions", {
    method: "POST",
    headers: {"Content-Type": "application/json", Accept: "application/json", Authorization: basic(env)},
    body: JSON.stringify({
      transaction_details: {order_id: orderId, gross_amount: r.bayar},
      item_details: [{id: oid, price: r.bayar, quantity: 1, name: String(o.jn || "Jasa").slice(0, 50)}],
      customer_details: {first_name: String(o.cn || "Pelanggan").slice(0, 40), phone: o.hp || undefined},
      expiry: batas,
      ...(pm.length ? {enabled_payments: pm} : {}),
      callbacks: {finish: env.SITE_URL || undefined},
    }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.redirect_url) { console.error("Midtrans", res.status, JSON.stringify(j)); throw new HttpErr(502, "Gateway pembayaran gagal."); }
  await setDoc(env, "gwtrx/" + orderId, {oid, uid, amt: r.bayar, st: "menunggu", at: Date.now(), tok: j.token, url: j.redirect_url});
  return out(j.token, j.redirect_url);
}

// ---------- POST /webhook (notifikasi Midtrans) ----------
async function webhook(env, req) {
  const b = await req.json().catch(() => ({}));
  // Sejak 28 Okt 2026 Midtrans menandatangani notifikasi dengan Signature Secret Key (terpisah dari Server Key).
  const sigKey = env.MIDTRANS_SIGNATURE_KEY || env.MIDTRANS_SERVER_KEY;
  const sig = await sha512hex(String(b.order_id) + String(b.status_code) + String(b.gross_amount) + sigKey);
  if (sig !== b.signature_key) return reply("signature salah", 403);

  const sr = await fetch(API(env) + "/v2/" + encodeURIComponent(b.order_id) + "/status", {headers: {Accept: "application/json", Authorization: basic(env)}});
  const s = await sr.json();
  const tg = await getDoc(env, "gwtrx/" + b.order_id);
  if (!tg) return reply("ok", 200);
  const g = tg.data, tpath = "gwtrx/" + b.order_id;
  const paid = s.transaction_status === "settlement" || (s.transaction_status === "capture" && s.fraud_status === "accept");

  if (!paid) {
    if (["expire", "cancel", "deny", "failure"].includes(s.transaction_status) && g.st === "menunggu") await updateDoc(env, tpath, {st: s.transaction_status});
    // [ISI SALDO] refund/chargeback pada isi saldo: tandai perlu dicek manual, jangan lewat alur pesanan
    if (["refund", "partial_refund", "chargeback", "partial_chargeback"].includes(s.transaction_status) && g.st === "lunas" && g.tipe === "isi") {
      await updateDoc(env, tpath, {st: "perlu-cek", cat: "Midtrans melaporkan " + s.transaction_status + " pada isi saldo"});
    } else if (["refund", "partial_refund", "chargeback", "partial_chargeback"].includes(s.transaction_status) && g.st === "lunas" && g.oid2) {
      // [DELIVERY] refund pada pembayaran gabungan (makanan + ongkir): tandai perlu dicek manual oleh admin
      await updateDoc(env, tpath, {st: "perlu-cek", cat: "Midtrans melaporkan " + s.transaction_status + " pada pembayaran Delivery (2 pesanan)"});
    } else if (["refund", "partial_refund", "chargeback", "partial_chargeback"].includes(s.transaction_status) && g.st === "lunas") {
      // Refund di dashboard Midtrans -> pesanan ikut ditandai refund jika dana belum masuk saldo penyedia.
      const full = s.transaction_status === "refund", ppath = "pesanan/" + g.oid;
      await runTx(env, async (t) => {
        const [a, p] = [await t.get(tpath), await t.get(ppath)];
        if (!a || a.data.st !== "lunas") return;
        const po = p ? p.data : null;
        const belumCair = !!po && !["saldo", "dicairkan"].includes(po.cair);
        if (full && belumCair && po.via === "gateway" && po.pay === "lunas") {
          t.update(ppath, {pay: "refund", trf: Date.now(), ...(po.st === "diterima" ? {st: "dibatalkan"} : {})});
          t.update(tpath, {st: "refund", tr: Date.now()});
        } else {
          t.update(tpath, {st: "perlu-cek", cat: "Midtrans melaporkan " + s.transaction_status + (belumCair ? "" : " (dana sudah masuk saldo penyedia)")});
        }
      });
    }
    return reply("ok", 200);
  }
  if (g.st === "lunas") return reply("ok", 200);
  if (Math.round(Number(s.gross_amount)) !== g.amt) { await updateDoc(env, tpath, {st: "perlu-cek", cat: "nominal berbeda"}); return reply("ok", 200); }
  // [ISI SALDO] pembayaran isi saldo: kreditkan ke dompet
  if (g.tipe === "isi") { await isiLunas(env, b.order_id, g); return reply("ok", 200); }
  // [DELIVERY] bayar di muka: makanan + ongkir ojek (ojek dicari toko setelah lunas)
  if (g.ojk) { await lunasMakanan(env, b.order_id, g); return reply("ok", 200); }
  // [DELIVERY] pembayaran gabungan makanan + ongkir ojek
  if (g.oid2) { await lunasAntar(env, b.order_id, g); return reply("ok", 200); }

  const ppath = "pesanan/" + g.oid, p0 = await getDoc(env, ppath);
  const r = p0 ? await hitung(env, p0.data) : null;
  await runTx(env, async (t) => {
    const pkpath = r && r.prev ? "pakai/" + r.prev : null;
    const a = await t.get(tpath), p = await t.get(ppath), pk = pkpath ? await t.get(pkpath) : null;
    if (!a || a.data.st === "lunas") return;
    const po = p ? p.data : null;
    const ok = po && po.st === "diterima" && ["belum", "ditolak"].includes(po.pay || "belum") && r && r.bayar === g.amt && !pk;
    if (ok) {
      t.update(ppath, {pay: "lunas", kom: r.kom, net: r.net, pot: r.pot, tp: Date.now(), via: "gateway", lp: true, ...(r.prev ? {prev: r.prev} : {})});
      if (pkpath) t.set(pkpath, {uid: po.cus, oid: g.oid, at: Date.now()});
      t.update(tpath, {st: "lunas", tp: Date.now()});
    } else {
      t.update(tpath, {st: "perlu-cek", cat: "dibayar tapi pesanan tidak bisa dilunasi otomatis (refund manual?)"});
    }
  });
  return reply("ok", 200);
}

// ================= [DELIVERY] Satu pembayaran: makanan (toko) + ongkir (ojek) =================
// Dua pesanan tetap ada (pesanan makanan "Pesanan: ..." milik toko, pesanan ongkir "Antar makanan #<id makanan> | ..." milik ojek).
// Satu tagihan Midtrans melunasi keduanya. Pelepasan dana (lepas) tetap per pesanan, jadi makanan masuk ke dompet toko dan
// ongkir ke dompet ojek, masing-masing dengan komisinya. Kode serah-terima 4 angka diturunkan dari rahasia Worker
// (tidak disimpan di database, tidak butuh aturan Firestore baru).
const ANTAR = "Antar makanan #";
const idAntar = (o) => { const m = /^Antar makanan #([A-Za-z0-9_-]{1,60})/.exec(String((o && o.catatan) || "")); return m ? m[1] : null; };

// Pesanan ongkir ojek (berjalan) milik pencari untuk pesanan makanan fid; null bila belum ada.
async function cariOjekAntar(env, uid, fid) {
  const q = await query(env, "pesanan", [["cus", "EQUAL", uid], ["st", "EQUAL", "diterima"]]);
  return q.find((d) => String(d.data.catatan || "").startsWith(ANTAR + fid) && idAntar(d.data) === String(fid)) || null;
}

async function antarBuat(env, req) {
  if (!env.MIDTRANS_SERVER_KEY) throw new HttpErr(412, "Server Key Midtrans belum diatur.");
  if (!env.MIDTRANS_CLIENT_KEY) throw new HttpErr(412, "Client Key Midtrans belum diatur.");
  const uid = await authUid(env, req);
  const body = await req.json().catch(() => ({}));
  const fid = String(body.oid || "");
  if (!/^[A-Za-z0-9_-]{1,60}$/.test(fid)) throw new HttpErr(400, "ID pesanan tidak valid.");
  const fs = await getDoc(env, "pesanan/" + fid);
  if (!fs) throw new HttpErr(404, "Pesanan tidak ditemukan.");
  const f = fs.data;
  if (f.cus !== uid) throw new HttpErr(403, "Bukan pesanan Anda.");
  if (!String(f.catatan || "").startsWith("Pesanan: ")) throw new HttpErr(409, "Bukan pesanan makanan.");
  const rs = await cariOjekAntar(env, uid, fid);
  // Alur "bayar dulu": belum ada ojek. Pencari membayar makanan + ongkir sekali, ojek dicari toko setelah lunas.
  if (!rs) return antarBayarDulu(env, uid, fid, f);
  const rid = rs.id, r = rs.data;
  for (const o of [f, r]) {
    if (o.st !== "diterima" || !["belum", "ditolak"].includes(o.pay || "belum")) throw new HttpErr(409, "Pesanan ini tidak bisa dibayar sekarang.");
  }
  const u = ((await getDoc(env, "users/" + uid)) || {}).data || {};
  if (u.blok) throw new HttpErr(403, "Akun diblokir.");
  const batas = batasBayar(f);
  const hf = await hitung(env, f), hr = await hitung(env, r);
  const total = hf.bayar + hr.bayar;
  if (!Number.isInteger(hf.bayar) || hf.bayar < 1 || !Number.isInteger(hr.bayar) || hr.bayar < 1) throw new HttpErr(409, "Nominal pesanan tidak valid.");
  const out = (token, url) => ({token, url, clientKey: env.MIDTRANS_CLIENT_KEY, snapJs: SNAP(env) + "/snap/snap.js", total});

  const lama = await query(env, "gwtrx", [["oid", "EQUAL", fid], ["st", "EQUAL", "menunggu"]]);
  const pakai = lama.find((x) => x.data.uid === uid && x.data.oid2 === rid && x.data.amt === total && x.data.tok && Date.now() - x.data.at < 23 * 3600000);
  if (pakai) return out(pakai.data.tok, pakai.data.url);

  const orderId = `SJ-${fid}-${Date.now()}`;
  const pm = (env.PAY_METHODS || "").split(",").map((x) => x.trim()).filter(Boolean);
  const res = await fetch(SNAP(env) + "/snap/v1/transactions", {
    method: "POST",
    headers: {"Content-Type": "application/json", Accept: "application/json", Authorization: basic(env)},
    body: JSON.stringify({
      transaction_details: {order_id: orderId, gross_amount: total},
      item_details: [
        {id: fid, price: hf.bayar, quantity: 1, name: ("Makanan: " + String(f.jn || "Toko")).slice(0, 50)},
        {id: rid, price: hr.bayar, quantity: 1, name: "Ongkir ojek"},
      ],
      customer_details: {first_name: String(f.cn || "Pelanggan").slice(0, 40), phone: f.hp || undefined},
      expiry: batas,
      ...(pm.length ? {enabled_payments: pm} : {}),
      callbacks: {finish: env.SITE_URL || undefined},
    }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.redirect_url) { console.error("Midtrans", res.status, JSON.stringify(j)); throw new HttpErr(502, "Gateway pembayaran gagal."); }
  await setDoc(env, "gwtrx/" + orderId, {oid: fid, oid2: rid, uid, amt: total, st: "menunggu", at: Date.now(), tok: j.token, url: j.redirect_url});
  return out(j.token, j.redirect_url);
}

// Webhook: kedua pesanan dilunasi bersama atau tidak sama sekali (selain itu transaksi ditandai perlu-cek).
async function lunasAntar(env, orderId, g) {
  const tpath = "gwtrx/" + orderId, fp = "pesanan/" + g.oid, rp = "pesanan/" + g.oid2;
  const [f0, r0] = [await getDoc(env, fp), await getDoc(env, rp)];
  const hf = f0 ? await hitung(env, f0.data) : null, hr = r0 ? await hitung(env, r0.data) : null;
  await runTx(env, async (t) => {
    const pkF = hf && hf.prev ? "pakai/" + hf.prev : null, pkR = hr && hr.prev ? "pakai/" + hr.prev : null;
    const a = await t.get(tpath), f = await t.get(fp), r = await t.get(rp);
    const xf = pkF ? await t.get(pkF) : null, xr = pkR ? await t.get(pkR) : null;
    if (!a || a.data.st === "lunas") return;
    const sah = (p, h, pk) => p && p.data.st === "diterima" && ["belum", "ditolak"].includes(p.data.pay || "belum") && h && !pk;
    if (sah(f, hf, xf) && sah(r, hr, xr) && hf.bayar + hr.bayar === g.amt) {
      const now = Date.now();
      for (const [path, p, h, pk] of [[fp, f, hf, pkF], [rp, r, hr, pkR]]) {
        t.update(path, {pay: "lunas", kom: h.kom, net: h.net, pot: h.pot, tp: now, via: "gateway", lp: true, ...(h.prev ? {prev: h.prev} : {})});
        if (pk) t.set(pk, {uid: p.data.cus, oid: path.split("/")[1], at: now});
      }
      t.update(tpath, {st: "lunas", tp: now});
    } else {
      t.update(tpath, {st: "perlu-cek", cat: "dibayar tapi pesanan Delivery (makanan/ongkir) tidak bisa dilunasi otomatis (refund manual?)"});
    }
  });
}

// ---------- [DELIVERY] Bayar dulu: satu tagihan (makanan + ongkir), ojek dicari toko setelah lunas ----------
// Ongkir dibaca dari catatan pesanan yang dibuat saat pencari memesan.
function ongkirCatatan(o) {
  const c = String((o && o.catatan) || "");
  const m = c.startsWith("Pesanan: ") && /Ongkir Rp([\d.]+) \(ojek, [\d,]+ km\)/.exec(c);
  if (!m) return 0;
  const h = parseInt(m[1].replace(/\./g, ""), 10);
  return h >= 1000 && h <= 1000000 ? h : 0;
}

async function antarBayarDulu(env, uid, fid, f) {
  if (f.st !== "diterima" || !["belum", "ditolak"].includes(f.pay || "belum")) throw new HttpErr(409, "Pesanan ini tidak bisa dibayar sekarang.");
  const ong = ongkirCatatan(f);
  if (!ong) throw new HttpErr(409, "Pesanan ini tidak memakai ojek.");
  const u = ((await getDoc(env, "users/" + uid)) || {}).data || {};
  if (u.blok) throw new HttpErr(403, "Akun diblokir.");
  const batas = batasBayar(f);
  const hf = await hitung(env, f), total = hf.bayar + ong;
  if (!Number.isInteger(hf.bayar) || hf.bayar < 1) throw new HttpErr(409, "Nominal pesanan tidak valid.");
  const out = (token, url) => ({token, url, clientKey: env.MIDTRANS_CLIENT_KEY, snapJs: SNAP(env) + "/snap/snap.js", total});

  const lama = await query(env, "gwtrx", [["oid", "EQUAL", fid], ["st", "EQUAL", "menunggu"]]);
  const pakai = lama.find((x) => x.data.uid === uid && x.data.ojk && x.data.amt === total && x.data.tok && Date.now() - x.data.at < 23 * 3600000);
  if (pakai) return out(pakai.data.tok, pakai.data.url);

  const orderId = `SJ-${fid}-${Date.now()}`;
  const pm = (env.PAY_METHODS || "").split(",").map((x) => x.trim()).filter(Boolean);
  const res = await fetch(SNAP(env) + "/snap/v1/transactions", {
    method: "POST",
    headers: {"Content-Type": "application/json", Accept: "application/json", Authorization: basic(env)},
    body: JSON.stringify({
      transaction_details: {order_id: orderId, gross_amount: total},
      item_details: [
        {id: fid, price: hf.bayar, quantity: 1, name: ("Makanan: " + String(f.jn || "Toko")).slice(0, 50)},
        {id: "ongkir", price: ong, quantity: 1, name: "Ongkir ojek"},
      ],
      customer_details: {first_name: String(f.cn || "Pelanggan").slice(0, 40), phone: f.hp || undefined},
      expiry: batas,
      ...(pm.length ? {enabled_payments: pm} : {}),
      callbacks: {finish: env.SITE_URL || undefined},
    }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.redirect_url) { console.error("Midtrans", res.status, JSON.stringify(j)); throw new HttpErr(502, "Gateway pembayaran gagal."); }
  await setDoc(env, "gwtrx/" + orderId, {oid: fid, ojk: true, ong, uid, amt: total, st: "menunggu", at: Date.now(), tok: j.token, url: j.redirect_url});
  return out(j.token, j.redirect_url);
}

// Webhook: pesanan makanan dilunasi; ongkir tetap ditahan di transaksi sampai ojek menerima.
async function lunasMakanan(env, orderId, g) {
  const tpath = "gwtrx/" + orderId, fp = "pesanan/" + g.oid;
  const f0 = await getDoc(env, fp), h = f0 ? await hitung(env, f0.data) : null;
  await runTx(env, async (t) => {
    const pk = h && h.prev ? "pakai/" + h.prev : null;
    const a = await t.get(tpath), f = await t.get(fp), x = pk ? await t.get(pk) : null;
    if (!a || a.data.st === "lunas") return;
    const o = f ? f.data : null;
    if (o && o.st === "diterima" && ["belum", "ditolak"].includes(o.pay || "belum") && h && h.bayar + g.ong === g.amt && !x) {
      const now = Date.now();
      t.update(fp, {pay: "lunas", kom: h.kom, net: h.net, pot: h.pot, tp: now, via: "gateway", lp: true, ...(h.prev ? {prev: h.prev} : {})});
      if (pk) t.set(pk, {uid: o.cus, oid: g.oid, at: now});
      t.update(tpath, {st: "lunas", tp: now});
    } else {
      t.update(tpath, {st: "perlu-cek", cat: "dibayar tapi pesanan Delivery tidak bisa dilunasi otomatis (refund manual?)"});
    }
  });
}

// Toko mengantar sendiri (tidak ada ojek): ongkir yang sudah dibayar menjadi bagian toko.
async function antarSendiri(env, req) {
  const uid = await authUid(env, req);
  const body = await req.json().catch(() => ({}));
  const fid = String(body.oid || "");
  if (!/^[A-Za-z0-9_-]{1,60}$/.test(fid)) throw new HttpErr(400, "ID pesanan tidak valid.");
  const fp = "pesanan/" + fid, fs = await getDoc(env, fp);
  if (!fs) throw new HttpErr(404, "Pesanan tidak ditemukan.");
  if (fs.data.pen !== uid) throw new HttpErr(403, "Bukan pesanan Anda.");
  const trx = (await query(env, "gwtrx", [["oid", "EQUAL", fid], ["st", "EQUAL", "lunas"]])).find((x) => x.data.ojk);
  if (!trx) throw new HttpErr(409, "Belum ada pembayaran ongkir untuk pesanan ini.");
  const g0 = Number(trx.data.ong) || 0, baru = await hitung(env, {...fs.data, h: fs.data.h + g0});
  let tolak = "", ong = 0;
  await runTx(env, async (t) => {
    tolak = ""; ong = 0;
    const g = await t.get("gwtrx/" + trx.id), f = await t.get(fp), kunci = await t.get("antarkunci/" + fid);
    const o = f && f.data;
    if (!o || o.st !== "diterima" || o.pay !== "lunas" || !g || g.data.st !== "lunas") { tolak = "Pesanan sudah berubah."; return; }
    if (!ongkirCatatan(o) || g.data.sendiri) { tolak = "Pesanan ini sudah diatur antar sendiri."; return; }
    if (g.data.oid2) {
      const r = await t.get("pesanan/" + g.data.oid2);
      if (r && !["ditolak", "dibatalkan", "kedaluwarsa"].includes(r.data.st)) { tolak = "Ojek sudah menerima pesanan ini."; return; }
    }
    const rid = kunci && String(kunci.data.rid || "");
    const rq = rid ? await t.get("ojekreq/" + rid) : null;
    if (rq && rq.data.st === "diambil" && !g.data.oid2) { tolak = "Ojek baru saja menerima. Tunggu sebentar."; return; }
    ong = g.data.ong;
    // Potongan langganan tidak berubah; komisi dihitung ulang dari harga makanan + ongkir.
    const h = o.h + ong, kom = Math.max(0, baru.gross - (o.pot || 0));
    if (rq && rq.data.st === "cari") t.update("ojekreq/" + rid, {st: "batal"});
    t.update(fp, {h, kom, net: h - baru.gross, catatan: String(o.catatan).replace(/ \(ojek, [\d,]+ km\)/, "")});
    t.update("gwtrx/" + trx.id, {sendiri: true});
  });
  if (tolak) throw new HttpErr(409, tolak);
  return {ok: true, ong};
}

async function kodeAntar(env, rid) {
  const kunci = env.KODE_KEY || env.MIDTRANS_SERVER_KEY;
  if (!kunci) throw new HttpErr(412, "Kunci kode belum diatur.");
  const k = await crypto.subtle.importKey("raw", te.encode(kunci), {name: "HMAC", hash: "SHA-256"}, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", k, te.encode("antar:" + rid)));
  const n = ((sig[0] << 24) | (sig[1] << 16) | (sig[2] << 8) | sig[3]) >>> 0;
  return String(n % 10000).padStart(4, "0");
}

// Pencari melihat kode serah-terima (hanya setelah pesanan ongkir lunas).
async function antarKode(env, req) {
  const uid = await authUid(env, req);
  const body = await req.json().catch(() => ({}));
  const rid = String(body.oid || "");
  if (!/^[A-Za-z0-9_-]{1,60}$/.test(rid)) throw new HttpErr(400, "ID pesanan tidak valid.");
  const rs = await getDoc(env, "pesanan/" + rid);
  if (!rs || !idAntar(rs.data)) throw new HttpErr(404, "Pesanan antar tidak ditemukan.");
  const r = rs.data;
  if (r.cus !== uid) throw new HttpErr(403, "Bukan pesanan Anda.");
  if (r.st !== "diterima" || r.pay !== "lunas") throw new HttpErr(409, "Kode tersedia setelah pesanan dibayar.");
  return {kode: await kodeAntar(env, rid)};
}

// Ojek memasukkan kode dari pencari: kedua pesanan selesai, lalu dana dilepas oleh lepasOtomatis (maks. 5 menit).
const KODE_BATAS = 5;
async function antarSerah(env, req) {
  const uid = await authUid(env, req);
  const body = await req.json().catch(() => ({}));
  const rid = String(body.oid || ""), kode = String(body.kode || "").trim();
  if (!/^[A-Za-z0-9_-]{1,60}$/.test(rid)) throw new HttpErr(400, "ID pesanan tidak valid.");
  if (!/^\d{4}$/.test(kode)) throw new HttpErr(400, "Kode terdiri dari 4 angka.");
  const rs = await getDoc(env, "pesanan/" + rid), fid = rs && idAntar(rs.data);
  if (!rs || !fid) throw new HttpErr(404, "Pesanan antar tidak ditemukan.");
  const r = rs.data;
  if (r.pen !== uid) throw new HttpErr(403, "Bukan pesanan Anda.");
  if (r.st !== "diterima" || r.pay !== "lunas") throw new HttpErr(409, "Pesanan belum dibayar atau sudah selesai.");
  const benar = await kodeAntar(env, rid);
  const fp = "pesanan/" + fid, rp = "pesanan/" + rid;
  // Hitungan salah dan penyelesaian dalam SATU transaksi, supaya tebakan serentak tidak bisa melewati batas.
  let tolak = "", status = 409;
  await runTx(env, async (t) => {
    tolak = ""; status = 409;
    const p = await t.get(rp), f = await t.get(fp);
    if (!p || p.data.st !== "diterima" || p.data.pay !== "lunas") { tolak = "Pesanan sudah selesai atau berubah."; return; }
    const salah = p.data.kg || 0;
    if (salah >= KODE_BATAS) { status = 429; tolak = "Kode salah terlalu sering. Hubungi admin lewat laporan."; return; }
    if (kode !== benar) {
      t.update(rp, {kg: salah + 1});
      status = 403; tolak = "Kode salah. Sisa percobaan: " + (KODE_BATAS - salah - 1) + ".";
      return;
    }
    if (!f || f.data.cus !== p.data.cus || f.data.st !== "diterima" || f.data.pay !== "lunas") { tolak = "Pesanan makanan belum lunas atau sudah berubah. Hubungi admin."; return; }
    const now = Date.now();
    t.update(rp, {st: "selesai", ts: now, kc: now, ks: true});
    t.update(fp, {st: "selesai", ts: now, kc: now, ks: true});
  });
  if (tolak) throw new HttpErr(status, tolak);
  return {ok: true};
}

// ---------- Pelepasan dana ke dompet penyedia ----------
async function lepas(env, oid) {
  const ppath = "pesanan/" + oid, p0 = await getDoc(env, ppath);
  if (!p0) return "tidak-ada";
  const o = p0.data;
  if (o.st !== "selesai" || (o.pay || "belum") !== "lunas" || !["belum", "diminta", undefined].includes(o.cair)) return "skip";
  const mode = env.AUTO_RELEASE || "konfirmasi";
  if (mode === "konfirmasi" && !((o.kc || 0) > 0 || Date.now() > p0.updateTime + 172800000)) return "menunggu-konfirmasi";
  const ids = [String(oid), Number(oid)].filter((x) => x === String(oid) || Number.isFinite(x));
  const lap = await query(env, "laporan", [["oid", "IN", ids]]);
  if (lap.some((d) => d.data.st !== "selesai")) return "ada-laporan";
  const r = await hitung(env, o), g = r.gross, kom = Math.max(0, g - (o.pot || 0)), net = o.h - g, mid = "s_" + oid, now = Date.now();
  await runTx(env, async (t) => {
    const rf = "dompet/" + o.pen, ps = await t.get(ppath), ds = await t.get(rf);
    const pd = ps && ps.data;
    if (!pd || ["saldo", "dicairkan"].includes(pd.cair) || pd.pay !== "lunas" || pd.st !== "selesai") return;
    t.update(ppath, {cair: "saldo", tc: now, kom, net, auto: true}, ["lp"]);
    t.set("mutasi/" + mid, {uid: o.pen, j: "pendapatan", d: net, k: "Pendapatan: " + o.jn, ref: String(oid), at: now});
    if (ds) t.update(rf, {s: ds.data.s + net, lm: mid, at: now}); else t.set(rf, {s: net, lm: mid, at: now});
  });
  return "ok";
}

async function proses(env, d) {
  try {
    const h = await lepas(env, d.id);
    if (h === "ok" || h === "skip" || h === "tidak-ada") await updateDoc(env, "pesanan/" + d.id, {}, ["lp"]);
  } catch (e) { console.error("lepas", d.id, e); }
}

// Tiap 5 menit: hanya pesanan bertanda lp == true (menunggu dilepas ke dompet penyedia).
async function lepasOtomatis(env) {
  const q = await query(env, "pesanan", [["st", "EQUAL", "selesai"], ["lp", "EQUAL", true]]);
  for (const d of q) await proses(env, d);
}

// Harian 03:00 WIB: pesanan lunas yang belum bertanda lp (mis. dibayar lewat dompet) diberi lp = true lalu diproses.
async function sapuHarian(env) {
  const q = await query(env, "pesanan", [["st", "EQUAL", "selesai"], ["pay", "EQUAL", "lunas"]]);
  for (const d of q) {
    if (d.data.cair && d.data.cair !== "diminta") continue;
    try { if (d.data.lp !== true) await updateDoc(env, "pesanan/" + d.id, {lp: true}); } catch (e) { console.error("sapu", d.id, e); continue; }
    await proses(env, d);
  }
}

// ---------- Pembersihan sisa data akun yang sudah dihapus (PIN, data kode email, QRIS penerima) ----------
// Aplikasi tidak boleh menghapus pin/otp sendiri (bisa dipakai melewati PIN), jadi Worker yang membersihkannya.
// Hanya dokumen milik akun yang users/{uid}-nya sudah tidak ada dan tidak berubah lebih dari 1 hari. otp/_cfg tidak disentuh.
const SISA_KOLEKSI = ["pin", "otp", "terima"], SISA_BATAS = 1000;
async function bersihkanAkunHapus(env, now = Date.now()) {
  const calon = [];
  for (const c of SISA_KOLEKSI) {
    const rows = await api(env, ":runQuery", {structuredQuery: {from: [{collectionId: c}], select: {fields: [{fieldPath: "__name__"}]}, limit: SISA_BATAS}});
    for (const r of rows) {
      if (!r.document) continue;
      const uid = idOf(r.document.name);
      if (uid.startsWith("_") || now - Date.parse(r.document.updateTime) < 86400000) continue;
      calon.push({uid, nama: r.document.name});
    }
  }
  if (!calon.length) return {hapus: 0};
  const uids = [...new Set(calon.map((x) => x.uid))];
  const j = await api(env, ":batchGet", {documents: uids.map((u) => `${root(env)}/users/${u}`), mask: {fieldPaths: ["role"]}});
  const hilang = new Set(j.filter((x) => x.missing).map((x) => idOf(x.missing)));
  const writes = calon.filter((x) => hilang.has(x.uid)).slice(0, 400).map((x) => ({delete: x.nama}));
  if (writes.length) await api(env, ":commit", {writes});
  return {hapus: writes.length};
}

// ---------- Pembersihan chat: hapus chat pesanan yang sudah selesai/dibatalkan lebih dari 7 hari ----------
// Pesanan dan catatan keuangan TIDAK dihapus (dipertahankan untuk pembukuan). Dibatasi per hari agar muat batas subrequest Workers.
const CHAT_UMUR = 7 * 86400000, CHAT_CEK = 15, CHAT_HAPUS = 8;
const pesananFinal = (o) => o.st === "ditolak" || o.st === "dibatalkan" || (o.st === "selesai" && (o.cair === "saldo" || o.cair === "dicairkan"));
async function bersihkanChat(env, now = Date.now()) {
  const cutoff = now - CHAT_UMUR;
  const rows = await api(env, ":runQuery", {structuredQuery: {from: [{collectionId: "chats"}],
    where: {fieldFilter: {field: {fieldPath: "at"}, op: "LESS_THAN", value: enc(cutoff)}}, limit: CHAT_CEK}});
  let hapus = 0, n = 0;
  for (const r of rows) {
    if (!r.document || hapus >= CHAT_HAPUS) continue;
    const id = idOf(r.document.name);
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) continue;
    try {
      if (!id.includes("_")) { // chat pesanan: hanya jika pesanannya sudah final
        const po = await getDoc(env, "pesanan/" + id);
        if (po && !pesananFinal(po.data)) continue;
      }
      const ms = await api(env, "/chats/" + id + ":runQuery", {structuredQuery: {from: [{collectionId: "pesan"}], select: {fields: [{fieldPath: "__name__"}]}, limit: 450}});
      const docs = ms.filter((x) => x.document).map((x) => x.document.name);
      const writes = docs.map((nm) => ({delete: nm}));
      const habis = docs.length < 450;
      if (habis) writes.push({delete: `${root(env)}/chats/${id}`});
      if (writes.length) await api(env, ":commit", {writes});
      hapus++; n += docs.length;
    } catch (e) { console.error("bersihChat", id, e); }
  }
  return {chat: hapus, pesan: n};
}

// ---------- Keamanan akun admin ----------
// Lapisan server untuk aksi khusus admin. Admin harus: (1) role admin di Firestore dan tidak diblokir,
// (2) UID ada di daftar ADMIN_UIDS (WAJIB: bila secret kosong, semua admin ditolak),
// (3) email terverifikasi, (4) masuk dengan Google bila ADMIN_WAJIB_GOOGLE = "1",
// (5) memakai verifikasi 2 langkah bila ADMIN_WAJIB_MFA = "1", (6) claim admin bila ADMIN_WAJIB_CLAIM = "1",
// (7) untuk aksi sensitif, login harus baru (maks 15 menit), (8) bila dokumen adm2fa/_cfg berisi wajib = true, login ini harus
// sudah lolos verifikasi 2 langkah (kode Authenticator). Setiap aksi sensitif dicatat di koleksi auditadmin;
// bila pencatatan gagal, aksi dibatalkan.
const verifyIdToken = async (env, token) => (await verifyIdTokenClaims(env, token)).sub;
async function cekAdmin(env, req, sensitif, o) {
  const m = /^Bearer (.+)$/.exec(req.headers.get("Authorization") || "");
  const c = await verifyIdTokenClaims(env, m && m[1]);
  const uid = c.sub;
  if (o) o.claims = c;
  const u = ((await getDoc(env, "users/" + uid)) || {}).data || {};
  if (u.role !== "admin" || u.blok) throw new HttpErr(403, "Khusus admin.");
  const ids = String(env.ADMIN_UIDS || "").split(",").map((x) => x.trim()).filter(Boolean);
  if (!ids.length || !ids.includes(uid)) throw new HttpErr(403, "Khusus admin.");
  if (c.email_verified !== true) throw new HttpErr(403, "Email admin belum terverifikasi.");
  if (env.ADMIN_WAJIB_GOOGLE === "1" && !(c.firebase && c.firebase.sign_in_provider === "google.com"))
    throw new HttpErr(403, "Admin wajib masuk dengan Google.");
  if (env.ADMIN_WAJIB_MFA === "1" && !(c.firebase && c.firebase.sign_in_second_factor))
    throw new HttpErr(403, "Admin wajib memakai verifikasi 2 langkah.");
  if (env.ADMIN_WAJIB_CLAIM === "1" && c.admin !== true) throw new HttpErr(403, "Khusus admin.");
  if (sensitif && !(c.auth_time && Date.now() / 1000 - c.auth_time < 900))
    throw new HttpErr(401, "Sesi admin sudah lama. Keluar lalu masuk lagi untuk aksi ini.");
  if (!(o && o.tanpa2fa)) {
    const cfg = await getDoc(env, "adm2fa/_cfg");
    if (cfg && cfg.data.wajib === true && !stampOk((await getDoc(env, "adm2fa/" + uid) || {}).data, c.auth_time))
      throw new HttpErr(403, "Verifikasi 2 langkah diperlukan. Muat ulang portal admin lalu masukkan kode Authenticator.");
  }
  try {
    await setDoc(env, "auditadmin/" + Date.now() + "_" + uid.slice(0, 6), {admin: uid, aksi: new URL(req.url).pathname, ip: req.headers.get("CF-Connecting-IP") || "", at: Date.now()});
  } catch (e) {
    console.error("audit", e);
    if (sensitif) throw new HttpErr(503, "Pencatatan audit gagal. Coba lagi.");
  }
  return uid;
}

// ---------- Verifikasi 2 langkah (TOTP) khusus admin ----------
// Rahasia TOTP disimpan di /adm2fa/{uid} (aplikasi tidak bisa membaca atau menulisnya; hanya Worker).
// Dokumen /adm2fa/_cfg berisi {wajib: true} (dibuat MANUAL di Firebase Console) = kewajiban menyala:
// aksi admin di Worker dan aturan Firestore hanya lolos bila login saat ini (auth_time) tercatat di daftar "ats" admin itu.
// Daftar "ats" memuat maks 3 login terverifikasi (mis. HP dan laptop sekaligus). Tanpa dokumen _cfg tidak ada yang berubah.
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function b32enc(bytes) {
  let bits = 0, val = 0, out = "";
  for (const b of bytes) {
    val = ((val << 8) | b) & 0xffff; bits += 8;
    while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(val << (5 - bits)) & 31];
  return out;
}
function b32dec(s) {
  let bits = 0, val = 0;
  const out = [];
  for (const ch of String(s).replace(/=+$/, "")) {
    const i = B32.indexOf(ch);
    if (i < 0) throw new Error("base32");
    val = ((val << 5) | i) & 0xffff; bits += 5;
    if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; }
  }
  return new Uint8Array(out);
}
// RFC 6238 (HMAC-SHA1, 6 angka, langkah 30 detik)
async function totpAt(secretB32, step) {
  const key = await crypto.subtle.importKey("raw", b32dec(secretB32), {name: "HMAC", hash: "SHA-1"}, false, ["sign"]);
  const msg = new Uint8Array(8);
  let s = step;
  for (let i = 7; i >= 0; i--) { msg[i] = s & 255; s = Math.floor(s / 256); }
  const h = new Uint8Array(await crypto.subtle.sign("HMAC", key, msg));
  const o = h[19] & 15;
  const n = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1000000).padStart(6, "0");
}

const TFA_MAX = 5, TFA_KUNCI = 15 * 60000, TFA_SESI = 3, TFA_CADANGAN = 8;
const stampOk = (x, at) => !!x && x.on === true && Array.isArray(x.ats) && x.ats.includes(at);
const stampBaru = (ats, baru, lama) => [baru, ...(Array.isArray(ats) ? ats : []).filter((v) => v !== baru && v !== lama)].slice(0, TFA_SESI);
const kodeCadangan = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), (v) => B32[v & 31]).join("");
const rcHash = (uid, kode) => sha512hex("adm2fa:" + uid + ":" + kode);

// Periksa kode (6 angka, atau kode cadangan 10 huruf/angka). Salah 5 kali = terkunci 15 menit.
// Percobaan salah tetap tersimpan walau permintaan akhirnya ditolak. Kode TOTP yang sudah dipakai tidak bisa dipakai lagi.
// aktifkan = true: menyelesaikan pendaftaran (wajib kode TOTP, bukan kode cadangan) dan menyimpan kode cadangan baru.
async function periksa2fa(env, uid, authTime, masukan, aktifkan, rcBaru) {
  const kode = String(masukan || "").replace(/[\s-]/g, "").toUpperCase();
  const totp = /^\d{6}$/.test(kode), cad = /^[A-Z2-7]{10}$/.test(kode);
  if (!totp && !(cad && !aktifkan))
    throw new HttpErr(400, aktifkan ? "Masukkan kode 6 angka dari aplikasi Authenticator." : "Masukkan kode 6 angka, atau kode cadangan.");
  const h = cad ? await rcHash(uid, kode) : "";
  let hasil = "ok", kunci = 0, sisa = 0, sisaRc = 0;
  await runTx(env, async (t) => {
    hasil = "ok"; kunci = 0; sisa = 0; sisaRc = 0;
    const d = await t.get("adm2fa/" + uid);
    if (!d || !d.data.sec) { hasil = "belum"; return; }
    const x = d.data, now = Date.now();
    if (aktifkan ? x.on === true : x.on !== true) { hasil = aktifkan ? "sudah" : "belum"; return; }
    if (x.k > now) { hasil = "kunci"; kunci = x.k; return; }
    let cocok = false, ls = x.ls || 0, rc = Array.isArray(x.rc) ? x.rc : [];
    if (totp) {
      const cur = Math.floor(now / 30000);
      for (const st of [cur - 1, cur, cur + 1]) {
        if (st > ls && (await totpAt(x.sec, st)) === kode) { cocok = true; ls = st; break; }
      }
    } else {
      const i = rc.indexOf(h);
      if (i >= 0) { cocok = true; rc = rc.filter((_, j) => j !== i); }
    }
    if (!cocok) {
      const g = (x.g || 0) + 1;
      if (g >= TFA_MAX) { hasil = "kunci"; kunci = now + TFA_KUNCI; t.update("adm2fa/" + uid, {g: 0, k: kunci}); }
      else { hasil = "salah"; sisa = TFA_MAX - g; t.update("adm2fa/" + uid, {g}); }
      return;
    }
    sisaRc = aktifkan ? rcBaru.length : rc.length;
    t.update("adm2fa/" + uid, {on: true, g: 0, k: 0, ls, rc: aktifkan ? rcBaru : rc, ats: stampBaru(x.ats, authTime), tv: now});
  });
  if (hasil === "belum") throw new HttpErr(409, aktifkan ? "Buat kode rahasia dulu." : "Verifikasi 2 langkah belum diaktifkan.");
  if (hasil === "sudah") throw new HttpErr(409, "Verifikasi 2 langkah sudah aktif.");
  if (hasil === "kunci") throw new HttpErr(429, "Terlalu banyak salah. Coba lagi dalam " + Math.max(1, Math.ceil((kunci - Date.now()) / 60000)) + " menit.");
  if (hasil === "salah") throw new HttpErr(403, "Kode salah. Sisa percobaan: " + sisa + ".");
  return {sisaRc};
}

// GET status: apakah 2 langkah diwajibkan, sudah aktif, dan login ini sudah terverifikasi
async function admin2faStatus(env, req) {
  const o = {tanpa2fa: true}, uid = await cekAdmin(env, req, false, o);
  const [cfg, d] = await Promise.all([getDoc(env, "adm2fa/_cfg"), getDoc(env, "adm2fa/" + uid)]);
  const x = d ? d.data : {};
  return {wajib: !!(cfg && cfg.data.wajib === true), aktif: x.on === true, terverifikasi: stampOk(x, o.claims.auth_time), kunciSampai: x.k > Date.now() ? x.k : 0};
}

// Mulai pendaftaran: buat kode rahasia baru (selama belum aktif). Wajib login baru.
async function admin2faMulai(env, req) {
  const o = {tanpa2fa: true}, uid = await cekAdmin(env, req, true, o);
  const sec = b32enc(crypto.getRandomValues(new Uint8Array(20)));
  let sudah = false;
  await runTx(env, async (t) => {
    sudah = false;
    const d = await t.get("adm2fa/" + uid);
    if (d && d.data.on === true) { sudah = true; return; }
    t.set("adm2fa/" + uid, {sec, on: false, mulai: Date.now()});
  });
  if (sudah) throw new HttpErr(409, "Verifikasi 2 langkah sudah aktif. Untuk mengatur ulang, hapus dokumen adm2fa milik akun ini di Firebase Console.");
  const email = String(o.claims.email || uid);
  const uri = "otpauth://totp/" + encodeURIComponent("SERBA JASA:" + email) + "?secret=" + sec + "&issuer=" + encodeURIComponent("SERBA JASA") + "&algorithm=SHA1&digits=6&period=30";
  return {secret: sec, uri};
}

// Selesaikan pendaftaran dengan kode dari aplikasi Authenticator. Mengembalikan kode cadangan (hanya ditampilkan sekali).
async function admin2faAktifkan(env, req) {
  const o = {tanpa2fa: true}, uid = await cekAdmin(env, req, true, o);
  const b = await req.json().catch(() => ({}));
  const cadangan = Array.from({length: TFA_CADANGAN}, kodeCadangan);
  const hash = await Promise.all(cadangan.map((c) => rcHash(uid, c)));
  await periksa2fa(env, uid, o.claims.auth_time, b.kode, true, hash);
  return {ok: true, cadangan: cadangan.map((c) => c.slice(0, 5) + "-" + c.slice(5))};
}

// Verifikasi login ini dengan kode Authenticator atau kode cadangan.
async function admin2faVerifikasi(env, req) {
  const o = {tanpa2fa: true}, uid = await cekAdmin(env, req, false, o);
  const b = await req.json().catch(() => ({}));
  const r = await periksa2fa(env, uid, o.claims.auth_time, b.kode, false);
  return {ok: true, sisaCadangan: r.sisaRc};
}

// Setelah admin memasukkan ulang sandi (login baru), pindahkan status terverifikasi dari token lama ke login baru
// tanpa meminta kode lagi. Syarat: token lama masih sah, milik admin yang sama, dan login lamanya memang terverifikasi.
async function admin2faLanjut(env, req) {
  const o = {tanpa2fa: true}, uid = await cekAdmin(env, req, false, o);
  const b = await req.json().catch(() => ({}));
  const lama = await verifyIdTokenClaims(env, b.lama);
  if (lama.sub !== uid || !(o.claims.auth_time > lama.auth_time)) throw new HttpErr(403, "Verifikasi ulang diperlukan.");
  let ok = false;
  await runTx(env, async (t) => {
    ok = false;
    const d = await t.get("adm2fa/" + uid);
    if (!d || !stampOk(d.data, lama.auth_time)) return;
    t.update("adm2fa/" + uid, {ats: stampBaru(d.data.ats, o.claims.auth_time, lama.auth_time)});
    ok = true;
  });
  if (!ok) throw new HttpErr(403, "Verifikasi ulang diperlukan.");
  return {ok: true};
}

// ---------- POST /refund (khusus admin): kembalikan dana gateway ke pencari lewat Midtrans ----------
async function refund(env, req) {
  if (!env.MIDTRANS_SERVER_KEY) throw new HttpErr(412, "Server Key Midtrans belum diatur.");
  const uid = await cekAdmin(env, req, true);
  const body = await req.json().catch(() => ({}));
  const oid = String(body.oid || "");
  if (!/^[A-Za-z0-9_-]{1,60}$/.test(oid)) throw new HttpErr(400, "ID pesanan tidak valid.");
  const ppath = "pesanan/" + oid, ps = await getDoc(env, ppath);
  if (!ps) throw new HttpErr(404, "Pesanan tidak ditemukan.");
  const o = ps.data;
  if (o.via !== "gateway") throw new HttpErr(409, "Pesanan ini tidak dibayar lewat payment gateway.");
  if (o.st !== "diterima" || o.pay !== "lunas") throw new HttpErr(409, "Hanya pesanan diterima dan lunas yang bisa direfund.");
  if (["saldo", "dicairkan"].includes(o.cair)) throw new HttpErr(409, "Dana sudah diteruskan ke penyedia.");
  const trx = (await query(env, "gwtrx", [["oid", "EQUAL", oid], ["st", "EQUAL", "lunas"]]))[0]
    || (await query(env, "gwtrx", [["oid2", "EQUAL", oid], ["st", "EQUAL", "lunas"]]))[0];
  if (!trx) throw new HttpErr(409, "Transaksi gateway tidak ditemukan.");
  // [DELIVERY] transaksi gabungan: kedua pesanan harus belum diteruskan dan keduanya ikut direfund
  const pasang = trx.data.oid2 ? [String(trx.data.oid), String(trx.data.oid2)] : [oid];
  if (pasang.length > 1) {
    for (const x of pasang) {
      const d = x === oid ? ps : await getDoc(env, "pesanan/" + x);
      if (!d || d.data.pay !== "lunas" || d.data.st !== "diterima" || ["saldo", "dicairkan"].includes(d.data.cair))
        throw new HttpErr(409, "Salah satu pesanan Delivery sudah berjalan atau diteruskan. Tangani manual.");
    }
  }
  const orderId = trx.id, amount = trx.data.amt;
  if (!Number.isInteger(amount) || amount < 1) throw new HttpErr(409, "Nominal transaksi tidak valid.");

  const hdr = {"Content-Type": "application/json", Accept: "application/json", Authorization: basic(env)};
  const payload = JSON.stringify({refund_key: "SJ-RF-" + oid, amount, reason: String(body.reason || "Refund pesanan").slice(0, 100)});
  const call = async (path) => {
    const r = await fetch(API(env) + "/v2/" + encodeURIComponent(orderId) + path, {method: "POST", headers: hdr, body: payload});
    return r.json().catch(() => ({}));
  };
  const ok = (x) => ["200", "201"].includes(String(x.status_code));

  // Coba refund langsung (e-wallet, QRIS, kartu), lalu refund biasa. Midtrans membalas HTTP 200 dengan status_code di badan.
  let j = await call("/refund/online/direct");
  if (!ok(j) && String(j.status_code) !== "406") j = await call("/refund");
  if (String(j.status_code) === "406") {
    // refund_key sudah dipakai: cek apakah refund penuh memang sudah tercatat di Midtrans
    const sr = await fetch(API(env) + "/v2/" + encodeURIComponent(orderId) + "/status", {headers: {Accept: "application/json", Authorization: basic(env)}});
    const st = await sr.json().catch(() => ({}));
    if (st.transaction_status === "refund") j = {status_code: "200"};
  }
  if (!ok(j)) {
    console.error("Refund Midtrans", orderId, JSON.stringify(j));
    throw new HttpErr(422, "Midtrans menolak refund: " + (j.status_message || j.status_code || "tidak diketahui") + ".");
  }

  await runTx(env, async (t) => {
    const g = await t.get("gwtrx/" + orderId);
    for (const x of pasang) {
      const px = "pesanan/" + x, p = await t.get(px);
      if (!p || p.data.pay !== "lunas") continue;
      t.update(px, {pay: "refund", trf: Date.now(), rfby: uid, ...(p.data.st === "diterima" ? {st: "dibatalkan"} : {})});
    }
    if (g && g.data.st === "lunas") t.update("gwtrx/" + orderId, {st: "refund", tr: Date.now()});
  });
  return {ok: true};
}


// ---------- PIN penarikan ----------
// PIN 6 angka buatan penyedia sendiri (BUKAN PIN ATM). Disimpan sebagai hash PBKDF2 + salt di /pin/{uid},
// yang tidak bisa dibaca atau ditulis dari aplikasi (hanya Worker). Salah 5 kali = terkunci 30 menit.
// Penarikan hanya ke rekening bank. Nomor e-wallet tidak bisa dipastikan milik pemilik akun, jadi tidak diterima.
// Pencocokan nama: abaikan huruf besar/kecil, tanda baca, spasi. Nama depan harus sama, nama lain harus mirip (salah 1-2 huruf diloloskan, nama kurang lengkap/inisial boleh); yang menyimpang jauh ditolak.
const _nn = (s) => String(s || "").toUpperCase().replace(/[^A-Z ]/g, " ").replace(/\s+/g, " ").trim();
function _ed(a, b) { const m = []; for (let i = 0; i <= a.length; i++) m[i] = [i]; for (let j = 1; j <= b.length; j++) m[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) m[i][j] = Math.min(m[i-1][j] + 1, m[i][j-1] + 1, m[i-1][j-1] + (a[i-1] === b[j-1] ? 0 : 1));
  return m[a.length][b.length]; }
const _kt2 = (a, b) => a === b || (a.length >= 4 && b.length >= 4 && _ed(a, b) <= 1) || (a.length >= 7 && b.length >= 7 && _ed(a, b) <= 2);
function namaMirip(x, y, r) {const a=_nn(x).split(" ").filter(Boolean),k=_nn(y).split(" ").filter(Boolean);if(!a.length||!k.length)return false;
const tk=(p,q)=>_kt2(p,q)||(p.length===1&&q[0]===p)||(q.length===1&&p[0]===q);
const sw=a.length>1&&k.length>1&&tk(a[0],k[1])&&tk(a[1],k[0]);
if(!(tk(a[0],k[0])||sw))return false;
const ja=a.join(""),jk=k.join("");if(_ed(ja,jk)<=Math.max(2,Math.floor(Math.max(ja.length,jk.length)*(r||.2))))return true;
const s=a.length<=k.length?a:k,l=a.length<=k.length?k:a,used=new Set();
return s.every(p=>{const i=l.findIndex((q,j)=>!used.has(j)&&tk(p,q));if(i<0)return false;used.add(i);return true})}
const sameRek = (a, b) => !!b && _nn(a) === _nn(b); // nama rekening yang diizinkan admin (users.namaRek)
const BANK_OK = ["bca", "bri", "bni", "mandiri", "bsi", "cimbniaga", "cimb", "permata", "btn", "danamon", "jago", "seabank", "mega", "maybank", "ocbcnisp", "ocbc", "panin", "btpn", "jenius", "dki"];
const bankOk = (nama) => BANK_OK.includes(String(nama || "").toLowerCase().replace(/^bank\s+/, "").replace(/[^a-z0-9]/g, ""));
const PIN_MAX = 5, PIN_KUNCI = 30 * 60000, JEDA_REK = 24 * 3600000;
const authUid = async (env, req) => { const m = /^Bearer (.+)$/.exec(req.headers.get("Authorization") || ""); return verifyIdToken(env, m && m[1]); };
function cekFormatPin(pin) {
  if (!/^\d{6}$/.test(String(pin || ""))) throw new HttpErr(400, "PIN harus 6 angka.");
  const d = String(pin);
  if (/^(\d)\1{5}$/.test(d) || "0123456789".includes(d) || "9876543210".includes(d)) throw new HttpErr(400, "PIN terlalu mudah ditebak. Pilih angka yang lebih acak.");
}
async function bacaUser(env, uid) {
  const u = ((await getDoc(env, "users/" + uid)) || {}).data;
  if (!u) throw new HttpErr(404, "Akun tidak ditemukan.");
  if (u.blok) throw new HttpErr(403, "Akun diblokir.");
  return u;
}
async function pinStatus(env, req) {
  const uid = await authUid(env, req);
  const d = await getDoc(env, "pin/" + uid);
  return {ada: !!d, kunciSampai: d && d.data.k > Date.now() ? d.data.k : 0};
}
async function pinAtur(env, req) {
  const uid = await authUid(env, req);
  const b = await req.json().catch(() => ({}));
  cekFormatPin(b.pin);
  await bacaUser(env, uid);
  await wajibMasuk(env, req);
  const salt = newSalt(), h = await pbkdf2hex(String(b.pin), salt);
  let sudah = false;
  await runTx(env, async (t) => {
    if (await t.get("pin/" + uid)) { sudah = true; return; }
    t.set("pin/" + uid, {h, s: salt, g: 0, k: 0, at: Date.now()});
  });
  if (sudah) throw new HttpErr(409, "PIN sudah dibuat. Gunakan Ubah PIN.");
  return {ok: true};
}
// Periksa PIN dan catat kegagalan. Percobaan salah tetap tersimpan walau permintaan akhirnya ditolak.
async function periksaPin(env, uid, pin) {
  if (!/^\d{6}$/.test(String(pin || ""))) throw new HttpErr(400, "Masukkan PIN 6 angka.");
  let hasil = "ok", sisa = 0, kunci = 0;
  await runTx(env, async (t) => {
    hasil = "ok"; sisa = 0; kunci = 0;
    const d = await t.get("pin/" + uid);
    if (!d) { hasil = "belum"; return; }
    const now = Date.now();
    if (d.data.k > now) { hasil = "kunci"; kunci = d.data.k; return; }
    const h = await pbkdf2hex(String(pin), d.data.s);
    if (h === d.data.h) { if (d.data.g > 0 || d.data.k) t.update("pin/" + uid, {g: 0, k: 0}); return; }
    const g = (d.data.g || 0) + 1;
    if (g >= PIN_MAX) { hasil = "kunci"; kunci = now + PIN_KUNCI; t.update("pin/" + uid, {g: 0, k: kunci}); }
    else { hasil = "salah"; sisa = PIN_MAX - g; t.update("pin/" + uid, {g}); }
  });
  if (hasil === "belum") throw new HttpErr(409, "Buat PIN penarikan dulu.");
  if (hasil === "kunci") throw new HttpErr(429, "PIN terkunci. Coba lagi dalam " + Math.max(1, Math.ceil((kunci - Date.now()) / 60000)) + " menit.");
  if (hasil === "salah") throw new HttpErr(403, "PIN salah. Sisa percobaan: " + sisa + ".");
}
async function pinUbah(env, req) {
  const uid = await authUid(env, req);
  const b = await req.json().catch(() => ({}));
  cekFormatPin(b.baru);
  if (String(b.baru) === String(b.lama)) throw new HttpErr(400, "PIN baru harus berbeda dari PIN lama.");
  await bacaUser(env, uid);
  await wajibMasuk(env, req);
  await periksaPin(env, uid, b.lama);
  const salt = newSalt(), h = await pbkdf2hex(String(b.baru), salt);
  await updateDoc(env, "pin/" + uid, {h, s: salt, g: 0, k: 0, at: Date.now()});
  return {ok: true};
}
// Admin: hapus PIN pengguna yang lupa (pengguna lalu membuat PIN baru).
async function pinReset(env, req) {
  const uid = await cekAdmin(env, req, true);
  const b = await req.json().catch(() => ({}));
  const target = String(b.uid || "");
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(target)) throw new HttpErr(400, "ID pengguna tidak valid.");
  await runTx(env, async (t) => { if (await t.get("pin/" + target)) t.delete("pin/" + target); });
  await setDoc(env, "pinlog/" + Date.now(), {admin: uid, target, at: Date.now()});
  return {ok: true};
}

// ---------- Verifikasi 2 langkah pengguna lewat kode email ----------
// Berlaku hanya bila dokumen otp/_cfg berisi wajib = true DAN secret BREVO_KEY serta MAIL_FROM terisi (supaya salah
// pengaturan tidak mengunci semua pengguna). Admin dikecualikan: admin memakai Authenticator.
// Data kode ada di otp/{uid}; aplikasi tidak boleh membaca atau menulisnya (hanya Worker). Kode disimpan sebagai hash.
const OTP_MENIT = 5, OTP_MAX = 5, OTP_JEDA = 60000, OTP_PER_HARI = 10, OTP_SESI = 3;
const OTP_UNTUK = {masuk: "masuk ke akun", tarik: "menarik saldo", rekening: "mengganti rekening"};
const otpHash = (uid, untuk, kode) => sha512hex("otp:" + uid + ":" + untuk + ":" + kode);
async function otpKonteks(env, req) {
  const m = /^Bearer (.+)$/.exec(req.headers.get("Authorization") || "");
  const c = await verifyIdTokenClaims(env, m && m[1]);
  const u = ((await getDoc(env, "users/" + c.sub)) || {}).data || {};
  let wajib = false;
  if (u.role !== "admin" && env.BREVO_KEY && env.MAIL_FROM) {
    const cfg = await getDoc(env, "otp/_cfg");
    wajib = !!cfg && cfg.data.wajib === true;
  }
  return {uid: c.sub, at: c.auth_time, email: c.email || "", wajib};
}
const otpSudahMasuk = (d, at) => !!d && Array.isArray(d.data.ats) && d.data.ats.includes(at);
const samarEmail = (e) => String(e).replace(/^(.{1,2})[^@]*/, "$1***");
async function otpStatus(env, req) {
  const k = await otpKonteks(env, req);
  if (!k.wajib) return {wajib: false, ok: true};
  return {wajib: true, ok: otpSudahMasuk(await getDoc(env, "otp/" + k.uid), k.at), email: samarEmail(k.email)};
}
async function otpKirim(env, req) {
  const k = await otpKonteks(env, req);
  const b = await req.json().catch(() => ({}));
  const untuk = String(b.untuk || "");
  if (!Object.hasOwn(OTP_UNTUK, untuk)) throw new HttpErr(400, "Permintaan tidak valid.");
  if (!k.wajib) throw new HttpErr(409, "Verifikasi 2 langkah belum diwajibkan.");
  if (!k.email) throw new HttpErr(409, "Akun ini tidak punya email. Hubungi admin.");
  const kode = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0");
  const h = await otpHash(k.uid, untuk, kode);
  let hasil = "ok", tunggu = 0;
  await runTx(env, async (t) => {
    hasil = "ok"; tunggu = 0;
    const d = await t.get("otp/" + k.uid), x = d ? d.data : {}, now = Date.now(), hari = Math.floor(now / 864e5);
    if (x.kunci > now) { hasil = "kunci"; tunggu = x.kunci - now; return; }
    if (now - (x.kirim || 0) < OTP_JEDA) { hasil = x.p === untuk && x.h && x.exp > now ? "masih" : "jeda"; tunggu = OTP_JEDA - (now - x.kirim); return; }
    const n = x.hari === hari ? x.n || 0 : 0;
    if (n >= OTP_PER_HARI) { hasil = "habis"; return; }
    t.set("otp/" + k.uid, {h, p: untuk, exp: now + OTP_MENIT * 60000, g: x.g || 0, kunci: 0, kirim: now, hari, n: n + 1, ats: x.ats || []});
  });
  if (hasil === "masih") return {ok: true, email: samarEmail(k.email), sudahDikirim: true};
  if (hasil === "kunci") throw new HttpErr(429, "Terlalu banyak salah. Coba lagi dalam " + Math.ceil(tunggu / 60000) + " menit.");
  if (hasil === "jeda") throw new HttpErr(429, "Tunggu " + Math.ceil(tunggu / 1000) + " detik sebelum meminta kode lagi.");
  if (hasil === "habis") throw new HttpErr(429, "Batas kode hari ini habis. Coba lagi besok.");
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {"api-key": env.BREVO_KEY, "Content-Type": "application/json", Accept: "application/json"},
    body: JSON.stringify({
      sender: {name: "SERBA JASA", email: env.MAIL_FROM},
      to: [{email: k.email}],
      subject: kode + " adalah kode verifikasi SERBA JASA",
      textContent: "Kode untuk " + OTP_UNTUK[untuk] + ": " + kode + "\n\nBerlaku " + OTP_MENIT + " menit. Jangan berikan kode ini kepada siapa pun, termasuk yang mengaku admin.\nBila Anda tidak memintanya, segera ganti sandi.",
    }),
  }).catch((e) => ({ok: false, status: String(e)}));
  if (!res.ok) {
    console.error("Brevo", res.status);
    await updateDoc(env, "otp/" + k.uid, {kirim: 0, h: ""});
    throw new HttpErr(502, "Email gagal dikirim. Coba lagi nanti.");
  }
  return {ok: true, email: samarEmail(k.email)};
}
// Periksa kode dan catat kegagalan. Kode hanya bisa dipakai sekali dan hanya untuk keperluan yang diminta.
async function periksaOtp(env, k, untuk, masukan) {
  const kode = String(masukan || "").replace(/\D/g, "");
  if (kode.length !== 6) throw new HttpErr(400, "Masukkan kode 6 angka dari email.");
  const h = await otpHash(k.uid, untuk, kode);
  let hasil = "ok", sisa = 0;
  await runTx(env, async (t) => {
    hasil = "ok"; sisa = 0;
    const d = await t.get("otp/" + k.uid), now = Date.now();
    if (!d) { hasil = "mati"; return; }
    const x = d.data;
    if (x.kunci > now) { hasil = "kunci"; return; }
    if (!x.h || x.p !== untuk || x.exp < now) { hasil = "mati"; return; }
    if (x.h !== h) {
      const g = (x.g || 0) + 1;
      if (g >= OTP_MAX) { hasil = "kunci"; t.update("otp/" + k.uid, {g: 0, h: "", kunci: now + TFA_KUNCI}); }
      else { hasil = "salah"; sisa = OTP_MAX - g; t.update("otp/" + k.uid, {g}); }
      return;
    }
    const ats = untuk === "masuk" ? [k.at, ...(x.ats || []).filter((v) => v !== k.at)].slice(0, OTP_SESI) : x.ats || [];
    t.update("otp/" + k.uid, {h: "", g: 0, ats});
  });
  if (hasil === "mati") throw new HttpErr(409, "Kode sudah tidak berlaku. Minta kode baru.");
  if (hasil === "kunci") throw new HttpErr(429, "Terlalu banyak salah. Coba lagi dalam 15 menit.");
  if (hasil === "salah") throw new HttpErr(403, "Kode salah. Sisa percobaan: " + sisa + ".");
}
async function otpVerifikasi(env, req) {
  const k = await otpKonteks(env, req);
  const b = await req.json().catch(() => ({}));
  if (k.wajib) await periksaOtp(env, k, "masuk", b.kode);
  return {ok: true};
}
// Penjaga aksi uang: login ini harus sudah lolos verifikasi. Mengembalikan konteks untuk memeriksa kode aksi.
async function wajibMasuk(env, req) {
  const k = await otpKonteks(env, req);
  if (k.wajib && !otpSudahMasuk(await getDoc(env, "otp/" + k.uid), k.at))
    throw new HttpErr(403, "Verifikasi 2 langkah diperlukan. Muat ulang aplikasi lalu masukkan kode dari email.");
  return k;
}

// ---------- Pengecekan rekening ke bank (Midtrans Iris) ----------
// Aktif hanya jika secret IRIS_KEY diisi. Tanpa IRIS_KEY, /rekening berjalan seperti sebelumnya (tanpa cek bank).
// IRIS_BASE opsional; bila kosong mengikuti MIDTRANS_ENV (production atau sandbox).
// Kode bank Iris: WAJIB dicocokkan dengan GET {IRIS_BASE}/api/v1/beneficiary_banks sebelum dipakai di produksi.
const REK_LOCK_HARI = 7;          // rekening terkunci sekian hari setelah terverifikasi. 0 = tanpa jeda.
const REK_WAJIB_KTP = false;      // true = rekening baru hanya boleh jika KTP sudah disetujui admin
const IRIS_BANK = {
  bca: "bca", bri: "bri", bni: "bni", mandiri: "mandiri", bsi: "bsi",
  cimbniaga: "cimb", cimb: "cimb", permata: "permata", btn: "btn",
  danamon: "danamon", jago: "jago", seabank: "seabank", mega: "mega",
  maybank: "maybank", ocbcnisp: "ocbc", ocbc: "ocbc", panin: "panin",
  btpn: "btpn", jenius: "btpn", dki: "dki",
};
const bankKey = (s) => String(s || "").toLowerCase().replace(/^bank\s+/, "").replace(/[^a-z0-9]/g, "");
const GELAR_REK = new Set(["H", "HJ", "DR", "IR", "DRS", "DRA", "SE", "SH", "ST", "SPD", "SKOM", "MM", "MSI", "BAPAK", "IBU", "BPK", "MR", "MRS", "MS"]);
const tokRek = (s) => _nn(s).split(" ").filter((t) => t && !GELAR_REK.has(t));
// Nama di bank sering terpotong (maks ~20 huruf): cocokkan per kata dan izinkan awalan.
function rkSama(a, b) {
  const x = tokRek(a), y = tokRek(b);
  if (!x.length || !y.length) return false;
  const [s, l] = x.length <= y.length ? [x, y] : [y, x], pakai = new Set();
  return s.every((p) => {
    const i = l.findIndex((q, j) => !pakai.has(j) && (p === q || (p.length >= 3 && q.startsWith(p)) || (q.length >= 3 && p.startsWith(q))));
    if (i < 0) return false;
    pakai.add(i); return true;
  });
}
async function cekRekeningBank(env, u, bank, nomor, nama) {
  const kode = IRIS_BANK[bankKey(bank)];
  if (!kode) throw new HttpErr(400, "Bank tidak didukung.", "bank");
  if (!/^\d{6,20}$/.test(nomor)) throw new HttpErr(400, "Nomor rekening harus angka.", "nomor");
  const irisBase = env.IRIS_BASE || (prod(env) ? "https://app.midtrans.com/iris" : "https://app.sandbox.midtrans.com/iris");
  let r;
  try {
    r = await fetch(irisBase + "/api/v1/account_validation?bank=" + encodeURIComponent(kode) + "&account=" + encodeURIComponent(nomor),
      {headers: {Authorization: "Basic " + btoa(env.IRIS_KEY + ":"), Accept: "application/json"}});
  } catch (e) { console.error("Iris", e); throw new HttpErr(503, "Cek bank gangguan, coba lagi.", "layanan"); }
  if (r.status === 401 || r.status === 403 || r.status === 429 || r.status >= 500) {
    console.error("Iris status", r.status);
    throw new HttpErr(503, "Cek bank gangguan, coba lagi.", "layanan");
  }
  const j = r.ok ? await r.json().catch(() => ({})) : {};
  if (!r.ok || !j.account_name) throw new HttpErr(422, "Nomor rekening tidak ditemukan di " + bank + ".", "nomor");
  const nb = String(j.account_name);
  if (!rkSama(nama, nb)) throw new HttpErr(422, "Nama pemilik tidak cocok dengan bank.", "nama");
  const ktp = u.namaKtp || u.nama || "";
  if (u.role !== "admin" && !(rkSama(ktp, nb) || namaMirip(nb, ktp) || rkSama(u.namaRek, nb)))
    throw new HttpErr(422, "Nama rekening bukan nama KTP Anda.", "nama");
}

// ---------- POST /rekening: simpan atau ganti rekening penarikan (wajib PIN) ----------
async function rekening(env, req) {
  const uid = await authUid(env, req);
  const b = await req.json().catch(() => ({}));
  const rek = String(b.rek || "").trim(), parts = rek.split("|");
  if (rek.length < 5 || rek.length > 150 || parts.length !== 3 || parts.some((x) => !x.trim()) || parts[1].trim().length < 5)
    throw new HttpErr(400, "Lengkapi bank, nomor, dan atas nama.");
  if (!bankOk(parts[0])) throw new HttpErr(400, "Bank tidak didukung. E-wallet tidak bisa.", "bank");
  const u = await bacaUser(env, uid);
  // Atas nama rekening wajib sama dengan nama akun (nama KTP), seperti aturan Firestore sebelumnya (admin dikecualikan saat menyimpan).
  const namaSah = u.namaKtp || u.nama; // namaKtp diisi admin saat menyetujui KTP
  if (u.role !== "admin" && !(namaMirip(parts[2], namaSah) || sameRek(parts[2], u.namaRek)))
    throw new HttpErr(400, "Nama KTP dan nama rekening harus sama.", "nama");
  const now = Date.now();
  // Rekening yang sudah terverifikasi terkunci beberapa hari.
  if (u.rek && u.rekOk === true && u.rekKunciSampai > now)
    throw new HttpErr(423, "Rekening terkunci sampai " + new Date(u.rekKunciSampai).toLocaleDateString("id-ID") + ".", "kunci");
  if (REK_WAJIB_KTP && u.role !== "admin" && u.ktp !== "disetujui") throw new HttpErr(403, "KTP belum diverifikasi admin.", "ktp");
  const k = await wajibMasuk(env, req);
  await periksaPin(env, uid, b.pin);
  if (k.wajib) await periksaOtp(env, k, "rekening", b.otp);

  const bankIn = parts[0].trim(), nomor = parts[1].replace(/[\s.\-]/g, ""), nama = parts[2].trim().replace(/\s+/g, " ");
  const lama = String(u.rek || "").split("|");
  let rekSimpan = rek, tulis = {}, ganti;
  if (env.IRIS_KEY) {
    await cekRekeningBank(env, u, bankIn, nomor, nama);
    rekSimpan = [bankIn, nomor, nama].join(" | ");
    tulis = {rekOk: true, rekVerifAt: now, rekKunciSampai: REK_LOCK_HARI > 0 ? now + REK_LOCK_HARI * 864e5 : 0};
    // Verifikasi ulang rekening yang sama tidak memicu jeda penarikan 24 jam.
    ganti = !!u.rek && bankOk(lama[0]) && (bankKey(lama[0]) !== bankKey(bankIn) || String(lama[1] || "").replace(/\D/g, "") !== nomor);
  } else {
    // Cek bank belum aktif: perilaku lama. Rekening yang berubah tidak boleh mewarisi tanda terverifikasi.
    if (u.rek !== rek && u.rekOk) tulis = {rekOk: false, rekKunciSampai: 0};
    // Penguncian 24 jam hanya jika rekening lama adalah rekening bank (migrasi dari e-wallet tidak dikunci).
    ganti = !!u.rek && u.rek !== rek && bankOk(lama[0]);
  }
  // Rekening lama sudah ada lalu diganti: tarik saldo dikunci 24 jam (rt), sama seperti aturan sebelumnya.
  await updateDoc(env, "users/" + uid, {rek: rekSimpan, ...tulis, ...(ganti ? {rt: new Date()} : {})});
  return {ok: true};
}

// ---------- POST /tarik: ajukan penarikan dompet ke rekening (wajib PIN). Admin tetap mengirim manual. ----------
async function tarik(env, req) {
  const uid = await authUid(env, req);
  const b = await req.json().catch(() => ({}));
  const v = Number(b.jumlah);
  if (!Number.isInteger(v) || v < 10000) throw new HttpErr(400, "Minimal penarikan Rp10.000.");
  const u = await bacaUser(env, uid);
  if (u.ktp !== "disetujui") throw new HttpErr(403, "Verifikasi identitas belum disetujui.");
  if (!u.rek || u.rek.length < 5) throw new HttpErr(409, "Isi rekening penarikan dulu.");
  const pr = String(u.rek).split("|");
  if (!bankOk(pr[0])) throw new HttpErr(403, "Penarikan hanya ke rekening bank. Ganti rekening Anda ke rekening bank di bagian Rekening penarikan saldo.");
  if (pr.length !== 3 || !(namaMirip(pr[2], u.namaKtp || u.nama || "") || sameRek(pr[2], u.namaRek)))
    throw new HttpErr(403, "Atas nama rekening harus sama dengan nama KTP. Perbaiki rekening Anda.");
  if (u.rt && Date.now() < u.rt + JEDA_REK) throw new HttpErr(403, "Rekening baru diganti. Penarikan bisa diajukan lagi sekitar " + Math.ceil((u.rt + JEDA_REK - Date.now()) / 3600000) + " jam lagi.");
  // Opsional (variabel WAJIB_REK_OK = "1"): rekening lama yang belum dicek ke bank tidak bisa dipakai menarik saldo.
  if (env.WAJIB_REK_OK === "1" && u.rekOk !== true) throw new HttpErr(403, "Rekening belum diverifikasi bank. Verifikasi dulu di bagian Rekening penarikan saldo.");
  const k = await wajibMasuk(env, req);
  await periksaPin(env, uid, b.pin);
  if (k.wajib) await periksaOtp(env, k, "tarik", b.otp);
  const tid = String(Date.now()) + Math.floor(Math.random() * 1000), mid = "t_" + tid, now = Date.now();
  let kurang = false;
  await runTx(env, async (t) => {
    kurang = false;
    const rf = "dompet/" + uid, s = await t.get(rf);
    const cur = s ? s.data.s : 0;
    if (cur < v) { kurang = true; return; }
    t.set("tarikp/" + tid, {uid, nama: String(u.nama || ""), jumlah: v, tujuan: u.rek, st: "menunggu", at: now});
    t.set("mutasi/" + mid, {uid, j: "tarik", d: -v, k: "Penarikan ke rekening", ref: tid, at: now});
    t.update(rf, {s: cur - v, lm: mid, at: now});
  });
  if (kurang) throw new HttpErr(409, "Saldo dompet tidak cukup.");
  return {ok: true, id: tid};
}

// ---------- POST /isi-saldo: isi dompet lewat Midtrans ----------
async function isiSaldo(env, req) {
  if (!env.MIDTRANS_SERVER_KEY) throw new HttpErr(412, "Server Key Midtrans belum diatur.");
  if (!env.MIDTRANS_CLIENT_KEY) throw new HttpErr(412, "Client Key Midtrans belum diatur.");
  const uid = await authUid(env, req);
  const b = await req.json().catch(() => ({}));
  const v = Number(b.jumlah);
  if (!Number.isInteger(v) || v < 10000 || v > 10000000) throw new HttpErr(400, "Jumlah isi saldo Rp10.000 sampai Rp10.000.000.");
  const cfg = ((await getDoc(env, "config/bayar")) || {}).data || {};
  if (cfg.dw !== true) throw new HttpErr(403, "Dompet belum diaktifkan admin.");
  const u = await bacaUser(env, uid);
  if (u.ktp !== "disetujui") throw new HttpErr(403, "Verifikasi identitas belum disetujui.");

  const out = (token, url) => ({token, url, clientKey: env.MIDTRANS_CLIENT_KEY, snapJs: SNAP(env) + "/snap/snap.js"});
  // pakai ulang tagihan yang masih menunggu dengan nominal sama
  const lama = await query(env, "gwtrx", [["uid", "EQUAL", uid], ["st", "EQUAL", "menunggu"]]);
  const pakai = lama.find((x) => x.data.tipe === "isi" && x.data.amt === v && x.data.tok && Date.now() - x.data.at < 23 * 3600000);
  if (pakai) return out(pakai.data.tok, pakai.data.url);

  const orderId = "ISI-" + Date.now() + Math.floor(Math.random() * 1000);
  const pm = (env.PAY_METHODS || "").split(",").map((x) => x.trim()).filter(Boolean);
  const res = await fetch(SNAP(env) + "/snap/v1/transactions", {
    method: "POST",
    headers: {"Content-Type": "application/json", Accept: "application/json", Authorization: basic(env)},
    body: JSON.stringify({
      transaction_details: {order_id: orderId, gross_amount: v},
      item_details: [{id: "isi", price: v, quantity: 1, name: "Isi saldo dompet"}],
      customer_details: {first_name: String(u.nama || "Pengguna").slice(0, 40), phone: u.hp || undefined},
      expiry: {unit: "hours", duration: 24},
      ...(pm.length ? {enabled_payments: pm} : {}),
      callbacks: {finish: env.SITE_URL || undefined},
    }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.redirect_url) { console.error("Midtrans isi", res.status, JSON.stringify(j)); throw new HttpErr(502, "Gateway pembayaran gagal."); }
  await setDoc(env, "gwtrx/" + orderId, {tipe: "isi", uid, amt: v, st: "menunggu", at: Date.now(), tok: j.token, url: j.redirect_url});
  return out(j.token, j.redirect_url);
}

// Saldo masuk otomatis. Idempoten: webhook ganda tidak menambah dua kali.
async function isiLunas(env, orderId, g) {
  const tpath = "gwtrx/" + orderId, mid = "i_" + orderId, now = Date.now();
  await runTx(env, async (t) => {
    const a = await t.get(tpath);
    if (!a || a.data.st === "lunas") return;
    const rf = "dompet/" + g.uid, ds = await t.get(rf), us = await t.get("users/" + g.uid);
    t.update(tpath, {st: "lunas", tp: now});
    t.set("isi/" + orderId, {uid: g.uid, nama: String((us && us.data.nama) || ""), jumlah: g.amt, st: "disetujui", via: "gateway", at: now});
    t.set("mutasi/" + mid, {uid: g.uid, j: "isi", d: g.amt, k: "Isi saldo (otomatis)", ref: orderId, at: now});
    if (ds) t.update(rf, {s: ds.data.s + g.amt, lm: mid, at: now}); else t.set(rf, {s: g.amt, lm: mid, at: now});
  });
}

// ---------- Foto KTP dan selfie terenkripsi (AES-256-GCM) ----------
// Foto KTP/selfie TIDAK lagi disimpan sebagai teks biasa. Aplikasi mengirimnya ke Worker, Worker mengenkripsinya dengan kunci
// rahasia KYC_KEY (hanya ada di Cloudflare), lalu menyimpan sandinya di Firestore: kycx/{uid}/f/{ktp|selfie}.
// Aplikasi tidak bisa membaca atau menulis koleksi itu (firestore.rules); pemilik hanya boleh menghapusnya (hapus akun).
// Admin membuka foto lewat /admin/kyc/lihat: wajib admin sah + login baru + 2FA (bila diwajibkan), dan tiap pembukaan dicatat
// di auditadmin beserta uid yang dibuka. Sandi diikat ke uid dan jenis foto (AAD), jadi tidak bisa ditukar antar akun.
// KYC_KEY = 32 byte acak dalam base64. SIMPAN SALINANNYA di tempat aman: bila hilang, foto tidak bisa dibuka lagi.
const KYC_FILE = ["ktp", "selfie"];
const KYC_MAX = 450000; // panjang teks data URL per foto (sama dengan batas aturan lama)
const b64std = (bytes) => { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); };
const unb64std = (s) => { const bin = atob(s), out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; };
let kycKeyCache = {raw: "", key: null};
async function kycKey(env) {
  const raw = String(env.KYC_KEY || "").trim();
  if (!raw) throw new HttpErr(412, "Kunci enkripsi KTP (KYC_KEY) belum diatur di Worker.");
  if (kycKeyCache.raw === raw && kycKeyCache.key) return kycKeyCache.key;
  let bytes; try { bytes = unb64std(raw); } catch (_) { bytes = null; }
  if (!bytes || bytes.length !== 32) throw new HttpErr(412, "KYC_KEY harus 32 byte dalam base64.");
  const key = await crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
  kycKeyCache = {raw, key};
  return key;
}
const kycAad = (uid, f) => te.encode("kycx:" + uid + ":" + f);
async function kycOpen(env, uid, f, c) {
  const key = await kycKey(env), all = unb64std(String(c || ""));
  if (all.length < 29) throw new Error("data rusak");
  return new Uint8Array(await crypto.subtle.decrypt({name: "AES-GCM", iv: all.subarray(0, 12), additionalData: kycAad(uid, f)}, key, all.subarray(12)));
}
// Enkripsi lalu langsung dibuka lagi untuk memastikan hasilnya benar sebelum disimpan (atau sebelum data lama dihapus).
async function kycSeal(env, uid, f, bytes) {
  const key = await kycKey(env), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({name: "AES-GCM", iv, additionalData: kycAad(uid, f)}, key, bytes));
  const out = new Uint8Array(12 + ct.length); out.set(iv, 0); out.set(ct, 12);
  const c = b64std(out);
  if ((await kycOpen(env, uid, f, c)).length !== bytes.length) throw new Error("uji enkripsi gagal");
  return c;
}
// "data:image/jpeg;base64,XXXX" -> {m, bytes}. ketat = foto baru dari aplikasi: wajib JPEG sungguhan.
function kycParse(d, ketat) {
  if (typeof d !== "string" || d.length > KYC_MAX) return null;
  const m = /^data:(image\/[a-z0-9.+-]{2,20});base64,([A-Za-z0-9+/=]+)$/.exec(d);
  if (!m || (ketat && m[1] !== "image/jpeg")) return null;
  let bytes; try { bytes = unb64std(m[2]); } catch (_) { return null; }
  if (ketat && !(bytes.length > 100 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)) return null;
  return {m: m[1], bytes};
}
// Pindahkan satu dokumen lama kyc/{uid} (teks biasa) menjadi sandi, lalu hapus yang lama dalam satu commit (atomik).
// Foto yang sudah ada di kycx tidak ditimpa. Bila enkripsi gagal, data lama tidak dihapus.
async function kycMigrasiSatu(env, uid) {
  const lama = await getDoc(env, "kyc/" + uid);
  if (!lama) return false;
  const writes = [], now = Date.now();
  for (const f of KYC_FILE) {
    const raw = lama.data[f];
    if (typeof raw !== "string" || !raw) continue;
    if (await getDoc(env, `kycx/${uid}/f/${f}`)) continue;
    const p = kycParse(raw, false);
    if (!p) { console.error("kyc tidak valid, dilewati", uid, f); continue; }
    writes.push(writeSet(env, `kycx/${uid}/f/${f}`, {v: 1, m: p.m, c: await kycSeal(env, uid, f, p.bytes), at: typeof lama.data.at === "number" ? lama.data.at : now}));
  }
  writes.push({delete: `${root(env)}/kyc/${uid}`});
  await api(env, ":commit", {writes});
  return true;
}
// Dipanggil cron tiap 5 menit: memigrasi sedikit demi sedikit dokumen lama sampai koleksi kyc kosong.
async function migrasiKyc(env) {
  if (!env.KYC_KEY) return {n: 0};
  const rows = await api(env, ":runQuery", {structuredQuery: {from: [{collectionId: "kyc"}], select: {fields: [{fieldPath: "__name__"}]}, limit: 4}});
  let n = 0;
  for (const r of rows) {
    if (!r.document) continue;
    const id = idOf(r.document.name);
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) continue;
    try { if (await kycMigrasiSatu(env, id)) n++; } catch (e) { console.error("migrasiKyc", id, e); }
  }
  return {n};
}

// ---------- POST /kyc/kirim {f: "ktp"|"selfie", d: "data:image/jpeg;base64,..."} (pengguna yang masuk) ----------
async function kycKirim(env, req) {
  const uid = await authUid(env, req);
  if (Number(req.headers.get("Content-Length") || 0) > KYC_MAX + 2000) throw new HttpErr(413, "Foto terlalu besar.");
  const b = await req.json().catch(() => ({}));
  const f = String(b.f || "");
  if (!KYC_FILE.includes(f)) throw new HttpErr(400, "Jenis foto tidak valid.");
  const p = kycParse(b.d, true);
  if (!p) throw new HttpErr(400, "Foto tidak valid. Gunakan foto JPEG yang lebih kecil.");
  const us = await getDoc(env, "users/" + uid);
  if (us && us.data.ktp === "disetujui") throw new HttpErr(409, "KTP sudah disetujui. Foto tidak bisa diganti.");
  const c = await kycSeal(env, uid, f, p.bytes);
  await setDoc(env, `kycx/${uid}/f/${f}`, {v: 1, m: p.m, c, at: Date.now()});
  try { await kycMigrasiSatu(env, uid); } catch (e) { console.error("kyc migrasi", e); } // buang sisa foto lama (teks biasa) bila ada
  return {ok: true};
}

// ---------- POST /admin/kyc/lihat {uid, f} (admin) ----------
async function kycLihat(env, req) {
  const admin = await cekAdmin(env, req, true);
  const b = await req.json().catch(() => ({}));
  const uid = String(b.uid || ""), f = String(b.f || "");
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid) || !KYC_FILE.includes(f)) throw new HttpErr(400, "Permintaan tidak valid.");
  try {
    await setDoc(env, "auditadmin/" + Date.now() + "_" + admin.slice(0, 6) + "_kyc" + f[0],
      {admin, aksi: "/admin/kyc/lihat", target: uid, foto: f, ip: req.headers.get("CF-Connecting-IP") || "", at: Date.now()});
  } catch (e) { console.error("audit kyc", e); throw new HttpErr(503, "Pencatatan audit gagal. Coba lagi."); }
  const d = await getDoc(env, `kycx/${uid}/f/${f}`);
  if (d) {
    let bytes;
    try { bytes = await kycOpen(env, uid, f, d.data.c); }
    catch (e) { console.error("kyc buka", uid, f, e); throw new HttpErr(500, "Foto tidak bisa dibuka (kunci tidak cocok atau data rusak)."); }
    const m = /^image\/[a-z0-9.+-]{2,20}$/.test(String(d.data.m)) ? d.data.m : "image/jpeg";
    return {d: "data:" + m + ";base64," + b64std(bytes)};
  }
  const lama = await getDoc(env, "kyc/" + uid); // data lama yang belum dimigrasi
  const raw = lama && lama.data[f];
  if (typeof raw === "string" && kycParse(raw, false)) return {d: raw};
  throw new HttpErr(404, "Foto tidak ditemukan.");
}

/* ===== REFUND OTOMATIS KE SALDO ===== */
const RF_BANTAH = 24 * 3600000, RF_TUNGGU = 3 * 864e5;
const bolehAuto = (o) => o.st === "diterima" && o.pay === "lunas" && !["saldo", "dicairkan"].includes(o.cair) && !(o.kc > 0) &&
  (o.via === "gateway" || o.pw === true) && !String(o.catatan || "").startsWith("Pesanan: ") && !idAntar(o);
async function adaLaporan(env, oid) {
  const ids = [String(oid), Number(oid)].filter((x) => x === String(oid) || Number.isFinite(x));
  return (await query(env, "laporan", [["oid", "IN", ids]])).some((d) => d.data.st !== "selesai");
}
/* true = saldo pencari bertambah; false = perlu keputusan admin */
async function keSaldo(env, oid) {
  if (await adaLaporan(env, oid)) return false;
  let ok = false;
  await runTx(env, async (t) => {
    ok = false;
    const pp = "pesanan/" + oid, p = await t.get(pp), m = await t.get("refundminta/" + oid);
    const o = p && p.data;
    if (!o || !bolehAuto(o) || (m && m.data.st === "bantah")) return;
    const rf = "dompet/" + o.cus, d = await t.get(rf), jml = o.h - (o.pot || 0), now = Date.now(), mid = "f_" + oid;
    if (!Number.isInteger(jml) || jml < 1) return;
    t.update(pp, {st: "dibatalkan", pay: "refund", trf: now, rfAuto: true}, ["lp"]);
    t.set("mutasi/" + mid, {uid: o.cus, j: "balik", d: jml, k: ("Refund: " + o.jn).slice(0, 100), ref: String(oid), at: now});
    if (d) t.update(rf, {s: d.data.s + jml, lm: mid, at: now});
    else t.set(rf, {s: jml, lm: mid, at: now});
    if (m) t.update("refundminta/" + oid, {st: "selesai"});
    ok = true;
  });
  return ok;
}
async function rfKonteks(env, req) {
  const uid = await authUid(env, req);
  const b = await req.json().catch(() => ({}));
  const oid = String(b.oid || "");
  if (!/^[A-Za-z0-9_-]{1,60}$/.test(oid)) throw new HttpErr(400, "ID pesanan tidak valid.");
  const p = await getDoc(env, "pesanan/" + oid);
  if (!p) throw new HttpErr(404, "Pesanan tidak ditemukan.");
  const o = p.data;
  if (o.cus !== uid && o.pen !== uid) throw new HttpErr(403, "Bukan pesanan Anda.");
  if (o.st !== "diterima" || o.pay !== "lunas") throw new HttpErr(409, "Hanya pesanan lunas yang belum selesai.");
  return {uid, oid, o};
}
async function refundMinta(env, req) {
  const {uid, oid, o} = await rfKonteks(env, req);
  if (o.pen === uid) {
    if (await keSaldo(env, oid)) return {ok: true, langsung: true};
  } else if (!(o.ta && Date.now() > o.ta + RF_TUNGGU)) {
    throw new HttpErr(409, "Refund bisa diminta 3 hari setelah pesanan diterima.");
  }
  const lama = await getDoc(env, "refundminta/" + oid);
  if (!lama) await setDoc(env, "refundminta/" + oid, {st: o.pen !== uid && bolehAuto(o) ? "tunggu" : "admin", at: Date.now()});
  await updateDoc(env, "pesanan/" + oid, {rf: "diminta"});
  return {ok: true, otomatis: o.pen !== uid && bolehAuto(o)};
}
async function refundBantah(env, req) {
  const {uid, oid, o} = await rfKonteks(env, req);
  if (o.pen !== uid) throw new HttpErr(403, "Khusus penyedia.");
  const m = await getDoc(env, "refundminta/" + oid);
  if (!m || m.data.st !== "tunggu") throw new HttpErr(409, "Tidak ada permintaan yang bisa dibantah.");
  await updateDoc(env, "refundminta/" + oid, {st: "bantah"});
  await updateDoc(env, "pesanan/" + oid, {rfBantah: true});
  return {ok: true};
}
async function refundOtomatis(env) {
  for (const m of await query(env, "refundminta", [["st", "EQUAL", "tunggu"]])) {
    if (Date.now() < m.data.at + RF_BANTAH) continue;
    try {
      if (!(await keSaldo(env, m.id))) await updateDoc(env, "refundminta/" + m.id, {st: "admin"});
    } catch (e) {
      console.error("refundOtomatis", m.id, e);
    }
  }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), cors = corsHeaders(env, req);
    if (req.method === "OPTIONS") return new Response(null, {status: 204, headers: cors});
    try {
      if (req.method === "POST" && url.pathname === "/buat-transaksi") return reply(await buat(env, req), 200, cors);
      if (req.method === "POST" && url.pathname === "/webhook") return await webhook(env, req);
      if (req.method === "POST" && url.pathname === "/antar/buat-transaksi") return reply(await antarBuat(env, req), 200, cors);
      if (req.method === "POST" && url.pathname === "/antar/sendiri") return reply(await antarSendiri(env, req), 200, cors);
      if (req.method === "POST" && url.pathname === "/antar/kode") return reply(await antarKode(env, req), 200, cors);
      if (req.method === "POST" && url.pathname === "/antar/serah") return reply(await antarSerah(env, req), 200, cors);
      if (req.method === "POST" && url.pathname === "/refund/minta") return reply(await refundMinta(env, req), 200, cors);
      if (req.method === "POST" && url.pathname === "/refund/bantah") return reply(await refundBantah(env, req), 200, cors);
      if (req.method === "POST" && url.pathname === "/refund") return reply(await refund(env, req), 200, cors);
      if (req.method === "POST" && url.pathname === "/pin/status") return reply(await pinStatus(env, req), 200, cors);
      if (req.method === "POST" && url.pathname === "/pin/atur") return reply(await pinAtur(env, req), 200, cors);
      if (req.method === "POST" && url.pathname === "/pin/ubah") return reply(await pinUbah(env, req), 200, cors);
      if (req.method === "POST" && url.pathname === "/pin/reset") return reply(await pinReset(env, req), 200, cors);
      if (req.method === "POST" && url.pathname === "/rekening") return reply(await rekening(env, req), 200, cors);
      if (req.method === "POST" && url.pathname === "/tarik") return reply(await tarik(env, req), 200, cors);
      if (req.method === "POST" && url.pathname === "/isi-saldo") return reply(await isiSaldo(env, req), 200, cors);
      if (req.method === "POST" && url.pathname === "/admin/2fa/status") return reply(await admin2faStatus(env, req), 200, cors);
      if (req.method === "POST" && url.pathname === "/admin/2fa/mulai") return reply(await admin2faMulai(env, req), 200, cors);
      if (req.method === "POST" && url.pathname === "/admin/2fa/aktifkan") return reply(await admin2faAktifkan(env, req), 200, cors);
      if (req.method === "POST" && url.pathname === "/admin/2fa/verifikasi") return reply(await admin2faVerifikasi(env, req), 200, cors);
      if (req.method === "POST" && url.pathname === "/admin/2fa/lanjut") return reply(await admin2faLanjut(env, req), 200, cors);
      if (req.method === "POST" && url.pathname === "/2fa/status") return reply(await otpStatus(env, req), 200, cors);
      if (req.method === "POST" && url.pathname === "/2fa/kirim") return reply(await otpKirim(env, req), 200, cors);
      if (req.method === "POST" && url.pathname === "/2fa/verifikasi") return reply(await otpVerifikasi(env, req), 200, cors);
      if (req.method === "POST" && url.pathname === "/kyc/kirim") return reply(await kycKirim(env, req), 200, cors);
      if (req.method === "POST" && url.pathname === "/admin/kyc/lihat") return reply(await kycLihat(env, req), 200, cors);
      if (req.method === "GET" && url.pathname === "/") return reply("Serba Jasa pay: aktif v2", 200);
      return reply({error: "Tidak ditemukan"}, 404, cors);
    } catch (e) {
      if (e instanceof HttpErr) return reply({error: e.message, ...(e.field ? {field: e.field} : {})}, e.status, cors);
      console.error(url.pathname, e);
      return reply(url.pathname === "/webhook" ? "error" : {error: "Server pembayaran error."}, 500, cors);
    }
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(event.cron === "0 20 * * *"
      ? bersihkanAkunHapus(env).catch((e) => console.error("bersihkanAkunHapus", e)).then(() => sapuHarian(env)).catch((e) => console.error("sapuHarian", e)).then(() => bersihkanChat(env)).catch((e) => console.error("bersihkanChat", e))
      : refundOtomatis(env).catch((e) => console.error("refundOtomatis", e)).then(() => lepasOtomatis(env)).catch((e) => console.error("lepasOtomatis", e)).then(() => migrasiKyc(env)).catch((e) => console.error("migrasiKyc", e)));
  },
};
// SELESAI pay v2
