/* Home, Announcements, Calendar, Journey */
'use strict';

// ───────────── Home ─────────────
route('home', async (view) => {
  const today = todayISO(), from = isoAdd(today, -7), to = isoAdd(today, 14);
  const myTeamIds = myTeams().map(x => x.id);
  const [anns, reads, events, updates, tasks, ideas, acts, doneTasks] = await Promise.all([
    q(sb.from('portal_announcements').select('*').order('pinned', { ascending: false }).order('created_at', { ascending: false }).limit(6)),
    q(sb.from('portal_reads').select('announcement_id').eq('member_id', S.me.id)),
    q(sb.from('portal_events').select('*').gte('starts_on', from).lte('starts_on', to).order('starts_on').order('start_time', { nullsFirst: true })),
    q(sb.from('portal_updates').select('*').gte('happened_on', from).order('created_at', { ascending: false })),
    q(sb.from('portal_tasks').select('*').eq('assignee_id', S.me.id).neq('status', 'done').order('due_on', { nullsFirst: false })),
    myTeamIds.length || can.manager() ? q((can.manager() ? sb.from('portal_ideas').select('*') : sb.from('portal_ideas').select('*').in('team_id', myTeamIds)).eq('status', 'new').order('created_at', { ascending: false }).limit(5)) : [],
    q(sb.from('portal_activity').select('*').order('created_at', { ascending: false }).limit(10)),
    q(sb.from('portal_tasks').select('id,done_at').eq('status', 'done').gte('done_at', from + 'T00:00:00+04:00')),
  ]);
  const readSet = new Set(reads.map(r => r.announcement_id));
  const cd = S.settings['company.countdown'];

  // header
  const head = h('section', { class: 'home-head' },
    h('div', null,
      h('p', { class: 'date-line' }, fmtDate(today, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })),
      h('h1', null, greeting() + COMMA() + memberName(S.me).split(' ')[0]),
      h('p', { class: 'sub' }, S.me.title ? S.me.title + ' · ' : '', myTeams().map(teamName).join(COMMA()) || t('no_team_yet'))),
    cd?.date && cd?.label && isoDiff(cd.date, today) >= 0 ? h('div', { class: 'countdown' },
      h('b', null, isoDiff(cd.date, today)), h('span', null, isoDiff(cd.date, today) === 1 ? t('day_to') : t('days_to')), h('strong', null, cd.label)) : null);

  // signature: the day trace — what happened behind us, what is coming
  const counts = {};
  const bump = (d, k) => { counts[d] = counts[d] || { done: 0, plan: 0 }; counts[d][k]++; };
  updates.forEach(u => bump(u.happened_on, 'done'));
  doneTasks.forEach(x => bump(dayOfISO(x.done_at), 'done'));
  events.forEach(e => bump(e.starts_on, e.kind === 'done' ? 'done' : 'plan'));
  const trace = h('nav', { class: 'trace', 'aria-label': t('two_weeks') });
  for (let i = -7; i <= 7; i++) {
    const d = isoAdd(today, i), c = counts[d] || { done: 0, plan: 0 }, n = c.done + c.plan;
    trace.append(h('a', { href: '#/calendar?d=' + d, class: 'node' + (i < 0 ? ' past' : i > 0 ? ' future' : ' now') + (n ? ' has' : ''),
      'aria-label': fmtDay(d) + ': ' + t('n_things', { n }) },
      h('span', { class: 'wd' }, fmtDate(d, { weekday: 'short' })),
      h('span', { class: 'dot', style: { '--n': Math.min(n, 6) } }, n ? n : ''),
      h('span', { class: 'dn' }, fmtDate(d, { day: 'numeric' }))));
  }
  const traceBox = h('section', { class: 'panel trace-panel' },
    h('div', { class: 'panel-head' }, h('h2', null, t('two_weeks')), h('div', { class: 'legend' }, h('span', { class: 'lg past' }, t('what_we_did')), h('span', { class: 'lg now' }, t('today')), h('span', { class: 'lg future' }, t('whats_next'))), h('a', { class: 'link-btn', href: '#/calendar' }, t('open_calendar'))),
    trace);

  // pinned announcements
  const annBox = h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h2', null, t('announcements')), h('a', { class: 'link-btn', href: '#/announcements' }, t('see_all'))));
  const shown = anns.filter(a => a.pinned || isoDiff(today, dayOfISO(a.created_at)) <= 7).slice(0, 3);
  if (!shown.length) annBox.append(h('p', { class: 'quiet' }, t('no_announcements')));
  shown.forEach(a => annBox.append(h('a', { href: '#/announcements', class: 'ann-row' + (a.important ? ' important' : '') + (readSet.has(a.id) ? '' : ' unread') },
    h('div', { class: 'ann-ic' }, icon(a.important ? 'alert' : a.pinned ? 'pin' : 'megaphone', 16)),
    h('div', null, h('b', null, a.title), h('p', null, (a.body || '').slice(0, 140)), h('small', { class: 'muted' }, memberName(S.membersById[a.author_id]) + ' · ' + fmtWhen(a.created_at) + (a.team_id ? ' · ' + teamName(S.teamsById[a.team_id]) : ''))),
    readSet.has(a.id) ? null : h('span', { class: 'new-dot', title: t('new') }))));

  // agenda
  const upcoming = events.filter(e => (e.ends_on || e.starts_on) >= today).slice(0, 6);
  const agenda = h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h2', null, t('coming_up')),
    can.anyLead() ? h('button', { class: 'link-btn', onclick: () => openEventForm({}) }, icon('plus', 15), t('add_event')) : null));
  if (!upcoming.length) agenda.append(h('p', { class: 'quiet' }, t('no_events_soon')));
  upcoming.forEach(e => agenda.append(eventRow(e)));

  // my tasks
  const taskBox = h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h2', null, t('my_tasks')), h('a', { class: 'link-btn', href: '#/tasks?view=mine' }, t('see_all'))));
  if (!tasks.length) taskBox.append(h('p', { class: 'quiet' }, t('no_my_tasks')));
  tasks.slice(0, 5).forEach(x => taskBox.append(taskLine(x)));

  // ideas waiting
  const ideaBox = (myTeamIds.length || can.manager()) ? h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h2', null, t('ideas_waiting')), h('a', { class: 'link-btn', href: '#/ideas' }, t('see_all')))) : null;
  if (ideaBox) {
    if (!ideas.length) ideaBox.append(h('p', { class: 'quiet' }, t('no_ideas_waiting')));
    ideas.forEach(i => ideaBox.append(h('a', { class: 'mini-row', href: '#/ideas?id=' + i.id }, icon('lightbulb', 16), h('span', null, i.title), teamChip(i.team_id, true))));
  }

  // latest work
  const feed = h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h2', null, t('latest_work')), postableTeams().length ? h('button', { class: 'link-btn', onclick: () => openUpdateForm({}) }, icon('plus', 15), t('post_update')) : null));
  if (!updates.length) feed.append(h('p', { class: 'quiet' }, t('no_updates_week')));
  updates.slice(0, 4).forEach(u => feed.append(updateCard(u, { compact: true })));

  // activity
  const actBox = h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h2', null, t('activity'))));
  if (!acts.length) actBox.append(h('p', { class: 'quiet' }, t('no_activity')));
  const actList = h('ol', { class: 'activity' });
  acts.forEach(a => actList.append(activityItem(a)));
  actBox.append(actList);

  setTimeout(() => { const n = trace.querySelector('.now'); if (n && trace.scrollWidth > trace.clientWidth) trace.scrollLeft += n.getBoundingClientRect().left - trace.getBoundingClientRect().left - (trace.clientWidth - n.clientWidth) / 2; }, 60);
  add(view, [head, traceBox, h('div', { class: 'grid-home' },
    h('div', { class: 'col' }, annBox, agenda, feed),
    h('div', { class: 'col' }, taskBox, ideaBox, actBox))]);
});

