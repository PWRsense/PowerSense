/* Create / edit forms. Each form saves, shows a toast and refreshes the page. */
'use strict';

function afterSave(msg) { toast(msg); render(); }

function openUpdateForm({ team, kind = 'update', item } = {}) {
  const teams = postableTeams();
  if (!teams.length) return toast(t('err_no_team'), 'bad');
  const teamSel = teamSelect(teams, item?.team_id || team || teams[0].id);
  const kindSel = select([['update', t('kind_update')], ['milestone', t('kind_milestone')], ['photo', t('kind_photo')]], item?.kind || kind);
  const title = h('input', { maxlength: 160, value: item?.title || '', placeholder: t('ph_update_title'), required: true });
  const body = h('textarea', { rows: 5, maxlength: 8000, placeholder: t('ph_update_body') }); body.value = item?.body || '';
  const day = h('input', { type: 'date', value: item?.happened_on || todayISO(), max: todayISO() });
  const picker = filePicker(true);
  const m = modal({
    title: item ? t('edit_update') : t('post_update'),
    body: h('div', { class: 'form' },
      h('div', { class: 'row2' }, field(t('team'), teamSel), field(t('type'), kindSel)),
      field(t('title'), title), field(t('details'), body),
      h('div', { class: 'row2' }, field(t('date_done'), day, t('hint_date_done')), h('div')),
      item ? null : field(t('photos_files'), picker.el)),
    actions: [h('button', { class: 'btn ghost', onclick: () => m.close() }, t('cancel')),
      h('button', { class: 'btn primary', onclick: e => busy(e.currentTarget, async () => {
        if (!title.value.trim()) { title.focus(); throw new Error(t('err_title')); }
        const files = [];
        for (const f of picker.files) files.push(await uploadFile(f, teamSel.value));
        const row = { team_id: teamSel.value, kind: kindSel.value, title: title.value.trim(), body: body.value.trim(), happened_on: day.value || todayISO() };
        if (item) await q(sb.from('portal_updates').update(row).eq('id', item.id));
        else await q(sb.from('portal_updates').insert({ ...row, files }));
        m.close(); afterSave(item ? t('saved') : t('posted'));
      }) }, item ? t('save') : t('post'))]
  });
}

function openIdeaForm({ team, item } = {}) {
  const teamSel = teamSelect(S.teams, item?.team_id || team || 'media');
  const title = h('input', { maxlength: 160, value: item?.title || '', placeholder: t('ph_idea_title') });
  const body = h('textarea', { rows: 5, maxlength: 4000, placeholder: t('ph_idea_body') }); body.value = item?.body || '';
  const m = modal({
    title: item ? t('edit_idea') : t('share_idea'),
    body: h('div', { class: 'form' },
      h('p', { class: 'muted' }, t('idea_intro')),
      field(t('send_to_team'), teamSel), field(t('your_idea'), title), field(t('why_how'), body)),
    actions: [h('button', { class: 'btn ghost', onclick: () => m.close() }, t('cancel')),
      h('button', { class: 'btn primary', onclick: e => busy(e.currentTarget, async () => {
        if (!title.value.trim()) { title.focus(); throw new Error(t('err_title')); }
        const row = { team_id: teamSel.value, title: title.value.trim(), body: body.value.trim() };
        if (item) await q(sb.from('portal_ideas').update(row).eq('id', item.id));
        else await q(sb.from('portal_ideas').insert(row));
        m.close(); afterSave(item ? t('saved') : t('idea_sent', { team: teamName(S.teamsById[row.team_id]) }));
      }) }, icon('send', 15), item ? t('save') : t('send_idea'))]
  });
}

