/*! TryOut SKD CPNS 2026: aplikasi (tanpa framework, tanpa build). Data di data.js, penilaian di core.js. */
(function () {
  'use strict';
  var D = window.SKD_DATA, Q = D.questions, M = D.meta, C = window.SKDCore;

  /* ---------- util ---------- */
  var K = { hist: 'skd2026.history.v1', active: 'skd2026.active.v1', name: 'skd2026.name', theme: 'skd2026.theme' };
  var mem = {}, canPersist = true;
  var store = {
    get: function (k, d) {
      try { var v = localStorage.getItem(k); if (v !== null) return JSON.parse(v); }
      catch (e) { canPersist = false; }
      return (k in mem) ? mem[k] : d;
    },
    set: function (k, v) { mem[k] = v; try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { canPersist = false; } },
    del: function (k) { delete mem[k]; try { localStorage.removeItem(k); } catch (e) {} }
  };
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmtDate(ms) { return new Date(ms).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
  function letter(i) { return 'ABCDE'.charAt(i); }
  function dur(sec) { var m = Math.floor(sec / 60), s = sec % 60; return m + ' mnt ' + (s < 10 ? '0' : '') + s + ' dtk'; }
  function pct(a, b) { return b ? Math.round(a / b * 100) : 0; }
  var app = $('#app');

  var history = store.get(K.hist, []);
  if (!Array.isArray(history)) history = [];
  var active = store.get(K.active, null);
  var timer = null, navOpen = false, lastFocus = null;
  var rev = { id: null, filter: 'all' };

  function saveHistory() { store.set(K.hist, history); }
  function saveActive() { if (active) store.set(K.active, active); }
  function modeLabel(id) { return (C.MODES[id] || C.MODES.full).label; }

  /* ---------- tema ---------- */
  function effectiveTheme() {
    return document.documentElement.getAttribute('data-theme') ||
      (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  }
  $('#themeBtn').addEventListener('click', function () {
    var t = effectiveTheme() === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem(K.theme, t); } catch (e) {}
  });

  /* ---------- toast & modal ---------- */
  function toast(msg) {
    var t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
    $('#toastRoot').replaceChildren(t); setTimeout(function () { t.remove(); }, 4200);
  }
  function openModal(html) {
    lastFocus = document.activeElement;
    $('#modalRoot').innerHTML = '<div class="modal-bg" data-act="modal-bg"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="mt">' + html + '</div></div>';
    var b = $('#modalRoot .modal .btn-primary') || $('#modalRoot .modal .btn'); if (b) b.focus();
  }
  function closeModal() {
    if (!$('#modalRoot').firstChild) return;
    $('#modalRoot').innerHTML = '';
    if (lastFocus && lastFocus.focus && document.contains(lastFocus)) lastFocus.focus();
  }
  function confirmBox(title, body, yesAct, yesLabel, data) {
    openModal('<h2 id="mt">' + esc(title) + '</h2><p class="muted">' + body + '</p><div class="acts">' +
      '<button class="btn" data-act="cancel">Batal</button>' +
      '<button class="btn btn-danger" data-act="' + yesAct + '"' + (data ? ' data-id="' + esc(data) + '"' : '') + '>' + esc(yesLabel) + '</button></div>');
  }

  /* ---------- routing ---------- */
  function parse() {
    var h = location.hash.replace(/^#\/?/, '');
    var p = h.split('/');
    return { path: p[0] || '', args: p.slice(1) };
  }
  function route() {
    stopTimer(); closeModal(); navOpen = false;
    window.onbeforeunload = null;
    var r = parse();
    document.body.dataset.view = r.path === 'tes' ? 'cat' : 'page';
    $$('.nav a').forEach(function (a) {
      var on = (a.dataset.nav === 'home' && r.path === '') || a.dataset.nav === r.path;
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    window.scrollTo(0, 0);
    switch (r.path) {
      case 'mulai': return viewStart(r.args[0]);
      case 'tes': return viewCat();
      case 'hasil': return viewResult(r.args[0]);
      case 'pembahasan': return viewReview(r.args[0], r.args[1]);
      case 'riwayat': return viewHistory();
      default: return viewHome();
    }
  }
  window.addEventListener('hashchange', route);

  /* ---------- siklus tryout ---------- */
  function startAttempt(modeId, name, timed) {
    var mode = C.MODES[modeId], now = Date.now();
    active = {
      id: 't' + now.toString(36), mode: modeId, name: name || 'Peserta', startedAt: now, timed: timed,
      limitSec: timed ? mode.minutes * 60 : null, deadline: timed ? now + mode.minutes * 60000 : null,
      qNos: C.numbersFor(modeId, Q), answers: {}, flags: [], cur: 0
    };
    saveActive(); location.hash = '#/tes';
  }
  function finishAttempt(auto) {
    var a = active; if (!a) return null;
    stopTimer();
    var end = a.deadline ? Math.min(Date.now(), a.deadline) : Date.now();
    a.endedAt = end; a.usedSec = Math.max(0, Math.round((end - a.startedAt) / 1000));
    a.summary = C.score(Q, a.qNos, a.answers); a.auto = !!auto;
    delete a.cur;
    history.unshift(a); saveHistory();
    active = null; store.del(K.active);
    return a;
  }
  function settleExpired() {
    if (active && active.timed && Date.now() >= active.deadline) {
      var a = finishAttempt(true);
      if (a) toast('Waktu tryout sebelumnya habis. Jawabanmu sudah dikumpulkan otomatis.');
    }
  }

  /* ---------- potongan HTML bersama ---------- */
  function stemHTML(q) {
    var passage = /^Bacalah/.test(q.stem[0].x || '') && q.stem.length > 1;
    return q.stem.map(function (b, i) {
      if (b.t === 'ul') return '<ul>' + b.items.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>';
      return '<p' + (passage && i === 1 ? ' class="passage"' : '') + '>' + b.x + '</p>';
    }).join('');
  }
  function figHTML(q) {
    return q.fig ? '<figure class="figure"><img src="' + q.fig.stem + '" alt="' + esc(q.fig.alt) + '"></figure>' : '';
  }
  function optBody(q, i) {
    if (q.fig) return '<span class="spr" role="img" aria-label="Pilihan ' + letter(i) + '" style="background-image:url(' + q.fig.opts + ');background-position:' + (i * 25) + '% 0"></span>';
    return '<span class="otext">' + q.opts[i] + '</span>';
  }
  function optsTest(q, sel) {
    var h = '';
    for (var i = 0; i < 5; i++) {
      h += '<label class="opt' + (sel === i ? ' on' : '') + '"><input type="radio" name="opt" value="' + i + '"' + (sel === i ? ' checked' : '') + '>' +
        '<span class="bubble">' + letter(i) + '</span>' + optBody(q, i) + '</label>';
    }
    return h;
  }
  function optsReview(q, sel) {
    var h = '';
    for (var i = 0; i < 5; i++) {
      var isKey = i === q.key, mine = sel === i;
      var cls = 'opt static' + (isKey ? ' key' : '') + (mine ? ' mine' : '') + (mine && !isKey ? ' wrong' : '');
      var tags = '';
      if (q.sub === 'TKP') tags += '<span class="w w' + q.w[i] + '" title="Bobot ' + q.w[i] + '">' + q.w[i] + '</span>';
      if (mine) tags += '<span class="chip">Pilihanmu</span>';
      if (isKey && q.sub !== 'TKP') tags += '<span class="chip ok">Kunci</span>';
      h += '<div class="' + cls + '"><span class="bubble">' + letter(i) + '</span>' + optBody(q, i) + (tags ? '<span class="tag">' + tags + '</span>' : '') + '</div>';
    }
    return h;
  }
  function aspLabel(q) { return (q.group ? q.group + ': ' : '') + q.aspect; }
  function groupsOf(a, positions) {
    var out = [];
    C.SUBS.forEach(function (s) {
      var ps = positions.filter(function (i) { return Q[a.qNos[i] - 1].sub === s; });
      if (ps.length) out.push({ sub: s, ps: ps });
    });
    return out;
  }

  /* ---------- BERANDA ---------- */
  function viewHome() {
    settleExpired();
    var cells = Q.map(function (q) { return '<span class="' + q.sub + '">' + q.no + '</span>'; }).join('');
    var modes = ['full', 'TWK', 'TIU', 'TKP'].map(function (id) {
      var m = C.MODES[id];
      if (id === 'full') return '<div class="mode full"><span class="big num">110 soal</span><h3>Simulasi penuh</h3>' +
        '<p class="meta">TWK, TIU, dan TKP dalam satu timer 100 menit, persis seperti CAT. Kamu bebas berpindah nomor.</p>' +
        '<a class="btn" href="#/mulai/full">Mulai simulasi</a></div>';
      var n = M.count[id];
      return '<div class="mode ' + id + '"><h3>' + id + '</h3><p class="meta">' + C.SUBNAME[id] + '</p>' +
        '<p class="meta"><b class="num">' + n + ' soal</b> dalam ' + m.minutes + ' menit. Ambang batas ' + M.pass[id] + '.</p>' +
        '<a class="btn" href="#/mulai/' + id + '">Latihan ' + id + '</a></div>';
    }).join('');
    var banner = '';
    if (active) {
      var done = Object.keys(active.answers).length;
      banner = '<div class="banner" role="status"><div><strong>Ada tryout yang belum selesai</strong>' + esc(modeLabel(active.mode)) +
        ', ' + done + ' dari ' + active.qNos.length + ' soal terjawab.' + (active.timed ? ' Waktu tetap berjalan sampai habis.' : '') + '</div>' +
        '<div class="cta"><a class="btn btn-primary" href="#/tes">Lanjutkan</a><button class="btn" data-act="discard-active">Hapus</button></div></div>';
    }
    var recent = '';
    if (history.length) {
      recent = '<section class="section"><h2>Terakhir dikerjakan</h2><div class="recent" style="margin-top:14px">' +
        history.slice(0, 3).map(function (a) {
          var s = a.summary;
          return '<a href="#/hasil/' + a.id + '"><span class="chip ' + (s.passAll ? 'ok' : 'bad') + '">' + (s.passAll ? 'Memenuhi' : 'Belum memenuhi') + '</span>' +
            '<span><b>' + esc(modeLabel(a.mode)) + '</b> <span class="muted">' + fmtDate(a.startedAt) + '</span></span><span class="sc">' + s.total + ' <span class="muted">/ ' + s.max + '</span></span></a>';
        }).join('') + '</div></section>';
    }
    app.innerHTML =
      '<div class="wrap">' +
      '<section class="hero"><div><h1>TryOut SKD CPNS 2026<small>Paket HOTS Tingkat Lanjut</small></h1>' +
      '<p class="lead">Kerjakan 110 soal dalam 100 menit dengan tampilan CAT. Setelah selesai, skor per subtes, riwayat nilai, dan pembahasan tiap soal langsung tersedia.</p>' +
      '<div class="cta"><a class="btn btn-primary" href="#/mulai/full">Mulai TryOut</a><a class="btn" href="#paket" data-act="scroll" data-to="paket">Latihan per subtes</a></div>' +
      '<ul class="facts"><li>Soal berbasis kasus dengan opsi yang sengaja dibuat mirip</li><li>Materi TIU mengikuti kisi-kisi 2026: silogisme, penalaran induktif, penalaran matriks</li><li>Tidak ada pengurangan nilai untuk jawaban salah</li></ul></div>' +
      '<div class="card blueprint"><div class="mosaic" aria-hidden="true">' + cells + '</div>' +
      '<table class="bp-table"><caption class="sr" style="position:absolute;left:-999px">Komposisi soal dan ambang batas</caption><thead><tr><th scope="col">Subtes</th><th scope="col">Nomor</th><th scope="col">Soal</th><th scope="col">Ambang</th></tr></thead><tbody>' +
      ['TWK', 'TIU', 'TKP'].map(function (s, i) {
        var rng = [['1–30'], ['31–65'], ['66–110']][i];
        return '<tr><td><span class="sw" style="background:var(--' + s.toLowerCase() + ')"></span><b>' + s + '</b></td><td class="num">' + rng + '</td><td class="num">' + M.count[s] + '</td><td class="num">' + M.pass[s] + '</td></tr>';
      }).join('') +
      '<tr><td><b>Total</b></td><td></td><td class="num">110</td><td class="num">311</td></tr></tbody></table></div></section>' +
      banner +
      '<section class="section" id="paket"><h2>Pilih paket pengerjaan</h2><p class="lead">Simulasi penuh untuk mengukur kesiapan. Latihan per subtes untuk memperkuat satu bagian dengan waktu sesuai saran alokasi.</p><div class="modes">' + modes + '</div></section>' +
      recent +
      '<section class="section"><div class="two"><div><h2 style="font-size:22px;margin-bottom:12px">Sistem penilaian</h2><div class="card"><table class="t"><thead><tr><th>Subtes</th><th>Nilai per soal</th><th class="r">Maks</th><th class="r">Ambang</th></tr></thead><tbody>' +
      '<tr><td><b>TWK</b></td><td>Benar 5, salah atau kosong 0</td><td class="r num">150</td><td class="r num">65</td></tr>' +
      '<tr><td><b>TIU</b></td><td>Benar 5, salah atau kosong 0</td><td class="r num">175</td><td class="r num">80</td></tr>' +
      '<tr><td><b>TKP</b></td><td>Setiap opsi bernilai 1–5, kosong 0</td><td class="r num">225</td><td class="r num">166</td></tr>' +
      '<tr><td><b>Total</b></td><td>Ketiga ambang batas wajib terpenuhi</td><td class="r num">550</td><td class="r num">311</td></tr></tbody></table></div>' +
      '<p class="muted" style="margin-top:12px;font-size:14px">Ambang batas berlaku untuk formasi umum. Formasi lain (cumlaude, diaspora, disabilitas, putra/putri Papua) memiliki ketentuan tersendiri dalam Lampiran KepmenPANRB 674/2026.</p></div>' +
      '<div><h2 style="font-size:22px;margin-bottom:12px">Saran alokasi waktu</h2><div class="card"><table class="t"><thead><tr><th>Subtes</th><th>Waktu</th><th>Strategi</th></tr></thead><tbody>' +
      '<tr><td><b>TKP</b></td><td class="num">±25 mnt</td><td>Kerjakan pertama. Pilih tindakan paling solutif, proaktif, sesuai aturan, dan tetap melayani.</td></tr>' +
      '<tr><td><b>TWK</b></td><td class="num">±25 mnt</td><td>Baca bagian akhir stem lebih dulu, lalu cari kata kunci pembeda antaropsi yang mirip.</td></tr>' +
      '<tr><td><b>TIU</b></td><td class="num">±45 mnt</td><td>Lewati hitungan panjang, kembali setelah soal verbal dan figural selesai.</td></tr>' +
      '<tr><td><b>Cadangan</b></td><td class="num">±5 mnt</td><td>Pastikan tidak ada nomor yang kosong.</td></tr></tbody></table></div></div></div></section>' +
      '<section class="section"><details class="card pad"><summary style="cursor:pointer;font-weight:800">Apa yang berubah di kisi-kisi SKD 2026?</summary><ul class="rules"><li>TWK memuat nasionalisme, integritas, bela negara, empat konsensus kebangsaan, dan bahasa Indonesia.</li><li>TIU verbal: silogisme, penalaran induktif, dan analitis. Analogi kata tidak lagi tercantum.</li><li>TIU figural: serial, analogi, dan penalaran matriks. Ketidaksamaan tidak lagi tercantum.</li><li>TIU numerik dan enam aspek TKP tetap sama.</li></ul></details></section>' +
      '<div style="height:44px"></div></div>';
  }

  /* ---------- PETUNJUK SEBELUM MULAI ---------- */
  function viewStart(modeId) {
    var mode = C.MODES[modeId];
    if (!mode) { location.replace('#/'); return; }
    if (active) {
      app.innerHTML = '<div class="narrow page"><div class="card pad"><h1 style="font-size:26px">Masih ada tryout berjalan</h1><p class="muted" style="margin-top:8px">Selesaikan atau hapus tryout yang sedang berjalan sebelum memulai yang baru.</p>' +
        '<div class="row-actions"><a class="btn btn-primary" href="#/tes">Lanjutkan tryout</a><button class="btn btn-danger" data-act="discard-active-start" data-mode="' + modeId + '">Hapus dan mulai baru</button></div></div></div>';
      return;
    }
    var n = C.numbersFor(modeId, Q).length, name = store.get(K.name, '');
    app.innerHTML =
      '<div class="narrow page"><a class="muted" href="#/" style="text-decoration:none">&larr; Beranda</a>' +
      '<h1 style="margin-top:10px">' + esc(mode.label) + '</h1>' +
      '<p class="muted">' + n + ' soal, waktu ' + mode.minutes + ' menit.' + (modeId === 'full' ? ' Urutan TWK, TIU, TKP, tetapi kamu boleh berpindah ke nomor mana pun.' : '') + '</p>' +
      '<div class="card pad" style="margin-top:20px"><h2 style="font-size:19px">Petunjuk pengerjaan</h2><ul class="rules">' +
      '<li>Kerjakan tanpa jeda, tanpa kalkulator, dan tanpa membuka pembahasan.</li>' +
      '<li>Tidak ada pengurangan nilai untuk jawaban salah, jadi usahakan semua soal terjawab.</li>' +
      '<li>TWK dan TIU: benar bernilai 5, salah atau kosong 0. TKP: setiap opsi bernilai 1 sampai 5, kosong 0.</li>' +
      '<li>Gunakan tombol Ragu-ragu untuk menandai soal yang ingin dicek ulang. Jawaban tersimpan otomatis.</li>' +
      '<li>Waktu tetap berjalan walau halaman ditutup. Saat waktu habis, jawaban dikumpulkan otomatis.</li></ul>' +
      '<div class="field"><label for="nm">Nama peserta (opsional)</label><input id="nm" type="text" maxlength="40" autocomplete="name" placeholder="Misalnya: Rina" value="' + esc(name) + '"></div>' +
      '<div class="field"><span class="lbl" id="tl">Pengaturan waktu</span><div class="radio-row" role="radiogroup" aria-labelledby="tl">' +
      '<label><input type="radio" name="timed" value="1" checked> Hitung mundur ' + mode.minutes + ' menit</label>' +
      '<label><input type="radio" name="timed" value="0"> Tanpa batas waktu (latihan santai)</label></div></div>' +
      '<label class="check"><input type="checkbox" id="agree"><span>Saya sudah membaca petunjuk dan siap mengerjakan.</span></label>' +
      '<div class="row-actions"><button class="btn btn-primary" id="goBtn" data-act="begin" data-mode="' + modeId + '" disabled>Mulai sekarang</button><a class="btn" href="#/">Batal</a></div></div></div>';
  }

  /* ---------- LAYAR CAT ---------- */
  function viewCat() {
    if (!active) { location.replace('#/'); return; }
    if (active.timed && Date.now() >= active.deadline) { var a = finishAttempt(true); toast('Waktu habis. Jawabanmu dikumpulkan otomatis.'); location.replace('#/hasil/' + a.id); return; }
    window.onbeforeunload = function (e) { e.preventDefault(); e.returnValue = ''; return ''; };
    app.innerHTML =
      '<header class="cat-bar"><div class="wrap">' +
      '<div class="cat-title"><strong>' + esc(modeLabel(active.mode)) + '</strong><span>' + esc(active.name) + '</span></div>' +
      '<div class="cat-tools"><div class="timer" id="timerBox" role="timer"><small id="timerLbl">' + (active.timed ? 'Sisa waktu' : 'Waktu berjalan') + '</small><b id="clock">--:--</b></div>' +
      '<button class="btn only-mobile" data-act="toggle-nav" aria-expanded="false" aria-controls="navpanel">Daftar soal</button>' +
      '<button class="btn btn-primary" data-act="finish">Selesai</button></div></div></header>' +
      '<div class="wrap cat-body"><main class="card qcard" id="qcard" aria-live="off"></main>' +
      '<aside class="card navpanel" id="navpanel" aria-label="Daftar soal"></aside></div>';
    paintQuestion(); paintNav(); startTimer();
  }
  function curNo() { return active.qNos[active.cur]; }
  function paintQuestion() {
    var a = active, no = curNo(), q = Q[no - 1], sel = a.answers[no], total = a.qNos.length;
    var last = a.cur === total - 1, flagged = a.flags.indexOf(no) > -1;
    $('#qcard').innerHTML =
      '<div class="q-head"><span class="chip ' + q.sub + '">' + q.sub + '</span><span class="asp">' + esc(aspLabel(q)) + '</span><span class="no right num">Soal ' + (a.cur + 1) + ' dari ' + total + '</span></div>' +
      '<div class="stem">' + stemHTML(q) + '</div>' + figHTML(q) +
      '<div class="opts' + (q.fig ? ' fig' : '') + '" role="radiogroup" aria-label="Pilihan jawaban">' + optsTest(q, sel) + '</div>' +
      '<div style="margin-top:12px;min-height:34px"><button class="btn btn-sm" data-act="clear" id="clearBtn"' + (sel === undefined ? ' hidden' : '') + '>Hapus pilihan</button></div>' +
      '<div class="actions"><button class="btn" data-act="go-prev"' + (a.cur === 0 ? ' disabled' : '') + '>Sebelumnya</button>' +
      '<button class="btn flagbtn" data-act="toggle-flag" aria-pressed="' + flagged + '">Ragu-ragu</button><span class="spacer"></span>' +
      (last ? '<button class="btn btn-primary" data-act="finish">Selesai</button>' : '<button class="btn btn-primary" data-act="go-next">Selanjutnya</button>') + '</div>' +
      '<p class="kbd">Pintasan: <kbd>A</kbd>–<kbd>E</kbd> memilih jawaban, <kbd>←</kbd> <kbd>→</kbd> berpindah soal, <kbd>R</kbd> menandai ragu-ragu.</p>';
  }
  function navBtnClass(no) {
    var a = active, c = 'nb';
    if (a.flags.indexOf(no) > -1) c += ' flag'; else if (a.answers[no] !== undefined) c += ' done';
    return c;
  }
  function paintNav() {
    var a = active, all = a.qNos.map(function (_, i) { return i; });
    var answered = Object.keys(a.answers).length;
    var h = '<h3>Daftar soal</h3><p class="prog num">Terjawab ' + answered + ' dari ' + a.qNos.length + (a.flags.length ? ', ragu-ragu ' + a.flags.length : '') + '</p>';
    groupsOf(a, all).forEach(function (g) {
      h += '<div class="navgroup"><h4><i style="background:var(--' + g.sub.toLowerCase() + ')"></i>' + g.sub + '</h4><div class="grid">' +
        g.ps.map(function (i) {
          var no = a.qNos[i];
          return '<button class="' + navBtnClass(no) + (i === a.cur ? ' cur' : '') + '" data-act="go-to" data-i="' + i + '" aria-label="Soal ' + (i + 1) + '"' + (i === a.cur ? ' aria-current="true"' : '') + '>' + (i + 1) + '</button>';
        }).join('') + '</div></div>';
    });
    h += '<div class="legend"><span><i class="l-done"></i>Terjawab</span><span><i class="l-flag"></i>Ragu-ragu</span><span><i></i>Belum dijawab</span></div>';
    var np = $('#navpanel'); np.innerHTML = h; np.classList.toggle('open', navOpen);
    var sc = $('.nav-scrim'); if (navOpen && !sc) { sc = document.createElement('div'); sc.className = 'nav-scrim'; sc.dataset.act = 'toggle-nav'; document.body.appendChild(sc); }
    if (!navOpen && sc) sc.remove();
  }
  function refreshNav() {
    var a = active; if (!a) return;
    $$('#navpanel .nb').forEach(function (b) {
      var i = +b.dataset.i; b.className = navBtnClass(a.qNos[i]) + (i === a.cur ? ' cur' : '');
    });
    var answered = Object.keys(a.answers).length;
    var p = $('#navpanel .prog'); if (p) p.textContent = 'Terjawab ' + answered + ' dari ' + a.qNos.length + (a.flags.length ? ', ragu-ragu ' + a.flags.length : '');
  }
  function goTo(i) {
    if (!active || i < 0 || i >= active.qNos.length) return;
    active.cur = i; saveActive(); navOpen = false; paintQuestion(); paintNav();
    window.scrollTo(0, 0);
  }
  function select(i) {
    var no = curNo(); active.answers[no] = i; saveActive();
    var radios = $$('input[name=opt]'); radios.forEach(function (r, k) { r.checked = k === i; r.closest('.opt').classList.toggle('on', k === i); });
    var cb = $('#clearBtn'); if (cb) cb.hidden = false;
    refreshNav();
  }
  function startTimer() { tick(); timer = setInterval(tick, 500); }
  function stopTimer() { if (timer) { clearInterval(timer); timer = null; } }
  function tick() {
    var a = active, el = $('#clock'); if (!a || !el) { stopTimer(); return; }
    var box = $('#timerBox');
    if (a.timed) {
      var rem = Math.ceil((a.deadline - Date.now()) / 1000);
      if (rem <= 0) { var r = finishAttempt(true); toast('Waktu habis. Jawabanmu dikumpulkan otomatis.'); location.hash = '#/hasil/' + r.id; return; }
      el.textContent = C.clock(rem);
      box.className = 'timer' + (rem <= 120 ? ' crit' : rem <= 600 ? ' warn' : '');
    } else el.textContent = C.clock((Date.now() - a.startedAt) / 1000);
  }
  function askFinish() {
    var a = active, answered = Object.keys(a.answers).length, blank = a.qNos.length - answered;
    openModal('<h2 id="mt">Akhiri tryout sekarang?</h2><div class="sumrow"><div><b class="num">' + answered + '</b>Terjawab</div><div><b class="num">' + blank + '</b>Kosong</div><div><b class="num">' + a.flags.length + '</b>Ragu-ragu</div></div>' +
      (blank ? '<div class="warn-box">Masih ada ' + blank + ' soal kosong. Soal kosong bernilai 0, sedangkan jawaban salah tidak mengurangi nilai.</div>' : '<p class="muted">Semua soal sudah terjawab.</p>') +
      '<div class="acts"><button class="btn" data-act="cancel">Kembali mengerjakan</button><button class="btn btn-primary" data-act="confirm-finish">Selesai dan lihat skor</button></div>');
  }

  /* ---------- HASIL ---------- */
  function findAttempt(id) { return history.filter(function (a) { return a.id === id; })[0]; }
  function notFound(msg) {
    app.innerHTML = '<div class="narrow page"><div class="card empty"><h2>' + esc(msg) + '</h2><p>Data tryout ini tidak ada di browser perangkat ini. Kamu bisa memulihkannya lewat fitur impor di halaman Riwayat.</p><a class="btn btn-primary" href="#/riwayat">Buka Riwayat</a></div></div>';
  }
  function partHTML(p) {
    var pc = p.score / p.max * 100, tk = p.need / p.max * 100, diff = p.score - p.need;
    var counts = p.sub === 'TKP'
      ? '<span class="chip ok">Bobot 5: ' + p.right + ' soal</span><span class="chip">Bobot di bawah 5: ' + p.wrong + ' soal</span><span class="chip">Kosong: ' + p.blank + '</span><span class="chip">Rata-rata bobot ' + (p.score / p.n).toFixed(2).replace('.', ',') + '</span>'
      : '<span class="chip ok">Benar ' + p.right + '</span><span class="chip bad">Salah ' + p.wrong + '</span><span class="chip">Kosong ' + p.blank + '</span>';
    var need = p.sub === 'TKP' ? '' : ' (minimal ' + Math.ceil(p.need / 5) + ' benar)';
    return '<section class="card part ' + p.sub + '"><div class="part-top"><h3>' + p.sub + '</h3><span class="muted">' + C.SUBNAME[p.sub] + '</span><span class="sc num">' + p.score + '<small> / ' + p.max + '</small></span></div>' +
      '<div class="gauge" role="img" aria-label="Nilai ' + p.score + ' dari ' + p.max + ', ambang batas ' + p.need + '"><div class="fill" style="width:' + pc + '%"></div><div class="tick" style="left:calc(' + tk + '% - 1px)"></div></div>' +
      '<div class="gauge-note"><span>Ambang batas ' + p.need + need + '</span><span class="chip ' + (p.ok ? 'ok' : 'bad') + '">' + (p.ok ? 'Terpenuhi, lebih ' + diff + ' poin' : 'Belum terpenuhi, kurang ' + (-diff) + ' poin') + '</span></div>' +
      '<div class="counts">' + counts + '</div></section>';
  }
  function aspectHTML(a) {
    var rows = C.byAspect(Q, a.qNos, a.answers), h = '', weak = null;
    C.SUBS.forEach(function (s) {
      var rs = rows.filter(function (r) { return r.sub === s; }); if (!rs.length) return;
      h += '<div class="asp-group">' + s + '</div>';
      rs.forEach(function (r) {
        var p = pct(r.pts, r.max); if (!weak || p < weak.p) weak = { p: p, r: r };
        var v = s === 'TKP' ? (r.pts / r.n).toFixed(1).replace('.', ',') + ' rata-rata' : r.right + ' dari ' + r.n;
        h += '<div class="asp-row"><span>' + (r.group ? '<span class="pre">' + esc(r.group) + ' </span>' : '') + esc(r.label) + '</span><div class="bar" aria-hidden="true"><i class="' + s + '" style="width:' + p + '%"></i></div><span class="v num">' + v + '</span></div>';
      });
    });
    var note = weak && weak.p < 100 && a.summary.answered >= a.qNos.length / 2 ? '<p class="muted" style="margin-top:14px">Skor terendah ada di <b>' + esc(weak.r.label) + '</b> (' + weak.p + '% dari nilai maksimal). Mulai pembahasan dari area ini.</p>' : '';
    return h + note;
  }
  function viewResult(id) {
    var a = findAttempt(id); if (!a) return notFound('Hasil tidak ditemukan');
    var s = a.summary, full = a.mode === 'full';
    var verdictTxt = full ? (s.passAll ? 'Memenuhi ambang batas' : 'Belum memenuhi ambang batas') : (s.passAll ? 'Ambang batas ' + a.mode + ' terpenuhi' : 'Ambang batas ' + a.mode + ' belum terpenuhi');
    var interp = full ? C.interpret(s).text : (s.passAll ? 'Nilai subtes ini sudah di atas ambang batas. Coba simulasi penuh untuk menguji stamina dan pembagian waktu.' : 'Pelajari pembahasan subtes ini, lalu ulangi latihannya.');
    var flagged = a.flags ? a.flags.length : 0;
    app.innerHTML = '<div class="wrap page">' +
      '<p class="muted" style="margin-bottom:4px">' + esc(modeLabel(a.mode)) + ' untuk ' + esc(a.name) + ', ' + fmtDate(a.startedAt) + '</p><h1>Hasil tryout</h1>' +
      '<div class="card score-head" style="margin-top:18px"><div class="total num">' + s.total + '<small>dari ' + s.max + '</small></div><div>' +
      '<div class="verdict"><span class="chip ' + (s.passAll ? 'ok' : 'bad') + '">' + verdictTxt + '</span>' + (a.auto ? '<span class="chip flag">Waktu habis</span>' : '') + '</div>' +
      '<p style="margin:8px 0 0;max-width:60ch">' + interp + '</p>' +
      '<div class="stat"><div><b class="num">' + s.answered + '</b>Terjawab</div><div><b class="num">' + s.blank + '</b>Kosong</div><div><b class="num">' + flagged + '</b>Ditandai ragu</div><div><b class="num">' + dur(a.usedSec || 0) + '</b>Waktu terpakai</div></div></div></div>' +
      '<div class="parts">' + s.order.map(function (k) { return partHTML(s.parts[k]); }).join('') + '</div>' +
      (full ? '<p class="muted" style="margin-top:14px;font-size:14px">Paket ini sengaja dibuat lebih sulit daripada SKD 2024, jadi nilaimu di sini cenderung sedikit lebih rendah daripada ujian sebenarnya.</p>' : '') +
      '<section class="card pad" style="margin-top:18px"><h2 style="font-size:20px">Analisis per aspek</h2><div style="margin-top:6px">' + aspectHTML(a) + '</div></section>' +
      '<div class="row-actions"><a class="btn btn-primary" href="#/pembahasan/' + a.id + '/1">Lihat pembahasan</a><a class="btn" href="#/mulai/' + a.mode + '">Ulangi paket ini</a><a class="btn" href="#/riwayat">Riwayat</a><a class="btn" href="#/">Beranda</a></div></div>';
  }

  /* ---------- PEMBAHASAN ---------- */
  function visiblePositions(a) {
    return a.qNos.map(function (_, i) { return i; }).filter(function (i) {
      var no = a.qNos[i], st = C.status(Q[no - 1], a.answers[no]);
      switch (rev.filter) {
        case 'right': return st === 'right';
        case 'wrong': return st === 'wrong';
        case 'blank': return st === 'blank';
        case 'flag': return (a.flags || []).indexOf(no) > -1;
        default: return true;
      }
    });
  }
  function revClass(q, ans) {
    var st = C.status(q, ans);
    if (st === 'blank') return '';
    if (st === 'right') return 'ok';
    if (q.sub === 'TKP' && q.w[ans] >= 3) return 'part';
    return 'bad';
  }
  function viewReview(id, p) {
    if (!id) {
      if (history.length) { location.replace('#/pembahasan/' + history[0].id + '/1'); return; }
      app.innerHTML = '<div class="narrow page"><div class="card empty"><h2>Pembahasan terbuka setelah tryout selesai</h2><p>Kerjakan satu tryout sampai selesai agar pembahasan tiap soal bisa kamu buka sambil melihat jawabanmu sendiri.</p><a class="btn btn-primary" href="#/mulai/full">Mulai TryOut</a></div></div>';
      return;
    }
    var a = findAttempt(id); if (!a) return notFound('Pembahasan tidak ditemukan');
    if (rev.id !== id) { rev.id = id; rev.filter = 'all'; }
    var vis = visiblePositions(a);
    var pos = Math.min(Math.max((parseInt(p, 10) || 1) - 1, 0), a.qNos.length - 1);
    var counts = { all: a.qNos.length, right: 0, wrong: 0, blank: 0, flag: 0 };
    a.qNos.forEach(function (no) { counts[C.status(Q[no - 1], a.answers[no])]++; if ((a.flags || []).indexOf(no) > -1) counts.flag++; });
    var chips = [['all', 'Semua'], ['right', 'Benar atau bobot 5'], ['wrong', 'Salah atau bobot di bawah 5'], ['blank', 'Kosong'], ['flag', 'Ragu-ragu']].map(function (f) {
      return '<button class="fbtn" data-act="filter" data-f="' + f[0] + '" aria-pressed="' + (rev.filter === f[0]) + '">' + f[1] + ' (' + counts[f[0]] + ')</button>';
    }).join('');
    var head = '<div class="wrap page" style="padding-bottom:0"><a class="muted" href="#/hasil/' + a.id + '" style="text-decoration:none">&larr; Kembali ke hasil</a>' +
      '<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin:8px 0 14px"><h1 style="font-size:28px">Pembahasan</h1><span class="muted">' + esc(modeLabel(a.mode)) + ', ' + fmtDate(a.startedAt) + '</span>' +
      '<button class="btn btn-sm only-mobile" style="margin-left:auto" data-act="toggle-nav-rev">Daftar soal</button></div><div class="filters" role="group" aria-label="Saring soal">' + chips + '</div></div>';
    if (!vis.length) {
      app.innerHTML = head + '<div class="wrap" style="padding-bottom:40px"><div class="card empty"><h2>Tidak ada soal untuk filter ini</h2><p>Pilih filter lain untuk melihat soal.</p></div></div>';
      return;
    }
    if (vis.indexOf(pos) < 0) { location.replace('#/pembahasan/' + id + '/' + (vis[0] + 1)); return; }
    var no = a.qNos[pos], q = Q[no - 1], ans = a.answers[no], st = C.status(q, ans), pts = C.points(q, ans);
    var k = vis.indexOf(pos), prev = k > 0 ? vis[k - 1] : null, next = k < vis.length - 1 ? vis[k + 1] : null;
    var verdict;
    if (st === 'blank') verdict = '<span class="chip">Tidak dijawab, 0 poin</span>';
    else if (q.sub === 'TKP') verdict = '<span class="chip ' + (st === 'right' ? 'ok' : (pts >= 3 ? 'flag' : 'bad')) + '">Pilihanmu ' + letter(ans) + ' bernilai ' + pts + ' dari 5</span>';
    else verdict = '<span class="chip ' + (st === 'right' ? 'ok' : 'bad') + '">' + (st === 'right' ? 'Benar, 5 poin' : 'Salah, jawabanmu ' + letter(ans)) + '</span>';
    var expTitle = q.sub === 'TKP' ? 'Mengapa ' + letter(q.key) + ' paling tepat' : 'Pembahasan, kunci ' + letter(q.key);
    var nav = groupsOf(a, vis).map(function (g) {
      return '<div class="navgroup"><h4><i style="background:var(--' + g.sub.toLowerCase() + ')"></i>' + g.sub + '</h4><div class="grid">' +
        g.ps.map(function (i) {
          var n2 = a.qNos[i];
          return '<a class="nb ' + revClass(Q[n2 - 1], a.answers[n2]) + (i === pos ? ' cur' : '') + '" href="#/pembahasan/' + id + '/' + (i + 1) + '" aria-label="Soal ' + (i + 1) + '"' + (i === pos ? ' aria-current="true"' : '') + ' style="display:grid;place-items:center;text-decoration:none">' + (i + 1) + '</a>';
        }).join('') + '</div></div>';
    }).join('');
    app.innerHTML = head +
      '<div class="wrap cat-body" style="padding-top:4px"><main class="card qcard">' +
      '<div class="q-head"><span class="chip ' + q.sub + '">' + q.sub + '</span><span class="asp">' + esc(aspLabel(q)) + '</span><span class="no right num">Soal ' + (pos + 1) + ' dari ' + a.qNos.length + '</span></div>' +
      '<div class="stem">' + stemHTML(q) + '</div>' + figHTML(q) +
      '<div class="opts' + (q.fig ? ' fig' : '') + '">' + optsReview(q, ans) + '</div>' +
      '<div class="verdict-line">' + verdict + ((a.flags || []).indexOf(no) > -1 ? '<span class="chip flag">Kamu menandai ragu-ragu</span>' : '') + '</div>' +
      '<div class="exp"><h4>' + expTitle + '</h4><p>' + q.exp + '</p></div>' +
      '<div class="actions">' + (prev !== null ? '<a class="btn" href="#/pembahasan/' + id + '/' + (prev + 1) + '">Sebelumnya</a>' : '<button class="btn" disabled>Sebelumnya</button>') + '<span class="spacer"></span>' +
      (next !== null ? '<a class="btn btn-primary" href="#/pembahasan/' + id + '/' + (next + 1) + '">Selanjutnya</a>' : '<a class="btn btn-primary" href="#/hasil/' + a.id + '">Kembali ke hasil</a>') + '</div></main>' +
      '<aside class="card navpanel" id="navpanel" aria-label="Daftar soal"><h3>Daftar soal</h3><p class="prog num">' + vis.length + ' soal ditampilkan</p>' + nav +
      '<div class="legend"><span><i class="l-ok"></i>Benar</span><span><i class="l-flag"></i>Cukup (TKP 3–4)</span><span><i class="l-bad"></i>Salah</span><span><i></i>Kosong</span></div>' +
      '<p class="kbd">Pintasan: <kbd>←</kbd> <kbd>→</kbd> berpindah soal.</p></aside></div>';
    rev.prev = prev !== null ? prev + 1 : null; rev.next = next !== null ? next + 1 : null;
  }

  /* ---------- RIWAYAT ---------- */
  function chartHTML(items) {
    var W = 640, H = 230, pl = 42, pr = 16, pt = 14, pb = 30;
    var x = function (i) { return items.length === 1 ? (pl + W - pr) / 2 : pl + i * (W - pl - pr) / (items.length - 1); };
    var y = function (v) { return pt + (1 - v / 550) * (H - pt - pb); };
    var g = '';
    [0, 100, 200, 300, 400, 500].forEach(function (v) { g += '<line class="grid-l" x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text x="' + (pl - 8) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + v + '</text>'; });
    g += '<line class="ref" x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y(311) + '" y2="' + y(311) + '"/><text x="' + (W - pr) + '" y="' + (y(311) - 6) + '" text-anchor="end">Jumlah ambang batas 311</text>';
    var pts = items.map(function (a, i) { return x(i) + ',' + y(a.summary.total); }).join(' ');
    var dots = items.map(function (a, i) {
      return '<circle class="pt' + (a.summary.passAll ? ' ok' : '') + '" cx="' + x(i) + '" cy="' + y(a.summary.total) + '" r="5.5"><title>' + fmtDate(a.startedAt) + ': ' + a.summary.total + '</title></circle>' +
        '<text x="' + x(i) + '" y="' + (H - 8) + '" text-anchor="middle">' + (i + 1) + '</text>';
    }).join('');
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Grafik skor total simulasi penuh dari yang terlama sampai terbaru">' + g + (items.length > 1 ? '<polyline class="line" points="' + pts + '"/>' : '') + dots + '</svg>';
  }
  function viewHistory() {
    settleExpired();
    if (!history.length) {
      app.innerHTML = '<div class="wrap page"><h1>Riwayat nilai</h1><div class="card empty" style="margin-top:18px"><h2>Belum ada riwayat</h2><p>Skor setiap tryout yang kamu selesaikan akan muncul di sini, lengkap dengan grafik perkembangan.</p><a class="btn btn-primary" href="#/mulai/full">Mulai TryOut</a></div>' + toolsHTML() + '</div>';
      return;
    }
    var fulls = history.filter(function (a) { return a.mode === 'full'; }).slice().reverse().slice(-20);
    var best = fulls.length ? Math.max.apply(null, fulls.map(function (a) { return a.summary.total; })) : null;
    var avg = fulls.length ? Math.round(fulls.reduce(function (t, a) { return t + a.summary.total; }, 0) / fulls.length) : null;
    var last = history[0];
    var chart = fulls.length ? '<div class="card chart"><h2 style="font-size:18px;margin-bottom:8px">Perkembangan skor simulasi penuh</h2>' + chartHTML(fulls) + '<p class="muted" style="font-size:13.5px;margin:6px 0 0">Titik hijau berarti ketiga ambang batas terpenuhi. Sumbu bawah menunjukkan urutan simulasi.</p></div>' : '';
    app.innerHTML = '<div class="wrap page"><h1>Riwayat nilai</h1>' +
      '<div class="stats4" style="margin-top:18px"><div><b class="num">' + history.length + '</b><span>Tryout selesai</span></div><div><b class="num">' + (best === null ? '-' : best) + '</b><span>Skor tertinggi (simulasi penuh)</span></div><div><b class="num">' + (avg === null ? '-' : avg) + '</b><span>Rata-rata (simulasi penuh)</span></div><div><b class="num">' + last.summary.total + '</b><span>Skor terakhir</span></div></div>' + chart +
      '<div class="hlist">' + history.map(function (a) {
        var s = a.summary;
        return '<article class="card hitem"><div><strong>' + esc(modeLabel(a.mode)) + '</strong> <span class="chip ' + (s.passAll ? 'ok' : 'bad') + '">' + (s.passAll ? 'Memenuhi' : 'Belum memenuhi') + '</span>' +
          '<div class="when">' + esc(a.name) + ', ' + fmtDate(a.startedAt) + ', ' + dur(a.usedSec || 0) + '</div>' +
          '<div class="scs">' + s.order.map(function (k) { return '<span class="chip ' + k + '">' + k + ' ' + s.parts[k].score + '</span>'; }).join('') + '</div></div>' +
          '<div class="tot">' + s.total + '<div class="muted" style="font-size:13px;font-weight:600;letter-spacing:0">dari ' + s.max + '</div></div>' +
          '<div class="btns"><a class="btn btn-sm btn-primary" href="#/hasil/' + a.id + '">Hasil</a><a class="btn btn-sm" href="#/pembahasan/' + a.id + '/1">Pembahasan</a><button class="btn btn-sm btn-danger" data-act="del" data-id="' + a.id + '">Hapus</button></div></article>';
      }).join('') + '</div>' + toolsHTML() + '</div>';
  }
  function toolsHTML() {
    return '<div class="tools"><button class="btn" data-act="export"' + (history.length ? '' : ' disabled') + '>Ekspor cadangan (.json)</button><button class="btn" data-act="import">Impor cadangan</button>' +
      (history.length ? '<button class="btn btn-danger" data-act="del-all">Hapus semua riwayat</button>' : '') +
      '<input type="file" id="impFile" accept="application/json,.json" hidden></div>' +
      (canPersist ? '' : '<div class="warn-box">Browser ini memblokir penyimpanan lokal, jadi riwayat hilang saat halaman ditutup. Ekspor cadangan sebelum keluar.</div>');
  }
  function exportHistory() {
    var blob = new Blob([JSON.stringify({ app: 'skd2026', version: 1, exportedAt: Date.now(), attempts: history }, null, 1)], { type: 'application/json' });
    var url = URL.createObjectURL(blob), l = document.createElement('a');
    l.href = url; l.download = 'riwayat-tryout-skd-2026.json'; document.body.appendChild(l); l.click(); l.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }
  function importHistory(file) {
    var fr = new FileReader();
    fr.onload = function () {
      try {
        var j = JSON.parse(fr.result), arr = Array.isArray(j) ? j : j.attempts, n = 0;
        if (!Array.isArray(arr)) throw new Error('format');
        arr.forEach(function (x) {
          if (!x || !x.id || !C.MODES[x.mode] || !Array.isArray(x.qNos) || !x.answers || typeof x.answers !== 'object') return;
          if (findAttempt(x.id)) return;
          x.qNos = x.qNos.filter(function (no) { return Q[no - 1]; });
          if (!x.qNos.length) return;
          x.flags = Array.isArray(x.flags) ? x.flags : [];
          x.summary = C.score(Q, x.qNos, x.answers); history.push(x); n++;
        });
        history.sort(function (a, b) { return b.startedAt - a.startedAt; }); saveHistory();
        toast(n ? n + ' riwayat berhasil diimpor.' : 'Tidak ada riwayat baru di file itu.'); route();
      } catch (e) { toast('File tidak valid. Pilih file .json hasil ekspor dari website ini.'); }
    };
    fr.readAsText(file);
  }

  /* ---------- event ---------- */
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-act]'); if (!t) return;
    var act = t.dataset.act;
    switch (act) {
      case 'modal-bg': if (e.target === t) closeModal(); break;
      case 'cancel': closeModal(); break;
      case 'scroll': e.preventDefault(); var el = document.getElementById(t.dataset.to); if (el) el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); break;
      case 'begin':
        var nm = ($('#nm').value || '').trim(); store.set(K.name, nm);
        var timed = ($('input[name=timed]:checked') || {}).value !== '0';
        startAttempt(t.dataset.mode, nm, timed); break;
      case 'discard-active': confirmBox('Hapus tryout yang berjalan?', 'Jawaban yang sudah kamu isi tidak akan masuk riwayat.', 'discard-yes', 'Ya, hapus'); break;
      case 'discard-yes': active = null; store.del(K.active); closeModal(); route(); break;
      case 'discard-active-start': var md = t.dataset.mode; active = null; store.del(K.active); viewStart(md); break;
      case 'go-prev': goTo(active.cur - 1); break;
      case 'go-next': goTo(active.cur + 1); break;
      case 'go-to': goTo(+t.dataset.i); break;
      case 'toggle-flag':
        var no = curNo(), ix = active.flags.indexOf(no);
        if (ix > -1) active.flags.splice(ix, 1); else active.flags.push(no);
        saveActive(); t.setAttribute('aria-pressed', ix === -1); refreshNav(); break;
      case 'clear': delete active.answers[curNo()]; saveActive(); $$('input[name=opt]').forEach(function (r) { r.checked = false; r.closest('.opt').classList.remove('on'); }); t.hidden = true; refreshNav(); break;
      case 'toggle-nav': navOpen = !navOpen; var np = $('#navpanel'); if (np) np.classList.toggle('open', navOpen);
        var sc = $('.nav-scrim'); if (navOpen && !sc) { sc = document.createElement('div'); sc.className = 'nav-scrim'; sc.dataset.act = 'toggle-nav'; document.body.appendChild(sc); } else if (!navOpen && sc) sc.remove(); break;
      case 'toggle-nav-rev': navOpen = !navOpen; var np2 = $('#navpanel'); if (np2) np2.classList.toggle('open', navOpen);
        var sc2 = $('.nav-scrim'); if (navOpen && !sc2) { sc2 = document.createElement('div'); sc2.className = 'nav-scrim'; sc2.dataset.act = 'toggle-nav-rev'; document.body.appendChild(sc2); } else if (!navOpen && sc2) sc2.remove(); break;
      case 'finish': askFinish(); break;
      case 'confirm-finish': var r = finishAttempt(false); closeModal(); if (r) location.hash = '#/hasil/' + r.id; break;
      case 'filter': rev.filter = t.dataset.f; var vis = visiblePositions(findAttempt(rev.id)); location.hash = '#/pembahasan/' + rev.id + '/' + ((vis[0] !== undefined ? vis[0] : 0) + 1); if (parse().path === 'pembahasan') route(); break;
      case 'del': confirmBox('Hapus riwayat ini?', 'Skor dan pembahasan tryout ini akan dihapus dari browser.', 'del-yes', 'Ya, hapus', t.dataset.id); break;
      case 'del-yes': history = history.filter(function (a) { return a.id !== t.dataset.id; }); saveHistory(); closeModal(); route(); break;
      case 'del-all': confirmBox('Hapus semua riwayat?', 'Seluruh skor dan pembahasan yang tersimpan akan dihapus. Ekspor cadangan dulu bila perlu.', 'del-all-yes', 'Ya, hapus semua'); break;
      case 'del-all-yes': history = []; saveHistory(); closeModal(); route(); break;
      case 'export': exportHistory(); break;
      case 'import': var f = $('#impFile'); if (f) f.click(); break;
    }
  });
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.name === 'opt' && active) select(+t.value);
    else if (t.id === 'agree') { var b = $('#goBtn'); if (b) b.disabled = !t.checked; }
    else if (t.id === 'impFile' && t.files && t.files[0]) { importHistory(t.files[0]); t.value = ''; }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && $('#modalRoot').firstChild) { closeModal(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey || $('#modalRoot').firstChild) return;
    if (e.target.closest && e.target.closest('input[type=text],textarea,select')) return;
    var path = parse().path;
    if (path === 'tes' && active) {
      var k = e.key.toLowerCase(), idx = 'abcde'.indexOf(k);
      if (k.length === 1 && idx > -1) { select(idx); e.preventDefault(); }
      else if (k.length === 1 && '12345'.indexOf(k) > -1) { select(+k - 1); e.preventDefault(); }
      else if (e.key === 'ArrowRight') goTo(active.cur + 1);
      else if (e.key === 'ArrowLeft') goTo(active.cur - 1);
      else if (k === 'r') { var fb = $('.flagbtn'); if (fb) fb.click(); }
    } else if (path === 'pembahasan') {
      if (e.key === 'ArrowRight' && rev.next) location.hash = '#/pembahasan/' + rev.id + '/' + rev.next;
      else if (e.key === 'ArrowLeft' && rev.prev) location.hash = '#/pembahasan/' + rev.id + '/' + rev.prev;
    }
  });

  /* ---------- mulai ---------- */
  settleExpired();
  route();
})();
