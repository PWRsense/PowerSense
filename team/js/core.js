/* PowerSense Team Portal — core helpers: DOM, data, routing, dialogs, formatting.
   No build step: plain JavaScript that runs straight in the browser. */
'use strict';

const TZ = 'Asia/Muscat';
const sb = window.supabase.createClient(window.PORTAL_CONFIG.url, window.PORTAL_CONFIG.key, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'ps-team-auth' }
});

// ───────────── State shared by every page ─────────────
const S = {
  session: null, me: null,
  members: [], membersById: {}, teams: [], teamsById: {}, teamMembers: [], settings: {},
  lang: localStorage.getItem('ps-lang') || 'en',
};

// ───────────── Tiny DOM helper (always textContent, never raw HTML from users) ─────────────
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') { for (const [sk, sv] of Object.entries(v)) if (sv != null) sk.startsWith('--') ? el.style.setProperty(sk, sv) : (el.style[sk] = sv); }
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked' || k === 'disabled' || k === 'selected' || k === 'hidden' || k === 'multiple' || k === 'required') el[k] = !!v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, kids);
  return el;
}
function add(el, kids) {
  for (const k of [kids].flat(Infinity)) {
    if (k == null || k === false) continue;
    el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
  return el;
}
const $ = (s, r = document) => r.querySelector(s);
function clear(el) { while (el.firstChild) el.firstChild.remove(); return el; }

function icon(name, size = 18, cls = '') {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', size); s.setAttribute('height', size);
  s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.9');
  s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round');
  s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'ic ' + cls);
  s.innerHTML = window.ICONS[name] || window.ICONS.circle;  // static icon set shipped with the app
  return s;
}

