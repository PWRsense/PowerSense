/* App shell: sign in / join, navigation, search, quick add, start-up. */
'use strict';

const root = () => $('#app');

// ───────────── Sign in & join ─────────────
function authScreen(mode) {
  const lang = h('button', { class: 'lang-btn', onclick: () => { setLang(S.lang === 'ar' ? 'en' : 'ar'); authScreen(mode); } }, icon('globe', 15), S.lang === 'ar' ? 'English' : 'العربية');
  const card = h('div', { class: 'auth-card' });
  const side = h('div', { class: 'auth-side' },
    h('img', { src: 'img/logo-light.png', alt: 'PowerSense', class: 'auth-logo' }),
    h('div', { class: 'auth-copy' }, h('h1', null, t('auth_title')), h('p', null, t('auth_lead'))),
    traceSvg(),
    h('ul', { class: 'auth-points' }, [['megaphone', 'ap_1'], ['calendar', 'ap_2'], ['users', 'ap_3'], ['wallet', 'ap_4']].map(([i, k]) => h('li', null, icon(i, 16), t(k)))),
    h('small', { class: 'auth-foot' }, t('private_space')));
  clear(root()).append(h('div', { class: 'auth' }, side, h('div', { class: 'auth-main' }, h('div', { class: 'auth-top' }, lang), card)));
  mode === 'join' ? joinForm(card) : signInForm(card);
}
function traceSvg() {
  // a circuit line with nodes: the portal's signature motif
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 400 60'); svg.setAttribute('class', 'auth-trace'); svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = '<path d="M0 30 H70 L85 12 H165 L180 30 H250 L265 48 H330 L345 30 H400" fill="none" stroke="rgba(254,196,3,.55)" stroke-width="2"/>' +
    [70, 165, 250, 330].map((x, i) => `<circle cx="${x}" cy="${[30, 12, 30, 48][i]}" r="${i === 2 ? 6 : 4}" fill="${i === 2 ? '#FEC403' : '#072F72'}" stroke="#FEC403" stroke-width="2"/>`).join('');
  return svg;
}
function signInForm(card) {
  const email = h('input', { type: 'email', autocomplete: 'username', required: true, dir: 'ltr' });
  const pw = h('input', { type: 'password', autocomplete: 'current-password', required: true });
  const err = h('p', { class: 'form-err', role: 'alert' });
  const btn = h('button', { class: 'btn primary block', type: 'submit' }, t('sign_in'));
  const form = h('form', { class: 'form', onsubmit: e => { e.preventDefault(); busy(btn, async () => {
    err.textContent = '';
    const { error } = await sb.auth.signInWithPassword({ email: email.value.trim(), password: pw.value });
    if (error) { err.textContent = /Invalid login/i.test(error.message) ? t('err_login') : /not confirmed/i.test(error.message) ? t('err_unconfirmed') : friendlyError(error); return; }
    await boot();
  }); } }, field(t('email'), email), field(t('password'), pw), err, btn);
  add(clear(card), [h('h2', null, t('welcome_back')), h('p', { class: 'muted' }, t('sign_in_lead')), form,
    h('div', { class: 'auth-alt' }, h('span', null, t('have_code')), h('a', { href: '#join', onclick: e => { e.preventDefault(); history.replaceState(null, '', '#join'); authScreen('join'); } }, t('join_with_code'))),
    h('p', { class: 'muted sm' }, t('forgot_pw'))]);
  setTimeout(() => email.focus(), 30);
}
function joinForm(card) {
  const code = h('input', { autocomplete: 'one-time-code', placeholder: 'PS-XXXX-XXXX', dir: 'ltr', class: 'code-in', maxlength: 14,
    oninput: () => { const raw = code.value.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^PS/, '').slice(0, 8); code.value = raw ? 'PS-' + raw.slice(0, 4) + (raw.length > 4 ? '-' + raw.slice(4) : '') : ''; } });
  const err = h('p', { class: 'form-err', role: 'alert' });
  const step2 = h('div');
  const btn = h('button', { class: 'btn primary block', type: 'submit' }, t('check_code'));
  let invite = null;
  const form = h('form', { class: 'form', onsubmit: e => { e.preventDefault(); busy(btn, async () => {
    err.textContent = '';
    if (!invite) {
      const rows = await q(sb.rpc('portal_check_invite', { p_code: code.value }));
      if (!rows.length) { err.textContent = t('err_invite'); return; }
      invite = rows[0]; code.disabled = true; btn.textContent = t('create_account');
      const email = h('input', { type: 'email', autocomplete: 'email', required: true, dir: 'ltr', id: 'j-email' });
      const pw = h('input', { type: 'password', autocomplete: 'new-password', minlength: 8, required: true, id: 'j-pw' });
      add(clear(step2), [h('div', { class: 'hello' }, avatar({ full_name: invite.full_name, id: invite.full_name }, 40), h('div', null, h('b', null, t('hello_name', { name: invite.full_name })), h('small', { class: 'muted' }, invite.title || t('team_member')))),
        field(t('your_email'), email, t('email_hint')), field(t('choose_password'), pw, t('min_8'))]);
      setTimeout(() => email.focus(), 30);
      return;
    }
    const email = $('#j-email').value.trim(), pw = $('#j-pw').value;
    if (pw.length < 8) { err.textContent = t('min_8'); return; }
    const { data, error } = await sb.auth.signUp({ email, password: pw, options: { data: { invite_code: code.value.trim().toUpperCase() } } });
    if (error) { err.textContent = /Database error/i.test(error.message) ? t('err_invite') : /already registered/i.test(error.message) ? t('err_email_used') : friendlyError(error); return; }
    if (!data.session) {
      const r2 = await sb.auth.signInWithPassword({ email, password: pw });
      if (r2.error) { err.textContent = t('err_unconfirmed'); return; }
    }
    history.replaceState(null, '', location.pathname + '#/home');
    await boot(true);
  }); } }, field(t('invite_code'), code, t('code_hint')), step2, err, btn);
  add(clear(card), [h('h2', null, t('join_team')), h('p', { class: 'muted' }, t('join_lead')), form,
    h('div', { class: 'auth-alt' }, h('span', null, t('have_account')), h('a', { href: '#', onclick: e => { e.preventDefault(); history.replaceState(null, '', location.pathname); authScreen('in'); } }, t('sign_in')))]);
  setTimeout(() => code.focus(), 30);
}
async function signOut() { await sb.auth.signOut(); S.me = null; history.replaceState(null, '', location.pathname); authScreen('in'); }

