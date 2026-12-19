// التعامل مع TikTok Content Posting API (نشر مباشر أو إرسال كمسودة لتطبيق تيك توك).
import fs from 'node:fs';
import { config, TIKTOK_SCOPES } from './config.js';

const t = () => config.tiktok;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

export class TikTokError extends Error {
  constructor(message, details) { super(message); this.details = details; }
}

// رسائل أوضح لأشهر أخطاء تيك توك.
const FRIENDLY = {
  unaudited_client_can_only_post_to_private_accounts: 'التطبيق لسه ما عدّاش مراجعة تيك توك: النشر المباشر بيشتغل بس لو حساب تيك توك نفسه Private. استخدم "ابعته مسودة" لحد ما المراجعة تخلص.',
  spam_risk_too_many_posts: 'الحساب ده وصل لأقصى عدد بوستات النهارده على تيك توك، جرّب بكرة.',
  spam_risk_user_banned_from_posting: 'تيك توك موقف النشر على الحساب ده.',
  reached_active_user_cap: 'التطبيق وصل لأقصى عدد مستخدمين في اليوم (قبل المراجعة: 5 مستخدمين في اليوم).',
  privacy_level_option_mismatch: 'اختيار "مين يشوف الفيديو" مش متاح للحساب ده.',
  access_token_invalid: 'لازم تربط حساب تيك توك تاني (الدخول انتهى).',
  scope_not_authorized: 'الحساب ما وافقش على صلاحية النشر. اربطه تاني ووافق على كل الصلاحيات.',
  file_format_check_failed: 'صيغة الفيديو مش مقبولة على تيك توك (استخدم MP4 أو MOV).',
  duration_check_failed: 'مدة الفيديو مش مقبولة على تيك توك.',
  frame_rate_check_failed: 'الـ frame rate بتاع الفيديو مش مقبول على تيك توك.',
  picture_size_check_failed: 'أبعاد الفيديو مش مقبولة على تيك توك.',
};
const friendly = (code, msg) => FRIENDLY[code] || msg || code;

async function parse(res) {
  const text = await res.text();
  let body;
  // أرقام البوستات في تيك توك أكبر من اللي JavaScript يقدر يمثله بدقة، فبنقراها كنص.
  const safe = text.replace(/([:\[,]\s*)(\d{16,})(?=\s*[,\]}])/g, '$1"$2"');
  try { body = JSON.parse(safe); } catch { body = { raw: text }; }
  // الـ OAuth بيرجع error كنص، والـ API بيرجع error كأوبجكت فيه code.
  const err = body.error;
  if (typeof err === 'string') throw new TikTokError(body.error_description || err, { status: res.status, logId: body.log_id });
  if (!res.ok || (err && err.code && err.code !== 'ok')) {
    throw new TikTokError(friendly(err?.code, err?.message || `HTTP ${res.status}`), { status: res.status, code: err?.code, logId: err?.log_id });
  }
  return body;
}

const api = async (path, token, body) => parse(await fetch(`${t().apiBase}${path}`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json; charset=UTF-8' },
  body: JSON.stringify(body || {}),
}));

/* ---------------- تسجيل الدخول ---------------- */

export function loginUrl(state) {
  const u = new URL(`${t().authBase}/v2/auth/authorize/`);
  u.searchParams.set('client_key', t().clientKey);
  u.searchParams.set('scope', TIKTOK_SCOPES.join(','));
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('redirect_uri', `${config.baseUrl}/auth/tiktok/callback`);
  u.searchParams.set('state', state);
  // نعرض صفحة الموافقة دايمًا، عشان تشوف أنهي حساب هيتربط قبل ما توافق
  u.searchParams.set('disable_auto_auth', '1');
  return u.toString();
}

function tokenFields(tok) {
  const now = Date.now();
  return {
    accessToken: tok.access_token,
    refreshToken: tok.refresh_token,
    expiresAt: new Date(now + tok.expires_in * 1000).toISOString(),
    refreshExpiresAt: new Date(now + (tok.refresh_expires_in || 0) * 1000).toISOString(),
    scope: tok.scope,
  };
}

