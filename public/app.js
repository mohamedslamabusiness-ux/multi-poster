const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const api = async (url, opts = {}) => {
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opts });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `خطأ ${res.status}`);
  return body;
};

const igTag = (u) => `<bdi dir="ltr">@${esc(u)}</bdi>`;
const PLATFORM = { facebook: 'فيسبوك', instagram: 'إنستجرام', tiktok: 'تيك توك' };
const PRIVACY = { PUBLIC_TO_EVERYONE: 'الكل', MUTUAL_FOLLOW_FRIENDS: 'الأصدقاء', FOLLOWER_OF_CREATOR: 'المتابعين', SELF_ONLY: 'أنا بس (Private)' };
const STATUS = { pending: 'مستني', queued: 'في الطابور', running: 'شغال', done: 'اتنشر', failed: 'فشل' };
let accounts = [];   // صفحات فيسبوك (وإنستجرام المربوط)
let tiktoks = [];    // حسابات تيك توك
let videoSecs = 0;
const tt = {};       // إعدادات تيك توك لكل حساب: { mode, privacy, allowComment, ..., creator, error }

function flash(msg, isError = false) {
  const el = $('#flash');
  el.textContent = msg;
  el.className = 'flash' + (isError ? ' error' : '');
  el.hidden = false;
  clearTimeout(flash.t);
  flash.t = setTimeout(() => (el.hidden = true), isError ? 12000 : 5000);
}

/* ---------- الحسابات ---------- */
const byClient = (list) => {
  const groups = new Map();
  for (const a of list) {
    const k = a.client || 'من غير كلاينت';
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(a);
  }
  return [...groups.entries()].sort(([a], [b]) => (a === 'من غير كلاينت') - (b === 'من غير كلاينت') || a.localeCompare(b, 'ar'));
};

function renderAccounts() {
  const el = $('#accounts');
  if (!accounts.length && !tiktoks.length) {
    el.innerHTML = '<p class="muted small">اربط حساباتك وحسابات الكلاينتس من الزراير اللي فوق. كل حساب بيتربط مرة واحدة بس.</p>';
  } else {
    const row = (kind, a, sub) => `
      <div class="account">
        <img class="avatar" src="${esc(a.picture || '')}" alt="" onerror="this.style.visibility='hidden'">
        <div class="info"><div>${esc(a.name || a.username || 'حساب')}</div><div class="sub">${sub}</div></div>
        <input class="client-input" data-kind="${kind}" data-id="${esc(a.id)}" value="${esc(a.client || '')}" placeholder="اسم الكلاينت" title="اكتب اسم الكلاينت عشان الحسابات تتجمّع">
        <button class="btn link" data-kind="${kind}" data-remove="${esc(a.id)}" title="شيل الحساب">✕</button>
      </div>`;
    el.innerHTML =
      accounts.map(a => row('page', a, a.instagram ? 'فيسبوك · 📷 ' + igTag(a.instagram.username) : 'فيسبوك · مفيش إنستجرام مربوط')).join('') +
      tiktoks.map(a => row('tiktok', a, 'تيك توك' + (a.username ? ' · ' + igTag(a.username) : ''))).join('');
  }
  renderTargets();
}

function renderTargets() {
  const el = $('#targets');
  if (!accounts.length && !tiktoks.length) { el.innerHTML = '<p class="muted">مفيش حسابات متربطة لسه.</p>'; return; }
  const checked = new Set([...document.querySelectorAll('#targets input[type=checkbox][value]:checked')].map(i => i.value));
  const all = [...accounts.map(a => ({ ...a, kind: 'page' })), ...tiktoks.map(a => ({ ...a, kind: 'tiktok' }))];
  el.innerHTML = byClient(all).map(([client, list]) => `
    <div class="client-group">
      <h3>${esc(client)}</h3>
      ${list.map(a => a.kind === 'page' ? `
        <div class="target-row">
          <span class="name">${esc(a.name)}</span>
          <span class="toggles">
            <label class="tog fb"><input type="checkbox" value="facebook:${esc(a.id)}" ${checked.has('facebook:' + a.id) ? 'checked' : ''}> فيسبوك</label>
            <label class="tog ig ${a.instagram ? '' : 'disabled'}" title="${a.instagram ? '@' + esc(a.instagram.username) : 'الصفحة دي مش مربوط بيها حساب إنستجرام Business'}">
              <input type="checkbox" value="instagram:${esc(a.id)}" ${a.instagram ? '' : 'disabled'} ${checked.has('instagram:' + a.id) ? 'checked' : ''}> إنستجرام</label>
          </span>
        </div>` : `
        <div class="target-row">
          <span class="name">${esc(a.name || a.username)} ${a.username ? '<span class="muted small">' + igTag(a.username) + '</span>' : ''}</span>
          <span class="toggles">
            <label class="tog tt"><input type="checkbox" value="tiktok:${esc(a.id)}" ${checked.has('tiktok:' + a.id) ? 'checked' : ''}> تيك توك</label>
          </span>
        </div>
        <div class="tt-settings" data-tt="${esc(a.id)}" ${checked.has('tiktok:' + a.id) ? '' : 'hidden'}></div>`).join('')}
    </div>`).join('');
  for (const id of Object.keys(tt)) if (checked.has('tiktok:' + id)) renderTikTokSettings(id);
  updateConsent();
}