// ───────────── Shell ─────────────
function navLink(hash, ic, label, key, badge) {
  return h('a', { href: hash, class: 'nav-a', dataset: { nav: key } }, icon(ic, 18), h('span', null, label), badge ? h('span', { class: 'badge', id: 'badge-' + key, hidden: true }) : null);
}
function buildShell() {
  const side = h('aside', { class: 'side', id: 'side', 'aria-label': t('menu') },
    h('a', { class: 'brand', href: '#/home' }, h('img', { src: 'img/logo-light.png', alt: 'PowerSense' }), h('span', null, t('team_portal'))),
    h('button', { class: 'search-btn', onclick: openSearch }, icon('search', 16), h('span', null, t('search')), h('kbd', null, 'Ctrl K')),
    h('nav', null,
      navLink('#/home', 'home', t('home'), 'home'),
      navLink('#/announcements', 'megaphone', t('announcements'), 'announcements', true),
      navLink('#/calendar', 'calendar', t('calendar'), 'calendar'),
      navLink('#/journey', 'route', t('journey'), 'journey'),
      h('h4', null, t('work')),
      navLink('#/tasks', 'tasks', t('tasks'), 'tasks', true),
      navLink('#/ideas', 'lightbulb', t('ideas'), 'ideas', true),
      navLink('#/reels', 'clapperboard', t('reels'), 'reels'),
      navLink('#/files', 'folder', t('files'), 'files'),
      can.finance() ? navLink('#/finance', 'wallet', t('finance'), 'finance') : null,
      h('h4', null, h('a', { href: '#/teams', dataset: { nav: 'teams' } }, t('teams'))),
      S.teams.map(tm => h('a', { href: '#/team/' + tm.id, class: 'nav-a team-a', dataset: { nav: 'team:' + tm.id }, style: { '--tc': tm.color } }, h('i'), h('span', null, teamName(tm)), can.inTeam(tm.id) && !can.admin() ? h('small', null, t('yours')) : null)),
      h('h4', null, t('company')),
      navLink('#/people', 'users', t('people'), 'people'),
      can.admin() ? navLink('#/admin', 'shield', t('admin'), 'admin') : null),
    h('div', { class: 'side-foot' },
      h('a', { href: '#/profile', class: 'me', dataset: { nav: 'profile' } }, avatar(S.me, 34), h('span', null, h('b', null, memberName(S.me)), h('small', null, S.me.title || t('team_member')))),
      h('button', { class: 'icon-btn', 'aria-label': S.lang === 'ar' ? 'English' : 'العربية', title: S.lang === 'ar' ? 'English' : 'العربية', onclick: () => { setLang(S.lang === 'ar' ? 'en' : 'ar'); buildShell(); render(); } }, icon('globe', 17)),
      h('button', { class: 'icon-btn', 'aria-label': t('sign_out'), title: t('sign_out'), onclick: signOut }, icon('log-out', 17))));
  const top = h('header', { class: 'topbar' },
    h('button', { class: 'icon-btn', 'aria-label': t('menu'), onclick: () => document.body.classList.toggle('nav-open') }, icon('menu')),
    h('a', { href: '#/home', class: 'top-brand' }, h('img', { src: 'img/logo.png', alt: 'PowerSense' })),
    h('button', { class: 'icon-btn', 'aria-label': t('search'), onclick: openSearch }, icon('search')),
    h('a', { href: '#/profile', 'aria-label': t('my_profile') }, avatar(S.me, 32)));
  const quick = h('button', { class: 'fab', 'aria-label': t('quick_add'), title: t('quick_add'), onclick: openQuick }, icon('plus', 24));
  const tabbar = h('nav', { class: 'tabbar', 'aria-label': t('menu') },
    navLink('#/home', 'home', t('home'), 'home'),
    navLink('#/calendar', 'calendar', t('calendar'), 'calendar'),
    h('span', { class: 'tab-gap' }),
    navLink('#/tasks', 'tasks', t('tasks'), 'tasks'),
    navLink('#/ideas', 'lightbulb', t('ideas'), 'ideas'));
  clear(root()).append(h('div', { class: 'shell' }, side, h('div', { class: 'scrim', onclick: () => document.body.classList.remove('nav-open') }),
    h('div', { class: 'content' }, top, h('div', { id: 'offline', class: 'offline', hidden: navigator.onLine }, icon('alert', 15), t('offline_note')),
      h('main', { id: 'main', tabindex: '-1' })), quick, tabbar));
  refreshBadges();
}

