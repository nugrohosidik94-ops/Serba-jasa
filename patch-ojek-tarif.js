/* SERBA JASA - Ojek tahap 1: isian tarif dan kendaraan di form "Tambah jasa". Idempotent.
   Tidak menambah kolom baru di database: jenis kendaraan dan plat disimpan di awal deskripsi,
   jadi firestore.rules tidak perlu diubah. Muat SETELAH patch-ojek-delivery.js. */
(function () {
  "use strict";
  try {
    if (window.__ojekTarif) return;
    window.__ojekTarif = true;
    var q = function (s) { return document.querySelector(s); };
    var nilai = function (s) { var e = q(s); return e ? String(e.value || "").trim() : ""; };
    var aktif = function () { var k = q("#fk"); return !!k && k.value === "Ojek"; };

    var teks = {
      fn: ["Nama layanan, mis. Ojek motor area Magelang kota"],
      fh: ["Tarif dasar / minimum per perjalanan (Rp)"],
      fb: ["Tarif per km (Rp)"]
    };
    function ganti(id, ojek) {
      var e = q("#" + id);
      if (!e) return;
      if (e.dataset.asli === undefined) e.dataset.asli = e.getAttribute("placeholder") || "";
      e.setAttribute("placeholder", ojek ? teks[id][0] : e.dataset.asli);
    }

    function terap() {
      var ojek = aktif(), blok = q("#ojx");
      ["fn", "fh", "fb"].forEach(function (id) { ganti(id, ojek); });
      if (ojek && !blok) {
        var fl = q("#fl");
        if (!fl) return;
        fl.insertAdjacentHTML("beforebegin",
          '<div id="ojx"><select id="okd"><option>Motor</option><option>Mobil</option></select>' +
          '<input id="opl" maxlength="12" autocapitalize="characters" placeholder="Plat nomor, mis. AB 1234 XY">' +
          '<div class="mute" style="margin:-4px 0 10px">Tarif dasar berlaku sebagai tarif minimum. Jarak dihitung dari titik jemput.</div></div>');
      } else if (!ojek && blok) {
        blok.remove();
      }
    }

    document.addEventListener("change", function (e) {
      if (e.target && e.target.id === "fk") terap();
    });

    if (typeof tambahView === "function") {
      var _tv = tambahView;
      tambahView = function () {
        setTimeout(terap, 0);
        return _tv.apply(this, arguments);
      };
    }

    if (typeof simpanJasa === "function") {
      var _sj = simpanJasa;
      simpanJasa = async function () {
        var asli = null;
        if (aktif()) {
          var plat = nilai("#opl").toUpperCase().replace(/\s+/g, " ");
          if (plat.length < 4) { toast("Isi plat nomor kendaraan"); return; }
          var d = q("#fd");
          asli = d ? d.value : "";
          if (d) d.value = ((nilai("#okd") || "Motor") + " · " + plat + (asli.trim() ? " · " + asli.trim() : "")).slice(0, 300);
        }
        try {
          return await _sj.apply(this, arguments);
        } finally {
          if (asli !== null) { var d2 = q("#fd"); if (d2) d2.value = asli; }
        }
      };
    }
  } catch (e) { console.warn("patch-ojek-tarif", e); }
})();
