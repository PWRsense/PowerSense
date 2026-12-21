/* Teams, Ideas, Tasks, Files, Finance */
'use strict';

const TEAM_IC = { crown: 'crown', cpu: 'cpu', megaphone: 'megaphone', wallet: 'wallet', gear: 'gear', heart: 'heart', users: 'users' };

// ───────────── Teams overview ─────────────
route('teams', async (view) => {
  const [ups, tasks, ideas] = await Promise.all([
    q(sb.from('portal_updates').select('team_id,created_at').gte('created_at', new Date(Date.now() - 30 * 864e5).toISOString())),
    q(sb.from('portal_tasks').select('team_id,status').neq('status', 'done')),
    q(sb.from('portal_ideas').select('team_id,status').eq('status', 'new')),
  ]);
  add(view, pageHead(t('teams'), t('teams_sub')));
  const grid = h('div', { class: 'team-grid' });
  S.teams.forEach(tm => {
    const people = teamMembersOf(tm.id);
    grid.append(h('a', { class: 'team-card', href: '#/team/' + tm.id, style: { '--tc': tm.color } },
      h('div', { class: 'tc-top' }, h('span', { class: 'tc-ic' }, icon(TEAM_IC[tm.icon] || 'users', 20)), can.inTeam(tm.id) && !can.manager() ? h('span', { class: 'chip sm mine' }, t('your_team')) : null),
      h('h2', null, teamName(tm)), h('p', null, tm.description),
      h('div', { class: 'tc-stats' },
        h('span', null, h('b', null, ups.filter(x => x.team_id === tm.id).length), t('updates_30d')),
        h('span', null, h('b', null, tasks.filter(x => x.team_id === tm.id).length), t('open_tasks')),
        h('span', null, h('b', null, ideas.filter(x => x.team_id === tm.id).length), t('new_ideas'))),
      h('div', { class: 'av-stack' }, people.slice(0, 6).map(m => avatar(m, 28)), people.length ? null : h('span', { class: 'muted sm' }, t('no_members')))));
  });
  view.append(grid);
});

// ───────────── One team ─────────────
route('team', async (view, r) => {
  const tm = S.teamsById[r.arg]; if (!tm) return go('#/teams');
  const tab = r.params.get('tab') || 'updates';
  const people = teamMembersOf(tm.id);
  const mine = can.inTeam(tm.id);
  view.append(h('section', { class: 'team-hero', style: { '--tc': tm.color } },
    h('div', { class: 'th-main' }, h('span', { class: 'tc-ic' }, icon(TEAM_IC[tm.icon] || 'users', 22)),
      h('div', null, h('h1', null, teamName(tm)), h('p', null, tm.description),
        h('div', { class: 'th-people' }, h('span', { class: 'av-stack' }, people.slice(0, 8).map(m => avatar(m, 28))),
          h('span', { class: 'muted' }, people.filter(m => m.is_lead).map(m => memberName(m)).join(', ') ? t('led_by', { names: people.filter(m => m.is_lead).map(m => memberName(m)).join(', ') }) : t('n_people', { n: people.length }))))),
    h('div', { class: 'actions' },
      mine ? h('button', { class: 'btn primary', onclick: () => openUpdateForm({ team: tm.id }) }, icon('plus', 16), t('post_update')) : null,
      h('button', { class: 'btn ' + (mine ? 'ghost' : 'primary'), onclick: () => openIdeaForm({ team: tm.id }) }, icon('lightbulb', 16), t('send_idea_to', { team: teamName(tm) })))));
  if (!mine) view.append(h('p', { class: 'note' }, icon('eye', 15), t('view_only_team')));

  const tabs = [['updates', t('updates')], ['tasks', t('tasks')], ['ideas', t('ideas')], ['files', t('files')], ['people', t('people')]];
  if (tm.id === 'finance') tabs.splice(1, 0, ['finance', t('finance')]);
  view.append(h('div', { class: 'tabs', role: 'tablist' }, tabs.map(([k, l]) => h('a', { role: 'tab', 'aria-selected': String(k === tab), class: k === tab ? 'on' : '', href: `#/team/${tm.id}?tab=${k}` }, l))));
  const body = h('div', { class: 'tab-body' }); view.append(body);

  if (tab === 'updates') {
    const kind = r.params.get('kind') || '';
    let uq = sb.from('portal_updates').select('*').eq('team_id', tm.id).order('happened_on', { ascending: false }).order('created_at', { ascending: false }).limit(60);
    if (kind) uq = uq.eq('kind', kind);
    const ups = await q(uq);
    body.append(h('div', { class: 'filters' }, [['', t('all')], ['update', t('kind_update')], ['milestone', t('kind_milestone')], ['photo', t('kind_photo')]].map(([k, l]) =>
      h('a', { class: 'pill' + (kind === k ? ' on' : ''), href: `#/team/${tm.id}?tab=updates${k ? '&kind=' + k : ''}` }, l))));
    if (!ups.length) body.append(empty('inbox', t('no_updates'), mine ? t('no_updates_mine') : t('no_updates_other'), mine ? h('button', { class: 'btn primary', onclick: () => openUpdateForm({ team: tm.id }) }, t('post_first_update')) : null));
    ups.forEach(u => body.append(updateCard(u, { noTeam: true })));
  } else if (tab === 'tasks') {
    await tasksView(body, { team: tm.id });
  } else if (tab === 'ideas') {
    await ideasView(body, { team: tm.id });
  } else if (tab === 'files') {
    await filesView(body, { team: tm.id });
  } else if (tab === 'finance') {
    await ROUTES.finance(body, { params: new URLSearchParams(), embedded: true });
  } else {
    const box = h('div', { class: 'people-grid' });
    people.forEach(m => box.append(personCard(m)));
    if (!people.length) box.append(empty('users', t('no_members'), can.admin() ? t('add_members_admin') : null));
    body.append(box);
  }
});