/* ---------- إعدادات تيك توك (حسب شروط مراجعة تيك توك) ---------- */
async function openTikTokSettings(id) {
  tt[id] ??= { mode: 'direct', privacy: '', allowComment: false, allowDuet: false, allowStitch: false, disclose: false, yourBrand: false, brandedContent: false };
  renderTikTokSettings(id);
  try {
    tt[id].creator = await api(`/api/tiktok/${id}/creator`);
    tt[id].error = null;
  } catch (e) { tt[id].error = e.message; }
  renderTikTokSettings(id);
}

function renderTikTokSettings(id) {
  const box = document.querySelector(`[data-tt="${CSS.escape(id)}"]`);
  if (!box) return;
  box.hidden = false;
  const s = tt[id], c = s.creator;
  if (s.error) { box.innerHTML = `<span class="warn">⚠️ ${esc(s.error)}</span>`; return; }
  if (!c) { box.innerHTML = '<span class="hint">بيجيب بيانات الحساب من تيك توك…</span>'; return; }
  const tooLong = videoSecs && c.max_video_post_duration_sec && videoSecs > c.max_video_post_duration_sec;
  const inter = (key, label, disabled) => `<label class="${disabled ? 'disabled' : ''}" title="${disabled ? 'صاحب الحساب قافل الخاصية دي من إعدادات تيك توك' : ''}">
      <input type="checkbox" data-k="${key}" ${s[key] && !disabled ? 'checked' : ''} ${disabled ? 'disabled' : ''}> ${label}</label>`;
  box.innerHTML = `
    <div class="tt-creator">${c.creator_avatar_url ? `<img src="${esc(c.creator_avatar_url)}" alt="">` : ''}
      <span>هتنشر على: <strong>${esc(c.creator_nickname || '')}</strong> ${c.creator_username ? igTag(c.creator_username) : ''}</span></div>
    ${tooLong ? `<span class="warn">⚠️ الفيديو أطول من المسموح للحساب ده (${c.max_video_post_duration_sec} ثانية)</span>` : ''}
    <div class="opts">
      <label><input type="radio" name="mode-${esc(id)}" data-k="mode" value="direct" ${s.mode === 'direct' ? 'checked' : ''}> انشر مباشرة</label>
      <label><input type="radio" name="mode-${esc(id)}" data-k="mode" value="inbox" ${s.mode === 'inbox' ? 'checked' : ''}> ابعته مسودة لتطبيق تيك توك</label>
    </div>
    ${s.mode === 'inbox' ? `<span class="hint">الفيديو هيوصلك إشعار في تطبيق تيك توك، تكمّل منه الكابشن والصوت وتدوس نشر. دي الطريقة اللي بتشتغل للنشر العام لحد ما تيك توك يوافق على التطبيق.</span>` : `
    <label>مين يشوف الفيديو؟
      <select data-k="privacy">
        <option value="" ${!s.privacy ? 'selected' : ''} disabled>اختار…</option>
        ${(c.privacy_level_options || []).map(o => {
          const blocked = o === 'SELF_ONLY' && s.disclose && s.brandedContent;
          return `<option value="${esc(o)}" ${s.privacy === o ? 'selected' : ''} ${blocked ? 'disabled' : ''}>${esc(PRIVACY[o] || o)}${blocked ? ' — مش متاح للمحتوى المدفوع' : ''}</option>`;
        }).join('')}
      </select></label>
    <div class="opts">
      <span>السماح بـ:</span>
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
    <span class="hint">ممكن ياخد كام دقيقة لحد ما الفيديو يظهر على الحساب بعد النشر.</span>`}`;
}

