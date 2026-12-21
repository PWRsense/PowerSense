// Reels workspace: idea -> script (by Claude) -> filming -> editing (by Claude) -> review -> ready -> posted.
const REEL_ST = ['idea', 'script', 'filming', 'editing', 'review', 'ready', 'posted'];
const REEL_ICON = { idea: 'lightbulb', script: 'wand', filming: 'video', editing: 'clapperboard', review: 'play', ready: 'check', posted: 'send' };
// Who is the next step waiting on?
const REEL_WAIT = { idea: 'claude', script: 'team', filming: 'team', editing: 'claude', review: 'team', ready: 'team', posted: null };

route('reels', async (view, r) => {
  add(view, pageHead(t('reels'), t('reels_sub'), h('button', { class: 'btn primary', onclick: () => openReelForm({}) }, icon('plus', 16), t('new_reel'))));
  const reels = await q(sb.from('portal_reels').select('*').order('updated_at', { ascending: false }).limit(200));
  view.append(h('div', { class: 'reel-how' },
    REEL_ST.slice(0, 6).map((st, i) => h('div', { class: 'rh-step' }, h('span', { class: 'rh-ic' }, icon(REEL_ICON[st], 16)),
      h('b', null, t('rs_' + st)), h('small', null, t('rs_who_' + st))))));
  if (!reels.length) return view.append(empty('clapperboard', t('no_reels'), t('no_reels_hint'), h('button', { class: 'btn primary', onclick: () => openReelForm({}) }, icon('plus', 16), t('new_reel'))));
  const board = h('div', { class: 'board reel-board' });
  [['idea', 'script'], ['filming'], ['editing'], ['review'], ['ready', 'posted']].forEach(group => {
    const col = reels.filter(x => group.includes(x.status));
    const key = group[0];
    board.append(h('section', { 'aria-label': t('rcol_' + key) },
      h('h3', null, h('span', { class: 'st rst-' + key }), t('rcol_' + key), h('small', null, col.length)),
      col.length ? col.map(reelCard) : h('p', { class: 'quiet sm' }, t('rcol_empty_' + key))));
  });
  view.append(board);
  const focus = r.params.get('id');
  if (focus) { const x = reels.find(y => y.id === focus); if (x) setTimeout(() => { if (!document.querySelector('.modal-wrap')) openReel(x); }, 50); }
});

function reelWaitChip(x) {
  const w = REEL_WAIT[x.status];
  if (!w) return null;
  return w === 'claude' ? h('span', { class: 'chip sm claude' }, icon('sparkles', 12), t('rw_claude'))
    : h('span', { class: 'chip sm' }, t('rw_team_' + x.status));
}
function reelCard(x) {
  const a = S.membersById[x.author_id];
  return h('button', { class: 'task-card reel-card', onclick: () => openReel(x) },
    h('div', { class: 'tk-top' }, h('span', { class: 'chip sm rs rs-' + x.status }, icon(REEL_ICON[x.status], 12), t('rs_' + x.status)), reelWaitChip(x)),
    h('b', null, x.title),
    h('div', { class: 'tk-foot' }, a ? h('span', { class: 'who' }, avatar(a, 22), memberName(a).split(' ')[0]) : null,
      (x.footage || []).length ? h('span', { class: 'muted sm' }, icon('film', 13), ' ', x.footage.length) : null,
      h('span', { class: 'muted sm' }, fmtWhen(x.updated_at))));
}

