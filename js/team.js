// Founders page: team list + language toggle. Edit the TEAM list to change names or roles.
const TEAM = [
  ['Majed Said Al-Sahib', 'ماجد سعيد الساحب', 'CEO', 'Chief Executive Officer', 'الرئيس التنفيذي'],
  ['Adam Khalid AlHusaini', 'آدم خالد الحسيني', 'Co-CEO & CTO', 'Co-Chief Executive Officer & Chief Technology Officer', 'الرئيس التنفيذي المشارك والرئيس التقني'],
  ['Moosa Ibrahim Al-Balushi', 'موسى إبراهيم البلوشي', 'R&D', 'Research & Development', 'البحث والتطوير'],
  ['Wajd Badar Al-Hasani', 'وجد بدر الحسني', 'COO', 'Chief Operating Officer', 'الرئيس التشغيلي'],
  ['Ruqaya Salim Al Rahbi', 'رقية سالم الرحبي', 'CFO', 'Chief Financial Officer', 'المدير المالي'],
  ['Zainab Saud Al-Hadrami', 'زينب سعود الحضرمي', 'CMO', 'Chief Marketing Officer', 'مدير التسويق'],
  ['Alhassan Abdulhakeem Almaini', 'الحسن عبدالحكيم المعيني', 'R&D', 'Research & Development', 'البحث والتطوير'],
  ['Ghadeer Hamza Allawati', 'غدير حمزة اللواتي', '', 'Marketing & Communications', 'التسويق والتواصل'],
  ['Fadwa Salim Alyahmedi', 'فدوى سالم اليحمدي', 'PR', 'Public Relations', 'العلاقات العامة'],
  ['Wiam Mohamed Al Falahi', 'وئام محمد الفلاحي', 'QA', 'Quality Assurance & Testing', 'ضمان الجودة والاختبار'],
  ['Noor Said Al-Alawi', 'نور سعيد العلوي', 'MPM', 'Media Production Manager', 'مدير الإنتاج الإعلامي'],
];

function initials(name) {
  const w = name.split(/\s+/);
  const last = w[w.length - 1].replace(/^Al-?/i, '') || w[w.length - 1];
  return (w[0][0] + last[0]).toUpperCase();
}

function esc(s) { return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

function render(lang) {
  const ar = lang === 'ar';
  document.getElementById('team').innerHTML = TEAM.map(([en, arn, ab, ren, rar], i) => `
    <li class="member${i === 0 ? ' lead-m' : ''}">
      <span class="av" aria-hidden="true">${esc(initials(en))}</span>
      <span class="nm">${esc(ar ? arn : en.replace(/-/g, "\u2011"))}</span>
      <span class="rl">${ab ? `<span class="ab"><bdi dir="ltr">${esc(ab)}</bdi></span>` : ""}${esc(ar ? rar : ren)}</span>
    </li>`).join('');
}

const langBtn = document.getElementById('lang');
const titleEN = document.title;
function applyLang(lang) {
  window.PS_I18N.apply(lang);
  document.title = lang === 'ar' ? window.PS_I18N.t('team.title') : titleEN;
  langBtn.innerHTML = lang === 'ar' ? '<span lang="en">English</span>' : '<span lang="ar">العربية</span>';
  langBtn.setAttribute('aria-label', lang === 'ar' ? 'Switch language to English' : 'Switch language to Arabic');
  try { localStorage.setItem('ps.lang', lang); } catch {}
  render(lang);
}
langBtn.addEventListener('click', () => applyLang(document.documentElement.lang === 'ar' ? 'en' : 'ar'));
let start = 'en';
try { start = new URLSearchParams(location.search).get('lang') || localStorage.getItem('ps.lang') || 'en'; } catch {}
applyLang(start === 'ar' ? 'ar' : 'en');