async function tokenRequest(params) {
  return parse(await fetch(`${t().apiBase}/v2/oauth/token/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_key: t().clientKey, client_secret: t().clientSecret, ...params }),
  }));
}

export async function exchangeCode(code) {
  const tok = await tokenRequest({
    code,
    grant_type: 'authorization_code',
    redirect_uri: `${config.baseUrl}/auth/tiktok/callback`,
  });
  const account = { id: tok.open_id, ...tokenFields(tok) };
  if (!String(tok.scope || '').includes('video.publish') && !String(tok.scope || '').includes('video.upload')) {
    throw new TikTokError('لازم توافق على صلاحية رفع ونشر الفيديوهات عشان التول تشتغل');
  }
  try {
    const info = await creatorInfo(account);
    Object.assign(account, { username: info.creator_username, name: info.creator_nickname, picture: info.creator_avatar_url });
  } catch {
    const u = await parse(await fetch(`${t().apiBase}/v2/user/info/?fields=open_id,display_name,avatar_url`, {
      headers: { Authorization: `Bearer ${account.accessToken}` },
    }));
    Object.assign(account, { name: u.data?.user?.display_name, picture: u.data?.user?.avatar_url });
  }
  account.connectedAt = new Date().toISOString();
  return account;
}

// توكن تيك توك بيخلص كل 24 ساعة، فبنجدده لوحدنا قبل أي طلب.
export async function ensureFreshToken(account, save) {
  if (new Date(account.expiresAt).getTime() - Date.now() > 5 * 60 * 1000) return account;
  if (new Date(account.refreshExpiresAt).getTime() < Date.now()) {
    throw new TikTokError('لازم تربط حساب تيك توك ده تاني (الدخول انتهى).');
  }
  const tok = await tokenRequest({ grant_type: 'refresh_token', refresh_token: account.refreshToken });
  const fresh = { ...account, ...tokenFields(tok) };
  save?.(fresh);
  return fresh;
}

/* ---------------- بيانات صاحب الحساب ---------------- */

// تيك توك بيطلب إننا نجيب البيانات دي قبل كل نشر ونعرضها للمستخدم.
export async function creatorInfo(account) {
  const r = await api('/v2/post/publish/creator_info/query/', account.accessToken);
  return r.data;
}

/* ---------------- النشر ---------------- */

const MB = 1024 * 1024;
export function chunkPlan(size) {
  if (size <= 64 * MB) return { chunkSize: size, count: 1 };
  const chunkSize = 10 * MB;
  return { chunkSize, count: Math.floor(size / chunkSize) };
}

async function uploadFile(uploadUrl, filePath, size, { chunkSize, count }, onStep) {
  for (let i = 0; i < count; i++) {
    const start = i * chunkSize;
    const end = i === count - 1 ? size - 1 : start + chunkSize - 1; // آخر جزء بياخد الباقي
    if (count > 1) onStep(`بيرفع الفيديو (${i + 1}/${count})`);
    const res = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': 'video/mp4',
        'Content-Length': String(end - start + 1),
        'Content-Range': `bytes ${start}-${end}/${size}`,
      },
      body: fs.createReadStream(filePath, { start, end }),
      duplex: 'half',
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new TikTokError(`رفع الفيديو على تيك توك فشل (HTTP ${res.status})`, { body: txt.slice(0, 300) });
    }
  }
}

export function validateSettings(s = {}) {
  if (s.mode !== 'direct' && s.mode !== 'inbox') throw new TikTokError('اختار طريقة النشر على تيك توك');
  if (s.mode === 'inbox') return;
  if (!s.privacy) throw new TikTokError('لازم تختار مين يشوف الفيديو على تيك توك');
  if (s.disclose && !s.yourBrand && !s.brandedContent) {
    throw new TikTokError('لو الفيديو إعلان، اختار "براندك" أو "محتوى مدفوع" أو الاتنين');
  }
  if (s.disclose && s.brandedContent && s.privacy === 'SELF_ONLY') {
    throw new TikTokError('المحتوى المدفوع (Branded content) مينفعش يبقى "أنا بس"');
  }
}

export async function publishTikTok({ account, filePath, caption, settings, onStep = () => {} }) {
  validateSettings(settings);
  const size = fs.statSync(filePath).size;
  const plan = chunkPlan(size);
  const source_info = { source: 'FILE_UPLOAD', video_size: size, chunk_size: plan.chunkSize, total_chunk_count: plan.count };

  let init;
  if (settings.mode === 'inbox') {
    onStep('بيجهز المسودة');
    init = await api('/v2/post/publish/inbox/video/init/', account.accessToken, { source_info });
  } else {
    onStep('بيتأكد من إعدادات الحساب');
    const info = await creatorInfo(account);
    if (!info.privacy_level_options?.includes(settings.privacy)) {
      throw new TikTokError(FRIENDLY.privacy_level_option_mismatch);
    }
    onStep('بيجهز البوست');
    init = await api('/v2/post/publish/video/init/', account.accessToken, {
      post_info: {
        title: caption || '',
        privacy_level: settings.privacy,
        disable_comment: info.comment_disabled || !settings.allowComment,
        disable_duet: info.duet_disabled || !settings.allowDuet,
        disable_stitch: info.stitch_disabled || !settings.allowStitch,
        brand_organic_toggle: Boolean(settings.disclose && settings.yourBrand),
        brand_content_toggle: Boolean(settings.disclose && settings.brandedContent),
      },
      source_info,
    });
  }
  const { publish_id: publishId, upload_url: uploadUrl } = init.data;

  onStep('بيرفع الفيديو');
  await uploadFile(uploadUrl, filePath, size, plan, onStep);

  onStep('تيك توك بيعالج الفيديو');
  const deadline = Date.now() + config.pollTimeoutMs;
  while (true) {
    const s = (await api('/v2/post/publish/status/fetch/', account.accessToken, { publish_id: publishId })).data || {};
    if (s.status === 'FAILED') throw new TikTokError(friendly(s.fail_reason, `تيك توك رفض الفيديو: ${s.fail_reason || ''}`), { publishId });
    if (settings.mode === 'inbox' && s.status === 'SEND_TO_USER_INBOX') {
      return { remoteId: publishId, url: null, note: 'اتبعت لتطبيق تيك توك — افتح الإشعارات وكمّل النشر' };
    }
    if (s.status === 'PUBLISH_COMPLETE') {
      const postId = s.publicaly_available_post_id?.[0] || s.publicly_available_post_id?.[0];
      const url = postId && account.username ? `https://www.tiktok.com/@${account.username}/video/${postId}` : null;
      const note = settings.privacy === 'SELF_ONLY' ? 'اتنشر Private (أنا بس)' : null;
      return { remoteId: postId || publishId, url, note };
    }
    if (Date.now() > deadline) throw new TikTokError('تيك توك اتأخر جدًا في معالجة الفيديو، شيّك على التطبيق', { publishId });
    await sleep(config.pollIntervalMs);
  }
}