function openReelForm({ item } = {}) {
  const title = h('input', { maxlength: 160, value: item?.title || '', placeholder: t('ph_reel_title') });
  const idea = h('textarea', { rows: 6, maxlength: 4000, placeholder: t('ph_reel_idea') }); idea.value = item?.idea || '';
  const m = modal({ title: item ? t('edit_reel') : t('new_reel'),
    body: h('div', { class: 'form' }, h('p', { class: 'muted' }, t('reel_intro')), field(t('reel_title'), title), field(t('reel_idea'), idea, t('reel_idea_hint'))),
    actions: [h('button', { class: 'btn ghost', onclick: () => m.close() }, t('cancel')),
      h('button', { class: 'btn primary', onclick: e => busy(e.currentTarget, async () => {
        if (!title.value.trim()) { title.focus(); throw new Error(t('err_title')); }
        const row = { title: title.value.trim(), idea: idea.value.trim() };
        if (item) await q(sb.from('portal_reels').update(row).eq('id', item.id));
        else await q(sb.from('portal_reels').insert(row));
        m.close(); afterSave(item ? t('saved') : t('reel_sent'));
      }) }, icon('send', 15), item ? t('save') : t('send_reel'))] });
}

function copyBtn(text) {
  return h('button', { class: 'btn sm ghost', type: 'button', onclick: () => navigator.clipboard.writeText(text).then(() => toast(t('copied')), () => toast(t('err_copy'), 'bad')) }, icon('copy', 14), t('copy'));
}
function reelBlock(ic, title, text, extra) {
  return h('section', { class: 'reel-block' }, h('div', { class: 'rb-head' }, icon(ic, 16), h('b', null, title), h('span', { class: 'grow' }), extra), richText(text));
}