function openTaskForm({ team, item, assignee } = {}) {
  const teams = postableTeams();
  if (!teams.length && !item) return toast(t('err_no_team'), 'bad');
  const teamSel = teamSelect(item ? S.teams.filter(x => x.id === item.team_id || can.inTeam(x.id)) : teams, item?.team_id || team || teams[0]?.id);
  const title = h('input', { maxlength: 160, value: item?.title || '', placeholder: t('ph_task_title') });
  const details = h('textarea', { rows: 4, maxlength: 4000, placeholder: t('ph_task_body') }); details.value = item?.details || '';
  let who = memberSelect(item?.assignee_id ?? assignee ?? '', teamSel.value);
  const whoWrap = h('div', null, field(t('assigned_to'), who));
  teamSel.addEventListener('change', () => { const v = who.value; who = memberSelect(v, teamSel.value); clear(whoWrap).append(field(t('assigned_to'), who)); });
  const due = h('input', { type: 'date', value: item?.due_on || '' });
  const pri = select([['low', t('p_low')], ['normal', t('p_normal')], ['high', t('p_high')]], item?.priority || 'normal');
  const m = modal({
    title: item ? t('edit_task') : t('add_task'),
    body: h('div', { class: 'form' }, field(t('task'), title), field(t('details'), details),
      h('div', { class: 'row2' }, field(t('team'), teamSel), whoWrap),
      h('div', { class: 'row2' }, field(t('due'), due), field(t('priority'), pri))),
    actions: [
      item && (item.created_by === S.me.id || can.lead(item.team_id)) ? h('button', { class: 'btn ghost danger-text', onclick: async () => {
        if (!await confirmBox(t('confirm_delete_task'), t('delete'))) return;
        await q(sb.from('portal_tasks').delete().eq('id', item.id)); m.close(); afterSave(t('deleted'));
      } }, icon('trash', 15), t('delete')) : null,
      h('span', { class: 'grow' }),
      h('button', { class: 'btn ghost', onclick: () => m.close() }, t('cancel')),
      h('button', { class: 'btn primary', onclick: e => busy(e.currentTarget, async () => {
        if (!title.value.trim()) { title.focus(); throw new Error(t('err_title')); }
        const row = { team_id: teamSel.value, title: title.value.trim(), details: details.value.trim(), assignee_id: who.value || null, due_on: due.value || null, priority: pri.value };
        if (item) await q(sb.from('portal_tasks').update(row).eq('id', item.id));
        else await q(sb.from('portal_tasks').insert(row));
        m.close(); afterSave(item ? t('saved') : t('task_added'));
      }) }, item ? t('save') : t('add_task'))]
  });
}

function openSubmitTask(task) {
  const note = h('textarea', { rows: 4, maxlength: 4000, placeholder: t('ph_submission') }); note.value = task.submission || '';
  const picker = filePicker(true);
  const m = modal({
    title: t('submit_work'),
    body: h('div', { class: 'form' }, h('p', { class: 'muted' }, task.title), field(t('what_you_did'), note), field(t('attach_work'), picker.el)),
    actions: [h('button', { class: 'btn ghost', onclick: () => m.close() }, t('cancel')),
      h('button', { class: 'btn primary', onclick: e => busy(e.currentTarget, async () => {
        const files = [...(task.submission_files || [])];
        for (const f of picker.files) files.push(await uploadFile(f, task.team_id));
        await q(sb.from('portal_tasks').update({ submission: note.value.trim() || null, submission_files: files, status: 'review' }).eq('id', task.id));
        m.close(); afterSave(t('submitted'));
      }) }, icon('send', 15), t('submit_for_review'))]
  });
}

function openEventForm({ date, item } = {}) {
  const teams = leadTeams();
  if (!teams.length) return toast(t('err_lead_only'), 'bad');
  const teamSel = teamSelect(teams, item ? (item.team_id || '') : (can.manager() ? '' : teams[0].id), can.manager());
  const title = h('input', { maxlength: 160, value: item?.title || '', placeholder: t('ph_event_title') });
  const kind = select([['meeting', t('k_meeting')], ['deadline', t('k_deadline')], ['milestone', t('k_milestone')], ['event', t('k_event')], ['done', t('k_done')]], item?.kind || 'meeting');
  const d1 = h('input', { type: 'date', value: item?.starts_on || date || todayISO() });
  const d2 = h('input', { type: 'date', value: item?.ends_on || '' });
  const t1 = h('input', { type: 'time', value: item?.start_time?.slice(0, 5) || '' });
  const t2 = h('input', { type: 'time', value: item?.end_time?.slice(0, 5) || '' });
  const place = h('input', { maxlength: 160, value: item?.location || '', placeholder: t('ph_location') });
  const notes = h('textarea', { rows: 3, maxlength: 4000, placeholder: t('ph_event_notes') }); notes.value = item?.notes || '';
  const m = modal({
    title: item ? t('edit_event') : t('add_event'),
    body: h('div', { class: 'form' }, field(t('title'), title),
      h('div', { class: 'row2' }, field(t('type'), kind), field(t('for'), teamSel)),
      h('div', { class: 'row2' }, field(t('date'), d1), field(t('end_date'), d2, t('optional'))),
      h('div', { class: 'row2' }, field(t('start_time'), t1, t('optional')), field(t('end_time'), t2, t('optional'))),
      field(t('location'), place), field(t('notes'), notes)),
    actions: [
      item ? h('button', { class: 'btn ghost danger-text', onclick: async () => {
        if (!await confirmBox(t('confirm_delete_event'), t('delete'))) return;
        await q(sb.from('portal_events').delete().eq('id', item.id)); m.close(); afterSave(t('deleted'));
      } }, icon('trash', 15), t('delete')) : null,
      h('span', { class: 'grow' }),
      h('button', { class: 'btn ghost', onclick: () => m.close() }, t('cancel')),
      h('button', { class: 'btn primary', onclick: e => busy(e.currentTarget, async () => {
        if (!title.value.trim()) { title.focus(); throw new Error(t('err_title')); }
        if (!d1.value) throw new Error(t('err_date'));
        if (d2.value && d2.value < d1.value) throw new Error(t('err_end_date'));
        const row = { title: title.value.trim(), kind: kind.value, team_id: teamSel.value || null, starts_on: d1.value, ends_on: d2.value || null,
          start_time: t1.value || null, end_time: t2.value || null, location: place.value.trim() || null, notes: notes.value.trim() };
        if (item) await q(sb.from('portal_events').update(row).eq('id', item.id));
        else await q(sb.from('portal_events').insert(row));
        m.close(); afterSave(item ? t('saved') : t('event_added'));
      }) }, item ? t('save') : t('add_event'))]
  });
}