// Text with line breaks and clickable https links, built safely.
function richText(text) {
  const box = h('div', { class: 'rich' });
  String(text || '').split(/\n{2,}/).forEach(par => {
    const p = h('p');
    par.split('\n').forEach((line, i) => {
      if (i) p.append(h('br'));
      line.split(/(https:\/\/[^\s<>"]+)/g).forEach((part, j) => {
        if (j % 2) p.append(h('a', { href: part, target: '_blank', rel: 'noopener noreferrer' }, part.replace(/^https:\/\//, '').slice(0, 60)));
        else if (part) p.append(document.createTextNode(part));
      });
    });
    box.append(p);
  });
  return box;
}

// ───────────── Language ─────────────
function t(key, vars) {
  const dict = window.I18N[S.lang] || window.I18N.en;
  let s = dict[key] ?? window.I18N.en[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll('{' + k + '}', v);
  return s;
}
function setLang(l) {
  S.lang = l; localStorage.setItem('ps-lang', l);
  document.documentElement.lang = l; document.documentElement.dir = l === 'ar' ? 'rtl' : 'ltr';
}
setLang(S.lang);
const COMMA = () => S.lang === 'ar' ? '، ' : ', ';
const teamName = tm => tm ? (S.lang === 'ar' && tm.name_ar ? tm.name_ar : tm.name) : t('company');
const memberName = m => m ? (S.lang === 'ar' && m.full_name_ar ? m.full_name_ar : m.full_name) : t('someone');

// ───────────── Dates (always Muscat time) ─────────────
function todayISO() { return new Date().toLocaleDateString('en-CA', { timeZone: TZ }); }
function isoAdd(iso, days) { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); }
function isoDiff(a, b) { return Math.round((new Date(a + 'T12:00:00Z') - new Date(b + 'T12:00:00Z')) / 864e5); }
function dayOfISO(ts) { return new Date(ts).toLocaleDateString('en-CA', { timeZone: TZ }); }
const loc = () => S.lang === 'ar' ? 'ar-OM-u-nu-latn' : 'en-GB';
function fmtDate(iso, opts = { day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!iso) return '';
  return new Date(iso.length === 10 ? iso + 'T12:00:00Z' : iso).toLocaleDateString(loc(), { timeZone: iso.length === 10 ? 'UTC' : TZ, ...opts });
}
function fmtDay(iso) { return fmtDate(iso, { weekday: 'short', day: 'numeric', month: 'short' }); }
function fmtTime(tm) { if (!tm) return ''; const [H, M] = tm.split(':'); return new Date(Date.UTC(2000, 0, 1, +H, +M)).toLocaleTimeString(loc(), { timeZone: 'UTC', hour: 'numeric', minute: '2-digit' }); }
function fmtWhen(ts) {
  const s = (Date.now() - new Date(ts)) / 1000;
  if (s < 60) return t('just_now');
  if (s < 3600) return t('min_ago', { n: Math.floor(s / 60) });
  if (s < 86400) return t('hr_ago', { n: Math.floor(s / 3600) });
  const d = isoDiff(todayISO(), dayOfISO(ts));
  if (d === 1) return t('yesterday');
  if (d < 7) return t('days_ago', { n: d });
  return fmtDate(ts);
}
function relDay(iso) {
  const d = isoDiff(iso, todayISO());
  if (d === 0) return t('today'); if (d === 1) return t('tomorrow'); if (d === -1) return t('yesterday');
  if (d > 1 && d < 7) return t('in_days', { n: d });
  if (d < -1 && d > -7) return t('days_ago', { n: -d });
  return fmtDate(iso, { day: 'numeric', month: 'short' });
}
function greeting() {
  const hr = +new Date().toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', hour12: false });
  return hr < 12 ? t('good_morning') : hr < 17 ? t('good_afternoon') : t('good_evening');
}
const omr = n => (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
function fmtSize(b) { if (!b) return ''; if (b < 1024) return b + ' B'; if (b < 1048576) return (b / 1024).toFixed(0) + ' KB'; return (b / 1048576).toFixed(1) + ' MB'; }

// ───────────── Permissions (the database enforces the same rules) ─────────────
const can = {
  admin: () => !!S.me?.is_admin,                       // Admin page: people, codes, passwords, settings
  manager: () => !!(S.me?.is_admin || S.me?.is_manager), // every team-work power (not Admin page, not Finance)
  finance: () => can.admin() || S.teamMembers.some(x => x.member_id === S.me?.id && x.team_id === 'finance'),
  inTeam: id => id === 'finance' ? can.finance() : can.manager() || S.teamMembers.some(x => x.member_id === S.me?.id && x.team_id === id),
  lead: id => id === 'finance' ? can.admin() || S.teamMembers.some(x => x.member_id === S.me?.id && x.team_id === id && x.is_lead)
    : can.manager() || S.teamMembers.some(x => x.member_id === S.me?.id && x.team_id === id && x.is_lead),
  anyLead: () => can.manager() || S.teamMembers.some(x => x.member_id === S.me?.id && x.is_lead),
  announce: id => id ? can.lead(id) : can.manager(),
  event: id => id ? can.lead(id) : can.manager(),
};
const myTeams = () => S.teams.filter(tm => S.teamMembers.some(x => x.member_id === S.me?.id && x.team_id === tm.id));
const postableTeams = () => can.manager() ? S.teams.filter(tm => can.inTeam(tm.id)) : myTeams();
const leadTeams = () => S.teams.filter(tm => can.lead(tm.id));
const teamMembersOf = id => S.teamMembers.filter(x => x.team_id === id).map(x => ({ ...S.membersById[x.member_id], is_lead: x.is_lead })).filter(m => m.id && m.active);
const teamsOfMember = mid => S.teamMembers.filter(x => x.member_id === mid).map(x => ({ ...S.teamsById[x.team_id], is_lead: x.is_lead })).filter(x => x.id);

// ───────────── Data ─────────────
async function q(promise) {
  const { data, error } = await promise;
  if (error) { console.error(error); throw new Error(friendlyError(error)); }
  return data;
}
function friendlyError(e) {
  const m = e.message || String(e);
  if (/row-level security|permission denied|violates row-level/i.test(m)) return t('err_permission');
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return t('err_offline');
  if (/JWT expired/i.test(m)) return t('err_session');
  if (/check constraint/i.test(m)) return t('err_check');
  return m.replace(/^.*?ERROR:\s*/, '');
}
async function loadBase() {
  const [members, teams, tms, settings] = await Promise.all([
    q(sb.from('portal_members').select('*').order('sort').order('full_name')),
    q(sb.from('portal_teams').select('*').order('sort')),
    q(sb.from('portal_team_members').select('*')),
    q(sb.from('portal_settings').select('*')),
  ]);
  S.members = members; S.membersById = Object.fromEntries(members.map(m => [m.id, m]));
  S.teams = teams; S.teamsById = Object.fromEntries(teams.map(x => [x.id, x]));
  S.teamMembers = tms;
  S.settings = Object.fromEntries(settings.map(x => [x.key, x.value]));
  S.me = members.find(m => m.user_id === S.session?.user?.id) || null;
}

// Private files: upload to the "portal" bucket, show through short-lived signed links.
const PATH_SAFE = s => s.normalize('NFKD').replace(/[^\w.\-]+/g, '_').replace(/_+/g, '_').slice(-80) || 'file';
async function uploadFile(file, scope) {
  if (file.size > 50 * 1048576) throw new Error(t('err_too_big'));
  const path = `${scope || 'company'}/${S.me.id}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}-${PATH_SAFE(file.name)}`;
  const { error } = await sb.storage.from('portal').upload(path, file, { contentType: file.type || 'application/octet-stream', upsert: false });
  if (error) throw new Error(friendlyError(error));
  return { path, name: file.name, size: file.size, type: file.type };
}
const urlCache = new Map();
async function signedUrl(path) {
  const c = urlCache.get(path);
  if (c && c.exp > Date.now()) return c.url;
  const { data, error } = await sb.storage.from('portal').createSignedUrl(path, 3600);
  if (error) return null;
  urlCache.set(path, { url: data.signedUrl, exp: Date.now() + 3300e3 });
  return data.signedUrl;
}
function fileThumb(f, cls = 'thumb') {
  const isImg = /^image\//.test(f.type || f.mime || '');
  const el = h('a', { class: cls + (isImg ? ' is-img' : ' is-doc'), href: '#', title: f.name, onclick: async e => {
    e.preventDefault(); const u = await signedUrl(f.path || f.storage_path);
    if (!u) return toast(t('err_file'), 'bad');
    if (isImg) lightbox(u, f.name); else window.open(u, '_blank', 'noopener');
  } });
  if (isImg) {
    const img = h('img', { alt: f.name, loading: 'lazy' }); el.append(img);
    signedUrl(f.path || f.storage_path).then(u => { if (u) img.src = u; });
  } else add(el, [icon('file', 20), h('span', null, f.name), h('small', null, fmtSize(f.size || f.size_bytes))]);
  return el;
}

// ───────────── People bits ─────────────
const AV_COLORS = ['#072F72', '#0E7C66', '#C2410C', '#A16207', '#4338CA', '#BE185D', '#0369A1', '#6D28D9'];
function avatar(m, size = 32) {
  const name = m?.full_name || '?';
  const ini = name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  let hsh = 0; for (const ch of (m?.id || name)) hsh = (hsh * 31 + ch.charCodeAt(0)) >>> 0;
  return h('span', { class: 'av', style: { width: size + 'px', height: size + 'px', fontSize: Math.round(size * 0.38) + 'px', background: AV_COLORS[hsh % AV_COLORS.length] }, title: name, 'aria-hidden': 'true' }, ini);
}
function teamChip(id, small) {
  const tm = S.teamsById[id];
  return h('span', { class: 'chip team' + (small ? ' sm' : ''), style: { '--tc': tm?.color || '#072F72' } }, h('i'), teamName(tm));
}
function byline(memberId, ts, extra) {
  const m = S.membersById[memberId];
  return h('div', { class: 'byline' }, avatar(m, 26), h('b', null, memberName(m)), h('span', { class: 'muted' }, fmtWhen(ts)), extra);
}

// ───────────── Feedback: toasts, dialogs, lightbox ─────────────
function toast(msg, kind = 'ok') {
  let box = $('#toasts'); if (!box) { box = h('div', { id: 'toasts', role: 'status', 'aria-live': 'polite' }); document.body.append(box); }
  const el = h('div', { class: 'toast ' + kind }, icon(kind === 'bad' ? 'alert' : 'check', 16), h('span', null, msg));
  box.append(el); setTimeout(() => el.classList.add('out'), 3200); setTimeout(() => el.remove(), 3600);
}
let modalStack = [];
function modal({ title, body, actions = [], wide, onClose }) {
  const close = () => { wrap.remove(); modalStack = modalStack.filter(x => x !== wrap); document.body.classList.toggle('modal-open', modalStack.length > 0); onClose && onClose(); last?.focus?.(); };
  const last = document.activeElement;
  const panel = h('div', { class: 'modal' + (wide ? ' wide' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('header', null, h('h2', null, title), h('button', { class: 'icon-btn', 'aria-label': t('close'), onclick: close }, icon('x'))),
    h('div', { class: 'modal-body' }, body),
    actions.length ? h('footer', null, actions) : null);
  const wrap = h('div', { class: 'modal-wrap', onmousedown: e => { if (e.target === wrap) close(); } }, panel);
  wrap._close = close;
  document.body.append(wrap); modalStack.push(wrap); document.body.classList.add('modal-open');
  setTimeout(() => (panel.querySelector('[autofocus], input, textarea, select') || panel.querySelector('button')).focus(), 30);
  return { close, panel };
}
function confirmBox(text, okLabel, danger = true) {
  return new Promise(res => {
    let done = false;
    const m = modal({ title: t('are_you_sure'), body: h('p', null, text), onClose: () => { if (!done) res(false); },
      actions: [h('button', { class: 'btn ghost', onclick: () => m.close() }, t('cancel')),
        h('button', { class: 'btn ' + (danger ? 'danger' : 'primary'), onclick: () => { done = true; m.close(); res(true); } }, okLabel)] });
  });
}
function lightbox(url, name) {
  const wrap = h('div', { class: 'lightbox', onclick: () => wrap.remove(), tabindex: '-1' },
    h('img', { src: url, alt: name }), h('div', { class: 'lb-bar' }, h('span', null, name), h('a', { href: url, target: '_blank', rel: 'noopener', onclick: e => e.stopPropagation() }, icon('download', 16), t('open_original'))));
  wrap.addEventListener('keydown', e => e.key === 'Escape' && wrap.remove());
  document.body.append(wrap); wrap.focus();
}

// Form building
function field(label, input, hint) {
  const id = input.id || ('f' + Math.random().toString(36).slice(2, 8)); input.id = id;
  return h('div', { class: 'field' }, h('label', { for: id }, label), input, hint ? h('small', { class: 'hint' }, hint) : null);
}
function select(options, value, attrs = {}) {
  return h('select', attrs, options.map(([v, l]) => h('option', { value: v, selected: String(v) === String(value ?? '') }, l)));
}
function teamSelect(teams, value, withCompany) {
  const opts = teams.map(tm => [tm.id, teamName(tm)]);
  if (withCompany) opts.unshift(['', t('whole_company')]);
  return select(opts, value);
}
function memberSelect(value, teamId, withNone = true) {
  let list = S.members.filter(m => m.active && m.user_id);
  if (teamId) { const inT = new Set(teamMembersOf(teamId).map(m => m.id)); list = [...list.filter(m => inT.has(m.id)), ...list.filter(m => !inT.has(m.id))]; }
  const opts = list.map(m => [m.id, memberName(m) + (m.title ? ' — ' + m.title : '')]);
  if (withNone) opts.unshift(['', t('nobody_yet')]);
  return select(opts, value);
}
async function busy(btn, fn) {
  if (btn.disabled) return; btn.disabled = true; btn.classList.add('loading');
  try { return await fn(); } catch (e) { toast(e.message, 'bad'); } finally { btn.disabled = false; btn.classList.remove('loading'); }
}
// File picker with previews
function filePicker(multiple = true, accept) {
  const files = [];
  const list = h('div', { class: 'picked' });
  const input = h('input', { type: 'file', multiple, accept, class: 'sr-only', onchange: () => { for (const f of input.files) files.push(f); input.value = ''; draw(); } });
  const drop = h('label', { class: 'drop', ondragover: e => { e.preventDefault(); drop.classList.add('over'); }, ondragleave: () => drop.classList.remove('over'),
    ondrop: e => { e.preventDefault(); drop.classList.remove('over'); for (const f of e.dataTransfer.files) files.push(f); draw(); } },
    input, icon('upload', 20), h('span', null, t('drop_files')), h('small', null, t('max_25mb')));
  function draw() {
    clear(list); files.forEach((f, i) => list.append(h('span', { class: 'chip file' }, icon(/^image/.test(f.type) ? 'image' : 'file', 14), f.name.slice(0, 40), h('small', null, fmtSize(f.size)),
      h('button', { type: 'button', 'aria-label': t('remove'), onclick: () => { files.splice(i, 1); draw(); } }, icon('x', 12)))));
  }
  return { el: h('div', null, drop, list), files };
}

function empty(iconName, title, text, action) {
  return h('div', { class: 'empty' }, h('div', { class: 'empty-ic' }, icon(iconName, 26)), h('h3', null, title), text ? h('p', null, text) : null, action);
}
function pageHead(title, sub, actions) {
  return h('div', { class: 'page-head' }, h('div', null, h('h1', null, title), sub ? h('p', { class: 'sub' }, sub) : null), actions ? h('div', { class: 'actions' }, actions) : null);
}
function segmented(options, value, onchange) {
  const box = h('div', { class: 'seg', role: 'tablist' });
  options.forEach(([v, l]) => box.append(h('button', { role: 'tab', 'aria-selected': String(v === value), class: v === value ? 'on' : '', onclick: () => onchange(v) }, l)));
  return box;
}

// ───────────── Comments (shared by updates, ideas, tasks, announcements) ─────────────
function commentsBlock(type, id, startOpen) {
  const box = h('div', { class: 'comments' });
  const list = h('div', { class: 'c-list' });
  const countEl = h('span');
  let loaded = false, open = !!startOpen;
  const toggle = h('button', { class: 'link-btn', onclick: () => { open = !open; render(); } }, icon('message', 15), countEl);
  async function load() {
    const rows = await q(sb.from('portal_comments').select('*').eq('parent_type', type).eq('parent_id', id).order('created_at'));
    loaded = true; clear(list);
    countEl.textContent = rows.length ? t('n_comments', { n: rows.length }) : t('comment');
    rows.forEach(c => list.append(h('div', { class: 'c' }, avatar(S.membersById[c.author_id], 24),
      h('div', null, h('div', { class: 'c-top' }, h('b', null, memberName(S.membersById[c.author_id])), h('span', { class: 'muted' }, fmtWhen(c.created_at)),
        (c.author_id === S.me.id || can.manager()) ? h('button', { class: 'link-btn sm', onclick: async () => { await q(sb.from('portal_comments').delete().eq('id', c.id)); load(); } }, t('delete')) : null),
        richText(c.body)))));
  }
  const ta = h('textarea', { rows: 1, placeholder: t('write_comment'), maxlength: 2000, onkeydown: e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) send.click(); } });
  const send = h('button', { class: 'btn sm primary', onclick: () => busy(send, async () => {
    if (!ta.value.trim()) return;
    await q(sb.from('portal_comments').insert({ parent_type: type, parent_id: id, body: ta.value.trim() }));
    ta.value = ''; await load();
  }) }, icon('send', 14), t('send'));
  const form = h('div', { class: 'c-form' }, ta, send);
  function render() {
    box.classList.toggle('open', open);
    if (open && !loaded) load();
  }
  add(box, [toggle, h('div', { class: 'c-body' }, list, form)]);
  // count without opening
  sb.from('portal_comments').select('id', { count: 'exact', head: true }).eq('parent_type', type).eq('parent_id', id)
    .then(({ count }) => { if (!loaded) countEl.textContent = count ? t('n_comments', { n: count }) : t('comment'); });
  render();
  return box;
}

// ───────────── Router ─────────────
const ROUTES = {};
function route(name, fn) { ROUTES[name] = fn; }
function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }
function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '') || 'home';
  const [path, qs] = raw.split('?');
  const parts = path.split('/').map(decodeURIComponent);
  return { name: parts[0], arg: parts[1], params: new URLSearchParams(qs || '') };
}
let renderToken = 0;
async function render() {
  if (!S.me) return;
  const r = parseHash();
  const fn = ROUTES[r.name] || ROUTES.home;
  const main = $('#main'); const my = ++renderToken;
  document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === r.name || (r.name === 'team' && a.dataset.nav === 'team:' + r.arg)));
  const view = h('div', { class: 'view' });
  clear(main).append(h('div', { class: 'loading-page' }, h('span', { class: 'spinner' })));
  try {
    await fn(view, r);
    if (my !== renderToken) return;
    clear(main).append(view);
    if (!modalStack.length) { main.focus({ preventScroll: true }); window.scrollTo(0, 0); }
  } catch (e) {
    if (my !== renderToken) return;
    console.error(e);
    clear(main).append(empty('alert', t('err_load'), e.message, h('button', { class: 'btn', onclick: render }, icon('refresh', 16), t('try_again'))));
  }
}
window.addEventListener('hashchange', () => { closeSheets(); render(); });
function closeSheets() { document.body.classList.remove('nav-open'); [...modalStack].reverse().forEach(w => w._close()); }
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (modalStack.length) { e.preventDefault(); modalStack[modalStack.length - 1]._close(); }
  else if (document.body.classList.contains('nav-open')) document.body.classList.remove('nav-open');
});
