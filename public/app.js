const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const api = async (url, opts = {}) => {
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opts });
  if (res.status === 401) { location.href = '/login'; throw new Error('محتاج تسجل دخول'); }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `خطأ ${res.status}`);
  return body;
};
const handle = (u) => `<bdi dir="ltr">@${esc(u)}</bdi>`;

const PLATFORM = { facebook: 'فيسبوك', instagram: 'إنستجرام', tiktok: 'تيك توك', youtube: 'يوتيوب شورتس' };
const STATUS = { pending: 'مستني', queued: 'في الطابور', running: 'شغال', done: 'اتنشر', failed: 'فشل' };
const PRIVACY = { PUBLIC_TO_EVERYONE: 'الكل', MUTUAL_FOLLOW_FRIENDS: 'الأصدقاء', FOLLOWER_OF_CREATOR: 'المتابعين', SELF_ONLY: 'أنا بس (Private)' };
const ICON = {
  facebook: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M14 8h3V4h-3c-2.8 0-4.5 1.8-4.5 4.6V11H7v4h2.5v9h4v-9H17l.5-4h-4V8.9c0-.6.3-.9 1-.9z"/></svg>',
  instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>',
  tiktok: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M16.5 3c.4 2.3 1.9 3.9 4.2 4.1v3.4c-1.6 0-3-.5-4.2-1.3v6.3a5.9 5.9 0 1 1-5.9-5.9h.6v3.5a2.5 2.5 0 1 0 1.9 2.4V3h3.4z"/></svg>',
  youtube: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.5 2.5 0 0 0 2.4 7.2 26 26 0 0 0 2 12a26 26 0 0 0 .4 4.8 2.5 2.5 0 0 0 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8A26 26 0 0 0 22 12a26 26 0 0 0-.4-4.8zM10 15V9l5.2 3z"/></svg>',
};
const CHECK = '<svg class="check-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="m5 12 5 5L20 7"/></svg>';
const MINE = 'حساباتي';
// أسماء وكابشنات المستخدم بتتحط في <bdi> عشان الترجمة متلمسهاش
const u = (v) => `<bdi>${esc(v)}</bdi>`;
const cname = (n) => n === MINE ? MINE : u(n);
const tr = (s) => window.i18n?.t(s) ?? s;

const OCTO = '<svg aria-hidden="true" viewBox="0 0 32 32"><path fill="currentColor" d="M16 3.5c-5 0-8.6 3.8-8.6 8.9 0 2.3.7 4 1.9 5.3h13.4c1.2-1.3 1.9-3 1.9-5.3 0-5.1-3.6-8.9-8.6-8.9z"/><g fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"><path d="M10 17c-.6 3-2.6 4.6-5.2 4.4-1.4-.1-2-1.3-1.3-2.2"/><path d="M13.4 17.6c0 4.2-1.2 7.5-3.8 8.8-1.3.6-2.6-.2-2.4-1.3"/><path d="M18.6 17.6c0 4.2 1.2 7.5 3.8 8.8 1.3.6 2.6-.2 2.4-1.3"/><path d="M22 17c.6 3 2.6 4.6 5.2 4.4 1.4-.1 2-1.3 1.3-2.2"/></g><circle class="eye" cx="12.9" cy="12" r="1.35"/><circle class="eye" cx="19.1" cy="12" r="1.35"/></svg>';
let pages = [];     // صفحات فيسبوك (وإنستجرام المربوط)
let tiktoks = [];   // حسابات تيك توك
let youtubes = [];  // قنوات يوتيوب
let videoSecs = 0;
let currentClient = null;
const opts = {};    // إعدادات تيك توك/يوتيوب لكل حساب، بالمفتاح "tiktok:id" أو "youtube:id"

function flash(msg, isError = false) {
  const el = $('#flash');
  el.textContent = msg;
  el.className = 'flash' + (isError ? ' error' : '');
  el.hidden = false;
  clearTimeout(flash.t);
  flash.t = setTimeout(() => (el.hidden = true), isError ? 12000 : 5000);
}

/* ---------- الكلاينتس وحساباتهم ---------- */
function clients() {
  const map = new Map();
  const add = (client, item) => {
    const k = client || MINE;
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(item);
  };
  for (const a of pages) {
    add(a.client, { platform: 'facebook', id: a.id, sub: u(a.name) });
    add(a.client, a.instagram
      ? { platform: 'instagram', id: a.id, sub: handle(a.instagram.username) }
      : { platform: 'instagram', id: a.id, sub: `صفحة ${u(a.name)} مش مربوط بيها إنستجرام`, disabled: true });
  }
  for (const a of tiktoks) add(a.client, { platform: 'tiktok', id: a.id, sub: a.username ? handle(a.username) : u(a.name) });
  for (const a of youtubes) add(a.client, { platform: 'youtube', id: a.id, sub: u(a.name) + (a.handle ? ' · ' + `<bdi dir="ltr">${esc(a.handle)}</bdi>` : '') });
  return [...map.entries()].sort(([a], [b]) => (b === MINE) - (a === MINE) || a.localeCompare(b, 'ar'));
}

const platformsOf = (items) => [...new Set(items.filter(i => !i.disabled).map(i => i.platform))];
const optLabel = (name, items) => `
  <span class="avatar-i">${esc([...name][0] || '؟')}</span>
  <span><span class="cs-name">${cname(name)}</span>
  <span class="cs-meta">${platformsOf(items).map(p => ICON[p]).join('')}<span>${items.filter(i => !i.disabled).length} حسابات</span></span></span>`;

function renderClientList() {
  const q = $('#csSearch').value.trim().toLowerCase();
  const list = clients().filter(([name]) => !q || name.toLowerCase().includes(q));
  $('#csList').innerHTML = list.length
    ? list.map(([name, items], i) => `${i === 1 && list[0][0] === MINE ? '<li class="cs-sep" role="separator"></li>' : ''}
        <li class="cs-opt" role="option" data-client="${esc(name)}" aria-selected="${name === currentClient}">${optLabel(name, items)}${CHECK}</li>`).join('')
    : '<li class="cs-empty">مفيش كلاينت بالاسم ده.</li>';
}

