/* People, Admin, My profile */
'use strict';

function personCard(m) {
  const teams = teamsOfMember(m.id);
  return h('div', { class: 'person' + (m.user_id ? '' : ' pending') },
    avatar(m, 48),
    h('div', null,
      h('b', null, memberName(m)), m.full_name_ar && S.lang !== 'ar' ? h('span', { class: 'ar-name', lang: 'ar', dir: 'rtl' }, m.full_name_ar) : null,
      h('p', { class: 'muted' }, m.title || ''),
      h('div', { class: 'p-teams' }, teams.map(tm => h('span', { class: 'chip team sm', style: { '--tc': tm.color } }, h('i'), teamName(tm), tm.is_lead ? h('em', null, t('lead')) : null)),
        m.is_admin ? h('span', { class: 'chip sm admin' }, icon('shield', 12), t('admin')) : m.is_manager ? h('span', { class: 'chip sm admin' }, icon('shield', 12), t('manager')) : null),
      h('small', { class: 'muted' }, m.user_id ? (m.last_seen_at ? t('last_seen', { w: fmtWhen(m.last_seen_at) }) : t('joined_on', { d: fmtDate(m.joined_at) })) : t('not_joined')),
      m.phone ? h('a', { class: 'link-btn sm', href: 'tel:' + m.phone.replace(/[^\d+]/g, '') }, icon('phone', 13), h('bdi', { dir: 'ltr' }, m.phone)) : null));
}

route('people', async (view) => {
  add(view, pageHead(t('people'), t('people_sub', { n: S.members.filter(m => m.active).length })));
  const grid = h('div', { class: 'people-grid' });
  S.members.filter(m => m.active).forEach(m => grid.append(personCard(m)));
  view.append(grid);
});