function activityItem(a) {
  const m = S.membersById[a.member_id];
  const link = { announcement: '#/announcements', update: a.team_id ? '#/team/' + a.team_id : '#/home', idea: '#/ideas?id=' + a.object_id, event: '#/calendar', file: '#/files', ledger: '#/finance', task: '#/tasks', member: '#/people', reel: '#/reels?id=' + a.object_id }[a.object_type] || '#/home';
  return h('li', null, m ? avatar(m, 26) : h('span', { class: 'av claude-av', 'aria-hidden': 'true' }, icon('sparkles', 14)), h('div', null,
    h('p', null, h('b', null, m ? memberName(m) : 'Claude'), ' ', t('act_' + a.verb, { team: teamName(S.teamsById[a.team_id]) }), a.title ? [' ', h('a', { href: link }, a.title)] : null),
    h('small', { class: 'muted' }, fmtWhen(a.created_at))));
}

const KIND_IC = { meeting: 'users', deadline: 'flag', milestone: 'milestone', event: 'star', done: 'check-circle' };
function eventRow(e, opts = {}) {
  const tm = S.teamsById[e.team_id];
  const editable = can.event(e.team_id);
  return h('div', { class: 'ev-row k-' + e.kind, style: { '--tc': tm?.color || '#072F72' } },
    h('div', { class: 'ev-date' }, opts.noDate ? icon(KIND_IC[e.kind] || 'calendar', 18) : [h('b', null, fmtDate(e.starts_on, { day: 'numeric' })), h('span', null, fmtDate(e.starts_on, { month: 'short' }))]),
    h('div', { class: 'ev-main' },
      h('b', null, e.title),
      h('p', { class: 'muted' }, [
        opts.noDate ? null : relDay(e.starts_on),
        e.ends_on && e.ends_on !== e.starts_on ? ' – ' + fmtDate(e.ends_on, { day: 'numeric', month: 'short' }) : null,
        e.start_time ? ' · ' + fmtTime(e.start_time) + (e.end_time ? '–' + fmtTime(e.end_time) : '') : null,
        e.location ? ' · ' + e.location : null].filter(Boolean).join('').replace(/^ · /, '')),
      e.notes && opts.notes ? richText(e.notes) : null),
    h('div', { class: 'ev-side' }, h('span', { class: 'chip k' }, t('k_' + e.kind)), e.team_id ? teamChip(e.team_id, true) : h('span', { class: 'chip sm' }, t('company')),
      editable ? h('button', { class: 'icon-btn sm', 'aria-label': t('edit'), onclick: () => openEventForm({ item: e }) }, icon('edit', 15)) : null));
}