function openClientList(open) {
  $('#csPop').hidden = !open;
  $('#csBtn').setAttribute('aria-expanded', String(open));
  if (open) { $('#csSearch').value = ''; renderClientList(); $('#csSearch').focus(); }
}

function chooseClient(name) {
  currentClient = name;
  openClientList(false);
  for (const k of Object.keys(opts)) delete opts[k];
  renderTargets({ selectAll: true });
}

$('#csBtn').addEventListener('click', () => openClientList($('#csPop').hidden));
$('#csSearch').addEventListener('input', renderClientList);
$('#csList').addEventListener('click', (e) => { const li = e.target.closest('[data-client]'); if (li) chooseClient(li.dataset.client); });
$('#csSearch').addEventListener('keydown', (e) => {
  const items = [...document.querySelectorAll('#csList [data-client]')];
  let i = items.findIndex(x => x.classList.contains('active'));
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    items[i]?.classList.remove('active');
    i = e.key === 'ArrowDown' ? Math.min(items.length - 1, i + 1) : Math.max(0, i - 1);
    items[i]?.classList.add('active'); items[i]?.scrollIntoView({ block: 'nearest' });
  } else if (e.key === 'Enter') {
    e.preventDefault();
    const pick = items[i] || (items.length === 1 ? items[0] : null);
    if (pick) chooseClient(pick.dataset.client);
  } else if (e.key === 'Escape') { openClientList(false); $('#csBtn').focus(); }
});
document.addEventListener('click', (e) => { if (!e.target.closest('#clientSelect')) openClientList(false); });

const TICK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="m5 12 5 5L20 7"/></svg>';
let activeTab = null;

function renderTargets({ selectAll = false } = {}) {
  const all = clients();
  renderSideClients(all);
  if (!all.length) {
    $('#csCurrent').innerHTML = '<span class="muted">اربط حساباتك الأول من "الحسابات"</span>';
    $('#targets').innerHTML = '';
    updatePicked();
    return;
  }
  if (!currentClient || !all.some(([n]) => n === currentClient)) { currentClient = all[0][0]; selectAll = true; }
  const items = all.find(([n]) => n === currentClient)[1];
  $('#csCurrent').innerHTML = optLabel(currentClient, items);

  const checked = selectAll ? new Set(items.filter(i => !i.disabled).map(i => `${i.platform}:${i.id}`)) : pickedSet();
  $('#targets').innerHTML = items.map(i => {
    const v = `${i.platform}:${i.id}`;
    return `<label class="tile ${i.disabled ? 'disabled' : ''}" ${i.disabled ? `title="${i.sub.replace(/<[^>]+>/g, '')}"` : ''}>
      <input type="checkbox" value="${esc(v)}" ${i.disabled ? 'disabled' : ''} ${checked.has(v) ? 'checked' : ''}>
      <span class="tile-top"><span class="pic">${ICON[i.platform]}</span><span class="tick" aria-hidden="true">${TICK}</span></span>
      <span class="tile-txt"><b>${PLATFORM[i.platform]}</b><small>${i.sub}</small></span>
    </label>`;
  }).join('');
  for (const v of checked) initOpts(v);
  updatePicked();
}

const pickedSet = () => new Set([...document.querySelectorAll('#targets input[type=checkbox][value]:checked')].map(i => i.value));

function updatePicked() {
  const picked = [...pickedSet()];
  $('#pickSummary').innerHTML = picked.length
    ? `هتنشر على <b>${picked.length}</b> ${picked.length === 1 ? 'حساب' : 'حسابات'}`
    : (currentClient ? 'اختار منصة واحدة على الأقل.' : '');
  renderTabs();
  updateConsent();
}

$('#targets').addEventListener('change', (e) => {
  const i = e.target;
  if (!i.matches('input[value]')) return;
  if (i.checked) { initOpts(i.value); activeTab = i.value; }
  updatePicked();
});

/* ---------- إعدادات كل منصة (تابات) ---------- */
const nameOf = (v) => {
  const [platform, id] = [v.split(':')[0], v.slice(v.indexOf(':') + 1)];
  if (platform === 'tiktok') { const a = tiktoks.find(x => x.id === id); return a?.username ? '@' + a.username : a?.name; }
  if (platform === 'youtube') return youtubes.find(x => x.id === id)?.name;
  const p = pages.find(x => x.id === id);
  return platform === 'instagram' ? (p?.instagram ? '@' + p.instagram.username : '') : p?.name;
};

function initOpts(v) {
  const platform = v.split(':')[0], id = v.slice(platform.length + 1);
  if (opts[v]) return;
  const startCap = setMode === 'custom' ? $('#caption').value : '';
  if (platform === 'facebook') opts[v] = { caption: startCap, mode: 'publish', title: '' };
  if (platform === 'instagram') opts[v] = { caption: startCap, shareToFeed: true, trial: false, trialGraduation: 'MANUAL', collaborators: '', coverSec: '' };
  if (platform === 'youtube') opts[v] = { caption: startCap, title: defaultTitle(), privacy: 'public', madeForKids: '', addShortsTag: true };
  if (platform === 'tiktok') {
    opts[v] = { caption: startCap, mode: 'direct', privacy: '', allowComment: false, allowDuet: false, allowStitch: false, disclose: false, yourBrand: false, brandedContent: false };
    api(`/api/tiktok/${id}/creator`)
      .then(c => { opts[v].creator = c; opts[v].error = null; })
      .catch(e => { opts[v].error = e.message; })
      .finally(() => { renderTabs(); });
  }
}