// ───────────── Admin ─────────────
route('admin', async (view, r) => {
  if (!can.admin()) return go('#/home');
  const tab = r.params.get('tab') || 'members';
  const invites = await q(sb.from('portal_invites').select('*'));
  const codeOf = Object.fromEntries(invites.map(i => [i.member_id, i.code]));
  add(view, pageHead(t('admin'), t('admin_sub'), tab === 'members' ? h('button', { class: 'btn primary', onclick: () => inviteForm() }, icon('plus', 16), t('invite_person')) : null));
  view.append(h('div', { class: 'tabs' }, [['members', t('members_invites')], ['teams', t('teams')], ['settings', t('settings')]].map(([k, l]) => h('a', { class: k === tab ? 'on' : '', href: '#/admin?tab=' + k }, l))));

  if (tab === 'members') {
    const joined = S.members.filter(m => m.user_id).length;
    view.append(h('div', { class: 'kpis small' },
      h('div', { class: 'kpi' }, h('small', null, t('joined')), h('div', { class: 'kv' }, h('b', null, joined), h('span', null, '/ ' + S.members.length))),
      h('div', { class: 'kpi' }, h('small', null, t('waiting_to_join')), h('div', { class: 'kv' }, h('b', null, S.members.filter(m => !m.user_id && m.active).length))),
      h('div', { class: 'kpi' }, h('small', null, t('admins')), h('div', { class: 'kv' }, h('b', null, S.members.filter(m => m.is_admin && m.active).length)))));
    const list = h('div', { class: 'panel admin-list' });
    S.members.forEach(m => {
      const code = codeOf[m.id];
      list.append(h('div', { class: 'admin-row' + (m.active ? '' : ' inactive') },
        avatar(m, 36),
        h('div', { class: 'ar-main' }, h('b', null, m.full_name), h('small', { class: 'muted' }, [m.title, teamsOfMember(m.id).map(x => teamName(x) + (x.is_lead ? ' (' + t('lead') + ')' : '')).join(', ')].filter(Boolean).join(' · ')),
          m.email ? h('small', { class: 'muted' }, m.email) : null),
        h('div', { class: 'ar-status' },
          !m.active ? h('span', { class: 'status st-rejected' }, t('removed')) :
          m.user_id ? h('span', { class: 'status st-accepted' }, icon('check', 12), t('joined')) :
          code ? h('span', { class: 'code-box' }, h('code', null, code), h('button', { class: 'icon-btn sm', 'aria-label': t('copy_invite'), title: t('copy_invite'), onclick: () => copyInvite(m, code) }, icon('copy', 14)),
            h('a', { class: 'icon-btn sm wa', 'aria-label': t('send_whatsapp'), title: t('send_whatsapp'), target: '_blank', rel: 'noopener', href: 'https://wa.me/?text=' + encodeURIComponent(inviteText(m, code)) }, icon('whatsapp', 14))) :
          h('span', { class: 'status' }, t('no_code'))),
        h('div', { class: 'ar-actions' },
          h('button', { class: 'btn sm ghost', onclick: () => editMember(m) }, icon('edit', 14), t('edit')),
          !m.user_id ? h('button', { class: 'btn sm ghost', onclick: async e => busy(e.currentTarget, async () => { await q(sb.rpc('portal_admin_new_code', { p_member: m.id })); afterSave(t('new_code_made')); }) }, icon('refresh', 14), t('new_code')) :
            h('button', { class: 'btn sm ghost', onclick: () => setPassword(m) }, icon('key', 14), t('set_password')))));
    });
    view.append(list, h('p', { class: 'note' }, icon('info', 15), t('invite_how')));
  } else if (tab === 'teams') {
    const box = h('div', { class: 'stack' });
    S.teams.forEach(tm => {
      const name = h('input', { value: tm.name, maxlength: 60 }), nameAr = h('input', { value: tm.name_ar || '', maxlength: 60, dir: 'rtl' });
      const desc = h('input', { value: tm.description || '', maxlength: 200 }), color = h('input', { type: 'color', value: tm.color });
      box.append(h('div', { class: 'panel team-edit', style: { '--tc': tm.color } },
        h('div', { class: 'row2' }, field(t('name'), name), field(t('name_ar'), nameAr)),
        h('div', { class: 'row-desc' }, field(t('description'), desc), field(t('color'), color)),
        h('div', { class: 'row-end' }, h('span', { class: 'muted sm' }, t('n_people', { n: teamMembersOf(tm.id).length })), h('button', { class: 'btn sm primary', onclick: e => busy(e.currentTarget, async () => {
          await q(sb.from('portal_teams').update({ name: name.value.trim() || tm.name, name_ar: nameAr.value.trim() || null, description: desc.value.trim(), color: color.value }).eq('id', tm.id));
          await loadBase(); buildShell(); afterSave(t('saved'));
        }) }, t('save')))));
    });
    view.append(box);
  } else {
    const cd = S.settings['company.countdown'] || {};
    const label = h('input', { value: cd.label || '', maxlength: 60, placeholder: t('ph_countdown') });
    const date = h('input', { type: 'date', value: cd.date || '' });
    view.append(h('section', { class: 'panel' }, h('h2', null, t('countdown')), h('p', { class: 'muted' }, t('countdown_hint')),
      h('div', { class: 'row2' }, field(t('what'), label), field(t('date'), date)),
      h('div', { class: 'row-end' }, h('button', { class: 'btn ghost', onclick: e => busy(e.currentTarget, async () => {
        await q(sb.from('portal_settings').upsert({ key: 'company.countdown', value: { label: '', date: null } })); S.settings['company.countdown'] = { label: '', date: null }; afterSave(t('saved'));
      }) }, t('clear')), h('button', { class: 'btn primary', onclick: e => busy(e.currentTarget, async () => {
        const v = { label: label.value.trim(), date: date.value || null };
        await q(sb.from('portal_settings').upsert({ key: 'company.countdown', value: v, updated_at: new Date().toISOString() })); S.settings['company.countdown'] = v; afterSave(t('saved'));
      }) }, t('save')))),
      h('section', { class: 'panel' }, h('h2', null, t('portal_link')), h('p', { class: 'muted' }, t('portal_link_hint')), h('div', { class: 'code-box big' }, h('code', null, portalUrl()), h('button', { class: 'icon-btn sm', 'aria-label': t('copy'), onclick: () => { navigator.clipboard.writeText(portalUrl()); toast(t('copied')); } }, icon('copy', 14)))));
  }
});
const portalUrl = () => location.origin + location.pathname;
function inviteText(m, code) { return t('invite_msg', { name: m.full_name.split(' ')[0], url: portalUrl() + '#join', code }); }
function copyInvite(m, code) { navigator.clipboard.writeText(inviteText(m, code)).then(() => toast(t('invite_copied')), () => toast(code)); }