function openReel(x) {
  const crew = can.inTeam('media');
  const mine = x.author_id === S.me.id;
  const set = async (row, msg) => { await q(sb.from('portal_reels').update(row).eq('id', x.id)); md.close(); afterSave(msg); };
  const a = S.membersById[x.author_id];
  const parts = [];

  parts.push(h('div', { class: 'td-meta' },
    h('div', null, h('small', null, t('status')), h('span', { class: 'chip sm rs rs-' + x.status }, icon(REEL_ICON[x.status], 12), t('rs_' + x.status))),
    h('div', null, h('small', null, t('next_step')), reelWaitChip(x) || h('span', null, '—')),
    h('div', null, h('small', null, t('idea_by')), h('span', { class: 'who' }, avatar(a, 22), memberName(a))),
    h('div', null, h('small', null, t('updated')), h('span', null, fmtWhen(x.updated_at)))));
  parts.push(h('div', { class: 'reel-track' }, REEL_ST.map(st => h('span', { class: 'rt' + (st === x.status ? ' on' : '') + (REEL_ST.indexOf(st) < REEL_ST.indexOf(x.status) ? ' done' : '') }, t('rs_' + st)))));
  let videoBox = null;
  // Finished video
  if (x.final_video) {
    const vid = h('video', { controls: true, playsinline: true, preload: 'metadata', class: 'reel-video' });
    signedUrl(x.final_video.path).then(u => { if (u) vid.src = u; });
    videoBox = h('section', { class: 'reel-block' }, h('div', { class: 'rb-head' }, icon('play', 16), h('b', null, t('finished_reel')), h('span', { class: 'grow' }),
      h('button', { class: 'btn sm ghost', onclick: async () => { const u = await signedUrl(x.final_video.path); if (u) window.open(u, '_blank', 'noopener'); } }, icon('download', 14), t('download'))), vid);
  } else if (x.status === 'editing') videoBox = (h('div', { class: 'reel-wait' }, icon('clapperboard', 20), h('div', null, h('b', null, t('edit_coming')), h('p', { class: 'muted' }, t('edit_coming_hint')))));
  const late = !['review', 'ready', 'posted'].includes(x.status);
  if (!late && videoBox) parts.push(videoBox);
  if (x.idea) parts.push(reelBlock('lightbulb', t('reel_idea'), x.idea));
  if (x.ai_note) parts.push(h('div', { class: 'note claude-note' }, icon('sparkles', 15), h('div', null, h('b', null, t('claude_says')), richText(x.ai_note))));

  // Claude's written work
  if (x.status === 'idea') parts.push(h('div', { class: 'reel-wait' }, icon('wand', 20), h('div', null, h('b', null, t('script_coming')), h('p', { class: 'muted' }, t('script_coming_hint')))));
  if (x.script) parts.push(reelBlock('wand', t('reel_script'), x.script, copyBtn(x.script)));
  if (x.shot_list) parts.push(reelBlock('video', t('shot_list'), x.shot_list, copyBtn(x.shot_list)));
  if (x.edit_plan) parts.push(reelBlock('clapperboard', t('edit_plan'), x.edit_plan));
  if (x.caption_en || x.caption_ar) parts.push(h('section', { class: 'reel-block' }, h('div', { class: 'rb-head' }, icon('send', 16), h('b', null, t('post_caption'))),
    h('div', { class: 'caps' },
      x.caption_en ? h('div', { class: 'cap' }, h('div', { class: 'rb-head' }, h('small', null, 'English'), h('span', { class: 'grow' }), copyBtn(x.caption_en)), h('p', { class: 'pre' }, x.caption_en)) : null,
      x.caption_ar ? h('div', { class: 'cap', dir: 'rtl', lang: 'ar' }, h('div', { class: 'rb-head' }, h('small', null, 'العربية'), h('span', { class: 'grow' }), copyBtn(x.caption_ar)), h('p', { class: 'pre' }, x.caption_ar)) : null)));

  // Footage
  const foot = h('section', { class: 'reel-block' }, h('div', { class: 'rb-head' }, icon('film', 16), h('b', null, t('footage')), h('small', { class: 'muted' }, t('n_files', { n: (x.footage || []).length }))));
  if ((x.footage || []).length) foot.append(h('div', { class: 'docs' }, x.footage.map(f => f.url
    ? h('a', { class: 'doc is-doc', href: f.url, target: '_blank', rel: 'noopener' }, icon('link', 20), h('span', null, f.name || f.url), h('small', null, t('link')))
    : fileThumb(f, /^image/.test(f.type) ? 'thumb' : 'doc'))));
  else foot.append(h('p', { class: 'quiet' }, x.status === 'filming' ? t('footage_empty_now') : t('footage_empty')));
  if (['script', 'filming', 'editing', 'review'].includes(x.status)) foot.append(h('div', { class: 'row-end' }, h('button', { class: 'btn sm', onclick: () => { md.close(); addFootage(x); } }, icon('upload', 15), t('add_footage'))));
  if (x.status !== 'idea' || (x.footage || []).length) parts.push(foot);

  if (late && videoBox) parts.push(videoBox);
  if (x.feedback) parts.push(h('div', { class: 'note' }, icon('message', 15), h('div', null, h('b', null, t('changes_asked')), richText(x.feedback))));
  if (x.posted_url) parts.push(h('p', null, h('a', { href: x.posted_url, target: '_blank', rel: 'noopener', class: 'link-btn' }, icon('link', 14), t('see_on_instagram'))));
  parts.push(commentsBlock('reel', x.id, false));

  const acts = [];
  if (mine && x.status === 'idea' || crew) acts.push(h('button', { class: 'btn ghost', onclick: () => { md.close(); openReelForm({ item: x }); } }, icon('edit', 15), t('edit')));
  acts.push(h('span', { class: 'grow' }));
  if (x.status === 'script') acts.push(h('button', { class: 'btn primary', onclick: e => busy(e.currentTarget, () => set({ status: 'filming' }, t('rs_moved', { s: t('rs_filming') }))) }, icon('video', 15), t('start_filming')));
  if (x.status === 'filming') acts.push(h('button', { class: 'btn primary', disabled: !(x.footage || []).length, title: (x.footage || []).length ? '' : t('footage_first'),
    onclick: e => busy(e.currentTarget, () => set({ status: 'editing', feedback: null }, t('sent_to_editing'))) }, icon('clapperboard', 15), t('send_to_editing')));
  if (crew && x.status === 'review') {
    acts.push(h('button', { class: 'btn ghost', onclick: () => { md.close(); askChanges(x); } }, icon('message', 15), t('ask_changes')));
    acts.push(h('button', { class: 'btn primary', onclick: e => busy(e.currentTarget, () => set({ status: 'ready' }, t('approved_ready'))) }, icon('check', 15), t('approve_reel')));
  }
  if (crew && x.status === 'ready') acts.push(h('button', { class: 'btn primary', onclick: () => { md.close(); markPosted(x); } }, icon('send', 15), t('mark_posted')));
  const md = modal({ title: x.title, wide: true, body: h('div', { class: 'reel-detail' }, parts), actions: acts });
}