async function refreshBadges() {
  if (!S.me) return;
  const ids = myTeams().map(x => x.id);
  const [anns, reads, tasks, ideas] = await Promise.all([
    sb.from('portal_announcements').select('id'), sb.from('portal_reads').select('announcement_id').eq('member_id', S.me.id),
    sb.from('portal_tasks').select('id', { count: 'exact', head: true }).eq('assignee_id', S.me.id).in('status', ['todo', 'doing']),
    ids.length || can.manager() ? (can.manager() ? sb.from('portal_ideas').select('id', { count: 'exact', head: true }) : sb.from('portal_ideas').select('id', { count: 'exact', head: true }).in('team_id', ids)).eq('status', 'new') : { count: 0 }]);
  const read = new Set((reads.data || []).map(r => r.announcement_id));
  const set = (k, n) => { const b = $('#badge-' + k); if (b) { b.textContent = n; b.hidden = !n; } };
  set('announcements', (anns.data || []).filter(a => !read.has(a.id)).length);
  set('tasks', tasks.count || 0);
  set('ideas', ideas.count || 0);
}

// ───────────── Quick add ─────────────
function openQuick() {
  const items = [
    postableTeams().length && ['plus', t('post_update'), t('qa_update'), () => openUpdateForm({})],
    ['lightbulb', t('share_idea'), t('qa_idea'), () => openIdeaForm({})],
    ['clapperboard', t('new_reel'), t('rs_who_script'), () => openReelForm({})],
    postableTeams().length && ['tasks', t('add_task'), t('qa_task'), () => openTaskForm({})],
    can.anyLead() && ['calendar', t('add_event'), t('qa_event'), () => openEventForm({})],
    can.anyLead() && ['megaphone', t('new_announcement'), t('qa_ann'), () => openAnnouncementForm({})],
    (postableTeams().length || can.manager()) && ['upload', t('add_files'), t('qa_file'), () => openFileForm({})],
    can.finance() && ['wallet', t('add_entry'), t('qa_finance'), () => openLedgerForm({})],
  ].filter(Boolean);
  const m = modal({ title: t('quick_add'), body: h('div', { class: 'quick' }, items.map(([ic, l, d, fn]) => h('button', { class: 'quick-item', onclick: () => { m.close(); fn(); } }, h('span', { class: 'qi-ic' }, icon(ic, 20)), h('span', null, h('b', null, l), h('small', null, d))))) });
}

