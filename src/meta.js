// كل التعامل مع Meta Graph API (فيسبوك + إنستجرام) هنا.
import fs from 'node:fs';
import { config, META_SCOPES } from './config.js';

const m = () => config.meta;
const graphUrl = (p) => `${m().graphBase}/${m().graphVersion}/${p.replace(/^\//, '')}`;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

export class MetaError extends Error {
  constructor(message, details) { super(message); this.details = details; }
}

async function parse(res) {
  const text = await res.text();
  let body;
  try { body = JSON.parse(text); } catch { body = { raw: text }; }
  if (!res.ok || body.error) {
    const e = body.error || {};
    const msg = e.error_user_msg || e.message || `HTTP ${res.status}`;
    throw new MetaError(msg, { status: res.status, code: e.code, subcode: e.error_subcode, fbtrace: e.fbtrace_id });
  }
  return body;
}

export async function graphGet(path, params = {}) {
  const url = new URL(graphUrl(path));
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return parse(await fetch(url));
}

export async function graphPost(path, params = {}) {
  return parse(await fetch(graphUrl(path), {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params),
  }));
}

// رفع ملف الفيديو نفسه (resumable upload) — من غير ما نحتاج لينك عام للفيديو.
async function uploadBinary(uploadUrl, token, filePath) {
  const size = fs.statSync(filePath).size;
  return parse(await fetch(uploadUrl, {
    method: 'POST',
    headers: {
      Authorization: `OAuth ${token}`,
      offset: '0',
      file_size: String(size),
      'Content-Type': 'application/octet-stream',
      'Content-Length': String(size),
    },
    body: fs.createReadStream(filePath),
    duplex: 'half',
  }));
}

/* ---------------- تسجيل الدخول ---------------- */

export function loginUrl(state) {
  const u = new URL(`${m().dialogBase}/${m().graphVersion}/dialog/oauth`);
  u.searchParams.set('client_id', m().appId);
  u.searchParams.set('redirect_uri', `${config.baseUrl}/auth/meta/callback`);
  u.searchParams.set('state', state);
  // لو التطبيق بيستخدم "Facebook Login for Business" بنبعت config_id بدل الصلاحيات.
  if (m().configId) u.searchParams.set('config_id', m().configId);
  else u.searchParams.set('scope', META_SCOPES.join(','));
  u.searchParams.set('response_type', 'code');
  return u.toString();
}

// كود الدخول ← توكن طويل المدى ← توكنات الصفحات (اللي مبتنتهيش) + حسابات إنستجرام المربوطة.
export async function exchangeCodeForPages(code) {
  const short = await graphGet('oauth/access_token', {
    client_id: m().appId,
    client_secret: m().appSecret,
    redirect_uri: `${config.baseUrl}/auth/meta/callback`,
    code,
  });
  const long = await graphGet('oauth/access_token', {
    grant_type: 'fb_exchange_token',
    client_id: m().appId,
    client_secret: m().appSecret,
    fb_exchange_token: short.access_token,
  });
  const me = await graphGet('me', { fields: 'id,name', access_token: long.access_token });

  const pages = [];
  let next = null;
  let res = await graphGet('me/accounts', {
    fields: 'id,name,access_token,picture{url},instagram_business_account{id,username,profile_picture_url}',
    limit: '100',
    access_token: long.access_token,
  });
  while (true) {
    for (const p of res.data || []) {
      const ig = p.instagram_business_account;
      pages.push({
        id: p.id,
        name: p.name,
        picture: p.picture?.data?.url || null,
        token: p.access_token,
        instagram: ig ? { id: ig.id, username: ig.username, picture: ig.profile_picture_url || null } : null,
        connectedBy: me.name,
        connectedAt: new Date().toISOString(),
      });
    }
    next = res.paging?.next;
    if (!next) break;
    res = await parse(await fetch(next));
  }
  return { user: me, pages };
}

/* ---------------- فيسبوك ريلز ---------------- */