function openAnnouncementForm({ item } = {}) {
  const teams = leadTeams();
  if (!teams.length) return toast(t('err_lead_only'), 'bad');
  const teamSel = teamSelect(teams, item ? (item.team_id || '') : (can.manager() ? '' : teams[0].id), can.manager());
  const title = h('input', { maxlength: 160, value: item?.title || '', placeholder: t('ph_ann_title') });
  const body = h('textarea', { rows: 6, maxlength: 8000, placeholder: t('ph_ann_body') }); body.value = item?.body || '';
  const pinned = h('input', { type: 'checkbox', checked: item ? item.pinned : true });
  const important = h('input', { type: 'checkbox', checked: item?.important });
  const m = modal({
    title: item ? t('edit_announcement') : t('new_announcement'),
    body: h('div', { class: 'form' }, field(t('for'), teamSel), field(t('title'), title), field(t('message'), body),
      h('label', { class: 'check' }, pinned, h('span', null, h('b', null, t('pin_top')), h('small', null, t('pin_hint')))),
      h('label', { class: 'check' }, important, h('span', null, h('b', null, t('mark_important')), h('small', null, t('important_hint'))))),
    actions: [h('button', { class: 'btn ghost', onclick: () => m.close() }, t('cancel')),
      h('button', { class: 'btn primary', onclick: e => busy(e.currentTarget, async () => {
        if (!title.value.trim()) { title.focus(); throw new Error(t('err_title')); }
        const row = { team_id: teamSel.value || null, title: title.value.trim(), body: body.value.trim(), pinned: pinned.checked, important: important.checked };
        if (item) await q(sb.from('portal_announcements').update(row).eq('id', item.id));
        else await q(sb.from('portal_announcements').insert(row));
        m.close(); afterSave(item ? t('saved') : t('announced'));
      }) }, icon('megaphone', 15), item ? t('save') : t('publish'))]
  });
}