// الحاجات الناقصة اللي لازم تتملا قبل النشر
function missing(v) {
  const s = opts[v] || {};
  if (v.startsWith('tiktok:')) {
    if (s.error) return s.error;
    if (!s.creator) return 'بيجيب بيانات الحساب';
    if (s.mode === 'direct' && !s.privacy) return 'اختار مين يشوف الفيديو';
    if (s.mode === 'direct' && s.disclose && !s.yourBrand && !s.brandedContent) return 'اختار نوع الإعلان';
  }
  if (v.startsWith('youtube:')) {
    if (!String(s.title || '').trim()) return 'اكتب عنوان للشورت';
    if (!s.madeForKids) return 'حدد هل الفيديو معمول للأطفال';
  }
  if (v.startsWith('instagram:')) {
    const n = String(s.collaborators || '').split(/[\s,،]+/).filter(Boolean).length;
    if (n > 3) return 'إنستجرام بيسمح بـ 3 Collaborators بس';
  }
  return null;
}

function renderTabs() {
  const picked = [...pickedSet()];
  $('#quickWrap').hidden = setMode !== 'quick';
  $('#customWrap').hidden = setMode === 'quick';
  $('#settings').hidden = $('#customBox').hidden = !picked.length;
  $('#customEmpty').hidden = !!picked.length;
  if (!picked.length) return;
  if (setMode === 'quick') { renderQuick(picked); return; }
  if (!picked.includes(activeTab)) activeTab = picked[0];
  $('#tabs').innerHTML = picked.map(v => {
    const p = v.split(':')[0];
    return `<button type="button" class="tab" role="tab" data-tab="${esc(v)}" aria-selected="${v === activeTab}" title="${esc(nameOf(v) || '')}">
      ${ICON[p]}<span>${PLATFORM[p]}</span>${missing(v) ? '<span class="need" title="ناقص حاجة"></span>' : ''}</button>`;
  }).join('');
  renderPanel(activeTab);
}

/* ---------- الإعدادات السريعة: كابشن واحد وإعدادات واحدة لكل المنصات ---------- */
let setMode = 'quick';
const quick = { privacy: 'public', kids: false };
const TT_PRIV = { public: 'PUBLIC_TO_EVERYONE', private: 'SELF_ONLY' };
const fileTitle = () => (videoInput.files[0]?.name || '').replace(/\.[^.]+$/, '').replace(/[<>]/g, '').slice(0, 100);
const quickTitle = () => defaultTitle() || fileTitle();

function quickSettings(v) {
  const p = v.split(':')[0];
  if (p === 'facebook') return { mode: 'publish' };
  if (p === 'instagram') return { shareToFeed: true };
  if (p === 'youtube') return { title: quickTitle() || 'Short', privacy: quick.privacy, madeForKids: quick.kids ? 'yes' : 'no', addShortsTag: true };
  const c = opts[v]?.creator || {};
  return { mode: 'direct', privacy: TT_PRIV[quick.privacy], allowComment: !c.comment_disabled, allowDuet: false, allowStitch: false, disclose: false, yourBrand: false, brandedContent: false };
}

function missingQuick(v) {
  if (v.startsWith('tiktok:')) {
    const s = opts[v] || {};
    if (s.error) return s.error;
    if (!s.creator) return 'بيجيب بيانات الحساب';
    if (!(s.creator.privacy_level_options || []).includes(TT_PRIV[quick.privacy])) {
      return quick.privacy === 'public' ? 'الحساب ده مش بيسمح بالنشر العام. اختار "أنا بس" أو الإعدادات المخصصة' : 'الحساب ده مش بيسمح بـ "أنا بس". اختار "عام" أو الإعدادات المخصصة';
    }
  }
  return null;
}
const need = (v) => setMode === 'quick' ? missingQuick(v) : missing(v);

function renderQuick(picked) {
  const has = (p) => picked.some(v => v.startsWith(p + ':'));
  const radio = (val, label) => `<label><input type="radio" name="qpriv" data-q="privacy" value="${val}" ${quick.privacy === val ? 'checked' : ''}><span>${label}</span></label>`;
  const lines = [];
  if (has('facebook')) lines.push(['فيسبوك', 'ريل بيتنشر علطول']);
  if (has('instagram')) lines.push(['إنستجرام', 'ريل ويظهر في الفيد']);
  if (has('tiktok')) lines.push(['تيك توك', 'نشر مباشر، والتعليقات مفتوحة']);
  if (has('youtube')) lines.push(['يوتيوب', quickTitle() ? `العنوان: <bdi>${esc(quickTitle())}</bdi>` : 'العنوان هيتاخد من أول سطر في الكابشن']);
  const problems = picked.map(v => [v, missingQuick(v)]).filter(([, m]) => m && m !== 'بيجيب بيانات الحساب');
  $('#quickPanel').innerHTML = `<div class="opt-panel quick">
    ${has('tiktok') || has('youtube') ? `<div class="row"><span>مين يشوف الفيديو؟</span><div class="seg seg-sm">${radio('public', 'عام')}${radio('private', 'أنا بس')}</div></div>
      <span class="hint">على تيك توك ويوتيوب. فيسبوك وإنستجرام بيتنشروا عام دايمًا.</span>` : ''}
    ${has('youtube') ? `<label class="toggle"><span class="t-txt"><span>الفيديو معمول للأطفال</span><small>يوتيوب لازم يعرف. سيبها مقفولة لو المحتوى للكبار أو للكل.</small></span>
      <input type="checkbox" data-q="kids" ${quick.kids ? 'checked' : ''}><span class="switch" aria-hidden="true"></span></label>` : ''}
    <ul class="quick-list">${lines.map(([p, t]) => `<li><b>${p}</b><span>${t}</span></li>`).join('')}</ul>
    ${has('facebook') && videoSecs > 90 ? '<span class="warn">⚠️ ريلز فيسبوك أقصاها 90 ثانية</span>' : ''}
    ${problems.map(([v, m]) => `<span class="warn">⚠️ ${nameOf(v) ? u(nameOf(v)) : PLATFORM[v.split(':')[0]]}: ${esc(m)}</span>`).join('')}
  </div>`;
}

$('#quickPanel').addEventListener('change', (e) => {
  const i = e.target;
  if (i.dataset.q === 'privacy') quick.privacy = i.value;
  if (i.dataset.q === 'kids') quick.kids = i.checked;
  renderTabs();
});