// ───────────── Ideas ─────────────
const IDEA_ST = ['new', 'reviewing', 'accepted', 'rejected', 'done'];
route('ideas', async (view, r) => {
  add(view, pageHead(t('ideas'), t('ideas_sub'), h('button', { class: 'btn primary', onclick: () => openIdeaForm({}) }, icon('lightbulb', 16), t('share_idea'))));
  await ideasView(view, { status: r.params.get('status') || '', team: r.params.get('team') || '', focus: r.params.get('id'), page: true });
});
async function ideasView(box, { team, status = '', focus, page }) {
  let iq = sb.from('portal_ideas').select('*').order('created_at', { ascending: false }).limit(200);
  if (team) iq = iq.eq('team_id', team);
  const [ideas, votes] = await Promise.all([q(iq), q(sb.from('portal_idea_votes').select('*'))]);
  const vmap = {}; votes.forEach(v => (vmap[v.idea_id] = vmap[v.idea_id] || []).push(v.member_id));
  const base = page ? '#/ideas?' + (team ? 'team=' + team + '&' : '') : `#/team/${team}?tab=ideas&`;
  const counts = Object.fromEntries(IDEA_ST.map(s => [s, ideas.filter(i => i.status === s).length]));
  box.append(h('div', { class: 'filters' },
    h('a', { class: 'pill' + (status ? '' : ' on'), href: base }, t('all'), h('small', null, ideas.length)),
    IDEA_ST.map(s => h('a', { class: 'pill st-' + s + (status === s ? ' on' : ''), href: base + 'status=' + s }, t('is_' + s), h('small', null, counts[s]))),
    page ? h('select', { class: 'pill-select', 'aria-label': t('team'), onchange: e => go('#/ideas?' + (e.target.value ? 'team=' + e.target.value : '')) },
      h('option', { value: '' }, t('all_teams')), S.teams.map(tm => h('option', { value: tm.id, selected: tm.id === team }, teamName(tm)))) : null));
  const list = ideas.filter(i => !status || i.status === status);
  if (!list.length) return box.append(empty('lightbulb', t('no_ideas'), t('no_ideas_hint'), h('button', { class: 'btn primary', onclick: () => openIdeaForm({ team }) }, t('share_idea'))));
  const wrap = h('div', { class: 'idea-list' });
  list.forEach(i => wrap.append(ideaCard(i, vmap[i.id] || [], i.id === focus)));
  box.append(wrap);
  if (focus) setTimeout(() => document.getElementById('idea-' + focus)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 80);
}
function ideaCard(i, voters, focus) {
  const voted = voters.includes(S.me.id);
  const answer = can.inTeam(i.team_id);
  const card = h('article', { class: 'panel idea st-' + i.status + (focus ? ' focus' : ''), id: 'idea-' + i.id },
    h('div', { class: 'idea-vote' }, h('button', { class: 'vote' + (voted ? ' on' : ''), 'aria-pressed': String(voted), 'aria-label': t('support_idea'), onclick: async e => {
      const b = e.currentTarget; b.disabled = true;
      if (voted) await q(sb.from('portal_idea_votes').delete().eq('idea_id', i.id).eq('member_id', S.me.id)); else await q(sb.from('portal_idea_votes').insert({ idea_id: i.id }));
      render();
    } }, icon('thumbs-up', 16), h('b', null, voters.length))),
    h('div', { class: 'idea-main' },
      h('div', { class: 'idea-top' }, h('span', { class: 'status st-' + i.status }, t('is_' + i.status)), h('span', { class: 'muted sm' }, t('to_team')), teamChip(i.team_id, true)),
      h('h3', null, i.title), i.body ? richText(i.body) : null,
      byline(i.author_id, i.created_at, i.author_id === S.me.id && i.status === 'new' ? h('button', { class: 'link-btn sm', onclick: () => openIdeaForm({ item: i }) }, t('edit')) : null),
      i.response || (i.status !== 'new' && i.responded_by) ? h('div', { class: 'response' }, h('div', { class: 'r-head' }, icon('message', 14), h('b', null, t('team_answer', { team: teamName(S.teamsById[i.team_id]) })), h('span', { class: 'muted sm' }, memberName(S.membersById[i.responded_by]) + ' · ' + fmtWhen(i.responded_at))), i.response ? richText(i.response) : null) : null,
      h('div', { class: 'idea-actions' },
        answer ? h('button', { class: 'btn sm', onclick: () => answerIdea(i) }, icon('check-circle', 15), i.status === 'new' ? t('answer_idea') : t('change_answer')) : null,
        commentsBlock('idea', i.id, focus))));
  return card;
}
function answerIdea(i) {
  let st = i.status === 'new' ? 'accepted' : i.status;
  const seg = h('div');
  const draw = () => clear(seg).append(h('div', { class: 'choice-row' }, ['reviewing', 'accepted', 'rejected', 'done'].map(s =>
    h('button', { type: 'button', class: 'choice st-' + s + (st === s ? ' on' : ''), onclick: () => { st = s; draw(); } }, t('is_' + s), h('small', null, t('is_' + s + '_hint'))))));
  draw();
  const resp = h('textarea', { rows: 4, maxlength: 2000, placeholder: t('ph_response') }); resp.value = i.response || '';
  const m = modal({ title: t('answer_idea'), body: h('div', { class: 'form' }, h('p', null, h('b', null, i.title)), seg, field(t('message_to_sender'), resp)),
    actions: [h('button', { class: 'btn ghost', onclick: () => m.close() }, t('cancel')),
      h('button', { class: 'btn primary', onclick: e => busy(e.currentTarget, async () => {
        await q(sb.rpc('portal_respond_idea', { p_idea: i.id, p_status: st, p_response: resp.value }));
        m.close(); afterSave(t('answer_sent'));
      }) }, t('send_answer'))] });
}