function addFootage(x) {
  const picker = filePicker(true, 'video/*,image/*,audio/*');
  const link = h('input', { type: 'url', placeholder: 'https://drive.google.com/...', maxlength: 1000 });
  const m = modal({ title: t('add_footage'), body: h('div', { class: 'form' },
    h('p', { class: 'muted' }, t('footage_hint')), field(t('upload_files'), picker.el), field(t('or_drive_link'), link, t('drive_link_hint'))),
    actions: [h('button', { class: 'btn ghost', onclick: () => m.close() }, t('cancel')),
      h('button', { class: 'btn primary', onclick: e => busy(e.currentTarget, async () => {
        const items = [];
        const u = link.value.trim();
        if (u) { if (!/^https:\/\//i.test(u)) { link.focus(); throw new Error(t('err_https')); } items.push({ url: u, name: t('drive_link') }); }
        for (const f of picker.files) items.push(await uploadFile(f, 'reels'));
        if (!items.length) throw new Error(t('err_no_footage'));
        const fresh = (await q(sb.from('portal_reels').select('footage, status').eq('id', x.id)))[0];
        const row = { footage: [...(fresh?.footage || []), ...items] };
        if (fresh?.status === 'script') row.status = 'filming';
        await q(sb.from('portal_reels').update(row).eq('id', x.id));
        m.close(); afterSave(t('footage_saved', { n: items.length }));
      }) }, icon('upload', 15), t('save'))] });
}

function askChanges(x) {
  const txt = h('textarea', { rows: 5, maxlength: 4000, placeholder: t('ph_changes') });
  const m = modal({ title: t('ask_changes'), body: h('div', { class: 'form' }, h('p', { class: 'muted' }, t('changes_hint')), field(t('what_to_change'), txt)),
    actions: [h('button', { class: 'btn ghost', onclick: () => m.close() }, t('cancel')),
      h('button', { class: 'btn primary', onclick: e => busy(e.currentTarget, async () => {
        if (!txt.value.trim()) { txt.focus(); throw new Error(t('err_changes')); }
        await q(sb.from('portal_reels').update({ status: 'editing', feedback: txt.value.trim() }).eq('id', x.id));
        m.close(); afterSave(t('sent_to_editing'));
      }) }, icon('send', 15), t('send_changes'))] });
}

function markPosted(x) {
  const url = h('input', { type: 'url', placeholder: 'https://www.instagram.com/reel/...', maxlength: 500 });
  const m = modal({ title: t('mark_posted'), body: h('div', { class: 'form' }, field(t('instagram_link'), url, t('instagram_link_hint'))),
    actions: [h('button', { class: 'btn ghost', onclick: () => m.close() }, t('cancel')),
      h('button', { class: 'btn primary', onclick: e => busy(e.currentTarget, async () => {
        const u = url.value.trim();
        if (u && !/^https:\/\//i.test(u)) { url.focus(); throw new Error(t('err_https')); }
        await q(sb.from('portal_reels').update({ status: 'posted', posted_url: u || null }).eq('id', x.id));
        m.close(); afterSave(t('rs_moved', { s: t('rs_posted') }));
      }) }, icon('check', 15), t('mark_posted'))] });
}