document.querySelectorAll('input[name="setmode"]').forEach(r => r.addEventListener('change', () => {
  setMode = $('input[name="setmode"]:checked').value;
  if (setMode === 'custom') {
    // الإعدادات المخصصة بتبدأ من اللي اخترته في السريع
    for (const v of pickedSet()) {
      const s = opts[v];
      if (!s) continue;
      if (!s.capEdited) s.caption = $('#caption').value;
      if (s.seeded) continue;
      s.seeded = true;
      if (v.startsWith('tiktok:')) {
        const okPriv = (s.creator?.privacy_level_options || []).includes(TT_PRIV[quick.privacy]);
        if (!s.privacy && okPriv) s.privacy = TT_PRIV[quick.privacy];
        if (s.creator && !s.creator.comment_disabled) s.allowComment = true;
      }
      if (v.startsWith('youtube:')) { s.privacy = quick.privacy; if (!s.madeForKids) s.madeForKids = quick.kids ? 'yes' : 'no'; }
    }
  }
  renderTabs();
}));

$('#tabs').addEventListener('click', (e) => {
  const t = e.target.closest('[data-tab]');
  if (!t) return;
  activeTab = t.dataset.tab;
  renderTabs();
});

const defaultTitle = () => ($('#caption').value.split('\n').find(l => l.trim()) || '').replace(/[<>]/g, '').slice(0, 100);
const toggle = (k, on, title, sub = '') => `<label class="toggle"><span class="t-txt"><span>${title}</span>${sub ? `<small>${sub}</small>` : ''}</span>
  <input type="checkbox" data-k="${k}" ${on ? 'checked' : ''}><span class="switch" aria-hidden="true"></span></label>`;
const CAP_LIMIT = { instagram: 2200, tiktok: 2200, youtube: 5000 };
const captionBox = (s, p) => `<label class="block">${p === 'youtube' ? 'الوصف' : 'الكابشن'}
  <textarea data-k="caption" rows="4" placeholder="${p === 'youtube' ? 'وصف الشورت والهاشتاجات…' : 'اكتب الكابشن والهاشتاجات…'}">${esc(s.caption)}</textarea>
  ${CAP_LIMIT[p] ? `<small class="count cap-count"><span>${String(s.caption || '').length}</span> / ${CAP_LIMIT[p]}</small>` : ''}</label>`;

