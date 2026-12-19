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
    add(a.client, { platform: 'facebook', id: a.id, sub: esc(a.name) });
    add(a.client, a.instagram
      ? { platform: 'instagram', id: a.id, sub: handle(a.instagram.username) }
      : { platform: 'instagram', id: a.id, sub: `صفحة ${esc(a.name)} مش مربوط بيها إنستجرام`, disabled: true });
  }
  for (const a of tiktoks) add(a.client, { platform: 'tiktok', id: a.id, sub: a.username ? handle(a.username) : esc(a.name) });
  for (const a of youtubes) add(a.client, { platform: 'youtube', id: a.id, sub: esc(a.name) + (a.handle ? ' · ' + `<bdi dir="ltr">${esc(a.handle)}</bdi>` : '') });
  return [...map.entries()].sort(([a], [b]) => (b === MINE) - (a === MINE) || a.localeCompare(b, 'ar'));
}

const platformsOf = (items) => [...new Set(items.filter(i => !i.disabled).map(i => i.platform))];
const optLabel = (name, items) => `
  <span class="avatar-i">${esc([...name][0] || '؟')}</span>
  <span><span class="cs-name">${esc(name)}</span>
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

function renderTargets({ selectAll = false } = {}) {
  const all = clients();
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
    const panel = (i.platform === 'tiktok' || i.platform === 'youtube') ? `<div class="opt-panel" data-opt="${esc(v)}" hidden></div>` : '';
    return `<div class="acct ${i.disabled ? 'disabled' : ''}">
      <label class="acct-row">
        <input type="checkbox" value="${esc(v)}" ${i.disabled ? 'disabled' : ''} ${checked.has(v) ? 'checked' : ''}>
        <span class="pic">${ICON[i.platform]}</span>
        <span class="acct-txt"><b>${PLATFORM[i.platform]}</b><small>${i.sub}</small></span>
        <span class="switch" aria-hidden="true"></span>
      </label>${panel}</div>`;
  }).join('');
  for (const v of checked) if (/^(tiktok|youtube):/.test(v)) openPanel(v);
  updatePicked();
}

const pickedSet = () => new Set([...document.querySelectorAll('#targets input[type=checkbox][value]:checked')].map(i => i.value));

function updatePicked() {
  const picked = [...pickedSet()];
  $('#pickSummary').innerHTML = picked.length
    ? `هتنشر على <b>${picked.length}</b> ${picked.length === 1 ? 'حساب' : 'حسابات'}: ` + picked.map(v => PLATFORM[v.split(':')[0]]).join('، ')
    : (currentClient ? 'اختار منصة واحدة على الأقل.' : '');
  $('#igFeedRow').hidden = !picked.some(v => v.startsWith('instagram:'));
  updateConsent();
}

$('#targets').addEventListener('change', (e) => {
  const i = e.target;
  if (i.matches('.acct-row input')) {
    if (/^(tiktok|youtube):/.test(i.value)) {
      if (i.checked) openPanel(i.value);
      else document.querySelector(`[data-opt="${CSS.escape(i.value)}"]`).hidden = true;
    }
    updatePicked();
    return;
  }
  const box = i.closest('.opt-panel');
  if (!box || !i.dataset.k) return;
  const s = opts[box.dataset.opt];
  s[i.dataset.k] = i.type === 'checkbox' ? i.checked : i.value;
  if (s.disclose && s.brandedContent && s.privacy === 'SELF_ONLY') s.privacy = '';
  if (i.type !== 'text') renderPanel(box.dataset.opt);
  updateConsent();
});
$('#targets').addEventListener('input', (e) => {
  const box = e.target.closest('.opt-panel');
  if (box && e.target.type === 'text') opts[box.dataset.opt][e.target.dataset.k] = e.target.value;
});

/* ---------- إعدادات تيك توك (حسب شروط مراجعة تيك توك) ويوتيوب ---------- */
async function openPanel(v) {
  const [platform, id] = [v.split(':')[0], v.slice(v.indexOf(':') + 1)];
  if (platform === 'youtube') {
    opts[v] ??= { title: defaultTitle(), privacy: 'public', madeForKids: '', addShortsTag: true };
    renderPanel(v);
    return;
  }
  opts[v] ??= { mode: 'direct', privacy: '', allowComment: false, allowDuet: false, allowStitch: false, disclose: false, yourBrand: false, brandedContent: false };
  renderPanel(v);
  if (opts[v].creator) return;
  try { opts[v].creator = await api(`/api/tiktok/${id}/creator`); opts[v].error = null; }
  catch (e) { opts[v].error = e.message; }
  renderPanel(v);
}

const defaultTitle = () => ($('#caption').value.split('\n').find(l => l.trim()) || '').replace(/[<>]/g, '').slice(0, 100);

function renderPanel(v) {
  const box = document.querySelector(`[data-opt="${CSS.escape(v)}"]`);
  if (!box || !opts[v]) return;
  box.hidden = false;
  const s = opts[v];
  if (v.startsWith('youtube:')) {
    box.innerHTML = `
      <label class="block">عنوان الشورت <span class="hint">(أقصاه 100 حرف)</span>
        <input type="text" data-k="title" maxlength="100" value="${esc(s.title)}" placeholder="عنوان الفيديو على يوتيوب"></label>
      <div class="row">
        <label>مين يشوفه؟
          <select data-k="privacy">
            <option value="public" ${s.privacy === 'public' ? 'selected' : ''}>عام (Public)</option>
            <option value="unlisted" ${s.privacy === 'unlisted' ? 'selected' : ''}>باللينك بس (Unlisted)</option>
            <option value="private" ${s.privacy === 'private' ? 'selected' : ''}>خاص (Private)</option>
          </select></label>
      </div>
      <div class="row"><span>الفيديو معمول للأطفال؟</span>
        <label><input type="radio" name="kids-${esc(v)}" data-k="madeForKids" value="no" ${s.madeForKids === 'no' ? 'checked' : ''}> لا</label>
        <label><input type="radio" name="kids-${esc(v)}" data-k="madeForKids" value="yes" ${s.madeForKids === 'yes' ? 'checked' : ''}> أيوه</label>
      </div>
      <label><input type="checkbox" data-k="addShortsTag" ${s.addShortsTag ? 'checked' : ''}> ضيف #Shorts للوصف</label>
      ${videoSecs > 180 ? '<span class="warn">⚠️ الشورت أقصاه 3 دقايق، الفيديو ده هيتنشر كفيديو عادي</span>' : ''}`;
    return;
  }
  const c = s.creator;
  if (s.error) { box.innerHTML = `<span class="warn">⚠️ ${esc(s.error)}</span>`; return; }
  if (!c) { box.innerHTML = '<span class="hint">بيجيب بيانات الحساب من تيك توك…</span>'; return; }
  const tooLong = videoSecs && c.max_video_post_duration_sec && videoSecs > c.max_video_post_duration_sec;
  const inter = (key, label, disabled) => `<label class="${disabled ? 'disabled' : ''}" title="${disabled ? 'صاحب الحساب قافل الخاصية دي من إعدادات تيك توك' : ''}">
      <input type="checkbox" data-k="${key}" ${s[key] && !disabled ? 'checked' : ''} ${disabled ? 'disabled' : ''}> ${label}</label>`;
  box.innerHTML = `
    <div class="creator">${c.creator_avatar_url ? `<img src="${esc(c.creator_avatar_url)}" alt="">` : ''}
      <span>هتنشر على: <b>${esc(c.creator_nickname || '')}</b> ${c.creator_username ? handle(c.creator_username) : ''}</span></div>
    ${tooLong ? `<span class="warn">⚠️ الفيديو أطول من المسموح للحساب ده (${c.max_video_post_duration_sec} ثانية)</span>` : ''}
    <div class="row">
      <label><input type="radio" name="mode-${esc(v)}" data-k="mode" value="direct" ${s.mode === 'direct' ? 'checked' : ''}> انشر مباشرة</label>
      <label><input type="radio" name="mode-${esc(v)}" data-k="mode" value="inbox" ${s.mode === 'inbox' ? 'checked' : ''}> ابعته مسودة لتطبيق تيك توك</label>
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
    <label><input type="checkbox" data-k="disclose" ${s.disclose ? 'checked' : ''}> الفيديو ده بيروّج لبراند أو منتج أو خدمة</label>
    ${s.disclose ? `<div class="sub">
      <label><input type="checkbox" data-k="yourBrand" ${s.yourBrand ? 'checked' : ''}> براندك أنت — هيظهر عليه "Promotional content"</label>
      <label><input type="checkbox" data-k="brandedContent" ${s.brandedContent ? 'checked' : ''}> محتوى مدفوع لبراند تاني — هيظهر عليه "Paid partnership"</label>
      ${!s.yourBrand && !s.brandedContent ? '<span class="warn">اختار واحد على الأقل</span>' : ''}
    </div>` : ''}
    <span class="hint">ممكن ياخد كام دقيقة لحد ما الفيديو يظهر على الحساب.</span>`}`;
}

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
      <div class="client-block"><h3>${esc(name)}</h3>
      ${list.map(({ kind, a, sub }) => `
        <div class="account">
          <span class="pic">${ICON[kind === 'page' ? 'facebook' : kind]}</span>
          <div class="info"><div>${esc(a.name || a.username || 'حساب')}</div><div class="sub">${sub}</div></div>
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
  if (!id || !confirm('تشيل الحساب ده من التول؟')) return;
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
    Object.keys(opts).forEach(renderPanel);
    const ratio = v.videoWidth && v.videoHeight ? (v.videoHeight / v.videoWidth) : 0;
    const warn = [];
    if (ratio && ratio < 1.6) warn.push('⚠️ الفيديو مش رأسي 9:16');
    if (secs > 90) warn.push('⚠️ ريلز فيسبوك أقصاها 90 ثانية');
    $('#videoMeta').innerHTML = `${esc(file.name)} · ${(file.size / 1048576).toFixed(1)} ميجا · ${secs} ثانية ${warn.length ? '<br>' + warn.join(' · ') : ''}`;
    $('#videoMeta').hidden = false;
  };
}
videoInput.addEventListener('change', () => videoInput.files[0] && showVideo(videoInput.files[0]));
['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', (e) => {
  const f = e.dataTransfer.files[0];
  if (!f) return;
  const dt = new DataTransfer(); dt.items.add(f); videoInput.files = dt.files;
  showVideo(f);
});

$('#caption').addEventListener('input', (e) => {
  $('#capCount').textContent = e.target.value.length;
  $('.count').classList.toggle('over', e.target.value.length > 2200);
  // عنوان يوتيوب بيمشي مع أول سطر في الكابشن لحد ما تعدّله بإيدك
  for (const [v, s] of Object.entries(opts)) {
    if (!v.startsWith('youtube:') || s.titleEdited) continue;
    s.title = defaultTitle();
    const input = document.querySelector(`[data-opt="${CSS.escape(v)}"] input[data-k="title"]`);
    if (input) input.value = s.title;
  }
});
$('#targets').addEventListener('keydown', (e) => {
  if (e.target.dataset?.k === 'title') { const box = e.target.closest('.opt-panel'); opts[box.dataset.opt].titleEdited = true; }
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
    if (platform !== 'tiktok' && platform !== 'youtube') return { platform, accountId };
    const { creator, error, titleEdited, ...settings } = opts[v] || {};
    return { platform, accountId, settings };
  });
  if (!file) return flash('ارفع الفيديو الأول', true);
  if (!targets.length) return flash('اختار منصة واحدة على الأقل', true);
  for (const t of targets) {
    if (t.platform === 'tiktok') {
      const name = tiktoks.find(a => a.id === t.accountId)?.name || 'تيك توك';
      if (!opts[`tiktok:${t.accountId}`]?.creator) return flash(`استنى لحد ما بيانات حساب ${name} تحمّل`, true);
      if (t.settings.mode === 'direct' && !t.settings.privacy) return flash(`${name}: اختار مين يشوف الفيديو`, true);
      if (t.settings.mode === 'direct' && t.settings.disclose && !t.settings.yourBrand && !t.settings.brandedContent) return flash(`${name}: اختار نوع الإعلان`, true);
    }
    if (t.platform === 'youtube') {
      if (!t.settings.title?.trim()) return flash('يوتيوب: اكتب عنوان للشورت', true);
      if (!t.settings.madeForKids) return flash('يوتيوب: حدد هل الفيديو معمول للأطفال ولا لأ', true);
    }
  }

  const later = $('input[name="when"]:checked').value === 'later';
  const when = $('#scheduledAt').value;
  if (later && !when) return flash('حدد معاد النشر', true);

  const fd = new FormData();
  fd.append('video', file);
  fd.append('caption', $('#caption').value);
  fd.append('captions', JSON.stringify({ facebook: $('#capFacebook').value, instagram: $('#capInstagram').value, tiktok: $('#capTiktok').value, youtube: $('#capYoutube').value }));
  fd.append('targets', JSON.stringify(targets));
  fd.append('igShareToFeed', String($('#igFeed').checked));
  if (later) fd.append('scheduledAt', new Date(when).toISOString());

  const btn = $('#submit'); const bar = $('#uploadProgress');
  btn.disabled = true; btn.textContent = 'بيرفع…'; bar.hidden = false;
  const xhr = new XMLHttpRequest();
  xhr.open('POST', '/api/posts');
  xhr.upload.onprogress = (ev) => ev.lengthComputable && (bar.firstElementChild.style.width = `${(ev.loaded / ev.total) * 100}%`);
  xhr.onloadend = () => {
    btn.disabled = false; btn.textContent = 'انشر'; bar.hidden = true; bar.firstElementChild.style.width = 0;
    let body = {}; try { body = JSON.parse(xhr.responseText); } catch {}
    if (xhr.status === 201) {
      flash(later ? 'تمام، البوست اتجدول' : 'بدأ النشر — تابع الحالة في "البوستات"');
      e.target.reset(); $('#preview').hidden = true; $('#dropHint').hidden = false; $('#videoMeta').hidden = true;
      $('#capCount').textContent = 0; $('#scheduledAt').hidden = true; videoSecs = 0;
      for (const k of Object.keys(opts)) delete opts[k];
      renderTargets({ selectAll: true });
      loadPosts();
    } else if (xhr.status === 401) location.href = '/login';
    else flash(body.error || 'حصل خطأ في الرفع', true);
  };
  xhr.send(fd);
});

/* ---------- البوستات ---------- */
const fmt = (iso) => iso ? new Date(iso).toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' }) : '';

function who(t) {
  const id = t.accountId ?? t.pageId;
  if (t.platform === 'tiktok') { const a = tiktoks.find(x => x.id === id); return a ? (a.username ? handle(a.username) : esc(a.name)) : 'حساب اتشال'; }
  if (t.platform === 'youtube') { const a = youtubes.find(x => x.id === id); return a ? esc(a.name) : 'قناة اتشالت'; }
  const a = pages.find(x => x.id === id);
  return t.platform === 'instagram' && a?.instagram ? handle(a.instagram.username) : esc(a?.name || 'حساب اتشال');
}

function renderPosts(posts) {
  const el = $('#posts');
  if (!posts.length) { el.innerHTML = '<p class="muted small">لسه منزلتش حاجة.</p>'; return; }
  el.innerHTML = posts.map(p => {
    const rows = p.targets.map(t => {
      const r = p.results[`${t.platform}:${t.accountId ?? t.pageId}`] || {};
      const note = r.note ? ` <span class="note">${esc(r.note)}</span>` : '';
      const extra = r.status === 'done' && r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">افتح</a>${note}`
        : r.status === 'done' ? note
        : r.status === 'running' && r.step ? `<span class="note">${esc(r.step)}…</span>`
        : r.status === 'failed' ? `<span class="err">${esc(r.error || '')}</span>` : '';
      return `<div class="result"><span class="dot ${esc(r.status)}"></span><span>${PLATFORM[t.platform]} · ${who(t)} — ${STATUS[r.status] || ''}</span> ${extra}</div>`;
    }).join('');
    const when = p.status === 'scheduled' ? `🕒 ${fmt(p.scheduledAt)}` : fmt(p.finishedAt || p.createdAt);
    const actions = [
      p.status === 'scheduled' ? `<button class="btn small" data-now="${esc(p.id)}">انشر دلوقتي</button>` : '',
      ['failed', 'partial'].includes(p.status) ? `<button class="btn small" data-retry="${esc(p.id)}">جرّب تاني على اللي فشل</button>` : '',
      p.status !== 'running' ? `<button class="btn small link" data-del="${esc(p.id)}">مسح</button>` : '',
    ].join('');
    return `<div class="post">
      <div class="post-head"><span class="post-title" title="${esc(p.caption)}">${esc(p.caption?.split('\n')[0] || p.videoName)}</span><span class="post-when">${when}</span></div>
      <div class="results">${rows}</div>
      <div class="post-actions">${actions}</div>
    </div>`;
  }).join('');
}

async function loadPosts() {
  try { renderPosts(await api('/api/posts')); } catch {}
}

$('#posts').addEventListener('click', async (e) => {
  const d = e.target.dataset;
  try {
    if (d.retry) await api(`/api/posts/${d.retry}/retry`, { method: 'POST' });
    else if (d.now) await api(`/api/posts/${d.now}/publish-now`, { method: 'POST' });
    else if (d.del) { if (!confirm('تمسح البوست ده من القائمة؟ (مش هيتمسح من المنصات)')) return; await api(`/api/posts/${d.del}`, { method: 'DELETE' }); }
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
  if (q.size) history.replaceState(null, '', '/');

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