// ───────────── Tasks ─────────────
const TASK_ST = ['todo', 'doing', 'review', 'done'];
route('tasks', async (view, r) => {
  const scope = r.params.get('view') || 'mine';
  add(view, pageHead(t('tasks'), t('tasks_sub'), postableTeams().length ? h('button', { class: 'btn primary', onclick: () => openTaskForm({}) }, icon('plus', 16), t('add_task')) : null));
  view.append(h('div', { class: 'filters' }, segmented([['mine', t('my_tasks')], ['teams', t('my_teams')], ['all', t('everyone')]], scope, v => go('#/tasks?view=' + v))));
  await tasksView(view, { scope, focus: r.params.get('id') });
});
async function tasksView(box, { team, scope, focus }) {
  let tq = sb.from('portal_tasks').select('*').order('due_on', { nullsFirst: false }).order('created_at', { ascending: false }).limit(300);
  if (team) tq = tq.eq('team_id', team);
  else if (scope === 'mine') tq = tq.eq('assignee_id', S.me.id);
  else if (scope === 'teams') { const ids = myTeams().map(x => x.id); tq = ids.length ? tq.in('team_id', ids) : tq.eq('team_id', '__none__'); }
  const tasks = await q(tq);
  if (team && can.inTeam(team)) box.append(h('div', { class: 'row-end' }, h('button', { class: 'btn sm', onclick: () => openTaskForm({ team }) }, icon('plus', 15), t('add_task'))));
  if (!tasks.length) return box.append(empty('tasks', scope === 'mine' ? t('no_my_tasks') : t('no_tasks'), scope === 'mine' ? t('no_my_tasks_hint') : null));
  const board = h('div', { class: 'board' });
  TASK_ST.forEach(st => {
    const col = tasks.filter(x => x.status === st);
    board.append(h('section', { class: 'col-' + st, 'aria-label': t('ts_' + st) },
      h('h3', null, h('span', { class: 'st st-' + st }), t('ts_' + st), h('small', null, col.length)),
      col.length ? col.map(x => taskCard(x)) : h('p', { class: 'quiet sm' }, t('ts_empty_' + st))));
  });
  box.append(board);
  if (focus) { const tk = tasks.find(x => x.id === focus) || (await q(sb.from('portal_tasks').select('*').eq('id', focus)))[0]; if (tk) setTimeout(() => openTask(tk), 50); }
}
function taskCard(x) {
  const m = S.membersById[x.assignee_id];
  const late = x.due_on && x.due_on < todayISO() && x.status !== 'done';
  return h('button', { class: 'task-card pr-' + x.priority, onclick: () => openTask(x) },
    h('div', { class: 'tk-top' }, teamChip(x.team_id, true), x.priority === 'high' ? h('span', { class: 'chip hi sm' }, t('p_high')) : null),
    h('b', null, x.title),
    h('div', { class: 'tk-foot' }, m ? h('span', { class: 'who' }, avatar(m, 22), memberName(m).split(' ')[0]) : h('span', { class: 'muted sm' }, t('unassigned')),
      x.due_on ? h('span', { class: 'due' + (late ? ' late' : '') }, icon('clock', 13), relDay(x.due_on)) : null));
}
function openTask(x) {
  const canMove = x.assignee_id === S.me.id || x.created_by === S.me.id || can.lead(x.team_id);
  const canEdit = x.created_by === S.me.id || can.lead(x.team_id);
  const m = S.membersById[x.assignee_id];
  const move = async st => { await q(sb.from('portal_tasks').update({ status: st }).eq('id', x.id)); md.close(); afterSave(t('moved_to', { s: t('ts_' + st) })); };
  const md = modal({ title: x.title, wide: true, body: h('div', { class: 'task-detail' },
    h('div', { class: 'td-meta' },
      h('div', null, h('small', null, t('team')), teamChip(x.team_id)),
      h('div', null, h('small', null, t('assigned_to')), m ? h('span', { class: 'who' }, avatar(m, 24), memberName(m)) : h('span', { class: 'muted' }, t('unassigned'))),
      h('div', null, h('small', null, t('due')), h('span', null, x.due_on ? fmtDate(x.due_on) + ' (' + relDay(x.due_on) + ')' : '—')),
      h('div', null, h('small', null, t('priority')), h('span', null, t('p_' + x.priority))),
      h('div', null, h('small', null, t('created_by')), h('span', null, memberName(S.membersById[x.created_by]) + ', ' + fmtWhen(x.created_at)))),
    x.details ? richText(x.details) : h('p', { class: 'quiet' }, t('no_details')),
    h('div', { class: 'td-status' }, h('small', null, t('status')), h('div', { class: 'steps' }, TASK_ST.map(st =>
      h('button', { class: 'step st-' + st + (x.status === st ? ' on' : ''), disabled: !canMove || x.status === st, onclick: () => move(st) }, h('span', { class: 'st st-' + st }), t('ts_' + st))))),
    x.submission || (x.submission_files || []).length ? h('div', { class: 'response' }, h('div', { class: 'r-head' }, icon('send', 14), h('b', null, t('submitted_work')), x.submitted_at ? h('span', { class: 'muted sm' }, fmtWhen(x.submitted_at)) : null),
      x.submission ? richText(x.submission) : null, h('div', { class: 'docs' }, (x.submission_files || []).map(f => fileThumb(f, /^image/.test(f.type) ? 'thumb' : 'doc')))) : null,
    commentsBlock('task', x.id, true)),
    actions: [
      canEdit ? h('button', { class: 'btn ghost', onclick: () => { md.close(); openTaskForm({ item: x }); } }, icon('edit', 15), t('edit')) : null,
      h('span', { class: 'grow' }),
      x.assignee_id === S.me.id && x.status !== 'done' ? h('button', { class: 'btn primary', onclick: () => { md.close(); openSubmitTask(x); } }, icon('send', 15), t('submit_work')) : null,
      can.lead(x.team_id) && x.status === 'review' ? h('button', { class: 'btn primary', onclick: () => move('done') }, icon('check', 15), t('approve_done')) : null] });
}

