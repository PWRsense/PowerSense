// PowerSense website helper. Runs fully in the browser: no server, no AI service,
// no keys, and nothing the visitor types is sent or stored anywhere.
// Word matching + (when js/chat-nlp.js has loaded) a small meaning model, both local.
(function () {
  'use strict';
  var BASE = (typeof document !== 'undefined' && document.currentScript && document.currentScript.src.replace(/js\/chat\.js.*$/, '')) || '';
  var KB = (typeof window !== 'undefined' && window.PS_CHAT_KB) || [];
  var LINKS = {
    wa: { href: 'https://api.whatsapp.com/send?phone=96877273734', text: 'WhatsApp +968 7727 3734' },
    call: { href: 'tel:+96877273734', text: '+968 7727 3734' },
    email: { href: 'mailto:info@pwrsense.com', text: 'info@pwrsense.com' },
    ig: { href: 'https://www.instagram.com/powersense.om/', text: '@powersense.om' },
    game: { href: 'https://www.pwrsense.com/game/', text: 'www.pwrsense.com/game' },
    founders: { href: 'https://www.pwrsense.com/founders.html', text: 'www.pwrsense.com/founders' }
  };

  // ---------- text matching ----------
  var STOP = new Set(('a an the is are am was were be been do does did doing i im me my mine you your yours we our us it its this that these those ' +
    'to of in on at for with from by as about into and or but if so then than there here what which whom whose ' +
    'can could would should will shall may might must have has had having get got any some much many very just also please tell know ' +
    'want wanna let s t ok okay hi really guys need actually exactly yet still also just ' +
    'في من على عن الى إلى ان أن هل ما ماذا كيف لماذا ليش ليه وش شو ايش ايش هذا هذه ذلك تلك انا أنا انت أنت هو هي نحن عندي لي مع او أو و يا ' +
    'كان يكون اللي الي الذي التي هاذا هذي ذي بس عشان علشان لو اذا إذا كل شي شيء يعني ابي أبي ابغى أبغى اريد أريد ممكن تقدر اقدر أقدر اعرف أعرف ودي بالضبط جزيلا الحال يقدر').split(/\s+/));
  var SYN = {
    // English
    bills: 'bill', invoice: 'bill', costly: 'high', doubled: 'high', crazy: 'high', increase: 'high', increased: 'high',
    aircon: 'ac', conditioner: 'ac', conditioning: 'ac', airconditioner: 'ac', heater: 'heater', geyser: 'heater', boiler: 'heater',
    fridge: 'fridge', refrigerator: 'fridge', trip: 'trip', tripping: 'trip', tripped: 'trip', trips: 'trip',
    outage: 'cut', blackout: 'cut', cut: 'cut', price: 'price', pricing: 'price', cost: 'cost', costs: 'cost',
    wifi: 'wifi', 'wi': 'wifi', internet: 'internet', net: 'internet', db: 'db', panel: 'db', switchboard: 'db',
    install: 'install', installation: 'install', installing: 'install', installed: 'install', fit: 'install', fitted: 'install',
    breaker: 'breaker', breakers: 'breaker', mcb: 'breaker', fuse: 'breaker', app: 'app', application: 'app',
    fault: 'fault', faults: 'fault', problem: 'fault', problems: 'fault', issue: 'fault', wrong: 'fault', error: 'fault',
    alert: 'alert', alerts: 'alert', warning: 'alert', warnings: 'alert', notification: 'alert', notifications: 'alert', notify: 'alert',
    safe: 'safe', safety: 'safe', secure: 'secure', security: 'secure', hack: 'hack', hacked: 'hack', hacker: 'hack',
    usage: 'use', consumption: 'use', consume: 'use', consuming: 'use', consumed: 'use', using: 'use', used: 'use', uses: 'use',
    save: 'save', subscribe: 'subscription', subscriptions: 'subscription', notified: 'alert', alarm: 'alert', beep: 'alert', month: 'monthly', omani: 'oman', family: 'family', kids: 'family', children: 'family', wife: 'family', husband: 'family', parents: 'family', saving: 'save', savings: 'save', reduce: 'save', lower: 'save', cheaper: 'save',
    // Arabic (normalised forms)
    'فاتوره': 'bill', 'الفاتوره': 'bill', 'فاتورتي': 'bill', 'فواتير': 'bill', 'مكيف': 'ac', 'المكيف': 'ac', 'مكيفات': 'ac', 'المكيفات': 'ac', 'تكييف': 'ac',
    'سخان': 'heater', 'السخان': 'heater', 'ثلاجه': 'fridge', 'الثلاجه': 'fridge', 'قاطع': 'breaker', 'القاطع': 'breaker', 'قواطع': 'breaker', 'القواطع': 'breaker', 'فيوز': 'breaker', 'الفيوز': 'breaker',
    'الدي': 'db', 'بي': 'db', 'طبلون': 'db', 'الطبلون': 'db', 'لوحه': 'db', 'سعر': 'price', 'السعر': 'price', 'سعره': 'price', 'اسعار': 'price', 'الاسعار': 'price', 'اسعاركم': 'price', 'prices': 'price', 'عمانيه': 'oman', 'عماني': 'oman', 'عمان': 'oman', 'يخترق': 'hack', 'اختراق': 'hack', 'يتهكر': 'hack', 'اهلي': 'family', 'عائلتي': 'family', 'العائله': 'family', 'عيالي': 'family', 'اولادي': 'family',
    'تكلفه': 'cost', 'يكلف': 'cost', 'تركيب': 'install', 'التركيب': 'install', 'اركبه': 'install', 'يركب': 'install', 'يركبه': 'install',
    'عطل': 'fault', 'العطل': 'fault', 'خلل': 'fault', 'الخلل': 'fault', 'مشكله': 'fault', 'المشكله': 'fault', 'اعطال': 'fault', 'الاعطال': 'fault',
    'تنبيه': 'alert', 'التنبيه': 'alert', 'تنبيهات': 'alert', 'اشعار': 'alert', 'اشعارات': 'alert', 'انذار': 'alert',
    'استهلاك': 'use', 'الاستهلاك': 'use', 'استهلكت': 'use', 'يستهلك': 'use', 'يصرف': 'use', 'ياكل': 'use', 'يسحب': 'use',
    'انترنت': 'internet', 'متي': 'when', 'وين': 'where', 'اين': 'where', 'منو': 'who', 'مين': 'who', 'من': 'who', 'ليش': 'why', 'لماذا': 'why', 'ليه': 'why', 'كيف': 'how', 'شلون': 'how', 'يحتاج': 'need', 'احتاج': 'need', 'مقطوعه': 'cut', 'انقطاع': 'cut', 'طافيه': 'cut', 'طفت': 'cut', 'انقطعت': 'cut', 'واي': 'wifi', 'فاي': 'wifi', 'نت': 'internet', 'الانترنت': 'internet', 'النت': 'internet',
    'يفصل': 'trip', 'اشتراك': 'subscription', 'الاشتراك': 'subscription', 'شهري': 'monthly', 'شهريا': 'monthly', 'تيار': 'power', 'التيار': 'power', 'كم': 'howmuch', 'بكم': 'price', 'يطيح': 'trip', 'فصل': 'trip', 'امان': 'safe', 'امن': 'safe', 'خطير': 'safe', 'اوفر': 'save', 'توفير': 'save', 'وفرت': 'save', 'تطبيق': 'app', 'التطبيق': 'app', 'ابلكيشن': 'app',
    'كهربائي': 'electrician', 'الكهربائي': 'electrician', 'فني': 'electrician', 'تلفون': 'phone', 'التلفون': 'phone', 'جوال': 'phone', 'الجوال': 'phone', 'هاتف': 'phone'
  };

  function norm(s) {
    s = String(s || '').toLowerCase();
    s = s.replace(/[ً-ٰٟـ]/g, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
      .replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 1632); })
      .replace(/power\s*sense|باور\s*سن?س|باورسنس/g, 'powersense').replace(/how much/g, 'howmuch').replace(/how many/g, 'howmany').replace(/wi-fi/g, 'wifi').replace(/e-mail/g, 'email');
    return s.replace(/[^a-z0-9ء-ي]+/g, ' ').trim();
  }
  function stemEn(w) {
    if (w.length > 5 && /ies$/.test(w)) return w.slice(0, -3) + 'y';
    if (w.length > 5 && /ing$/.test(w)) return w.slice(0, -3);
    if (w.length > 4 && /ed$/.test(w)) return w.slice(0, -2);
    if (w.length > 3 && /s$/.test(w) && !/ss$/.test(w)) return w.slice(0, -1);
    return w;
  }
  function stemAr(w) {
    if (w.length > 4 && /^(وال|بال|فال|كال|لل)/.test(w)) w = w.slice(w.startsWith('لل') ? 2 : 3);
    else if (w.length > 3 && w.startsWith('ال')) w = w.slice(2);
    if (w.length > 4 && /(ات|ين|ون|ها|هم|كم|نا)$/.test(w)) w = w.slice(0, -2);
    else if (w.length > 3 && /[هي]$/.test(w)) w = w.slice(0, -1);
    return w;
  }
  function tokens(s) {
    var out = [];
    norm(s).split(' ').forEach(function (w) {
      if (!w || w.length < 2 || STOP.has(w)) return;
      var syn = SYN[w];
      if (syn) { out.push(syn); return; }
      var isAr = /[ء-ي]/.test(w);
      if (isAr && w.length > 3 && w[0] === 'و' && !STOP.has(w.slice(1))) {
        var t = w.slice(1); if (SYN[t]) { out.push(SYN[t]); return; }
      }
      var st = isAr ? stemAr(w) : stemEn(w);
      if (!st || STOP.has(st)) return;
      out.push(SYN[st] || st);
    });
    return out;
  }

  // Build a tf-idf index of every wording of every answer.
  var SURE = 0.42, MAYBE = 0.24;
  var docs = [], df = Object.create(null), vocab = Object.create(null);
  KB.forEach(function (it, idx) {
    it.p.concat([it.t.en, it.t.ar]).forEach(function (p) {
      var tk = tokens(p); if (!tk.length) return;
      var tf = Object.create(null); tk.forEach(function (t) { tf[t] = (tf[t] || 0) + 1; vocab[t] = 1; });
      Object.keys(tf).forEach(function (t) { df[t] = (df[t] || 0) + 1; });
      docs.push({ i: idx, tf: tf, raw: norm(p) });
    });
  });
  // one extra document per answer that holds all its wordings together
  var idocs = KB.map(function (it, idx) {
    var tf = Object.create(null);
    it.p.concat([it.t.en, it.t.ar]).forEach(function (p) { tokens(p).forEach(function (t) { tf[t] = (tf[t] || 0) + 1; }); });
    // the answer's own words count too, at half weight
    tokens(it.a.en + ' ' + it.a.ar).forEach(function (t) { tf[t] = (tf[t] || 0) + 0.5; vocab[t] = 1; if (!df[t]) df[t] = 1; });
    return { i: idx, tf: tf };
  });
  var N = docs.length;
  function idf(t) { return Math.log(1 + N / (1 + (df[t] || 0))); }
  docs.concat(idocs).forEach(function (d) {
    var v = Object.create(null), n = 0;
    Object.keys(d.tf).forEach(function (t) { v[t] = (1 + Math.log(Math.max(1, d.tf[t])) * (d.tf[t] < 1 ? 0.5 : 1)) * idf(t); n += v[t] * v[t]; });
    d.v = v; d.n = Math.sqrt(n) || 1;
  });
  var vocabList = Object.keys(vocab);

  function lev1(a, b) { // true if edit distance <= 1
    if (Math.abs(a.length - b.length) > 1) return false;
    var i = 0, j = 0, e = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { i++; j++; continue; }
      if (++e > 1) return false;
      if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
    }
    return e + (a.length - i) + (b.length - j) <= 1;
  }
  function fixTypos(tk) {
    return tk.map(function (t) {
      if (vocab[t] || t.length < 5) return t;
      for (var k = 0; k < vocabList.length; k++) if (lev1(t, vocabList[k])) return vocabList[k];
      for (var w in SYN) if (w.length > 4 && lev1(t, w)) return SYN[w];
      return t;
    });
  }

  // ---------- character n-grams (helps with typos, Arabic word forms, dialect spellings) ----------
  function grams(s) {
    var out = Object.create(null);
    norm(s).split(' ').forEach(function (w) {
      if (!w || STOP.has(w)) return;
      w = SYN[w] || w;
      var p = ' ' + w + ' ';
      for (var n = 3; n <= 4; n++) for (var i = 0; i + n <= p.length; i++) { var g = p.substr(i, n); out[g] = (out[g] || 0) + 1; }
    });
    return out;
  }
  var gdf = Object.create(null), gdocs = [];
  KB.forEach(function (it, idx) {
    it.p.concat([it.t.en, it.t.ar]).forEach(function (p) {
      var g = grams(p); var ks = Object.keys(g); if (!ks.length) return;
      ks.forEach(function (k) { gdf[k] = (gdf[k] || 0) + 1; });
      gdocs.push({ i: idx, g: g });
    });
  });
  var GN = gdocs.length;
  function gidf(k) { return Math.log(1 + GN / (1 + (gdf[k] || 0))); }
  function gvec(g) { var v = Object.create(null), n = 0; for (var k in g) { var w = (1 + Math.log(g[k])) * gidf(k); v[k] = w; n += w * w; } return { v: v, n: Math.sqrt(n) || 1 }; }
  gdocs.forEach(function (d) { var r = gvec(d.g); d.v = r.v; d.n = r.n; });
  function gmatch(q) {
    var qv = gvec(grams(q)), best = Object.create(null);
    gdocs.forEach(function (d) {
      var dot = 0; for (var k in qv.v) if (d.v[k]) dot += qv.v[k] * d.v[k];
      var s = dot / (qv.n * d.n); if (!(d.i in best) || s > best[d.i]) best[d.i] = s;
    });
    return best;
  }
  var GW = 0.35;

  function match(q) {
    var nq = norm(q);
    var tk = fixTypos(tokens(q));
    if (!tk.length) return [];
    var qtf = Object.create(null); tk.forEach(function (t) { qtf[t] = (qtf[t] || 0) + 1; });
    var qv = Object.create(null), qn = 0;
    var known = 0;
    Object.keys(qtf).forEach(function (t) { var w = (1 + Math.log(qtf[t])) * idf(t); qn += w * w; if (df[t]) { qv[t] = w; known++; } });
    qn = Math.sqrt(qn);
    var best = Object.create(null);
    docs.forEach(function (d) {
      var dot = 0;
      for (var t in qv) if (d.v[t]) dot += qv[t] * d.v[t];
      if (!dot) return;
      var s = dot / (qn * d.n) + (d.raw === nq ? 0.01 : 0);
      if (!(d.i in best) || s > best[d.i]) best[d.i] = s;
    });
    idocs.forEach(function (d) {
      var dot = 0;
      for (var t in qv) if (d.v[t]) dot += qv[t] * d.v[t];
      var s = dot / (qn * d.n);
      best[d.i] = 0.7 * (best[d.i] || 0) + 0.3 * Math.min(1, s * 2.2);
    });
    var gb = gmatch(q);
    for (var gi in gb) best[gi] = (1 - GW) * (best[gi] || 0) + GW * gb[gi];
    var cover = known / Object.keys(qtf).length;
    return Object.keys(best).map(function (i) { return { it: KB[i], s: cover <= 0.5 ? Math.min(best[i], MAYBE - 0.01) : cover < 0.6 ? Math.min(best[i], SURE - 0.01) : best[i] }; })
      .sort(function (a, b) { return b.s - a.s; });
  }

  // ---------- meaning model (chat-nlp.js), when it has loaded ----------
  // Mixes word matching with meaning similarity. Without the model it behaves exactly as before.
  var NLP_SURE = 0.5, NLP_SURE_LOW = 0.44, NLP_GAP = 0.04, NLP_MAYBE = 0.4;
  function decide(q, nlp) {
    var r = match(q);
    if (!nlp || !nlp.ready) {
      if (r.length && r[0].s >= SURE) return { kind: 'sure', list: r, alts: r[0].s < 0.75 ? r.slice(1, 4).filter(function (x) { return x.s >= MAYBE; }) : [] };
      if (r.length && r[0].s >= MAYBE) return { kind: 'maybe', list: r.slice(0, 3) };
      return { kind: 'none', list: [] };
    }
    var sc = nlp.scores(q), lex = Object.create(null);
    r.forEach(function (x) { lex[x.it.id] = x.s; });
    var list = KB.map(function (it, i) { var l = lex[it.id] || 0; return { it: it, s: 0.5 * sc.best[i] + 0.5 * l, lex: l }; })
      .sort(function (a, b) { return b.s - a.s; });
    var top = list[0];
    if (sc.off > sc.top && top.lex < 0.42) return { kind: 'none', list: [] };
    if (top.s >= NLP_SURE || (top.s >= NLP_SURE_LOW && top.s - list[1].s >= NLP_GAP))
      return { kind: 'sure', list: list, alts: top.s < 0.7 ? list.slice(1, 4).filter(function (x) { return x.s >= NLP_MAYBE; }) : [] };
    if (top.s >= NLP_MAYBE) return { kind: 'maybe', list: list.slice(0, 3) };
    return { kind: 'none', list: [] };
  }

  var api = { match: match, decide: decide, tokens: tokens, norm: norm, SURE: SURE, MAYBE: MAYBE, KB: KB };
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof document === 'undefined') return;
  window.PS_CHAT = api;

  // ---------- UI ----------
  var UI = {
    en: { open: 'Questions? Ask PowerSense', title: 'PowerSense helper', sub: 'Answers in English or Arabic', ph: 'Type your question…', send: 'Send', close: 'Close chat',
      hello: "Hi! I answer common questions about PowerSense. Type your question in English or Arabic, or tap one below.",
      maybe: 'I am not sure I understood. Did you mean one of these?',
      none: "Sorry, I don't have an answer for that yet. The PowerSense team can help you directly: {wa} or Instagram {ig}.",
      more: 'You can also ask:', alt: 'Not what you asked? Try:', note: 'Automatic answers written by the PowerSense team. Not live AI. Please don\'t type personal details.', sponsor: 'Sponsored by' },
    ar: { open: 'عندك سؤال؟ اسأل باور سنس', title: 'مساعد باور سنس', sub: 'إجابات بالعربية أو الإنجليزية', ph: 'اكتب سؤالك…', send: 'إرسال', close: 'إغلاق المحادثة',
      hello: 'أهلًا! أجيب عن الأسئلة الشائعة عن باور سنس. اكتب سؤالك بالعربي أو الإنجليزي، أو اضغط على أحد الأسئلة في الأسفل.',
      maybe: 'لست متأكدًا أنني فهمت. هل تقصد أحد هذه الأسئلة؟',
      none: 'عذرًا، ليس عندي إجابة لهذا السؤال بعد. يستطيع فريق باور سنس مساعدتك مباشرة: {wa} أو إنستغرام {ig}.',
      more: 'يمكنك أيضًا أن تسأل:', alt: 'ليس هذا ما تقصده؟ جرّب:', note: 'إجابات تلقائية كتبها فريق باور سنس، وليست ذكاءً اصطناعيًا مباشرًا. لا تكتب بياناتك الشخصية.', sponsor: 'برعاية' }
  };
  var START = ['what_is', 'how_works', 'homes_fit', 'price', 'not_detect', 'availability'];
  var byId = Object.create(null); KB.forEach(function (it) { byId[it.id] = it; });

  function pageLang() { return document.documentElement.lang === 'ar' ? 'ar' : 'en'; }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  // Render answer text safely: plain text, line breaks and {token} links only (no HTML from data).
  function richText(parent, text) {
    String(text).split('\n').forEach(function (line) {
      var isLi = /^(- |\d+\. )/.test(line);
      var p = el(isLi ? 'div' : 'p', isLi ? 'psc-li' : null);
      line.split(/(\{wa\}|\{call\}|\{email\}|\{ig\}|\{game\}|\{founders\})/).forEach(function (part) {
        var m = /^\{(\w+)\}$/.exec(part);
        if (m && LINKS[m[1]]) {
          var a = el('a', null, LINKS[m[1]].text); a.href = LINKS[m[1]].href;
          if (/^https/.test(a.href)) { a.target = '_blank'; a.rel = 'noopener'; }
          a.dir = 'ltr'; p.appendChild(a);
        } else if (part) p.appendChild(document.createTextNode(part));
      });
      parent.appendChild(p);
    });
  }

  var root, log, input, form, opened = false, started = false, chipsBox;

  function build() {
    var lang = pageLang();
    root = el('div', 'psc'); root.id = 'ps-chat';
    var fab = el('button', 'psc-fab'); fab.type = 'button'; fab.setAttribute('aria-expanded', 'false'); fab.setAttribute('aria-controls', 'psc-panel');
    fab.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/><path d="M9 9.5h6M9 12.5h4"/></svg><span class="psc-fab-t"></span>';
    var panel = el('section', 'psc-panel'); panel.id = 'psc-panel'; panel.hidden = true; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'false');
    var head = el('header', 'psc-head');
    var hl = el('div', 'psc-hl');
    var t = el('h2', 'psc-title'); t.id = 'psc-title'; panel.setAttribute('aria-labelledby', 'psc-title');
    hl.appendChild(t); hl.appendChild(el('p', 'psc-sub'));
    var x = el('button', 'psc-x'); x.type = 'button'; x.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    head.appendChild(hl); head.appendChild(x);
    log = el('div', 'psc-log'); log.setAttribute('role', 'log'); log.setAttribute('aria-live', 'polite');
    form = el('form', 'psc-form'); form.setAttribute('autocomplete', 'off');
    input = el('input', 'psc-in'); input.type = 'text'; input.maxLength = 300; input.setAttribute('enterkeyhint', 'send'); input.id = 'psc-in';
    var lab = el('label', 'psc-vh'); lab.htmlFor = 'psc-in';
    var send = el('button', 'psc-send'); send.type = 'submit'; send.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h14M13 6l6 6-6 6"/></svg>';
    form.appendChild(lab); form.appendChild(input); form.appendChild(send);
    var foot = el('footer', 'psc-foot');
    foot.appendChild(el('p', 'psc-note'));
    var sp = el('p', 'psc-sp'); sp.appendChild(el('span', 'psc-sp-t'));
    var img = el('img'); img.src = BASE + 'img/sponsor-gulf-essco.png'; img.alt = 'Gulf ESSCO'; img.width = 74; img.height = 25; img.loading = 'lazy';
    sp.appendChild(img); foot.appendChild(sp);
    panel.appendChild(head); panel.appendChild(log); panel.appendChild(form); panel.appendChild(foot);
    root.appendChild(panel); root.appendChild(fab);
    document.body.appendChild(root);

    fab.addEventListener('click', function () { toggle(!opened); });
    x.addEventListener('click', function () { toggle(false); fab.focus(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && opened) { toggle(false); fab.focus(); } });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var q = input.value.trim(); if (!q) return;
      input.value = ''; ask(q);
    });
    labels(lang);
    // Follow the site's language button.
    new MutationObserver(function () { labels(pageLang()); }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  }

  function labels(lang) {
    var u = UI[lang];
    root.dir = lang === 'ar' ? 'rtl' : 'ltr';
    root.querySelector('.psc-fab-t').textContent = u.open;
    root.querySelector('.psc-fab').setAttribute('aria-label', u.open);
    root.querySelector('.psc-title').textContent = u.title;
    root.querySelector('.psc-sub').textContent = u.sub;
    root.querySelector('.psc-x').setAttribute('aria-label', u.close);
    root.querySelector('.psc-vh').textContent = u.ph;
    root.querySelector('.psc-send').setAttribute('aria-label', u.send);
    root.querySelector('.psc-note').textContent = u.note;
    root.querySelector('.psc-sp-t').textContent = u.sponsor;
    input.placeholder = u.ph;
    input.dir = 'auto';
  }

  function toggle(on) {
    opened = on;
    var panel = root.querySelector('.psc-panel'), fab = root.querySelector('.psc-fab');
    panel.hidden = !on; fab.setAttribute('aria-expanded', String(on)); root.classList.toggle('on', on);
    if (on && window.PS_NLP && window.PS_NLP.load) window.PS_NLP.load(KB);
    if (on && !started) { started = true; bot(UI[pageLang()].hello, pageLang()); chips(START, pageLang()); }
    if (on && matchMedia('(min-width: 600px)').matches) setTimeout(function () { input.focus(); }, 30);
  }

  function scroll() { log.scrollTop = log.scrollHeight; }
  function you(q) { var m = el('div', 'psc-m psc-you'); m.dir = 'auto'; m.textContent = q; log.appendChild(m); scroll(); }
  function bot(text, lang, title) {
    var m = el('div', 'psc-m psc-bot'); m.dir = lang === 'ar' ? 'rtl' : 'ltr'; m.lang = lang;
    if (title) m.appendChild(el('p', 'psc-q', title));
    richText(m, text); log.appendChild(m); scroll(); return m;
  }
  function chips(ids, lang, lead) {
    if (chipsBox) chipsBox.remove();
    chipsBox = el('div', 'psc-chips'); chipsBox.dir = lang === 'ar' ? 'rtl' : 'ltr'; chipsBox.lang = lang;
    if (lead) chipsBox.appendChild(el('p', 'psc-lead', lead));
    ids.forEach(function (id) {
      var it = byId[id]; if (!it) return;
      var b = el('button', 'psc-chip', it.t[lang]); b.type = 'button';
      b.addEventListener('click', function () { you(it.t[lang]); answer(it, lang); });
      chipsBox.appendChild(b);
    });
    log.appendChild(chipsBox); scroll();
  }
  function answer(it, lang, alts) {
    if (chipsBox) { chipsBox.remove(); chipsBox = null; }
    bot(it.a[lang], lang);
    if (alts && alts.length) chips(alts, lang, UI[lang].alt);
    else if (it.rel.length) chips(it.rel, lang, UI[lang].more);
  }
  function ask(q) {
    var lang = /[؀-ۿ]/.test(q) ? 'ar' : (/[a-z]/i.test(q) ? 'en' : pageLang());
    you(q);
    if (chipsBox) { chipsBox.remove(); chipsBox = null; }
    var d = decide(q, window.PS_NLP);
    setTimeout(function () {
      // Not fully sure: offer the next best answers instead of the usual follow-ups.
      if (d.kind === 'sure') answer(d.list[0].it, lang, d.alts.map(function (x) { return x.it.id; }));
      else if (d.kind === 'maybe') { bot(UI[lang].maybe, lang); chips(d.list.map(function (x) { return x.it.id; }), lang); }
      else { bot(UI[lang].none, lang); chips(['contact', 'what_is', 'availability'], lang); }
    }, 250);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
})();
