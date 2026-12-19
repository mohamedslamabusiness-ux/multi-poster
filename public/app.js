const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const api = async (url, opts = {}) => {
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opts });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `خطأ ${res.status}`);
  return body;
};

const igTag = (u) => `<bdi dir="ltr">@${esc(u)}</bdi>`;
const PLATFORM = { facebook: 'فيسبوك', instagram: 'إنستجرام' };
const STATUS = { pending: 'مستني', queued: 'في الطابور', running: 'شغال', done: 'اتنشر', failed: 'فشل' };
let accounts = [];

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
  if (!accounts.length) {
    el.innerHTML = '<p class="muted small">دوس "ربط فيسبوك وإنستجرام"، سجّل دخول، واختار الصفحات اللي عايز تنشر عليها (بتاعتك وبتاعة الكلاينتس).</p>';
  } else {
    el.innerHTML = accounts.map(a => `
      <div class="account">
        <img class="avatar" src="${esc(a.picture || '')}" alt="" onerror="this.style.visibility='hidden'">
        <div class="info">
          <div>${esc(a.name)}</div>
          <div class="sub">${a.instagram ? '📷 ' + igTag(a.instagram.username) : 'مفيش إنستجرام مربوط'}</div>
        </div>
        <input class="client-input" data-id="${esc(a.id)}" value="${esc(a.client || '')}" placeholder="اسم الكلاينت" title="اكتب اسم الكلاينت عشان الحسابات تتجمّع">
        <button class="btn link" data-remove="${esc(a.id)}" title="شيل الحساب">✕</button>
      </div>`).join('');
  }
  renderTargets();
}

function renderTargets() {
  const el = $('#targets');
  if (!accounts.length) { el.innerHTML = '<p class="muted">مفيش حسابات متربطة لسه.</p>'; return; }
  const checked = new Set([...document.querySelectorAll('#targets input:checked')].map(i => i.value));
  el.innerHTML = byClient(accounts).map(([client, list]) => `
    <div class="client-group">
      <h3>${esc(client)}</h3>
      ${list.map(a => `
        <div class="target-row">
          <span class="name">${esc(a.name)}</span>
          <span class="toggles">
            <label class="tog fb"><input type="checkbox" value="facebook:${esc(a.id)}" ${checked.has('facebook:' + a.id) ? 'checked' : ''}> فيسبوك</label>
            <label class="tog ig ${a.instagram ? '' : 'disabled'}" title="${a.instagram ? '@' + esc(a.instagram.username) : 'الصفحة دي مش مربوط بيها حساب إنستجرام Business'}">
              <input type="checkbox" value="instagram:${esc(a.id)}" ${a.instagram ? '' : 'disabled'} ${checked.has('instagram:' + a.id) ? 'checked' : ''}> إنستجرام</label>
          </span>
        </div>`).join('')}
    </div>`).join('');
}

async function loadAccounts() {
  accounts = await api('/api/accounts');
  renderAccounts();
}

$('#accounts').addEventListener('change', async (e) => {
  if (!e.target.matches('.client-input')) return;
  await api(`/api/accounts/${e.target.dataset.id}`, { method: 'PATCH', body: JSON.stringify({ client: e.target.value }) });
  await loadAccounts();
});
$('#accounts').addEventListener('click', async (e) => {
  const id = e.target.dataset.remove;
  if (!id || !confirm('تشيل الحساب ده من التول؟')) return;
  await api(`/api/accounts/${id}`, { method: 'DELETE' });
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
  const targets = [...document.querySelectorAll('#targets input:checked')].map(i => {
    const [platform, pageId] = i.value.split(':');
    return { platform, pageId };
  });
  if (!file) return flash('ارفع الفيديو الأول', true);
  if (!targets.length) return flash('اختار منصة واحدة على الأقل', true);

  const later = $('input[name="when"]:checked').value === 'later';
  const when = $('#scheduledAt').value;
  if (later && !when) return flash('حدد معاد النشر', true);

  const fd = new FormData();
  fd.append('video', file);
  fd.append('caption', $('#caption').value);
  fd.append('captions', JSON.stringify({ facebook: $('#capFacebook').value, instagram: $('#capInstagram').value }));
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
      $('#capCount').textContent = 0; $('#scheduledAt').hidden = true;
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
      const r = p.results[`${t.platform}:${t.pageId}`] || {};
      const acc = accounts.find(a => a.id === t.pageId);
      const label = `${PLATFORM[t.platform]} · ${t.platform === 'instagram' && acc?.instagram ? igTag(acc.instagram.username) : esc(acc?.name || 'حساب اتشال')}`;
      const extra = r.status === 'done' && r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">افتح</a>`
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
  if (q.get('connected')) flash(`اتربط ${q.get('connected')} صفحة ✅`);
  if (q.get('error')) flash(q.get('error'), true);
  if (q.size) history.replaceState(null, '', '/');

  const status = await api('/api/status');
  $('#setupHint').hidden = status.metaConfigured;
  const now = new Date(Date.now() + 3600e3);
  $('#scheduledAt').min = new Date(Date.now() - new Date().getTimezoneOffset() * 60e3).toISOString().slice(0, 16);
  $('#scheduledAt').value = new Date(now - now.getTimezoneOffset() * 60e3).toISOString().slice(0, 16);

  await loadAccounts();
  await loadPosts();
  setInterval(loadPosts, 4000);
})();