// ───────────── Search (Ctrl+K) ─────────────
async function openSearch() {
  const inp = h('input', { type: 'search', placeholder: t('search_everything'), class: 'search-big', 'aria-label': t('search') });
  const out = h('div', { class: 'results', role: 'listbox' });
  const m = modal({ title: t('search'), body: h('div', null, inp, out) });
  let timer, active = 0;
  const pages = [['#/home', t('home'), 'home'], ['#/announcements', t('announcements'), 'megaphone'], ['#/calendar', t('calendar'), 'calendar'], ['#/journey', t('journey'), 'route'], ['#/tasks', t('tasks'), 'tasks'], ['#/ideas', t('ideas'), 'lightbulb'], ['#/reels', t('reels'), 'clapperboard'], ['#/files', t('files'), 'folder'], ...(can.finance() ? [['#/finance', t('finance'), 'wallet']] : []), ['#/people', t('people'), 'users'], ['#/profile', t('my_profile'), 'user'], ...S.teams.map(tm => ['#/team/' + tm.id, teamName(tm), 'users'])];
  const show = rows => {
    clear(out); active = 0;
    if (!rows.length) return out.append(h('p', { class: 'quiet' }, t('no_results')));
    rows.forEach(([href, label, ic, sub], i) => out.append(h('a', { href, class: 'result' + (i === 0 ? ' on' : ''), role: 'option', onclick: () => m.close() }, icon(ic, 16), h('span', null, label, sub ? h('small', null, sub) : null))));
  };
  const run = async () => {
    const s = inp.value.trim(); const like = '%' + s.replace(/[%_,()]/g, ' ') + '%';
    const local = pages.filter(p => p[1].toLowerCase().includes(s.toLowerCase()));
    const ppl = S.members.filter(x => (x.full_name + ' ' + (x.full_name_ar || '') + ' ' + (x.title || '')).toLowerCase().includes(s.toLowerCase())).map(x => ['#/people', x.full_name, 'user', x.title]);
    if (s.length < 2) return show(local.slice(0, 8));
    const [a, u, i, tk, f, e] = await Promise.all([
      sb.from('portal_announcements').select('id,title').or(`title.ilike.${like},body.ilike.${like}`).limit(5),
      sb.from('portal_updates').select('id,title,team_id').or(`title.ilike.${like},body.ilike.${like}`).limit(6),
      sb.from('portal_ideas').select('id,title').or(`title.ilike.${like},body.ilike.${like}`).limit(5),
      sb.from('portal_tasks').select('id,title').or(`title.ilike.${like},details.ilike.${like}`).limit(5),
      sb.from('portal_files').select('id,name,folder').or(`name.ilike.${like},description.ilike.${like}`).limit(5),
      sb.from('portal_events').select('id,title,starts_on').ilike('title', like).limit(5)]);
    show([...local, ...ppl,
      ...(a.data || []).map(x => ['#/announcements', x.title, 'megaphone', t('announcements')]),
      ...(e.data || []).map(x => ['#/calendar?d=' + x.starts_on, x.title, 'calendar', fmtDate(x.starts_on)]),
      ...(u.data || []).map(x => ['#/team/' + x.team_id, x.title, 'inbox', teamName(S.teamsById[x.team_id])]),
      ...(tk.data || []).map(x => ['#/tasks?view=all&id=' + x.id, x.title, 'tasks', t('tasks')]),
      ...(i.data || []).map(x => ['#/ideas?id=' + x.id, x.title, 'lightbulb', t('ideas')]),
      ...(f.data || []).map(x => ['#/files?folder=' + x.folder, x.name, 'file', t('folder_' + x.folder)])].slice(0, 14));
  };
  inp.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 180); });
  inp.addEventListener('keydown', e => {
    const rs = [...out.querySelectorAll('.result')]; if (!rs.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); rs[active].classList.remove('on'); active = (active + (e.key === 'ArrowDown' ? 1 : rs.length - 1)) % rs.length; rs[active].classList.add('on'); rs[active].scrollIntoView({ block: 'nearest' }); }
    if (e.key === 'Enter') { e.preventDefault(); rs[active].click(); location.hash = rs[active].getAttribute('href'); }
  });
  run();
}
document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && S.me) { e.preventDefault(); openSearch(); } });