const ALL_FOLDERS = ['pitch', 'product', 'media', 'finance', 'legal', 'other'];
const FOLDERS_FOR_ME = () => ALL_FOLDERS.filter(f => f !== 'finance' || can.finance());
function openFileForm({ team, folder } = {}) {
  const teams = postableTeams();
  const teamSel = teamSelect(teams, team ?? (can.manager() ? '' : teams[0]?.id), can.manager());
  if (!teams.length && !can.manager()) return toast(t('err_no_team'), 'bad');
  const folderSel = select(FOLDERS_FOR_ME().map(f => [f, t('folder_' + f)]), folder || 'other');
  const desc = h('input', { maxlength: 1000, placeholder: t('ph_file_desc') });
  let mode = 'upload';
  const picker = filePicker(true);
  const linkName = h('input', { maxlength: 200, placeholder: t('ph_link_name') });
  const linkUrl = h('input', { type: 'url', placeholder: 'https://drive.google.com/…' });
  const pane = h('div');
  const drawPane = () => clear(pane).append(mode === 'upload' ? field(t('files'), picker.el) : h('div', null, field(t('name'), linkName), field(t('link'), linkUrl, t('link_hint'))));
  const seg = h('div');
  const drawSeg = () => clear(seg).append(segmented([['upload', t('upload_file')], ['link', t('add_link')]], mode, v => { mode = v; drawSeg(); drawPane(); }));
  drawSeg(); drawPane();
  const m = modal({
    title: t('add_files'),
    body: h('div', { class: 'form' }, seg, pane, h('div', { class: 'row2' }, field(t('folder'), folderSel), field(t('team'), teamSel)), field(t('description'), desc, t('optional'))),
    actions: [h('button', { class: 'btn ghost', onclick: () => m.close() }, t('cancel')),
      h('button', { class: 'btn primary', onclick: e => busy(e.currentTarget, async () => {
        const base = { folder: folderSel.value, team_id: teamSel.value || null, description: desc.value.trim() || null };
        if (mode === 'upload') {
          if (!picker.files.length) throw new Error(t('err_pick_file'));
          for (const f of picker.files) {
            const up = await uploadFile(f, teamSel.value);
            await q(sb.from('portal_files').insert({ ...base, name: f.name, storage_path: up.path, size_bytes: f.size, mime: f.type || null }));
          }
        } else {
          if (!/^https:\/\//i.test(linkUrl.value.trim())) throw new Error(t('err_link'));
          await q(sb.from('portal_files').insert({ ...base, name: linkName.value.trim() || linkUrl.value.trim().slice(8, 60), url: linkUrl.value.trim() }));
        }
        m.close(); afterSave(t('files_added'));
      }) }, t('save'))]
  });
}

const LEDGER_CATS = ['Hardware', 'Software', 'Marketing', 'Events', 'Transport', 'Sponsorship', 'Other'];
function openLedgerForm({ item } = {}) {
  const kind = h('div');
  let k = item?.kind || 'expense';
  const drawKind = () => clear(kind).append(segmented([['expense', t('expense')], ['income', t('income')]], k, v => { k = v; drawKind(); }));
  drawKind();
  const date = h('input', { type: 'date', value: item?.entry_date || todayISO() });
  const desc = h('input', { maxlength: 200, value: item?.description || '', placeholder: t('ph_ledger_desc') });
  const cats = [...new Set([...LEDGER_CATS, ...(window.__budgetCats || [])])];
  const cat = h('input', { list: 'cat-list', maxlength: 60, value: item?.category || 'Hardware' });
  const dl = h('datalist', { id: 'cat-list' }, cats.map(c => h('option', { value: c })));
  const amount = h('input', { type: 'number', min: '0.001', step: '0.001', inputmode: 'decimal', value: item?.amount || '', placeholder: '0.000' });
  const notes = h('input', { maxlength: 1000, value: item?.notes || '', placeholder: t('ph_ledger_notes') });
  const picker = filePicker(false, 'image/*,application/pdf');
  const m = modal({
    title: item ? t('edit_entry') : t('add_entry'),
    body: h('div', { class: 'form' }, kind, h('div', { class: 'row2' }, field(t('date'), date), field(t('amount_omr'), amount)),
      field(t('description'), desc), h('div', { class: 'row2' }, field(t('category'), cat), field(t('notes'), notes, t('optional'))), dl,
      item ? null : field(t('receipt'), picker.el, t('optional'))),
    actions: [
      item ? h('button', { class: 'btn ghost danger-text', onclick: async () => {
        if (!await confirmBox(t('confirm_delete_entry'), t('delete'))) return;
        await q(sb.from('portal_ledger').delete().eq('id', item.id)); m.close(); afterSave(t('deleted'));
      } }, icon('trash', 15), t('delete')) : null,
      h('span', { class: 'grow' }),
      h('button', { class: 'btn ghost', onclick: () => m.close() }, t('cancel')),
      h('button', { class: 'btn primary', onclick: e => busy(e.currentTarget, async () => {
        const amt = Math.round(parseFloat(amount.value) * 1000) / 1000;
        if (!(amt > 0)) { amount.focus(); throw new Error(t('err_amount')); }
        if (!desc.value.trim()) { desc.focus(); throw new Error(t('err_desc')); }
        const row = { kind: k, entry_date: date.value || todayISO(), description: desc.value.trim(), category: cat.value.trim() || 'Other', amount: amt, notes: notes.value.trim() || null };
        if (!item && picker.files[0]) row.receipt_path = (await uploadFile(picker.files[0], 'finance')).path;
        if (item) await q(sb.from('portal_ledger').update(row).eq('id', item.id));
        else await q(sb.from('portal_ledger').insert(row));
        m.close(); afterSave(t('saved'));
      }) }, t('save'))]
  });
}