function updateConsent() {
  const selected = [...document.querySelectorAll('#targets input[value^="tiktok:"]:checked')].map(i => i.value.slice(7));
  const el = $('#ttConsent');
  if (!selected.length) { el.hidden = true; return; }
  const branded = selected.some(id => tt[id]?.mode === 'direct' && tt[id]?.disclose && tt[id]?.brandedContent);
  el.innerHTML = `بالنشر على تيك توك، أنت موافق على ${branded ? '<a href="https://www.tiktok.com/legal/page/global/bc-policy/en" target="_blank" rel="noopener">Branded Content Policy</a> و' : ''}<a href="https://www.tiktok.com/legal/page/global/music-usage-confirmation/en" target="_blank" rel="noopener">Music Usage Confirmation</a> الخاصة بتيك توك.`;
  el.hidden = false;
}

$('#targets').addEventListener('change', (e) => {
  const i = e.target;
  if (i.value?.startsWith('tiktok:') && i.type === 'checkbox') {
    const id = i.value.slice(7);
    const box = document.querySelector(`[data-tt="${CSS.escape(id)}"]`);
    if (i.checked) openTikTokSettings(id); else if (box) box.hidden = true;
    updateConsent();
    return;
  }
  const box = i.closest('.tt-settings');
  if (!box || !i.dataset.k) return;
  const s = tt[box.dataset.tt];
  s[i.dataset.k] = i.type === 'checkbox' ? i.checked : i.value;
  if (s.disclose && s.brandedContent && s.privacy === 'SELF_ONLY') s.privacy = '';
  renderTikTokSettings(box.dataset.tt);
  updateConsent();
});

async function loadAccounts() {
  ({ pages: accounts, tiktok: tiktoks } = await api('/api/accounts'));
  renderAccounts();
}

$('#accounts').addEventListener('change', async (e) => {
  if (!e.target.matches('.client-input')) return;
  const base = e.target.dataset.kind === 'tiktok' ? '/api/tiktok' : '/api/accounts';
  await api(`${base}/${e.target.dataset.id}`, { method: 'PATCH', body: JSON.stringify({ client: e.target.value }) });
  await loadAccounts();
});
$('#accounts').addEventListener('click', async (e) => {
  const id = e.target.dataset.remove;
  if (!id || !confirm('تشيل الحساب ده من التول؟')) return;
  await api(`${e.target.dataset.kind === 'tiktok' ? '/api/tiktok' : '/api/accounts'}/${id}`, { method: 'DELETE' });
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
    Object.keys(tt).forEach(renderTikTokSettings);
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
});
document.querySelectorAll('input[name="when"]').forEach(r => r.addEventListener('change', () => {
  $('#scheduledAt').hidden = $('input[name="when"]:checked').value !== 'later';
}));

/* ---------- النشر ---------- */
$('#composer').addEventListener('submit', (e) => {
  e.preventDefault();
  const file = videoInput.files[0];
  const targets = [...document.querySelectorAll('#targets input[type=checkbox][value]:checked')].map(i => {
    const [platform, ...rest] = i.value.split(':');
    const accountId = rest.join(':');
    if (platform !== 'tiktok') return { platform, accountId };
    const { creator, error, ...settings } = tt[accountId] || {};
    return { platform, accountId, settings };
  });
  for (const t of targets.filter(t => t.platform === 'tiktok')) {
    const name = tiktoks.find(a => a.id === t.accountId)?.name || 'تيك توك';
    if (!tt[t.accountId]?.creator) return flash(`استنى لحد ما بيانات حساب ${name} تحمّل`, true);
    if (t.settings.mode === 'direct' && !t.settings.privacy) return flash(`${name}: اختار مين يشوف الفيديو`, true);
    if (t.settings.mode === 'direct' && t.settings.disclose && !t.settings.yourBrand && !t.settings.brandedContent) return flash(`${name}: اختار نوع الإعلان`, true);
  }
  if (!file) return flash('ارفع الفيديو الأول', true);
  if (!targets.length) return flash('اختار منصة واحدة على الأقل', true);

  const later = $('input[name="when"]:checked').value === 'later';
  const when = $('#scheduledAt').value;
  if (later && !when) return flash('حدد معاد النشر', true);

  const fd = new FormData();
  fd.append('video', file);
  fd.append('caption', $('#caption').value);
  fd.append('captions', JSON.stringify({ facebook: $('#capFacebook').value, instagram: $('#capInstagram').value, tiktok: $('#capTiktok').value }));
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
      flash(later ? 'تمام، البوست اتجدول ✅' : 'بدأ النشر — تابع الحالة في "البوستات" ✅');
      e.target.reset(); $('#preview').hidden = true; $('#dropHint').hidden = false; $('#videoMeta').hidden = true;
      $('#capCount').textContent = 0; $('#scheduledAt').hidden = true; videoSecs = 0;
      for (const k of Object.keys(tt)) delete tt[k];
      renderTargets();
      loadPosts();
    } else flash(body.error || 'حصل خطأ في الرفع', true);
  };
  xhr.send(fd);
});

