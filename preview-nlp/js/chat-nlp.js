// PowerSense website helper: free language understanding that runs in the visitor's browser.
// A small "meaning" model (word-piece vectors distilled from a multilingual sentence model,
// paraphrase-multilingual-MiniLM-L12-v2, Apache-2.0) turns a question into a vector, so questions
// with different words but the same meaning (English, Arabic, dialect, mixed) find the same answer.
// No server, no AI service, no key: nothing the visitor types leaves the browser.
// Files: nlp/vocab.txt (pieces + scores), nlp/vec.bin (int8 vectors). Built by website-chat/nlp tools.
(function () {
  'use strict';
  var VOC = null, SCORE = null, IDX = null, VEC = null, SC = null, D = 0, MAXLEN = 0;

  function init(vocabText, buf) {
    var lines = vocabText.split('\n');
    VOC = new Array(lines.length); SCORE = new Float32Array(lines.length); IDX = new Map(); MAXLEN = 0;
    for (var i = 0; i < lines.length; i++) {
      var t = lines[i].lastIndexOf('\t'), p = lines[i].slice(0, t);
      VOC[i] = p; SCORE[i] = +lines[i].slice(t + 1);
      if (i > 3) { IDX.set(p, i); if (p.length > MAXLEN) MAXLEN = p.length; }
    }
    var dv = new DataView(buf), n = dv.getUint32(0, true); D = dv.getUint32(4, true);
    if (n !== lines.length) throw new Error('nlp: vocab and vectors do not match');
    SC = new Float32Array(buf.slice(8, 8 + 4 * n));
    VEC = new Int8Array(buf, 8 + 4 * n, n * D);
  }

  // Split one word into known pieces (best total score, like the original tokenizer).
  function split(word) {
    var w = '\u2581' + word, n = w.length, best = new Float64Array(n + 1).fill(-Infinity), back = new Int32Array(n + 1).fill(-1);
    best[0] = 0;
    for (var e = 1; e <= n; e++) for (var b = Math.max(0, e - MAXLEN); b < e; b++) {
      if (best[b] === -Infinity) continue;
      var id = IDX.get(w.slice(b, e)), sc = id !== undefined ? SCORE[id] : (e - b === 1 ? -20 : null);
      if (sc === null) continue;
      if (best[b] + sc > best[e]) { best[e] = best[b] + sc; back[e] = b; }
    }
    var ids = [], k = n;
    while (k > 0) { var bb = back[k]; if (bb < 0) break; var id2 = IDX.get(w.slice(bb, k)); if (id2 !== undefined) ids.push(id2); k = bb; }
    return ids.reverse();
  }

  function embed(text) {
    var v = new Float32Array(D);
    String(text || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\s]+/gu, ' ').split(/\s+/).forEach(function (w) {
      if (!w) return;
      split(w).forEach(function (id) {
        var wt = Math.log(10 + id) * SC[id], o = id * D;
        for (var k = 0; k < D; k++) v[k] += wt * VEC[o + k];
      });
    });
    var nn = 0; for (var k = 0; k < D; k++) nn += v[k] * v[k];
    nn = Math.sqrt(nn) || 1; for (var j = 0; j < D; j++) v[j] /= nn;
    return v;
  }
  function dot(a, b) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i] * b[i]; return s; }

  // Index: one vector per saved wording, plus generic off-topic examples.
  var W = null, OWN = null, OFFV = null, KBN = 0;
  var OFF = ['weather forecast', 'rain tomorrow', 'football score', 'sports news', 'cooking recipe', 'food and restaurants', 'write a story', 'song lyrics', 'movie recommendation',
    'math homework', 'solve this equation', 'programming code', 'history of the world', 'politics and elections', 'religion question', 'medical advice', 'i feel sick', 'legal advice',
    'travel booking hotel', 'buy a car', 'phone prices', 'shopping online', 'funny joke', 'how old are you', 'what is your name', 'love and relationships', 'learn a language', 'school exam',
    'news today', 'celebrity gossip', 'video games', 'stock market crypto',
    'الطقس اليوم', 'نتيجة المباراة', 'طبخ اكل', 'قصة', 'اغنية', 'فيلم', 'واجب مدرسي', 'حل مسالة رياضيات', 'برمجة', 'سياسة', 'دين', 'نصيحة طبية', 'حجز فندق', 'سيارة للبيع', 'اسعار الجوالات', 'نكت', 'كم عمرك', 'ما اسمك', 'حب', 'تعلم لغة', 'امتحان', 'اخبار', 'العاب', 'اسهم وعملات'];
  function index(KB) {
    W = []; OWN = []; KBN = KB.length;
    KB.forEach(function (it, i) { it.p.concat([it.t.en, it.t.ar]).forEach(function (p) { W.push(embed(p)); OWN.push(i); }); });
    OFFV = OFF.map(embed);
  }
  // Best meaning score per answer, and how close the question is to off-topic examples.
  function scores(q) {
    var qv = embed(q), best = new Float32Array(KBN), top = 0, off = 0;
    for (var i = 0; i < W.length; i++) { var s = dot(qv, W[i]); if (s > best[OWN[i]]) best[OWN[i]] = s; if (s > top) top = s; }
    for (var j = 0; j < OFFV.length; j++) { var o = dot(qv, OFFV[j]); if (o > off) off = o; }
    return { best: best, top: top, off: off };
  }

  var api = { init: init, index: index, embed: embed, scores: scores, split: split, ready: false };
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof document === 'undefined') return;
  window.PS_NLP = api;

  var BASE = (document.currentScript && document.currentScript.src.replace(/js\/chat-nlp\.js.*$/, '')) || '';
  var VER = (document.currentScript && (/[?&]v=(\w+)/.exec(document.currentScript.src) || [])[1]) || '1';
  var loading = null;
  // Called when the chat opens: downloads about 3 MB once (then the browser keeps it).
  api.load = function (KB) {
    if (loading) return loading;
    loading = Promise.all([
      fetch(BASE + 'nlp/vocab.txt?v=' + VER).then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); }),
      fetch(BASE + 'nlp/vec.bin?v=' + VER).then(function (r) { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
    ]).then(function (res) {
      init(res[0], res[1]);
      index(KB);
      api.ready = true;
    }).catch(function () { api.ready = false; });
    return loading;
  };
})();