// ───────────── Files ─────────────
route('files', async (view, r) => {
  add(view, pageHead(t('files'), t('files_sub'), h('button', { class: 'btn primary', onclick: () => openFileForm({ folder: r.params.get('folder') || undefined }) }, icon('upload', 16), t('add_files'))));
  await filesView(view, { folder: r.params.get('folder') || '', page: true });
});
async function filesView(box, { team, folder = '', page }) {
  let fq = sb.from('portal_files').select('*').order('created_at', { ascending: false }).limit(500);
  if (team) fq = fq.eq('team_id', team);
  const files = await q(fq);
  if (team && can.inTeam(team)) box.append(h('div', { class: 'row-end' }, h('button', { class: 'btn sm', onclick: () => openFileForm({ team }) }, icon('upload', 15), t('add_files'))));
  if (page) {
    box.append(h('div', { class: 'folders' }, FOLDERS_FOR_ME().map(f => h('a', { class: 'folder' + (folder === f ? ' on' : ''), href: folder === f ? '#/files' : '#/files?folder=' + f },
      icon('folder', 22), h('b', null, t('folder_' + f)), h('small', null, t('n_files', { n: files.filter(x => x.folder === f).length }))))));
  }
  const search = h('input', { type: 'search', class: 'search-in', placeholder: t('search_files'), 'aria-label': t('search_files') });
  const table = h('div', { class: 'file-list' });
  const draw = () => {
    const s = search.value.trim().toLowerCase();
    const list = files.filter(x => (!folder || x.folder === folder) && (!s || (x.name + ' ' + (x.description || '')).toLowerCase().includes(s)));
    clear(table);
    if (!list.length) return table.append(empty('folder', t('no_files'), t('no_files_hint')));
    list.forEach(f => {
      const isImg = /^image\//.test(f.mime || '');
      const open = async e => { e.preventDefault(); if (f.url) return window.open(f.url, '_blank', 'noopener'); const u = await signedUrl(f.storage_path); if (!u) return toast(t('err_file'), 'bad'); isImg ? lightbox(u, f.name) : window.open(u, '_blank', 'noopener'); };
      table.append(h('div', { class: 'file-row' },
        h('span', { class: 'f-ic' + (f.url ? ' link' : isImg ? ' img' : '') }, icon(f.url ? 'link' : isImg ? 'image' : 'file', 18)),
        h('a', { href: '#', class: 'f-name', onclick: open }, h('b', null, f.name), f.description ? h('small', null, f.description) : null),
        h('span', { class: 'f-meta' }, h('span', { class: 'chip sm' }, t('folder_' + f.folder)), f.team_id ? teamChip(f.team_id, true) : null),
        h('span', { class: 'f-by muted sm' }, memberName(S.membersById[f.uploaded_by]) + ' · ' + fmtDate(f.created_at, { day: 'numeric', month: 'short' }) + (f.size_bytes ? ' · ' + fmtSize(f.size_bytes) : '')),
        (f.uploaded_by === S.me.id || can.manager() || (f.team_id && can.lead(f.team_id))) ? h('button', { class: 'icon-btn sm', 'aria-label': t('delete'), onclick: async () => {
          if (!await confirmBox(t('confirm_delete_file', { name: f.name }), t('delete'))) return;
          await q(sb.from('portal_files').delete().eq('id', f.id));
          if (f.storage_path) await sb.storage.from('portal').remove([f.storage_path]);
          afterSave(t('deleted'));
        } }, icon('trash', 15)) : null));
    });
  };
  search.addEventListener('input', draw);
  box.append(h('div', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h2', null, folder ? t('folder_' + folder) : t('all_files')), search), table));
  draw();
}

// ───────────── Finance ─────────────
route('finance', async (view, r) => {
  if (!can.finance()) { if (!r.embedded) go('#/home'); return; }
  const [ledger, budget] = await Promise.all([
    q(sb.from('portal_ledger').select('*').order('entry_date', { ascending: false }).order('created_at', { ascending: false })),
    q(sb.from('portal_budget').select('*').order('sort').order('category')),
  ]);
  window.__budgetCats = budget.map(b => b.category);
  const fin = can.finance();
  const spent = ledger.filter(x => x.kind === 'expense').reduce((s, x) => s + +x.amount, 0);
  const income = ledger.filter(x => x.kind === 'income').reduce((s, x) => s + +x.amount, 0);
  const planned = budget.reduce((s, b) => s + +b.planned, 0);
  const sheet = S.settings['finance.sheet_url'];

  if (!r.embedded) add(view, pageHead(t('finance'), fin ? t('finance_sub_edit') : t('finance_sub_view'), [
    h('button', { class: 'btn ghost', onclick: () => exportCSV(ledger) }, icon('download', 16), t('export_excel')),
    fin ? h('button', { class: 'btn primary', onclick: () => openLedgerForm({}) }, icon('plus', 16), t('add_entry')) : null]));
  else view.append(h('div', { class: 'row-end' }, h('button', { class: 'btn sm ghost', onclick: () => exportCSV(ledger) }, icon('download', 15), t('export_excel')), fin ? h('button', { class: 'btn sm', onclick: () => openLedgerForm({}) }, icon('plus', 15), t('add_entry')) : null));
  if (!fin) view.append(h('p', { class: 'note' }, icon('lock', 15), t('finance_readonly')));

  view.append(h('div', { class: 'kpis' },
    kpi(t('budget_planned'), planned, 'OMR', budget.length ? t('n_categories', { n: budget.length }) : t('no_budget_yet')),
    kpi(t('money_in'), income, 'OMR', t('n_entries', { n: ledger.filter(x => x.kind === 'income').length }), 'in'),
    kpi(t('money_out'), spent, 'OMR', t('n_entries', { n: ledger.filter(x => x.kind === 'expense').length }), 'out'),
    kpi(t('balance'), income - spent, 'OMR', t('in_minus_out'), income - spent < 0 ? 'neg' : 'pos')));

  // budget vs spent
  const bBox = h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h2', null, t('budget_vs_spent')), fin ? h('button', { class: 'link-btn', onclick: () => openBudget(budget) }, icon('edit', 15), t('edit_budget')) : null));
  const cats = [...new Set([...budget.map(b => b.category), ...ledger.filter(x => x.kind === 'expense').map(x => x.category)])];
  if (!cats.length) bBox.append(h('p', { class: 'quiet' }, fin ? t('budget_empty_fin') : t('budget_empty')));
  const maxV = Math.max(1, ...cats.map(c => Math.max(+(budget.find(b => b.category === c)?.planned || 0), ledger.filter(x => x.kind === 'expense' && x.category === c).reduce((s, x) => s + +x.amount, 0))));
  cats.forEach(c => {
    const p = +(budget.find(b => b.category === c)?.planned || 0);
    const s = ledger.filter(x => x.kind === 'expense' && x.category === c).reduce((a, x) => a + +x.amount, 0);
    const over = p > 0 && s > p;
    bBox.append(h('div', { class: 'bar-row' + (over ? ' over' : '') },
      h('div', { class: 'bar-label' }, h('b', null, c), h('span', { class: 'num' }, omr(s) + ' / ' + (p ? omr(p) : '—'))),
      h('div', { class: 'bar' }, h('span', { class: 'plan', style: { width: (p / maxV * 100) + '%' } }), h('span', { class: 'spent', style: { width: (s / maxV * 100) + '%' } })),
      over ? h('small', { class: 'bad-text' }, t('over_budget', { n: omr(s - p) })) : p ? h('small', { class: 'muted' }, t('left_in_budget', { n: omr(p - s) })) : null));
  });
  if (cats.length) bBox.append(h('div', { class: 'legend' }, h('span', { class: 'lg plan' }, t('planned')), h('span', { class: 'lg spent' }, t('spent'))));

  // sheet link
  const sheetBox = h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h2', null, t('google_sheet'))),
    sheet ? h('a', { class: 'btn ghost', href: sheet, target: '_blank', rel: 'noopener' }, icon('table', 16), t('open_sheet'), icon('external', 14)) : h('p', { class: 'quiet' }, t('no_sheet')),
    fin ? h('button', { class: 'link-btn', onclick: () => setSheet(sheet) }, icon('link', 15), sheet ? t('change_link') : t('add_sheet_link')) : null);

  // ledger table
  const lBox = h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h2', null, t('all_entries'))));
  if (!ledger.length) lBox.append(empty('wallet', t('no_entries'), fin ? t('no_entries_fin') : t('no_entries_view'), fin ? h('button', { class: 'btn primary', onclick: () => openLedgerForm({}) }, t('add_first_entry')) : null));
  else {
    const tbl = h('table', { class: 'ledger' }, h('thead', null, h('tr', null, h('th', null, t('date')), h('th', null, t('description')), h('th', null, t('category')), h('th', { class: 'num' }, t('amount_omr')), h('th', null, ''))));
    const tb = h('tbody');
    ledger.forEach(x => tb.append(h('tr', { class: x.kind },
      h('td', { class: 'nowrap' }, fmtDate(x.entry_date, { day: 'numeric', month: 'short', year: '2-digit' })),
      h('td', null, h('b', null, x.description), x.notes ? h('small', { class: 'muted block' }, x.notes) : null, h('small', { class: 'muted block' }, memberName(S.membersById[x.created_by]))),
      h('td', null, h('span', { class: 'chip sm' }, x.category)),
      h('td', { class: 'num ' + x.kind }, (x.kind === 'income' ? '+' : '−') + omr(x.amount)),
      h('td', { class: 'nowrap' }, x.receipt_path ? h('button', { class: 'icon-btn sm', 'aria-label': t('receipt'), title: t('receipt'), onclick: async () => { const u = await signedUrl(x.receipt_path); u ? window.open(u, '_blank', 'noopener') : toast(t('err_file'), 'bad'); } }, icon('file', 15)) : null,
        fin ? h('button', { class: 'icon-btn sm', 'aria-label': t('edit'), onclick: () => openLedgerForm({ item: x }) }, icon('edit', 15)) : null))));
    tbl.append(tb, h('tfoot', null, h('tr', null, h('td', { colspan: 3 }, t('balance')), h('td', { class: 'num' }, omr(income - spent)), h('td'))));
    lBox.append(h('div', { class: 'table-wrap' }, tbl));
  }
  view.append(h('div', { class: 'grid-fin' }, h('div', { class: 'col' }, bBox, lBox), h('div', { class: 'col' }, sheetBox, h('section', { class: 'panel' }, h('h2', null, t('who_can_edit')), h('p', { class: 'muted' }, t('finance_rule')), h('div', { class: 'av-stack' }, teamMembersOf('finance').map(m => avatar(m, 28))), h('p', { class: 'sm' }, teamMembersOf('finance').map(memberName).join(', ') || t('no_members'))))));
});
function kpi(label, value, unit, sub, kind = '') {
  return h('div', { class: 'kpi ' + kind }, h('small', null, label), h('div', { class: 'kv' }, h('b', { class: 'num' }, omr(value)), h('span', null, unit)), h('small', { class: 'muted' }, sub));
}
function exportCSV(rows) {
  const cell = v => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const lines = [['Date', 'Type', 'Description', 'Category', 'Amount (OMR)', 'Notes', 'Added by'].map(cell).join(',')];
  rows.forEach(x => lines.push([x.entry_date, x.kind, x.description, x.category, (x.kind === 'expense' ? -1 : 1) * +x.amount, x.notes, S.membersById[x.created_by]?.full_name].map(cell).join(',')));
  const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = h('a', { href: URL.createObjectURL(blob), download: 'PowerSense-finance-' + todayISO() + '.csv' }); document.body.append(a); a.click(); a.remove();
}
function setSheet(cur) {
  const inp = h('input', { type: 'url', value: cur || '', placeholder: 'https://docs.google.com/spreadsheets/…' });
  const m = modal({ title: t('google_sheet'), body: h('div', { class: 'form' }, h('p', { class: 'muted' }, t('sheet_hint')), field(t('link'), inp)),
    actions: [h('button', { class: 'btn ghost', onclick: () => m.close() }, t('cancel')), h('button', { class: 'btn primary', onclick: e => busy(e.currentTarget, async () => {
      const v = inp.value.trim(); if (v && !/^https:\/\//.test(v)) throw new Error(t('err_link'));
      await q(sb.from('portal_settings').upsert({ key: 'finance.sheet_url', value: v, updated_at: new Date().toISOString() }));
      S.settings['finance.sheet_url'] = v; m.close(); afterSave(t('saved'));
    }) }, t('save'))] });
}
function openBudget(budget) {
  const rows = budget.map(b => ({ ...b }));
  const list = h('div', { class: 'budget-edit' });
  const draw = () => {
    clear(list);
    rows.forEach((b, i) => list.append(h('div', { class: 'b-row' },
      h('input', { value: b.category, maxlength: 60, 'aria-label': t('category'), oninput: e => b.category = e.target.value }),
      h('input', { type: 'number', min: 0, step: '0.001', value: b.planned, 'aria-label': t('planned'), oninput: e => b.planned = e.target.value }),
      h('button', { class: 'icon-btn sm', 'aria-label': t('remove'), onclick: () => { b._del = true; rows.splice(i, 1); if (b.id) rows._dead = [...(rows._dead || []), b.id]; draw(); } }, icon('x', 14)))));
    list.append(h('button', { class: 'link-btn', onclick: () => { rows.push({ category: '', planned: 0 }); draw(); } }, icon('plus', 14), t('add_category')));
  };
  draw();
  const m = modal({ title: t('edit_budget'), body: h('div', { class: 'form' }, h('p', { class: 'muted' }, t('budget_hint')), h('div', { class: 'b-row head' }, h('small', null, t('category')), h('small', null, t('planned_omr')), h('span')), list),
    actions: [h('button', { class: 'btn ghost', onclick: () => m.close() }, t('cancel')), h('button', { class: 'btn primary', onclick: e => busy(e.currentTarget, async () => {
      if (rows._dead?.length) await q(sb.from('portal_budget').delete().in('id', rows._dead));
      for (const [i, b] of rows.entries()) {
        if (!b.category.trim()) continue;
        const row = { category: b.category.trim(), planned: Math.max(0, +b.planned || 0), sort: i };
        if (b.id) await q(sb.from('portal_budget').update(row).eq('id', b.id)); else await q(sb.from('portal_budget').insert(row));
      }
      m.close(); afterSave(t('saved'));
    }) }, t('save'))] });
}