function teamChecks(selected = [], leads = []) {
  const box = h('div', { class: 'team-checks' });
  S.teams.forEach(tm => {
    const c = h('input', { type: 'checkbox', checked: selected.includes(tm.id), value: tm.id, class: 'tm-in' });
    const l = h('input', { type: 'checkbox', checked: leads.includes(tm.id), value: tm.id, class: 'tm-lead' });
    box.append(h('div', { class: 'tc-row', style: { '--tc': tm.color } }, h('label', { class: 'check' }, c, h('span', null, teamName(tm))), h('label', { class: 'check sm' }, l, h('span', null, t('lead')))));
  });
  box.read = () => ({ teams: [...box.querySelectorAll('.tm-in:checked')].map(x => x.value), leads: [...box.querySelectorAll('.tm-lead:checked')].map(x => x.value) });
  return box;
}
function inviteForm() {
  const name = h('input', { maxlength: 80, placeholder: t('ph_full_name') }), title = h('input', { maxlength: 80, placeholder: t('ph_title') });
  const checks = teamChecks(); const admin = h('input', { type: 'checkbox' });
  const m = modal({ title: t('invite_person'), body: h('div', { class: 'form' }, h('div', { class: 'row2' }, field(t('full_name'), name), field(t('job_title'), title)),
    field(t('teams'), checks, t('lead_hint')), h('label', { class: 'check' }, admin, h('span', null, h('b', null, t('make_admin')), h('small', null, t('admin_hint'))))),
    actions: [h('button', { class: 'btn ghost', onclick: () => m.close() }, t('cancel')), h('button', { class: 'btn primary', onclick: e => busy(e.currentTarget, async () => {
      if (!name.value.trim()) { name.focus(); throw new Error(t('err_name')); }
      const { teams, leads } = checks.read();
      const res = await q(sb.rpc('portal_admin_invite', { p_full_name: name.value, p_title: title.value, p_teams: teams, p_lead_teams: leads.filter(x => teams.includes(x)), p_is_admin: admin.checked }));
      m.close(); await loadBase(); render();
      const code = res[0].code, mem = { full_name: name.value.trim() };
      modal({ title: t('invite_ready'), body: h('div', { class: 'form' }, h('p', null, t('invite_ready_text', { name: mem.full_name })), h('div', { class: 'code-box big' }, h('code', null, code)),
        h('div', { class: 'row-end' }, h('button', { class: 'btn ghost', onclick: () => copyInvite(mem, code) }, icon('copy', 15), t('copy_invite')),
          h('a', { class: 'btn primary', target: '_blank', rel: 'noopener', href: 'https://wa.me/?text=' + encodeURIComponent(inviteText(mem, code)) }, icon('whatsapp', 15), t('send_whatsapp')))) });
    }) }, t('create_invite'))] });
}
function editMember(m) {
  const tms = teamsOfMember(m.id);
  const name = h('input', { value: m.full_name, maxlength: 80 }), title = h('input', { value: m.title || '', maxlength: 80 });
  const checks = teamChecks(tms.map(x => x.id), tms.filter(x => x.is_lead).map(x => x.id));
  const admin = h('input', { type: 'checkbox', checked: m.is_admin }), active = h('input', { type: 'checkbox', checked: m.active });
  const manager = h('input', { type: 'checkbox', checked: !!m.is_manager });
  const md = modal({ title: t('edit_person'), body: h('div', { class: 'form' }, h('div', { class: 'row2' }, field(t('full_name'), name), field(t('job_title'), title)),
    field(t('teams'), checks, t('lead_hint')),
    h('label', { class: 'check' }, admin, h('span', null, h('b', null, t('admin')), h('small', null, t('admin_hint')))),
    h('label', { class: 'check' }, manager, h('span', null, h('b', null, t('manager')), h('small', null, t('manager_hint')))),
    h('label', { class: 'check' }, active, h('span', null, h('b', null, t('can_sign_in')), h('small', null, t('active_hint'))))),
    actions: [h('button', { class: 'btn ghost', onclick: () => md.close() }, t('cancel')), h('button', { class: 'btn primary', onclick: e => busy(e.currentTarget, async () => {
      const { teams, leads } = checks.read();
      await q(sb.rpc('portal_admin_update_member', { p_member: m.id, p_full_name: name.value, p_title: title.value, p_is_admin: admin.checked, p_active: active.checked, p_teams: teams, p_lead_teams: leads.filter(x => teams.includes(x)), p_is_manager: manager.checked }));
      md.close(); await loadBase(); buildShell(); afterSave(t('saved'));
    }) }, t('save'))] });
}
function setPassword(m) {
  const pw = h('input', { type: 'text', minlength: 8, value: genPassword(), autocomplete: 'off' });
  const md = modal({ title: t('set_password_for', { name: m.full_name }), body: h('div', { class: 'form' }, h('p', { class: 'muted' }, t('set_password_hint')), field(t('temp_password'), pw)),
    actions: [h('button', { class: 'btn ghost', onclick: () => md.close() }, t('cancel')), h('button', { class: 'btn primary', onclick: e => busy(e.currentTarget, async () => {
      await q(sb.rpc('portal_admin_set_password', { p_member: m.id, p_password: pw.value }));
      navigator.clipboard?.writeText(pw.value).catch(() => {});
      md.close(); toast(t('password_set'));
    }) }, t('set_password'))] });
}
function genPassword() { const a = 'abcdefghjkmnpqrstuvwxyz23456789'; let s = ''; const r = crypto.getRandomValues(new Uint32Array(10)); r.forEach(x => s += a[x % a.length]); return 'Ps-' + s; }