// ───────────── Install as an app ─────────────
let installEvt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
function installButton() {
  if (window.matchMedia('(display-mode: standalone)').matches) return h('p', { class: 'ok-text' }, icon('check', 15), t('installed'));
  if (installEvt) return h('button', { class: 'btn', onclick: async () => { installEvt.prompt(); await installEvt.userChoice; installEvt = null; render(); } }, icon('smartphone', 16), t('install_now'));
  return h('ul', { class: 'steps-list' }, h('li', null, t('install_iphone')), h('li', null, t('install_android')));
}
window.addEventListener('online', () => { const o = $('#offline'); if (o) o.hidden = true; });
window.addEventListener('offline', () => { const o = $('#offline'); if (o) o.hidden = false; });

// ───────────── Start ─────────────
async function boot(fresh) {
  const { data } = await sb.auth.getSession();
  S.session = data.session;
  if (!S.session) return authScreen(location.hash.startsWith('#join') ? 'join' : 'in');
  try { await loadBase(); }
  catch (e) { return clear(root()).append(empty('alert', t('err_load'), e.message, h('button', { class: 'btn', onclick: () => boot() }, t('try_again')))); }
  if (!S.me) {
    clear(root()).append(h('div', { class: 'auth-solo' }, empty('lock', t('no_access'), t('no_access_text'), h('button', { class: 'btn', onclick: signOut }, t('sign_out')))));
    return;
  }
  if (location.hash.startsWith('#join') || !location.hash.startsWith('#/')) history.replaceState(null, '', location.pathname + '#/home');
  buildShell(); await render();
  sb.rpc('portal_touch').then(() => {});
  if (fresh) toast(t('welcome_in', { name: S.me.full_name.split(' ')[0] }));
}
sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT' && S.me) { S.me = null; authScreen('in'); } });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.me) refreshBadges(); });
setInterval(() => { if (S.me && document.visibilityState === 'visible') refreshBadges(); }, 60000);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
boot();