// إعدادات فيسبوك: { mode: 'publish' | 'draft', title }
export async function publishFacebookReel({ page, filePath, caption, settings = {}, onStep = () => {} }) {
  const draft = settings.mode === 'draft';
  onStep('بيبدأ الرفع');
  const start = await graphPost(`${page.id}/video_reels`, {
    upload_phase: 'start',
    access_token: page.token,
  });
  const videoId = start.video_id;
  const uploadUrl = start.upload_url || `${m().ruploadBase}/video-upload/${m().graphVersion}/${videoId}`;

  onStep('بيرفع الفيديو');
  await uploadBinary(uploadUrl, page.token, filePath);

  onStep(draft ? 'بيحفظ المسودة' : 'بينشر');
  await graphPost(`${page.id}/video_reels`, {
    upload_phase: 'finish',
    video_id: videoId,
    video_state: draft ? 'DRAFT' : 'PUBLISHED',
    description: caption || '',
    ...(settings.title ? { title: settings.title } : {}),
    access_token: page.token,
  });

  // نستنى فيسبوك يخلص معالجة الفيديو عشان لو حصل خطأ نعرفه.
  onStep('فيسبوك بيعالج الفيديو');
  const deadline = Date.now() + config.pollTimeoutMs;
  while (Date.now() < deadline) {
    const s = await graphGet(videoId, { fields: 'status', access_token: page.token });
    const st = s.status || {};
    if (st.video_status === 'error' || st.processing_phase?.status === 'error' || st.publishing_phase?.status === 'error') {
      const err = st.processing_phase?.errors?.[0]?.message || st.publishing_phase?.errors?.[0]?.message || 'فيسبوك رفض الفيديو';
      throw new MetaError(err, { videoId, status: st });
    }
    if (!draft && st.publishing_phase?.status === 'complete') break;
    if (draft && (st.processing_phase?.status === 'complete' || st.video_status === 'ready')) break;
    await sleep(config.pollIntervalMs);
  }
  if (draft) return { remoteId: videoId, url: null, note: 'اتحفظ مسودة — تقدر تنشره من Meta Business Suite' };
  return { remoteId: videoId, url: `https://www.facebook.com/reel/${videoId}` };
}

/* ---------------- إنستجرام ريلز ---------------- */

// إعدادات إنستجرام: { shareToFeed, trial, trialGraduation: 'MANUAL'|'SS_PERFORMANCE', collaborators: [], coverSec }
export async function publishInstagramReel({ page, filePath, caption, settings = {}, onStep = () => {} }) {
  const trial = Boolean(settings.trial);
  if (!page.instagram) throw new MetaError('الصفحة دي مش مربوط بيها حساب إنستجرام Business/Creator');
  const igId = page.instagram.id;

  onStep('بيجهز الريل');
  const container = await graphPost(`${igId}/media`, {
    media_type: 'REELS',
    upload_type: 'resumable',
    caption: caption || '',
    // الـ Trial Reel بيظهر الأول لغير المتابعين، فمبنبعتش share_to_feed معاه.
    ...(trial
      ? { trial_params: JSON.stringify({ graduation_strategy: settings.trialGraduation === 'SS_PERFORMANCE' ? 'SS_PERFORMANCE' : 'MANUAL' }) }
      : { share_to_feed: String(settings.shareToFeed !== false) }),
    ...(settings.collaborators?.length ? { collaborators: JSON.stringify(settings.collaborators) } : {}),
    ...(settings.coverSec > 0 ? { thumb_offset: String(Math.round(settings.coverSec * 1000)) } : {}),
    access_token: page.token,
  });
  const containerId = container.id;
  const uploadUrl = container.uri || `${m().ruploadBase}/ig-api-upload/${m().graphVersion}/${containerId}`;

  onStep('بيرفع الفيديو');
  await uploadBinary(uploadUrl, page.token, filePath);

  onStep('إنستجرام بيعالج الفيديو');
  const deadline = Date.now() + config.pollTimeoutMs;
  while (true) {
    const s = await graphGet(containerId, { fields: 'status_code,status', access_token: page.token });
    if (s.status_code === 'FINISHED') break;
    if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') {
      throw new MetaError(`إنستجرام رفض الفيديو: ${s.status || s.status_code}`, { containerId });
    }
    if (Date.now() > deadline) throw new MetaError('إنستجرام اتأخر جدًا في معالجة الفيديو', { containerId });
    await sleep(config.pollIntervalMs);
  }

  onStep('بينشر');
  const pub = await graphPost(`${igId}/media_publish`, { creation_id: containerId, access_token: page.token });
  let url = null;
  try {
    url = (await graphGet(pub.id, { fields: 'permalink', access_token: page.token })).permalink || null;
  } catch { /* اللينك مش أساسي */ }
  return { remoteId: pub.id, url, note: trial ? 'اتنشر كـ Trial Reel (بيظهر لغير المتابعين الأول)' : null };
}

export async function instagramQuota(page) {
  if (!page.instagram) return null;
  const r = await graphGet(`${page.instagram.id}/content_publishing_limit`, {
    fields: 'config,quota_usage',
    access_token: page.token,
  });
  const d = r.data?.[0];
  return d ? { used: d.quota_usage, total: d.config?.quota_total } : null;
}