function renderPanel(v) {
  const box = $('#tabPanel');
  if (!v || !opts[v]) { box.innerHTML = ''; return; }
  const s = opts[v], platform = v.split(':')[0];
  const who = nameOf(v) ? `<div class="creator">هتنشر على: <b>${u(nameOf(v))}</b></div>` : '';
  let html = '';

  if (platform === 'facebook') {
    html = `${who}
      ${captionBox(s, 'facebook')}
      <div class="row"><span>نوع النشر:</span>
        <label><input type="radio" name="fbmode" data-k="mode" value="publish" ${s.mode === 'publish' ? 'checked' : ''}> انشر ريل</label>
        <label><input type="radio" name="fbmode" data-k="mode" value="draft" ${s.mode === 'draft' ? 'checked' : ''}> احفظه مسودة</label>
      </div>
      ${s.mode === 'draft' ? '<span class="hint">الريل هيتحفظ مسودة على الصفحة، وتقدر تراجعه وتنشره من Meta Business Suite.</span>' : ''}
      <label class="block">عنوان الريل <span class="hint">(اختياري)</span>
        <input type="text" data-k="title" maxlength="255" value="${esc(s.title)}" placeholder="عنوان يظهر مع الريل"></label>
      ${videoSecs > 90 ? '<span class="warn">⚠️ ريلز فيسبوك أقصاها 90 ثانية</span>' : ''}`;
  }

  if (platform === 'instagram') {
    html = `${who}
      ${captionBox(s, 'instagram')}
      <div class="group">
        ${toggle('trial', s.trial, 'انشره كـ Trial Reel', 'بيظهر الأول للناس اللي مش متابعينك، عشان تجرّب المحتوى من غير ما يبان لمتابعينك')}
        ${s.trial ? `<div class="sub">
          <label><input type="radio" name="grad" data-k="trialGraduation" value="MANUAL" ${s.trialGraduation === 'MANUAL' ? 'checked' : ''}> أنا هقرر من التطبيق أنشره للمتابعين ولا لأ</label>
          <label><input type="radio" name="grad" data-k="trialGraduation" value="SS_PERFORMANCE" ${s.trialGraduation === 'SS_PERFORMANCE' ? 'checked' : ''}> انشره للمتابعين لوحده لو أداؤه كويس</label>
          <span class="hint">لازم الحساب يكون Professional وإنستجرام فاتحله خاصية Trial Reels.</span>
        </div>` : ''}
      </div>
      ${s.trial ? '' : toggle('shareToFeed', s.shareToFeed, 'اعرضه في الفيد كمان', 'الريل يظهر في البروفايل والفيد مش في تاب الريلز بس')}
      <label class="block">Collaborators <span class="hint">(اختياري — لحد 3 حسابات، افصل بينهم بمسافة)</span>
        <input type="text" data-k="collaborators" dir="ltr" value="${esc(s.collaborators)}" placeholder="@brand @creator"></label>
      <div class="row"><label>صورة الغلاف من الثانية:
        <input type="number" data-k="coverSec" min="0" step="0.5" value="${esc(s.coverSec)}" placeholder="0"></label>
        <span class="hint">سيبها فاضية عشان إنستجرام يختار</span></div>`;
  }

  if (platform === 'youtube') {
    html = `${who}
      ${captionBox(s, 'youtube')}
      <label class="block">عنوان الشورت <span class="hint">(أقصاه 100 حرف)</span>
        <input type="text" data-k="title" maxlength="100" value="${esc(s.title)}" placeholder="عنوان الفيديو على يوتيوب"></label>
      <div class="row"><label>مين يشوفه؟
        <select data-k="privacy">
          <option value="public" ${s.privacy === 'public' ? 'selected' : ''}>عام (Public)</option>
          <option value="unlisted" ${s.privacy === 'unlisted' ? 'selected' : ''}>باللينك بس (Unlisted)</option>
          <option value="private" ${s.privacy === 'private' ? 'selected' : ''}>خاص (Private)</option>
        </select></label></div>
      <div class="row"><span>الفيديو معمول للأطفال؟</span>
        <label><input type="radio" name="kids" data-k="madeForKids" value="no" ${s.madeForKids === 'no' ? 'checked' : ''}> لا</label>
        <label><input type="radio" name="kids" data-k="madeForKids" value="yes" ${s.madeForKids === 'yes' ? 'checked' : ''}> أيوه</label>
      </div>
      ${toggle('addShortsTag', s.addShortsTag, 'ضيف #Shorts للوصف')}
      ${videoSecs > 180 ? '<span class="warn">⚠️ الشورت أقصاه 3 دقايق، الفيديو ده هيتنشر كفيديو عادي</span>' : ''}`;
  }

  if (platform === 'tiktok') {
    const c = s.creator;
    if (s.error) html = `<span class="warn">⚠️ ${esc(s.error)}</span>`;
    else if (!c) html = '<span class="hint">بيجيب بيانات الحساب من تيك توك…</span>';
    else {
      const tooLong = videoSecs && c.max_video_post_duration_sec && videoSecs > c.max_video_post_duration_sec;
      const inter = (key, label, disabled) => `<label class="${disabled ? 'disabled' : ''}" title="${disabled ? 'صاحب الحساب قافل الخاصية دي من إعدادات تيك توك' : ''}">
          <input type="checkbox" data-k="${key}" ${s[key] && !disabled ? 'checked' : ''} ${disabled ? 'disabled' : ''}> ${label}</label>`;
      html = `
        <div class="creator">${c.creator_avatar_url ? `<img src="${esc(c.creator_avatar_url)}" alt="">` : ''}
          <span>هتنشر على: <b>${u(c.creator_nickname || '')}</b> ${c.creator_username ? handle(c.creator_username) : ''}</span></div>
        ${captionBox(s, 'tiktok')}
        ${tooLong ? `<span class="warn">⚠️ الفيديو أطول من المسموح للحساب ده (${c.max_video_post_duration_sec} ثانية)</span>` : ''}
        <div class="row"><span>طريقة النشر:</span>
          <label><input type="radio" name="ttmode" data-k="mode" value="direct" ${s.mode === 'direct' ? 'checked' : ''}> انشر مباشرة</label>
          <label><input type="radio" name="ttmode" data-k="mode" value="inbox" ${s.mode === 'inbox' ? 'checked' : ''}> ابعته مسودة لتطبيق تيك توك</label>
        </div>
        ${s.mode === 'inbox' ? `<span class="hint">الفيديو هيوصلك إشعار في تطبيق تيك توك، تكمّل منه وتدوس نشر. دي الطريقة اللي بتنشر عام لحد ما تيك توك يوافق على التطبيق.</span>` : `
        <div class="row"><label>مين يشوف الفيديو؟
          <select data-k="privacy">
            <option value="" ${!s.privacy ? 'selected' : ''} disabled>اختار…</option>
            ${(c.privacy_level_options || []).map(o => {
              const blocked = o === 'SELF_ONLY' && s.disclose && s.brandedContent;
              return `<option value="${esc(o)}" ${s.privacy === o ? 'selected' : ''} ${blocked ? 'disabled' : ''}>${esc(PRIVACY[o] || o)}${blocked ? ' — مش متاح للمحتوى المدفوع' : ''}</option>`;
            }).join('')}
          </select></label></div>
        <div class="row"><span>السماح بـ:</span>
          ${inter('allowComment', 'التعليقات', c.comment_disabled)}
          ${inter('allowDuet', 'Duet', c.duet_disabled)}
          ${inter('allowStitch', 'Stitch', c.stitch_disabled)}
        </div>
        <div class="group">
          ${toggle('disclose', s.disclose, 'الفيديو ده بيروّج لبراند أو منتج أو خدمة')}
          ${s.disclose ? `<div class="sub">
            <label><input type="checkbox" data-k="yourBrand" ${s.yourBrand ? 'checked' : ''}> براندك أنت — هيظهر عليه "Promotional content"</label>
            <label><input type="checkbox" data-k="brandedContent" ${s.brandedContent ? 'checked' : ''}> محتوى مدفوع لبراند تاني — هيظهر عليه "Paid partnership"</label>
            ${!s.yourBrand && !s.brandedContent ? '<span class="warn">اختار واحد على الأقل</span>' : ''}
          </div>` : ''}
        </div>
        <span class="hint">ممكن ياخد كام دقيقة لحد ما الفيديو يظهر على الحساب.</span>`}`;
    }
  }
  box.innerHTML = `<div class="opt-panel" data-opt="${esc(v)}">${html}</div>`;
}

$('#tabPanel').addEventListener('change', (e) => {
  const i = e.target, box = i.closest('.opt-panel');
  if (!box || !i.dataset.k) return;
  const s = opts[box.dataset.opt];
  s[i.dataset.k] = i.type === 'checkbox' ? i.checked : i.value;
  if (s.disclose && s.brandedContent && s.privacy === 'SELF_ONLY') s.privacy = '';
  if (!['text', 'number', 'textarea'].includes(i.type)) renderTabs();
  updateConsent();
});
$('#tabPanel').addEventListener('input', (e) => {
  const i = e.target, box = i.closest('.opt-panel');
  if (!box || !['text', 'number', 'textarea'].includes(i.type)) return;
  const s = opts[box.dataset.opt];
  s[i.dataset.k] = i.value;
  if (i.dataset.k === 'title') s.titleEdited = true;
  if (i.dataset.k === 'caption') {
    s.capEdited = true;
    const n = i.parentElement.querySelector('.cap-count span');
    if (n) n.textContent = i.value.length;
    // عنوان يوتيوب بيمشي مع أول سطر في الوصف لحد ما تعدّله بإيدك
    if (box.dataset.opt.startsWith('youtube:') && !s.titleEdited) {
      s.title = (i.value.split('\n').find(l => l.trim()) || '').replace(/[<>]/g, '').slice(0, 100);
      const ti = box.querySelector('[data-k="title"]'); if (ti) ti.value = s.title;
    }
  }
  // نحدّث النقطة اللي على التاب من غير ما نعيد رسم الحقل اللي بتكتب فيه
  const tab = document.querySelector(`[data-tab="${CSS.escape(box.dataset.opt)}"]`);
  const need = tab?.querySelector('.need');
  if (missing(box.dataset.opt) && !need) tab?.insertAdjacentHTML('beforeend', '<span class="need" title="ناقص حاجة"></span>');
  if (!missing(box.dataset.opt) && need) need.remove();
});

