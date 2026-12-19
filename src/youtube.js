// رفع يوتيوب شورتس عن طريق YouTube Data API v3.
import fs from 'node:fs';
import { config, YOUTUBE_SCOPES } from './config.js';

const g = () => config.google;

export class YouTubeError extends Error {
  constructor(message, details) { super(message); this.details = details; }
}

const FRIENDLY = {
  quotaExceeded: 'وصلت للحد اليومي بتاع يوتيوب API، جرّب بكرة (الحد بيتجدد كل يوم).',
  uploadLimitExceeded: 'القناة دي وصلت لأقصى عدد فيديوهات مسموح ترفعه النهارده.',
  youtubeSignupRequired: 'حساب جوجل ده مالوش قناة يوتيوب. اعمل قناة الأول من youtube.com.',
  forbidden: 'يوتيوب رفض الطلب. اتأكد إن الحساب ليه صلاحية رفع على القناة.',
  invalidTitle: 'عنوان الفيديو مش مقبول على يوتيوب.',
  invalidDescription: 'الوصف مش مقبول على يوتيوب (أقصاه 5000 حرف).',
  authError: 'لازم تربط قناة اليوتيوب دي تاني (الدخول انتهى).',
  invalid_grant: 'لازم تربط قناة اليوتيوب دي تاني (الدخول انتهى أو اتلغى).',
};

async function parse(res) {
  const text = await res.text();
  let body;
  try { body = text ? JSON.parse(text) : {}; } catch { body = { raw: text }; }
  if (!res.ok || body.error) {
    const e = body.error;
    if (typeof e === 'string') throw new YouTubeError(FRIENDLY[e] || body.error_description || e, { status: res.status });
    const reason = e?.errors?.[0]?.reason;
    throw new YouTubeError(FRIENDLY[reason] || e?.message || `HTTP ${res.status}`, { status: res.status, reason });
  }
  return body;
}

/* ---------------- تسجيل الدخول ---------------- */

const redirectUri = () => `${config.baseUrl}/auth/youtube/callback`;

export function loginUrl(state) {
  const u = new URL(`${g().authBase}/o/oauth2/v2/auth`);
  u.searchParams.set('client_id', g().clientId);
  u.searchParams.set('redirect_uri', redirectUri());
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('scope', YOUTUBE_SCOPES.join(' '));
  u.searchParams.set('access_type', 'offline');   // عشان ناخد refresh token
  u.searchParams.set('prompt', 'consent select_account');
  u.searchParams.set('include_granted_scopes', 'true');
  u.searchParams.set('state', state);
  return u.toString();
}

async function tokenRequest(params) {
  return parse(await fetch(g().tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: g().clientId, client_secret: g().clientSecret, ...params }),
  }));
}

const expiry = (tok) => new Date(Date.now() + (tok.expires_in || 3600) * 1000).toISOString();

export async function exchangeCode(code) {
  const tok = await tokenRequest({ code, grant_type: 'authorization_code', redirect_uri: redirectUri() });
  if (!String(tok.scope || '').includes('youtube.upload')) {
    throw new YouTubeError('لازم توافق على صلاحية رفع الفيديوهات عشان التول تشتغل');
  }
  if (!tok.refresh_token) {
    throw new YouTubeError('جوجل ما بعتش صلاحية دائمة. شيل التول من myaccount.google.com/permissions واربط تاني.');
  }
  const res = await parse(await fetch(`${g().apiBase}/youtube/v3/channels?part=snippet&mine=true`, {
    headers: { Authorization: `Bearer ${tok.access_token}` },
  }));
  const ch = res.items?.[0];
  if (!ch) throw new YouTubeError(FRIENDLY.youtubeSignupRequired);
  return {
    id: ch.id,
    name: ch.snippet?.title,
    handle: ch.snippet?.customUrl || null,
    picture: ch.snippet?.thumbnails?.default?.url || null,
    accessToken: tok.access_token,
    refreshToken: tok.refresh_token,
    expiresAt: expiry(tok),
    connectedAt: new Date().toISOString(),
  };
}

// توكن جوجل بيخلص كل ساعة، فبنجدده لوحدنا.
export async function ensureFreshToken(account, save) {
  if (new Date(account.expiresAt).getTime() - Date.now() > 5 * 60 * 1000) return account;
  const tok = await tokenRequest({ grant_type: 'refresh_token', refresh_token: account.refreshToken });
  const fresh = { ...account, accessToken: tok.access_token, expiresAt: expiry(tok), ...(tok.refresh_token ? { refreshToken: tok.refresh_token } : {}) };
  save?.(fresh);
  return fresh;
}

/* ---------------- الرفع ---------------- */

export function validateSettings(s = {}) {
  const title = String(s.title || '').trim();
  if (!title) throw new YouTubeError('اكتب عنوان للشورت');
  if (title.length > 100) throw new YouTubeError('عنوان يوتيوب أقصاه 100 حرف');
  if (/[<>]/.test(title)) throw new YouTubeError('عنوان يوتيوب مينفعش يكون فيه < أو >');
  if (!['public', 'unlisted', 'private'].includes(s.privacy)) throw new YouTubeError('اختار مين يشوف الفيديو على يوتيوب');
  if (s.madeForKids !== 'yes' && s.madeForKids !== 'no') throw new YouTubeError('حدد هل الفيديو معمول للأطفال ولا لأ');
}

export function buildDescription(caption, addShortsTag) {
  let d = String(caption || '').replace(/[<>]/g, '');
  if (addShortsTag && !/#shorts\b/i.test(d)) d = d ? `${d}\n\n#Shorts` : '#Shorts';
  return d.slice(0, 5000);
}

export async function publishShort({ account, filePath, caption, settings, onStep = () => {} }) {
  validateSettings(settings);
  const size = fs.statSync(filePath).size;
  const description = buildDescription(caption, settings.addShortsTag !== false);
  const tags = [...new Set((description.match(/#[\p{L}\p{N}_]+/gu) || []).map(t => t.slice(1)))].slice(0, 30);

  onStep('بيجهز الرفع');
  const init = await fetch(`${g().apiBase}/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${account.accessToken}`,
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Length': String(size),
      'X-Upload-Content-Type': 'video/*',
    },
    body: JSON.stringify({
      snippet: { title: settings.title.trim(), description, tags, categoryId: '22' },
      status: { privacyStatus: settings.privacy, selfDeclaredMadeForKids: settings.madeForKids === 'yes', embeddable: true },
    }),
  });
  if (!init.ok) await parse(init);
  const uploadUrl = init.headers.get('location');
  if (!uploadUrl) throw new YouTubeError('يوتيوب ما رجّعش لينك الرفع');

  onStep('بيرفع الفيديو');
  const video = await parse(await fetch(uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Length': String(size), 'Content-Type': 'video/*' },
    body: fs.createReadStream(filePath),
    duplex: 'half',
  }));
  const st = video.status?.uploadStatus;
  if (st === 'rejected' || st === 'failed') {
    throw new YouTubeError(`يوتيوب رفض الفيديو: ${video.status?.rejectionReason || video.status?.failureReason || st}`, { id: video.id });
  }
  return {
    remoteId: video.id,
    url: `https://www.youtube.com/shorts/${video.id}`,
    note: settings.privacy === 'public' ? 'ممكن ياخد دقايق لحد ما يوتيوب يخلص المعالجة' : (settings.privacy === 'unlisted' ? 'اتنشر باللينك بس' : 'اتنشر Private'),
  };
}
