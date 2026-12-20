/*! Logika inti TryOut SKD 2026: paket soal, penilaian, interpretasi. Tidak menyentuh DOM. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SKDCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SUBS = ['TWK', 'TIU', 'TKP'];
  var PASS = { TWK: 65, TIU: 80, TKP: 166 };
  var SUBNAME = {
    TWK: 'Tes Wawasan Kebangsaan',
    TIU: 'Tes Intelegensia Umum',
    TKP: 'Tes Karakteristik Pribadi'
  };
  var MODES = {
    full: { id: 'full', label: 'Simulasi penuh', subs: SUBS, minutes: 100 },
    TWK:  { id: 'TWK',  label: 'Latihan TWK',    subs: ['TWK'], minutes: 25 },
    TIU:  { id: 'TIU',  label: 'Latihan TIU',    subs: ['TIU'], minutes: 45 },
    TKP:  { id: 'TKP',  label: 'Latihan TKP',    subs: ['TKP'], minutes: 25 }
  };

  function numbersFor(mode, questions) {
    var subs = MODES[mode].subs;
    return questions.filter(function (q) { return subs.indexOf(q.sub) > -1; })
                    .map(function (q) { return q.no; });
  }

  /** Poin satu jawaban. a = indeks opsi (0-4) atau null/undefined bila kosong. */
  function points(q, a) {
    if (a === null || a === undefined || a < 0) return 0;
    if (q.sub === 'TKP') return q.w[a];
    return a === q.key ? 5 : 0;
  }

  /** 'blank' | 'right' | 'wrong'. Untuk TKP, 'right' berarti memilih opsi berbobot 5. */
  function status(q, a) {
    if (a === null || a === undefined || a < 0) return 'blank';
    return points(q, a) === 5 ? 'right' : 'wrong';
  }

  function score(questions, qNos, answers) {
    var parts = {}, order = [];
    SUBS.forEach(function (s) {
      var has = qNos.some(function (n) { return questions[n - 1].sub === s; });
      if (has) {
        order.push(s);
        parts[s] = { sub: s, n: 0, right: 0, wrong: 0, blank: 0, score: 0, max: 0, need: PASS[s] };
      }
    });
    qNos.forEach(function (n) {
      var q = questions[n - 1], p = parts[q.sub], a = answers[n];
      p.n++; p.max += 5;
      var st = status(q, a);
      p[st]++;
      p.score += points(q, a);
    });
    var total = 0, max = 0, blank = 0, passAll = true;
    order.forEach(function (s) {
      var p = parts[s];
      p.ok = p.score >= PASS[s];
      total += p.score; max += p.max; blank += p.blank;
      if (!p.ok) passAll = false;
    });
    return { parts: parts, order: order, total: total, max: max, blank: blank,
             answered: qNos.length - blank, passAll: passAll };
  }

  /** Rekap per aspek/topik untuk analisis kekuatan dan kelemahan. */
  function byAspect(questions, qNos, answers) {
    var map = {}, list = [];
    qNos.forEach(function (n) {
      var q = questions[n - 1];
      var k = q.sub + '|' + (q.group || '') + '|' + q.aspect;
      if (!map[k]) { map[k] = { sub: q.sub, group: q.group || '', label: q.aspect, n: 0, right: 0, pts: 0, max: 0 }; list.push(map[k]); }
      var r = map[k];
      r.n++; r.max += 5; r.pts += points(q, answers[n]);
      if (status(q, answers[n]) === 'right') r.right++;
    });
    return list;
  }

  /** Penjelasan hasil untuk simulasi penuh (mengacu pada tabel di naskah). */
  function interpret(res) {
    if (!res.passAll || res.total < 311)
      return { tier: 'low', text: 'Perlu penguatan materi. Pelajari pembahasan, lalu ulangi paket ini.' };
    if (res.total >= 450)
      return { tier: 'top', text: 'Sangat kompetitif. Pertahankan kecepatan dan perbanyak variasi soal figural.' };
    if (res.total >= 400)
      return { tier: 'high', text: 'Kompetitif untuk banyak formasi. Fokuskan latihan pada subtes dengan nilai terendah.' };
    return { tier: 'mid', text: 'Umumnya lolos ambang batas bila setiap subtes terpenuhi, tetapi belum aman untuk formasi persaingan ketat.' };
  }

  function clock(sec) {
    sec = Math.max(0, Math.floor(sec));
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    var mm = (m < 10 ? '0' : '') + m, ss = (s < 10 ? '0' : '') + s;
    return h > 0 ? h + ':' + mm + ':' + ss : mm + ':' + ss;
  }

  return { SUBS: SUBS, PASS: PASS, SUBNAME: SUBNAME, MODES: MODES, numbersFor: numbersFor,
           points: points, status: status, score: score, byAspect: byAspect,
           interpret: interpret, clock: clock };
});