function updateConsent() {
  const tts = [...pickedSet()].filter(v => v.startsWith('tiktok:'));
  const el = $('#ttConsent');
  if (!tts.length) { el.hidden = true; return; }
  const branded = tts.some(v => opts[v]?.mode === 'direct' && opts[v]?.disclose && opts[v]?.brandedContent);
  el.innerHTML = `بالنشر على تيك توك، أنت موافق على ${branded ? '<a href="https://www.tiktok.com/legal/page/global/bc-policy/en" target="_blank" rel="noopener">Branded Content Policy</a> و' : ''}<a href="https://www.tiktok.com/legal/page/global/music-usage-confirmation/en" target="_blank" rel="noopener">Music Usage Confirmation</a> الخاصة بتيك توك.`;
  el.hidden = false;
}

/* ---------- قائمة الحسابات (اللوحة الجانبية) ---------- */
function renderAccounts() {
  const el = $('#accounts');
  const rows = [
    ...pages.map(a => ({ kind: 'page', a, sub: 'فيسبوك' + (a.instagram ? ' + إنستجرام ' + handle(a.instagram.username) : '') })),
    ...tiktoks.map(a => ({ kind: 'tiktok', a, sub: 'تيك توك' + (a.username ? ' ' + handle(a.username) : '') })),
    ...youtubes.map(a => ({ kind: 'youtube', a, sub: 'يوتيوب' + (a.handle ? ` <bdi dir="ltr">${esc(a.handle)}</bdi>` : '') })),
  ];
  if (!rows.length) {
    el.innerHTML = '<p class="muted small">اربط حساباتك وحسابات الكلاينتس. كل حساب بيتربط مرة واحدة بس، وبعدين تكتب اسم الكلاينت جنبه.</p>';
  } else {
    const groups = new Map();
    for (const r of rows) { const k = r.a.client || MINE; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
    el.innerHTML = [...groups.entries()].sort(([a], [b]) => (b === MINE) - (a === MINE) || a.localeCompare(b, 'ar')).map(([name, list]) => `
      <div class="client-block"><h3>${cname(name)}</h3>
      ${list.map(({ kind, a, sub }) => `
        <div class="account">
          <span class="pic">${ICON[kind === 'page' ? 'facebook' : kind]}</span>
          <div class="info"><div>${a.name || a.username ? u(a.name || a.username) : 'حساب'}</div><div class="sub">${sub}</div></div>
          <input class="client-input" data-kind="${kind}" data-id="${esc(a.id)}" value="${esc(a.client || '')}" placeholder="اسم الكلاينت" title="اكتب اسم الكلاينت عشان الحسابات تتجمّع تحته">
          <button class="btn link" data-kind="${kind}" data-remove="${esc(a.id)}" title="شيل الحساب" aria-label="شيل الحساب">✕</button>
        </div>`).join('')}</div>`).join('');
  }
  renderTargets();
}

const accountUrl = (kind, id) => `${{ page: '/api/accounts', tiktok: '/api/tiktok', youtube: '/api/youtube' }[kind]}/${id}`;

async function loadAccounts() {
  ({ pages, tiktok: tiktoks, youtube: youtubes = [] } = await api('/api/accounts'));
  renderAccounts();
}

$('#accounts').addEventListener('change', async (e) => {
  if (!e.target.matches('.client-input')) return;
  await api(accountUrl(e.target.dataset.kind, e.target.dataset.id), { method: 'PATCH', body: JSON.stringify({ client: e.target.value }) });
  await loadAccounts();
});
$('#accounts').addEventListener('click', async (e) => {
  const id = e.target.dataset.remove;
  if (!id || !confirm(tr('تشيل الحساب ده من التول؟'))) return;
  await api(accountUrl(e.target.dataset.kind, id), { method: 'DELETE' });
  await loadAccounts();
});

/* ---------- الفيديو ---------- */
const videoInput = $('#video');
const drop = $('#drop');
function showVideo(file) {
  const v = $('#preview');
  v.src = URL.createObjectURL(file);
  v.hidden = false; $('#dropHint').hidden = true;
  v.onloadedmetadata = () => {
    const secs = Math.round(v.duration);
    videoSecs = secs;
    renderTabs();
    const ratio = v.videoWidth && v.videoHeight ? (v.videoHeight / v.videoWidth) : 0;
    const warn = [];
    if (ratio && ratio < 1.6) warn.push('⚠️ الفيديو مش رأسي 9:16');
    if (secs > 90) warn.push('⚠️ ريلز فيسبوك أقصاها 90 ثانية');
    $('#videoMeta').innerHTML = `${esc(file.name)} · ${(file.size / 1048576).toFixed(1)} ميجا · ${secs} ثانية ${warn.length ? '<br>' + warn.join(' · ') : ''}`;
    $('#videoMeta').hidden = false;
  };
}
videoInput.addEventListener('change', () => { if (videoInput.files[0]) { showVideo(videoInput.files[0]); renderTabs(); } });
['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', (e) => {
  const f = e.dataTransfer.files[0];
  if (!f) return;
  const dt = new DataTransfer(); dt.items.add(f); videoInput.files = dt.files;
  showVideo(f); renderTabs();
});

$('#caption').addEventListener('input', (e) => {
  $('#capCount').textContent = e.target.value.length;
  $('.count').classList.toggle('over', e.target.value.length > 2200);
  // عنوان يوتيوب بيمشي مع أول سطر في الكابشن لحد ما تعدّله بإيدك
  let changed = false;
  for (const [v, s] of Object.entries(opts)) {
    if (!v.startsWith('youtube:') || s.titleEdited) continue;
    s.title = defaultTitle(); changed = true;
  }
  if (changed || setMode === 'quick') renderTabs();
});
document.querySelectorAll('input[name="when"]').forEach(r => r.addEventListener('change', () => {
  $('#scheduledAt').hidden = $('input[name="when"]:checked').value !== 'later';
}));

/* ---------- النشر ---------- */
$('#composer').addEventListener('submit', (e) => {
  e.preventDefault();
  const file = videoInput.files[0];
  const targets = [...pickedSet()].map(v => {
    const platform = v.split(':')[0], accountId = v.slice(platform.length + 1);
    const { creator, error, titleEdited, seeded, capEdited, ...custom } = opts[v] || {};
    return { platform, accountId, settings: setMode === 'quick' ? quickSettings(v) : custom };
  });
  if (!file) return flash('ارفع الفيديو الأول', true);
  if (!targets.length) return flash('اختار منصة واحدة على الأقل', true);
  for (const v of pickedSet()) {
    const m = need(v);
    if (m) { if (setMode === 'custom') { activeTab = v; renderTabs(); } return flash(`${PLATFORM[v.split(':')[0]]}: ${m}`, true); }
  }

  const later = $('input[name="when"]:checked').value === 'later';
  const when = $('#scheduledAt').value;
  if (later && !when) return flash('حدد معاد النشر', true);

  const fd = new FormData();
  fd.append('video', file);
  // في المخصص كل منصة ليها كابشنها، والكابشن الأساسي مش بيتبعت
  fd.append('caption', setMode === 'quick' ? $('#caption').value : '');
  fd.append('targets', JSON.stringify(targets));
  if (later) fd.append('scheduledAt', new Date(when).toISOString());

  const btn = $('#submit'); const bar = $('#uploadProgress');
  btn.disabled = true; btn.textContent = 'Octopus بيرفع…'; bar.hidden = false;
  const xhr = new XMLHttpRequest();
  xhr.open('POST', '/api/posts');
  xhr.upload.onprogress = (ev) => ev.lengthComputable && (bar.firstElementChild.style.width = `${(ev.loaded / ev.total) * 100}%`);
  xhr.onloadend = () => {
    btn.disabled = false; btn.textContent = 'انشر'; bar.hidden = true; bar.firstElementChild.style.width = 0;
    let body = {}; try { body = JSON.parse(xhr.responseText); } catch {}
    if (xhr.status === 201) {
      flash(later ? 'تمام، البوست اتجدول' : 'Octopus بدأ ينشر، وتقدر تتابع كل منصة هنا');
      e.target.reset(); $('#preview').hidden = true; $('#dropHint').hidden = false; $('#videoMeta').hidden = true;
      $('#capCount').textContent = 0; $('#scheduledAt').hidden = true; videoSecs = 0;
      for (const k of Object.keys(opts)) delete opts[k];
      $(`input[name="setmode"][value="${setMode}"]`).checked = true;
      renderTargets({ selectAll: true });
      loadPosts();
      location.hash = 'posts';
    } else if (xhr.status === 401) location.href = '/login';
    else flash(body.error || 'حصل خطأ في الرفع', true);
  };
  xhr.send(fd);
});

/* ---------- البوستات ---------- */
const fmt = (iso) => iso ? new Date(iso).toLocaleString(document.documentElement.lang === 'en' ? 'en-GB' : 'ar-EG', { dateStyle: 'medium', timeStyle: 'short' }) : '';

function who(t) {
  const id = t.accountId ?? t.pageId;
  if (t.platform === 'tiktok') { const a = tiktoks.find(x => x.id === id); return a ? (a.username ? handle(a.username) : u(a.name)) : 'حساب اتشال'; }
  if (t.platform === 'youtube') { const a = youtubes.find(x => x.id === id); return a ? u(a.name) : 'قناة اتشالت'; }
  const a = pages.find(x => x.id === id);
  return t.platform === 'instagram' && a?.instagram ? handle(a.instagram.username) : (a ? u(a.name) : 'حساب اتشال');
}

const POST_STATUS = { pending: 'مستني', queued: 'في الطابور', scheduled: 'متجدول', running: 'بينشر', done: 'اتنشر', partial: 'اتنشر جزئيًا', failed: 'فشل' };
const isProblem = (p) => ['failed', 'partial'].includes(p.status);
const isRunning = (p) => ['running', 'queued', 'pending'].includes(p.status);
let allPosts = [];

function renderPosts(posts) {
  allPosts = posts;
  const n = (f) => posts.filter(f).length;
  const bad = n(isProblem), run = n(isRunning);
  document.querySelectorAll('[data-badge]').forEach(b => {
    b.hidden = !(bad || run);
    b.textContent = bad || run;
    b.classList.toggle('bad', !!bad);
  });
  $('#stats').innerHTML = [
    ['done', n(p => p.status === 'done'), 'اتنشر'],
    ['scheduled', n(p => p.status === 'scheduled'), 'متجدول'],
    ['running', run, 'بينشر دلوقتي'],
    ['failed', bad, 'فيه مشكلة'],
  ].map(([k, c, l]) => `<div class="stat"><span class="stat-n">${c}</span><span class="stat-l"><i class="dot ${k}"></i>${l}</span></div>`).join('');

  const el = $('#posts');
  const f = $('input[name="pfilter"]:checked').value;
  const list = posts.filter(p => f === 'all' || (f === 'problem' ? isProblem(p) : p.status === f));
  if (!posts.length) { el.innerHTML = `<div class="card empty">${OCTO}<p>لسه منزلتش حاجة.</p><span class="muted small">Octopus مستني أول فيديو.</span></div>`; return; }
  if (!list.length) { el.innerHTML = '<p class="muted small empty-filter">مفيش بوستات هنا.</p>'; return; }
  el.innerHTML = list.map(p => {
    const rows = p.targets.map(t => {
      const r = p.results[`${t.platform}:${t.accountId ?? t.pageId}`] || {};
      const st = r.status || 'pending';
      const detail = st === 'failed' ? `<span class="err">${esc(r.error || '')}</span>`
        : st === 'running' && r.step ? `<span class="note">${esc(r.step)}…</span>`
        : r.note ? `<span class="note">${esc(r.note)}</span>` : '';
      return `<div class="result">
        <span class="r-pic">${ICON[t.platform]}</span>
        <span class="r-who"><b>${PLATFORM[t.platform]}</b><small>${who(t)}</small>${detail}</span>
        <span class="r-end">${st === 'done' && r.url ? `<a class="r-link" href="${esc(r.url)}" target="_blank" rel="noopener">افتح</a>` : ''}<span class="pill ${esc(st)}">${STATUS[st] || ''}</span></span>
      </div>`;
    }).join('');
    const when = p.status === 'scheduled' ? `🕒 ${fmt(p.scheduledAt)}` : fmt(p.finishedAt || p.createdAt);
    const actions = [
      p.status === 'scheduled' ? `<button class="btn small" data-now="${esc(p.id)}">انشر دلوقتي</button>` : '',
      isProblem(p) ? `<button class="btn small" data-retry="${esc(p.id)}">جرّب تاني على اللي فشل</button>` : '',
      p.status !== 'running' ? `<button class="btn small link" data-del="${esc(p.id)}">مسح</button>` : '',
    ].join('');
    return `<article class="post card">
      <header class="post-head">
        <div class="post-title-wrap"><span class="post-title" title="${esc(p.caption)}">${u(p.caption?.split('\n')[0] || p.videoName)}</span><span class="post-when">${when}</span></div>
        <span class="pill big ${esc(p.status)}">${POST_STATUS[p.status] || ''}</span>
      </header>
      <div class="results">${rows}</div>
      ${actions ? `<div class="post-actions">${actions}</div>` : ''}
    </article>`;
  }).join('');
}
document.querySelectorAll('input[name="pfilter"]').forEach(r => r.addEventListener('change', () => renderPosts(allPosts)));

/* ---------- التنقل بين الصفحات ---------- */
const VIEWS = ['new', 'posts', 'accounts'];
function showView(name) {
  if (!VIEWS.includes(name)) name = 'new';
  document.querySelectorAll('.view').forEach(v => { v.hidden = v.dataset.view !== name; });
  document.querySelectorAll('[data-nav]').forEach(a => {
    const on = a.dataset.nav === name;
    a.classList.toggle('active', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', () => showView(location.hash.slice(1)));

// الكلاينتس في الشريط الجانبي: دوسة على كلاينت بتفتح بوست جديد ليه
function renderSideClients(all = clients()) {
  $('#sideClients').innerHTML = all.length
    ? all.map(([name, items]) => `<button type="button" class="side-client ${name === currentClient ? 'active' : ''}" data-side-client="${esc(name)}">
        <span class="avatar-i">${esc([...name][0] || '؟')}</span><span class="nm">${cname(name)}</span>
        <span class="pf">${platformsOf(items).map(p => ICON[p]).join('')}</span></button>`).join('')
    : '<a class="side-empty" href="#accounts">اربط أول حساب</a>';
}
$('#sideClients').addEventListener('click', (e) => {
  const b = e.target.closest('[data-side-client]');
  if (!b) return;
  chooseClient(b.dataset.sideClient);
  location.hash = 'new';
});
document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = ICON[el.dataset.icon]; });

async function loadPosts() {
  try { renderPosts(await api('/api/posts')); } catch {}
}

$('#posts').addEventListener('click', async (e) => {
  const d = e.target.dataset;
  try {
    if (d.retry) await api(`/api/posts/${d.retry}/retry`, { method: 'POST' });
    else if (d.now) await api(`/api/posts/${d.now}/publish-now`, { method: 'POST' });
    else if (d.del) { if (!confirm(tr('تمسح البوست ده من القائمة؟ (مش هيتمسح من المنصات)'))) return; await api(`/api/posts/${d.del}`, { method: 'DELETE' }); }
    else return;
    loadPosts();
  } catch (err) { flash(err.message, true); }
});

/* ---------- البداية ---------- */
(async () => {
  const q = new URLSearchParams(location.search);
  const c = q.get('connected');
  if (c === 'tiktok') flash('اتربط حساب تيك توك');
  else if (c === 'youtube') flash('اتربطت قناة يوتيوب');
  else if (c) flash(`اتربط ${c} صفحة`);
  if (q.get('error')) flash(q.get('error'), true);
  if (q.size) history.replaceState(null, '', (c || q.get('error')) ? '/#accounts' : '/');
  showView(location.hash.slice(1));

  const status = await api('/api/status');
  const missing = [!status.metaConfigured && 'Meta', !status.tiktokConfigured && 'TikTok', !status.youtubeConfigured && 'Google (يوتيوب)'].filter(Boolean);
  $('#setupHint').hidden = !missing.length;
  $('#setupHint').innerHTML = `لسه محتاج تحط بيانات ${missing.join(' و ')} في الإعدادات — الخطوات في README.`;
  const now = new Date(Date.now() + 3600e3);
  $('#scheduledAt').min = new Date(Date.now() - new Date().getTimezoneOffset() * 60e3).toISOString().slice(0, 16);
  $('#scheduledAt').value = new Date(now - now.getTimezoneOffset() * 60e3).toISOString().slice(0, 16);

  await loadAccounts();
  await loadPosts();
  setInterval(loadPosts, 4000);
})();

// لما اللغة تتغير، نعيد رسم الأجزاء اللي فيها تواريخ وحالات
window.addEventListener('langchange', () => { renderTabs(); renderAccounts(); loadPosts(); });