/* ---------- البوستات ---------- */
const fmt = (iso) => iso ? new Date(iso).toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' }) : '';

function renderPosts(posts) {
  const el = $('#posts');
  if (!posts.length) { el.innerHTML = '<p class="muted">لسه منزلتش حاجة.</p>'; return; }
  el.innerHTML = posts.map(p => {
    const rows = p.targets.map(t => {
      const id = t.accountId ?? t.pageId;
      const r = p.results[`${t.platform}:${id}`] || {};
      let who;
      if (t.platform === 'tiktok') { const a = tiktoks.find(x => x.id === id); who = a ? (a.username ? igTag(a.username) : esc(a.name)) : 'حساب اتشال'; }
      else { const a = accounts.find(x => x.id === id); who = t.platform === 'instagram' && a?.instagram ? igTag(a.instagram.username) : esc(a?.name || 'حساب اتشال'); }
      const label = `${PLATFORM[t.platform]} · ${who}`;
      const note = r.note ? ` <span class="note">${esc(r.note)}</span>` : '';
      const extra = r.status === 'done' && r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">افتح</a>${note}`
        : r.status === 'done' ? note
        : r.status === 'running' && r.step ? `<span class="muted">${esc(r.step)}…</span>`
        : r.status === 'failed' ? `<span class="err">${esc(r.error || '')}</span>` : '';
      return `<div class="result"><span class="dot ${esc(r.status)}"></span><span>${label} — ${STATUS[r.status] || ''}</span> ${extra}</div>`;
    }).join('');
    const when = p.status === 'scheduled' ? `🕒 ${fmt(p.scheduledAt)}` : fmt(p.finishedAt || p.createdAt);
    const actions = [
      p.status === 'scheduled' ? `<button class="btn small" data-now="${p.id}">انشر دلوقتي</button>` : '',
      ['failed', 'partial'].includes(p.status) ? `<button class="btn small" data-retry="${p.id}">جرّب تاني على اللي فشل</button>` : '',
      p.status !== 'running' ? `<button class="btn small link" data-del="${p.id}">مسح</button>` : '',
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
  if (q.get('connected') === 'tiktok') flash('اتربط حساب تيك توك ✅');
  else if (q.get('connected')) flash(`اتربط ${q.get('connected')} صفحة ✅`);
  if (q.get('error')) flash(q.get('error'), true);
  if (q.size) history.replaceState(null, '', '/');

  const status = await api('/api/status');
  const missing = [!status.metaConfigured && 'Meta', !status.tiktokConfigured && 'TikTok'].filter(Boolean);
  $('#setupHint').hidden = !missing.length;
  $('#setupHint').innerHTML = `لسه محتاج تحط بيانات تطبيق ${missing.join(' و ')} في ملف <code>.env</code> — الخطوات في README.`;
  const now = new Date(Date.now() + 3600e3);
  $('#scheduledAt').min = new Date(Date.now() - new Date().getTimezoneOffset() * 60e3).toISOString().slice(0, 16);
  $('#scheduledAt').value = new Date(now - now.getTimezoneOffset() * 60e3).toISOString().slice(0, 16);

  await loadAccounts();
  await loadPosts();
  setInterval(loadPosts, 4000);
})();