function taskLine(x) {
  const late = x.due_on && x.due_on < todayISO();
  return h('a', { class: 'task-line', href: '#/tasks?id=' + x.id },
    h('span', { class: 'st st-' + x.status }, icon(x.status === 'done' ? 'check-circle' : x.status === 'review' ? 'eye' : x.status === 'doing' ? 'circle-dot' : 'circle', 16)),
    h('span', { class: 'grow' }, x.title, h('small', { class: 'muted' }, teamName(S.teamsById[x.team_id]))),
    x.priority === 'high' ? h('span', { class: 'chip hi sm' }, t('p_high')) : null,
    x.due_on ? h('span', { class: 'due' + (late ? ' late' : '') }, icon('clock', 13), relDay(x.due_on)) : null);
}

// Update card (team feed, home, journey)
function updateCard(u, opts = {}) {
  const editable = u.author_id === S.me.id || can.lead(u.team_id);
  const files = u.files || [];
  const imgs = files.filter(f => /^image\//.test(f.type)), docs = files.filter(f => !/^image\//.test(f.type));
  const card = h('article', { class: 'update k-' + u.kind + (opts.compact ? ' compact' : '') },
    h('header', null, byline(u.author_id, u.created_at),
      h('div', { class: 'u-tags' }, u.kind !== 'update' ? h('span', { class: 'chip k-' + u.kind }, icon(u.kind === 'milestone' ? 'milestone' : 'camera', 13), t('kind_' + u.kind)) : null, opts.noTeam ? null : teamChip(u.team_id, true)),
      editable && !opts.compact ? h('div', { class: 'u-menu' },
        h('button', { class: 'icon-btn sm', 'aria-label': t('edit'), onclick: () => openUpdateForm({ item: u }) }, icon('edit', 15)),
        h('button', { class: 'icon-btn sm', 'aria-label': t('delete'), onclick: async () => {
          if (!await confirmBox(t('confirm_delete_update'), t('delete'))) return;
          await q(sb.from('portal_updates').delete().eq('id', u.id));
          const paths = files.map(f => f.path); if (paths.length) await sb.storage.from('portal').remove(paths);
          afterSave(t('deleted'));
        } }, icon('trash', 15))) : null),
    h('h3', null, u.title),
    u.happened_on !== dayOfISO(u.created_at) ? h('p', { class: 'muted sm' }, icon('calendar', 13), ' ' + t('done_on', { d: fmtDate(u.happened_on) })) : null,
    u.body ? (opts.compact ? h('p', { class: 'clip' }, u.body) : richText(u.body)) : null,
    imgs.length ? h('div', { class: 'gallery n' + Math.min(imgs.length, 4) }, imgs.slice(0, opts.compact ? 3 : 8).map(f => fileThumb(f))) : null,
    docs.length ? h('div', { class: 'docs' }, docs.map(f => fileThumb(f, 'doc'))) : null,
    opts.compact ? null : commentsBlock('update', u.id));
  return card;
}

// ───────────── Announcements ─────────────
route('announcements', async (view) => {
  const [anns, reads] = await Promise.all([
    q(sb.from('portal_announcements').select('*').order('pinned', { ascending: false }).order('created_at', { ascending: false }).limit(100)),
    q(sb.from('portal_reads').select('*')),
  ]);
  const active = S.members.filter(m => m.active && m.user_id).length;
  const seen = {}; reads.forEach(r => (seen[r.announcement_id] = seen[r.announcement_id] || []).push(r.member_id));
  add(view, pageHead(t('announcements'), t('announcements_sub'), can.anyLead() ? h('button', { class: 'btn primary', onclick: () => openAnnouncementForm({}) }, icon('plus', 16), t('new_announcement')) : null));
  if (!anns.length) return view.append(empty('megaphone', t('no_announcements'), can.anyLead() ? t('no_ann_lead') : t('no_ann_member')));
  const list = h('div', { class: 'stack' });
  anns.forEach(a => {
    const who = seen[a.id] || [];
    const editable = a.author_id === S.me.id || can.manager();
    list.append(h('article', { class: 'panel ann' + (a.important ? ' important' : '') + (a.pinned ? ' pinned' : '') },
      h('header', null,
        h('div', { class: 'ann-tags' }, a.pinned ? h('span', { class: 'chip pin' }, icon('pin', 13), t('pinned')) : null, a.important ? h('span', { class: 'chip imp' }, icon('alert', 13), t('important')) : null, a.team_id ? teamChip(a.team_id, true) : h('span', { class: 'chip sm' }, t('whole_company'))),
        editable ? h('div', { class: 'u-menu' },
          h('button', { class: 'icon-btn sm', 'aria-label': a.pinned ? t('unpin') : t('pin'), title: a.pinned ? t('unpin') : t('pin'), onclick: async () => { await q(sb.from('portal_announcements').update({ pinned: !a.pinned }).eq('id', a.id)); render(); } }, icon('pin', 15)),
          h('button', { class: 'icon-btn sm', 'aria-label': t('edit'), onclick: () => openAnnouncementForm({ item: a }) }, icon('edit', 15)),
          h('button', { class: 'icon-btn sm', 'aria-label': t('delete'), onclick: async () => { if (await confirmBox(t('confirm_delete_ann'), t('delete'))) { await q(sb.from('portal_announcements').delete().eq('id', a.id)); afterSave(t('deleted')); } } }, icon('trash', 15))) : null),
      h('h2', null, a.title),
      richText(a.body),
      h('footer', null, byline(a.author_id, a.created_at),
        h('button', { class: 'seen', onclick: () => showSeen(a, who) }, h('span', { class: 'av-stack' }, who.slice(0, 5).map(id => avatar(S.membersById[id], 22))), t('seen_by', { n: who.length, m: active }))),
      commentsBlock('announcement', a.id)));
  });
  view.append(list);
  // mark as seen
  const unread = anns.filter(a => !(seen[a.id] || []).includes(S.me.id)).map(a => ({ announcement_id: a.id }));
  if (unread.length) sb.from('portal_reads').upsert(unread, { onConflict: 'announcement_id,member_id', ignoreDuplicates: true }).then(() => refreshBadges());
});
function showSeen(a, who) {
  const set = new Set(who);
  const people = S.members.filter(m => m.active && m.user_id);
  modal({ title: t('seen_title'), body: h('div', { class: 'seen-list' },
    h('h4', null, t('seen_yes', { n: who.length })), people.filter(m => set.has(m.id)).map(m => h('div', { class: 'person-row' }, avatar(m, 28), h('span', null, memberName(m)))),
    h('h4', null, t('seen_no', { n: people.length - who.length })), people.filter(m => !set.has(m.id)).map(m => h('div', { class: 'person-row dim' }, avatar(m, 28), h('span', null, memberName(m))))) });
}

// ───────────── Calendar ─────────────
route('calendar', async (view, r) => {
  const sel = r.params.get('d') || todayISO();
  const mode = r.params.get('view') || 'month';
  const month = sel.slice(0, 7);
  const first = month + '-01';
  const startDow = new Date(first + 'T12:00:00Z').getUTCDay();   // 0 = Sunday (Oman week starts Sunday)
  const gridStart = isoAdd(first, -startDow);
  const gridEnd = isoAdd(gridStart, 41);
  const [events, updates, done] = await Promise.all([
    q(sb.from('portal_events').select('*').lte('starts_on', mode === 'agenda' ? isoAdd(todayISO(), 365) : gridEnd).gte('starts_on', mode === 'agenda' ? isoAdd(todayISO(), -1) : isoAdd(gridStart, -31)).order('starts_on').order('start_time', { nullsFirst: true })),
    q(sb.from('portal_updates').select('*').gte('happened_on', gridStart).lte('happened_on', gridEnd).order('created_at')),
    q(sb.from('portal_tasks').select('*').eq('status', 'done').gte('done_at', gridStart + 'T00:00:00+04:00').lte('done_at', gridEnd + 'T23:59:59+04:00')),
  ]);
  const onDay = d => events.filter(e => e.starts_on <= d && (e.ends_on || e.starts_on) >= d);
  const didDay = d => updates.filter(u => u.happened_on === d);
  const tasksDay = d => done.filter(x => dayOfISO(x.done_at) === d);
  const setQ = (d, v = mode) => go(`#/calendar?d=${d}&view=${v}`);

  add(view, pageHead(t('calendar'), t('calendar_sub'), [
    h('button', { class: 'btn ghost', onclick: () => downloadICS(), title: t('ics_hint') }, icon('download', 16), t('add_to_phone')),
    can.anyLead() ? h('button', { class: 'btn primary', onclick: () => openEventForm({ date: sel }) }, icon('plus', 16), t('add_event')) : null]));

  const bar = h('div', { class: 'cal-bar' },
    h('div', { class: 'cal-nav' },
      h('button', { class: 'icon-btn', 'aria-label': t('prev_month'), onclick: () => setQ(isoAdd(first, -1).slice(0, 7) + '-01') }, icon(S.lang === 'ar' ? 'chevron-right' : 'chevron-left')),
      h('h2', null, fmtDate(first, { month: 'long', year: 'numeric' })),
      h('button', { class: 'icon-btn', 'aria-label': t('next_month'), onclick: () => setQ(isoAdd(first, 32).slice(0, 7) + '-01') }, icon(S.lang === 'ar' ? 'chevron-left' : 'chevron-right')),
      h('button', { class: 'btn sm ghost', onclick: () => setQ(todayISO()) }, t('today'))),
    segmented([['month', t('month')], ['agenda', t('agenda')]], mode, v => setQ(sel, v)));
  view.append(bar);

  if (mode === 'agenda') {
    const up = events.filter(e => (e.ends_on || e.starts_on) >= todayISO());
    const box = h('div', { class: 'panel' });
    if (!up.length) box.append(empty('calendar', t('no_events_soon'), can.anyLead() ? t('add_first_event') : null));
    let lastMonth = '';
    up.forEach(e => { const mo = e.starts_on.slice(0, 7); if (mo !== lastMonth) { box.append(h('h3', { class: 'month-sep' }, fmtDate(mo + '-01', { month: 'long', year: 'numeric' }))); lastMonth = mo; } box.append(eventRow(e, { notes: true })); });
    return view.append(box);
  }

  const grid = h('div', { class: 'cal-grid', role: 'grid' });
  for (let i = 0; i < 7; i++) grid.append(h('div', { class: 'cal-dow', role: 'columnheader' }, fmtDate(isoAdd('2026-12-20', i), { weekday: 'short' })));
  for (let i = 0; i < 42; i++) {
    const d = isoAdd(gridStart, i), evs = onDay(d), did = didDay(d).length + tasksDay(d).length;
    const cls = ['cal-cell', d.slice(0, 7) !== month ? 'out' : '', d === todayISO() ? 'today' : '', d === sel ? 'sel' : '', d < todayISO() ? 'past' : ''].join(' ');
    grid.append(h('button', { class: cls, role: 'gridcell', 'aria-label': fmtDay(d) + ' — ' + t('n_events', { n: evs.length }) + ', ' + t('n_done', { n: did }), onclick: () => setQ(d) },
      h('span', { class: 'cd' }, fmtDate(d, { day: 'numeric' })),
      h('span', { class: 'cal-evs' }, evs.slice(0, 3).map(e => h('span', { class: 'cal-ev k-' + e.kind, style: { '--tc': S.teamsById[e.team_id]?.color || '#072F72' } }, e.title)),
        evs.length > 3 ? h('span', { class: 'more' }, '+' + (evs.length - 3)) : null),
      did ? h('span', { class: 'did', title: t('n_done', { n: did }) }, icon('check', 11), did) : null));
  }

  // selected day detail
  const dayEv = onDay(sel), dayUp = didDay(sel), dayTasks = tasksDay(sel);
  const detail = h('aside', { class: 'panel day-panel' },
    h('div', { class: 'panel-head' }, h('div', null, h('h2', null, fmtDate(sel, { weekday: 'long', day: 'numeric', month: 'long' })), h('p', { class: 'muted' }, relDay(sel))),
      can.anyLead() ? h('button', { class: 'icon-btn', 'aria-label': t('add_event'), onclick: () => openEventForm({ date: sel }) }, icon('plus')) : null),
    h('h3', { class: 'sec' }, icon('calendar', 15), sel >= todayISO() ? t('planned') : t('was_planned')),
    dayEv.length ? dayEv.map(e => eventRow(e, { noDate: true, notes: true })) : h('p', { class: 'quiet' }, t('nothing_planned')),
    h('h3', { class: 'sec' }, icon('check-circle', 15), t('what_we_did')),
    (dayUp.length || dayTasks.length) ? h('div', { class: 'did-list' },
      dayUp.map(u => h('a', { class: 'mini-row', href: '#/team/' + u.team_id }, avatar(S.membersById[u.author_id], 22), h('span', null, u.title), teamChip(u.team_id, true))),
      dayTasks.map(x => h('a', { class: 'mini-row', href: '#/tasks?id=' + x.id }, icon('check-circle', 16), h('span', null, x.title), teamChip(x.team_id, true))))
      : h('p', { class: 'quiet' }, sel > todayISO() ? t('future_day') : t('nothing_logged')),
    sel <= todayISO() && postableTeams().length ? h('button', { class: 'btn sm ghost', onclick: () => openUpdateForm({}) }, icon('plus', 14), t('log_work')) : null);

  view.append(h('div', { class: 'cal-layout' }, h('div', { class: 'panel cal-panel' }, grid), detail));
});

async function downloadICS() {
  const evs = await q(sb.from('portal_events').select('*').gte('starts_on', isoAdd(todayISO(), -90)).order('starts_on'));
  const esc = s => String(s || '').replace(/[\\;,]/g, m => '\\' + m).replace(/\n/g, '\\n');
  const d = s => s.replaceAll('-', '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//PowerSense//Team Portal//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:PowerSense Team', 'X-WR-TIMEZONE:Asia/Muscat'];
  evs.forEach(e => {
    lines.push('BEGIN:VEVENT', 'UID:' + e.id + '@pwrsense.com', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z');
    if (e.start_time) {
      const st = d(e.starts_on) + 'T' + e.start_time.replace(/:/g, '').slice(0, 4) + '00';
      const et = d(e.ends_on || e.starts_on) + 'T' + (e.end_time || e.start_time).replace(/:/g, '').slice(0, 4) + '00';
      lines.push('DTSTART;TZID=Asia/Muscat:' + st, 'DTEND;TZID=Asia/Muscat:' + et);
    } else lines.push('DTSTART;VALUE=DATE:' + d(e.starts_on), 'DTEND;VALUE=DATE:' + d(isoAdd(e.ends_on || e.starts_on, 1)));
    lines.push('SUMMARY:' + esc(e.title), 'DESCRIPTION:' + esc(e.notes), e.location ? 'LOCATION:' + esc(e.location) : null, 'END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  const blob = new Blob([lines.filter(Boolean).join('\r\n')], { type: 'text/calendar' });
  const a = h('a', { href: URL.createObjectURL(blob), download: 'PowerSense-team-calendar.ics' }); document.body.append(a); a.click(); a.remove();
  toast(t('ics_done'));
}

// ───────────── Journey (our story so far) ─────────────
route('journey', async (view, r) => {
  const team = r.params.get('team') || '';
  let uq = sb.from('portal_updates').select('*').in('kind', ['milestone', 'photo']).order('happened_on', { ascending: false }).order('created_at', { ascending: false }).limit(200);
  let eq = sb.from('portal_events').select('*').in('kind', ['milestone', 'done']).lte('starts_on', todayISO()).order('starts_on', { ascending: false }).limit(200);
  if (team) { uq = uq.eq('team_id', team); eq = eq.eq('team_id', team); }
  const [ups, evs, next] = await Promise.all([q(uq), q(eq), q(sb.from('portal_events').select('*').in('kind', ['milestone', 'deadline']).gt('starts_on', todayISO()).order('starts_on').limit(4))]);
  const items = [...ups.map(u => ({ d: u.happened_on, u })), ...evs.map(e => ({ d: e.starts_on, e }))].sort((a, b) => b.d.localeCompare(a.d));

  add(view, pageHead(t('journey'), t('journey_sub'), [
    h('button', { class: 'btn ghost', onclick: () => window.print() }, icon('printer', 16), t('print_pdf')),
    postableTeams().length ? h('button', { class: 'btn primary', onclick: () => openUpdateForm({ kind: 'milestone' }) }, icon('plus', 16), t('add_milestone')) : null]));
  view.append(h('div', { class: 'filters' }, h('a', { class: 'pill' + (team ? '' : ' on'), href: '#/journey' }, t('all_teams')),
    S.teams.map(tm => h('a', { class: 'pill' + (team === tm.id ? ' on' : ''), href: '#/journey?team=' + tm.id, style: { '--tc': tm.color } }, teamName(tm)))));

  if (next.length) view.append(h('section', { class: 'next-up' }, h('h2', null, t('next_milestones')), h('div', { class: 'next-list' },
    next.map(e => h('div', { class: 'next' }, h('b', null, isoDiff(e.starts_on, todayISO())), h('span', null, t('days')), h('p', null, e.title), h('small', null, fmtDate(e.starts_on)))))));

  if (!items.length) return view.append(empty('route', t('no_journey'), t('no_journey_hint')));
  const line = h('ol', { class: 'journey' });
  let lastMonth = '';
  items.forEach(it => {
    const mo = it.d.slice(0, 7);
    if (mo !== lastMonth) { line.append(h('li', { class: 'j-month' }, h('span', null, fmtDate(mo + '-01', { month: 'long', year: 'numeric' })))); lastMonth = mo; }
    if (it.u) {
      const imgs = (it.u.files || []).filter(f => /^image\//.test(f.type));
      line.append(h('li', { class: 'j-item k-' + it.u.kind, style: { '--tc': S.teamsById[it.u.team_id]?.color } },
        h('span', { class: 'j-dot' }), h('div', { class: 'j-date' }, fmtDate(it.d, { day: 'numeric', month: 'short' })),
        h('div', { class: 'j-body' }, h('div', { class: 'j-tags' }, teamChip(it.u.team_id, true), h('span', { class: 'muted sm' }, memberName(S.membersById[it.u.author_id]))),
          h('h3', null, it.u.title), it.u.body ? richText(it.u.body) : null,
          imgs.length ? h('div', { class: 'gallery n' + Math.min(imgs.length, 4) }, imgs.slice(0, 4).map(f => fileThumb(f))) : null)));
    } else {
      line.append(h('li', { class: 'j-item k-' + it.e.kind, style: { '--tc': S.teamsById[it.e.team_id]?.color } },
        h('span', { class: 'j-dot' }), h('div', { class: 'j-date' }, fmtDate(it.d, { day: 'numeric', month: 'short' })),
        h('div', { class: 'j-body' }, h('div', { class: 'j-tags' }, it.e.team_id ? teamChip(it.e.team_id, true) : h('span', { class: 'chip sm' }, t('company')), h('span', { class: 'chip k sm' }, t('k_' + it.e.kind))),
          h('h3', null, it.e.title), it.e.notes ? richText(it.e.notes) : null)));
    }
  });
  view.append(h('div', { class: 'panel' }, line));
});