// ───────────── My profile ─────────────
route('profile', async (view) => {
  add(view, pageHead(t('my_profile'), t('profile_sub')));
  const name = h('input', { value: S.me.full_name, maxlength: 80 }), nameAr = h('input', { value: S.me.full_name_ar || '', maxlength: 80, dir: 'rtl', lang: 'ar' }), phone = h('input', { value: S.me.phone || '', maxlength: 30, type: 'tel', dir: 'ltr' });
  const pw1 = h('input', { type: 'password', autocomplete: 'new-password', minlength: 8 }), pw2 = h('input', { type: 'password', autocomplete: 'new-password' });
  view.append(h('div', { class: 'grid-2' },
    h('section', { class: 'panel' }, h('div', { class: 'profile-top' }, avatar(S.me, 64), h('div', null, h('h2', null, S.me.full_name), h('p', { class: 'muted' }, S.me.title || ''), h('p', { class: 'muted sm' }, S.session.user.email))),
      h('div', { class: 'form' }, field(t('full_name'), name), field(t('name_ar'), nameAr), field(t('phone'), phone, t('phone_hint')),
        h('div', { class: 'row-end' }, h('button', { class: 'btn primary', onclick: e => busy(e.currentTarget, async () => {
          await q(sb.rpc('portal_update_profile', { p_full_name: name.value, p_full_name_ar: nameAr.value, p_phone: phone.value }));
          await loadBase(); buildShell(); afterSave(t('saved'));
        }) }, t('save'))))),
    h('div', { class: 'col' },
      h('section', { class: 'panel' }, h('h2', null, t('change_password')), h('div', { class: 'form' }, field(t('new_password'), pw1, t('min_8')), field(t('repeat_password'), pw2),
        h('div', { class: 'row-end' }, h('button', { class: 'btn primary', onclick: e => busy(e.currentTarget, async () => {
          if (pw1.value.length < 8) throw new Error(t('min_8'));
          if (pw1.value !== pw2.value) throw new Error(t('err_pw_match'));
          const { error } = await sb.auth.updateUser({ password: pw1.value }); if (error) throw new Error(friendlyError(error));
          pw1.value = pw2.value = ''; toast(t('password_changed'));
        }) }, t('change_password'))))),
      h('section', { class: 'panel' }, h('h2', null, t('language')), segmented([['en', 'English'], ['ar', 'العربية']], S.lang, v => { setLang(v); buildShell(); render(); })),
      h('section', { class: 'panel' }, h('h2', null, t('install_app')), h('p', { class: 'muted' }, t('install_hint')), installButton()),
      h('section', { class: 'panel' }, h('button', { class: 'btn ghost danger-text', onclick: signOut }, icon('log-out', 16), t('sign_out'))))));
});
