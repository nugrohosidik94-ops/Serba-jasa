/* ===== PATCH: BIAYA TRANSFER PENARIKAN DIBEBANKAN KE PENGGUNA (PENYEDIA) =====
   Pasang sebagai script TERAKHIR, sebelum </body>, di index.html DAN admin.html:
   <script src="patch-biaya-tarik.js"></script>

   Cara kerja:
   - Pengguna menarik "jumlah" (saldo dikurangi penuh oleh Worker seperti sekarang).
   - Biaya transfer = tarif bank tujuan (tabel di bawah). Pengguna menerima jumlah - biaya.
   - Admin melihat nominal bersih yang harus ditransfer di kartu penarikan.
   - Tarif 0 jika bank tujuan sama dengan bank rekening admin (CFG.bank), karena transfer sesama bank gratis.

   UBAH TARIF DI SINI: isi SJ_FEE.def (tarif umum) dan SJ_FEE.bank (pengecualian per bank).
   Nama bank ditulis huruf kecil tanpa spasi, contoh: bca, bri, bni, mandiri, bsi, cimbniaga, permata, btn.
   Contoh pengecualian: SJ_FEE.bank = { bsi: 0, mandiri: 6500 }
*/
(function () {
  "use strict";
  var T = function (f) { try { return f(); } catch (e) { console.error(e); } };

  window.SJ_FEE = window.SJ_FEE || { def: 2500, bank: {} };

  var key = function (n) {
    return String(n || "").toLowerCase().replace(/^ke\s+/, "").replace(/^bank\s+/, "").replace(/[^a-z0-9]/g, "");
  };
  window.sjFee = function (bankName) {
    var k = key(bankName);
    if (typeof CFG !== "undefined" && CFG && CFG.bank && key(CFG.bank) === k) return 0;
    var v = SJ_FEE.bank[k];
    return v != null ? v : SJ_FEE.def;
  };
  var userBank = function () { return String((UD && UD.rek) || "").split("|")[0].trim(); };

  /* ---------- teks lama "tanpa potongan biaya transfer" diganti ---------- */
  var BARU = " Biaya transfer bank dibebankan ke penyedia dan dipotong dari jumlah yang ditarik; nominalnya ditampilkan sebelum konfirmasi.";
  var fixTxt = function (h) {
    if (typeof h !== "string") return h;
    return h.replace(/[^.<>]*tanpa potongan biaya transfer bank[^.<>]*\./gi, BARU);
  };
  ["rekForm", "saldoUI", "dompetView", "alur"].forEach(function (n) {
    T(function () {
      var f = window[n];
      if (typeof f !== "function") return;
      window[n] = function () { return fixTxt(f.apply(this, arguments)); };
    });
  });

  /* ---------- pratinjau biaya di form tarik saldo ---------- */
  window.pgFee = function () {
    var el = document.getElementById("tj"), box = document.getElementById("tjinfo");
    if (!el || !box) return;
    var v = Math.round(+el.value) || 0, b = userBank(), fee = sjFee(b);
    if (!UD || !UD.rek) { box.textContent = ""; return; }
    box.innerHTML = "Biaya transfer ke " + esc(b || "bank") + ": <b>" + rp(fee) + "</b>" +
      (v > 0 ? " · Anda menerima: <b>" + rp(Math.max(0, v - fee)) + "</b>" : "");
  };
  var _dv = window.dompetView;
  if (typeof _dv === "function") {
    window.dompetView = function () {
      var h = _dv.apply(this, arguments);
      if (typeof h !== "string") return h;
      return h.replace(/<input id="tj"([^>]*)>/, function (m, a) {
        return '<input id="tj" oninput="pgFee()"' + a + '><div class="mute" id="tjinfo" style="margin:-4px 0 8px">' +
          (UD && UD.rek ? "Biaya transfer ke " + esc(userBank() || "bank") + ": <b>" + rp(sjFee(userBank())) + "</b>" : "") + "</div>";
      });
    };
  }

  /* ---------- tarik saldo: konfirmasi menampilkan biaya dan jumlah bersih ---------- */
  window.tarikDompet = async function () {
    var v = Math.round(+($("#tj") ? $("#tj").value : 0));
    if (!UD.rek) { toast("Isi rekening penarikan dulu"); return; }
    var p = String(UD.rek).split("|");
    if (p.length >= 3 && !namaRekOk(p[2], UD.nama)) { notifRek(p[2]); return; }
    if (!(v >= 10000)) { toast("Minimal penarikan Rp10.000"); return; }
    if (v > (DP.s || 0)) { toast("Melebihi saldo dompet"); return; }
    var bank = p[0].trim(), fee = sjFee(bank), net = v - fee;
    if (net <= 0) { toast("Jumlah penarikan harus lebih besar dari biaya transfer " + rp(fee)); return; }
    if (!confirm("Tarik " + rp(v) + " ke " + bank + "?\n\nBiaya transfer bank: " + rp(fee) + " (dibebankan ke Anda)\nJumlah yang Anda terima: " + rp(net) + "\n\nSaldo dikurangi " + rp(v) + " sekarang dan admin akan mengirim dana ke rekening Anda.")) return;
    if (!bankOkC(bank)) { toast("Penarikan hanya ke rekening bank. Ganti rekening Anda ke rekening bank dulu."); return; }
    if (_pinBusy) return;
    _pinBusy = true;
    try {
      var pin = await mintaPin("Konfirmasi penarikan " + rp(v) + " (diterima " + rp(net) + " setelah biaya transfer).");
      if (!pin) return;
      await panggilGw("/tarik", { jumlah: v, pin: pin });
      toast("Penarikan diajukan ✓ Anda akan menerima " + rp(net));
    } catch (e) { pinErr(e); } finally { _pinBusy = false; }
  };

  /* ---------- admin: tampilkan biaya dan nominal bersih di kartu penarikan ---------- */
  var _bv = window.bayarView2;
  if (typeof _bv === "function") {
    window.bayarView2 = function () {
      var h = _bv.apply(this, arguments);
      if (typeof h !== "string") return h;
      (TP || []).filter(function (x) { return x.st === "menunggu"; }).forEach(function (x) {
        var i = h.indexOf("tarikKirim('" + x.id + "',1)");
        if (i < 0) return;
        var t = h.lastIndexOf("Tujuan:", i);
        if (t < 0) return;
        var e = h.indexOf("</div>", t);
        if (e < 0) return;
        e += 6;
        var fee = sjFee(String(x.tujuan || "").split("|")[0]), net = Math.max(0, (x.jumlah || 0) - fee);
        var ins = '<div style="margin:6px 0;padding:8px 10px;border-radius:10px;background:var(--tagbg)"><div class="row"><span>Biaya transfer (ditanggung penarik)</span><b>- ' + rp(fee) + '</b></div><div class="row"><span><b>Transfer ke penarik</b></span><b class="price">' + rp(net) + "</b></div></div>";
        h = h.slice(0, e) + ins + h.slice(e);
      });
      return h;
    };
  }
  var _tk = window.tarikKirim;
  if (typeof _tk === "function") {
    window.tarikKirim = function (id, ok) {
      if (ok) {
        var x = (TP || []).find(function (v) { return v.id === id; });
        if (x) {
          var fee = sjFee(String(x.tujuan || "").split("|")[0]), net = Math.max(0, (x.jumlah || 0) - fee), oc = window.confirm;
          window.confirm = function () {
            window.confirm = oc;
            return oc("Pastikan " + rp(net) + " (jumlah " + rp(x.jumlah) + " dikurangi biaya transfer " + rp(fee) + ") sudah dikirim ke " + x.tujuan + ". Lanjutkan?");
          };
        }
      }
      return _tk.apply(this, arguments);
    };
  }

  T(function () { render(); });
})();
