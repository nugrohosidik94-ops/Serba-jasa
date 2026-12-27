/* SERBA JASA - tahap 3: mode Libur dan penalti pesanan kedaluwarsa */
(function () {
  "use strict";
  var LIBUR = {}, PEN = {}, lepas = [], sibuk = false;
  var diturunkan = function (uid) { return (PEN[uid] && PEN[uid].sampai > Date.now()) || LIBUR[uid] ? 1 : 0; };

  auth.onAuthStateChanged(function (u) {
    lepas.forEach(function (f) { f(); });
    lepas = []; LIBUR = {}; PEN = {};
    if (!u) return;
    lepas.push(db.collection("libur").onSnapshot(function (s) {
      LIBUR = {}; s.docs.forEach(function (d) { LIBUR[d.id] = true; }); soft();
    }, function () {}));
    lepas.push(db.collection("penalti").onSnapshot(function (s) {
      PEN = {}; s.docs.forEach(function (d) { PEN[d.id] = d.data(); }); soft();
    }, function () {}));
  });

  window.gantiLibur = async function () {
    if (sibuk) return;
    sibuk = true;
    try {
      var ref = db.doc("libur/" + U.uid);
      if (LIBUR[U.uid]) { await ref.delete(); toast("Anda tersedia lagi"); }
      else { await ref.set({ at: Date.now() }); toast("Mode libur aktif. Jasa Anda tidak bisa dipesan."); }
    } catch (e) { toast(err(e)); }
    sibuk = false;
  };

  function kartuLibur() {
    var l = LIBUR[U.uid];
    return '<div class="card"><div class="in"><div class="row"><div><b>' + (l ? "Sedang libur" : "Tersedia") +
      '</b><div class="mute">' + (l ? "Pesanan baru tidak bisa masuk" : "Menerima pesanan baru") +
      '</div></div><button class="btn s ' + (l ? "y" : "o") + '" onclick="gantiLibur()">' +
      (l ? "Aktif lagi" : "Libur") + "</button></div></div></div>";
  }

  /* Tombol yang sama di Beranda dan Jasa saya penyedia (tab Masuk kini ada di dalam Menu) */
  var _view = view;
  view = function () {
    var h = _view.apply(this, arguments);
    var lapis = S.det || S.form || S.room || S.omap || S.loc || S.rev || S.lap || S.trk || S.lb || S.lapa || S.pw || S.ep || S.set || S.cat;
    if (U && UD && S.role === "p" && (S.tab === "home" || S.tab === "jasa") && !lapis && typeof h === "string") return kartuLibur() + h;
    return h;
  };

  /* Tombol dan peringatan di tab Masuk */
  var _masuk = masukBaru;
  masukBaru = function () {
    var p = PEN[U.uid], atas = kartuLibur();
    if (p && p.n) atas += '<div class="nt">⚠️ ' + p.n + " pesanan kedaluwarsa dalam 30 hari. " +
      (p.sampai > Date.now()
        ? "Urutan jasa Anda diturunkan sampai " + new Date(p.sampai).toLocaleDateString("id-ID") + "."
        : "Setelah 3 kali, urutan jasa diturunkan 7 hari.") + "</div>";
    return atas + _masuk.apply(this, arguments);
  };

  /* Label libur pada kartu dan halaman jasa */
  var _card = card;
  card = function (j) {
    var h = _card(j);
    return LIBUR[j.uid] ? h.replace('<div class="in">', '<div class="in"><span class="tag">Sedang libur</span> ') : h;
  };
  var _detail = detailView;
  detailView = function (j) {
    return (LIBUR[j.uid] ? '<div class="nt">Penyedia sedang libur dan belum bisa dipesan.</div>' : "") + _detail(j);
  };
  var _pesan = pesan;
  pesan = function (id) {
    var j = jb(id);
    if (j && LIBUR[j.uid]) { toast("Penyedia sedang libur"); return; }
    return _pesan(id);
  };

  /* Yang libur atau kena penalti pindah ke bawah daftar */
  var _render = render;
  render = function () {
    J.sort(function (a, b) { return diturunkan(a.uid) - diturunkan(b.uid) || b.at - a.at; });
    _render();
  };
  render();
})();
