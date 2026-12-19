// اختبار كامل للتول ضد سيرفر وهمي بيقلّد Meta Graph API.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mp-'));
const calls = [];
const statusCalls = {};
const initBodies = [];
const ytInits = [];
let mock, app, base;

function startMock() {
  return new Promise(resolve => {
    mock = http.createServer(async (req, res) => {
      const url = new URL(req.url, 'http://x');
      let body = Buffer.alloc(0);
      for await (const c of req) body = Buffer.concat([body, c]);
      const form = Object.fromEntries(new URLSearchParams(body.toString()));
      const q = Object.fromEntries(url.searchParams);
      const p = url.pathname.replace(/^\/(v26\.0\/)?/, '');
      calls.push({ method: req.method, p, q, form, headers: req.headers, size: body.length });
      const json = (o, s = 200) => { res.writeHead(s, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };

      if (p === 'oauth/access_token') return json({ access_token: q.code ? 'SHORT' : 'LONG' });
      if (p === 'me') return json({ id: 'u1', name: 'Mohamed' });
      if (p === 'me/accounts') return json({ data: [
        { id: 'P1', name: 'صفحتي', access_token: 'PT1', instagram_business_account: { id: 'IG1', username: 'me_ig' } },
        { id: 'P2', name: 'كلاينت بدون انستا', access_token: 'PT2' },
        { id: 'P3', name: 'كلاينت انستا بايظ', access_token: 'PT3', instagram_business_account: { id: 'IGBAD', username: 'bad_ig' } },
      ] });
      if (/^P\d\/video_reels$/.test(p) && form.upload_phase === 'start') return json({ video_id: 'V' + p[1], upload_url: `http://127.0.0.1:${mock.address().port}/video-upload/v26.0/V${p[1]}` });
      if (/^P\d\/video_reels$/.test(p) && form.upload_phase === 'finish') return json({ success: true });
      if (p.startsWith('video-upload/') || p.startsWith('ig-api-upload/')) {
        if (req.headers.authorization?.startsWith('OAuth ') && Number(req.headers.file_size) === body.length) return json({ success: true });
        return json({ error: { message: 'bad upload' } }, 400);
      }
      if (/^V\d$/.test(p)) return json({ status: { video_status: 'ready', publishing_phase: { status: 'complete' } } });
      if (p === 'IG1/media') return json({ id: 'C1', uri: `http://127.0.0.1:${mock.address().port}/ig-api-upload/v26.0/C1` });
      if (p === 'IGBAD/media') return json({ error: { message: 'Invalid parameter', code: 100 } }, 400);
      if (p === 'C1') return json({ status_code: 'FINISHED' });
      if (p === 'IG1/media_publish') return json({ id: 'M1' });
      if (p === 'M1') return json({ permalink: 'https://instagram.com/reel/abc' });
      // ---------- TikTok ----------
      const port = mock.address().port;
      const ttOk = (data) => json({ data, error: { code: 'ok', message: '' } });
      const body2 = (() => { try { return JSON.parse(body.toString()); } catch { return {}; } })();
      if (p.endsWith('/init/')) initBodies.push(body2);
      if (p === 'v2/oauth/token/') {
        if (form.grant_type === 'refresh_token') return json({ access_token: 'TT_NEW', refresh_token: 'R2', expires_in: 86400, refresh_expires_in: 31536000, open_id: 'TT1', scope: 'user.info.basic,video.publish,video.upload' });
        return json({ access_token: 'TT_ACCESS', refresh_token: 'R1', expires_in: 86400, refresh_expires_in: 31536000, open_id: 'TT1', scope: 'user.info.basic,video.publish,video.upload' });
      }
      if (p === 'v2/post/publish/creator_info/query/') return ttOk({
        creator_avatar_url: 'https://x/a.jpg', creator_username: 'mo.tiktok', creator_nickname: 'Mo',
        privacy_level_options: ['PUBLIC_TO_EVERYONE', 'FOLLOWER_OF_CREATOR', 'SELF_ONLY'],
        comment_disabled: false, duet_disabled: true, stitch_disabled: false, max_video_post_duration_sec: 600,
      });
      if (p === 'v2/post/publish/video/init/') return ttOk({ publish_id: 'PUB_D', upload_url: `http://127.0.0.1:${port}/tt-upload/D` });
      if (p === 'v2/post/publish/inbox/video/init/') return ttOk({ publish_id: 'PUB_I', upload_url: `http://127.0.0.1:${port}/tt-upload/I` });
      if (p.startsWith('tt-upload/')) {
        const m = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(req.headers['content-range'] || '');
        if (req.method === 'PUT' && m && Number(m[2]) - Number(m[1]) + 1 === body.length) { res.writeHead(201); return res.end(); }
        res.writeHead(400); return res.end('bad range');
      }
      if (p === 'v2/post/publish/status/fetch/') {
        statusCalls[body2.publish_id] = (statusCalls[body2.publish_id] || 0) + 1;
        if (statusCalls[body2.publish_id] === 1) return ttOk({ status: 'PROCESSING_UPLOAD' });
        if (body2.publish_id === 'PUB_I') return ttOk({ status: 'SEND_TO_USER_INBOX' });
        // رقم int64 خام زي ما تيك توك بيبعته بالظبط
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end('{"data":{"status":"PUBLISH_COMPLETE","publicaly_available_post_id":[7300000000000000001]},"error":{"code":"ok","message":""}}');
      }
      // ---------- YouTube ----------
      if (p === 'token') {
        if (form.grant_type === 'refresh_token') return json({ access_token: 'YA2', expires_in: 3599 });
        return json({ access_token: 'YA', refresh_token: 'YR', expires_in: 3599, scope: 'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly' });
      }
      if (p === 'youtube/v3/channels') return json({ items: [{ id: 'UC1', snippet: { title: 'قناتي', customUrl: '@mychannel', thumbnails: { default: { url: 'https://x/c.jpg' } } } }] });
      if (p === 'upload/youtube/v3/videos' && q.uploadType === 'resumable') {
        ytInits.push({ body: body2, headers: req.headers });
        if (body2.snippet?.title === 'QUOTA') return json({ error: { code: 403, message: 'quota', errors: [{ reason: 'quotaExceeded' }] } }, 403);
        res.writeHead(200, { Location: `http://127.0.0.1:${port}/yt-upload/abc` }); return res.end();
      }
      if (p === 'yt-upload/abc' && req.method === 'PUT') {
        if (Number(req.headers['content-length']) !== body.length) return json({ error: { code: 400, message: 'bad length' } }, 400);
        return json({ id: 'VID123', status: { uploadStatus: 'uploaded' } });
      }
      json({ error: { message: 'not mocked: ' + p } }, 404);
    }).listen(0, '127.0.0.1', resolve);
  });
}

before(async () => {
  await startMock();
  const m = `http://127.0.0.1:${mock.address().port}`;
  Object.assign(process.env, {
    META_APP_ID: 'app', META_APP_SECRET: 'sec', GRAPH_BASE: m, RUPLOAD_BASE: m, DIALOG_BASE: m,
    GOOGLE_CLIENT_ID: 'gid', GOOGLE_CLIENT_SECRET: 'gsec', GOOGLE_AUTH_BASE: m, GOOGLE_TOKEN_URL: m + '/token', YOUTUBE_API_BASE: m,
    TIKTOK_CLIENT_KEY: 'ttkey', TIKTOK_CLIENT_SECRET: 'ttsec', TIKTOK_API_BASE: m, TIKTOK_AUTH_BASE: m,
    DATA_DIR: path.join(tmp, 'data'), UPLOADS_DIR: path.join(tmp, 'uploads'),
    POLL_INTERVAL_MS: '10', BASE_URL: 'http://localhost:3999',
  });
  const { createApp } = await import('../src/server.js');
  await new Promise(r => { app = createApp().listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${app.address().port}`;
});
after(() => { app?.close(); mock?.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

async function waitFor(id, statuses) {
  for (let i = 0; i < 200; i++) {
    const posts = await (await fetch(`${base}/api/posts`)).json();
    const p = posts.find(x => x.id === id);
    if (statuses.includes(p.status)) return p;
    await new Promise(r => setTimeout(r, 20));
  }
  throw new Error('timeout');
}

function videoForm(extra) {
  const fd = new FormData();
  fd.append('video', new Blob([Buffer.alloc(50000, 1)], { type: 'video/mp4' }), 'clip.mp4');
  for (const [k, v] of Object.entries(extra)) fd.append(k, typeof v === 'string' ? v : JSON.stringify(v));
  return fd;
}

test('ربط الحسابات عن طريق تسجيل الدخول', async () => {
  const r = await fetch(`${base}/auth/meta`, { redirect: 'manual' });
  const loc = new URL(r.headers.get('location'));
  assert.match(loc.pathname, /dialog\/oauth/);
  assert.match(loc.searchParams.get('scope'), /instagram_content_publish/);
  const cb = await fetch(`${base}/auth/meta/callback?code=abc&state=${loc.searchParams.get('state')}`, { redirect: 'manual' });
  assert.equal(cb.headers.get('location'), '/?connected=3');
  const { pages: accounts } = await (await fetch(`${base}/api/accounts`)).json();
  assert.equal(accounts.length, 3);
  assert.ok(accounts.every(a => !('token' in a)), 'التوكنات متطلعش للمتصفح');
  assert.equal(accounts[0].instagram.username, 'me_ig');
});

test('state غلط بيترفض', async () => {
  const cb = await fetch(`${base}/auth/meta/callback?code=abc&state=nope`, { redirect: 'manual' });
  assert.match(decodeURIComponent(cb.headers.get('location')), /error=/);
});

test('نشر على فيسبوك وإنستجرام مرة واحدة بكابشن مختلف', async () => {
  const r = await fetch(`${base}/api/posts`, { method: 'POST', body: videoForm({
    caption: 'الكابشن الأساسي #test',
    captions: { facebook: '', instagram: 'كابشن انستا' },
    targets: [{ platform: 'facebook', pageId: 'P1' }, { platform: 'instagram', pageId: 'P1' }],
  }) });
  assert.equal(r.status, 201);
  const p = await waitFor((await r.json()).id, ['done', 'partial', 'failed']);
  assert.equal(p.status, 'done', JSON.stringify(p.results));
  assert.equal(p.results['facebook:P1'].url, 'https://www.facebook.com/reel/V1');
  assert.equal(p.results['instagram:P1'].url, 'https://instagram.com/reel/abc');

  const fbFinish = calls.find(c => c.p === 'P1/video_reels' && c.form.upload_phase === 'finish');
  assert.equal(fbFinish.form.description, 'الكابشن الأساسي #test');
  assert.equal(fbFinish.form.access_token, 'PT1');
  const igCreate = calls.find(c => c.p === 'IG1/media');
  assert.equal(igCreate.form.caption, 'كابشن انستا');
  assert.equal(igCreate.form.media_type, 'REELS');
  const uploads = calls.filter(c => /upload\//.test(c.p));
  assert.equal(uploads.length, 2);
  assert.ok(uploads.every(u => u.size === 50000));
});

test('لو منصة فشلت التانية تكمل، وإعادة المحاولة على اللي فشل بس', async () => {
  const r = await fetch(`${base}/api/posts`, { method: 'POST', body: videoForm({
    caption: 'x', targets: [{ platform: 'facebook', pageId: 'P3' }, { platform: 'instagram', pageId: 'P3' }],
  }) });
  const id = (await r.json()).id;
  const p = await waitFor(id, ['done', 'partial', 'failed']);
  assert.equal(p.status, 'partial');
  assert.equal(p.results['facebook:P3'].status, 'done');
  assert.equal(p.results['instagram:P3'].error, 'Invalid parameter');

  const before = calls.filter(c => c.p === 'P3/video_reels').length;
  await fetch(`${base}/api/posts/${id}/retry`, { method: 'POST' });
  const p2 = await waitFor(id, ['partial', 'failed', 'done']);
  await new Promise(r => setTimeout(r, 100));
  assert.equal(calls.filter(c => c.p === 'P3/video_reels').length, before, 'فيسبوك متنشرش مرتين');
  assert.equal(p2.results['facebook:P3'].status, 'done');
});

test('التحقق من المدخلات', async () => {
  const countUploads = () => fs.readdirSync(path.join(tmp, 'uploads')).length;
  const startCount = countUploads();
  let r = await fetch(`${base}/api/posts`, { method: 'POST', body: videoForm({ caption: 'x', targets: [] }) });
  assert.equal(r.status, 400);
  r = await fetch(`${base}/api/posts`, { method: 'POST', body: videoForm({ caption: 'x', targets: [{ platform: 'instagram', pageId: 'P2' }] }) });
  assert.match((await r.json()).error, /مش مربوط بيها إنستجرام/);
  r = await fetch(`${base}/api/posts`, { method: 'POST', body: videoForm({ caption: 'x', targets: [{ platform: 'facebook', pageId: 'P1' }], scheduledAt: '2020-01-01T00:00:00Z' }) });
  assert.match((await r.json()).error, /فات/);
  await new Promise(r => setTimeout(r, 50));
  assert.equal(countUploads(), startCount, 'الفيديوهات المرفوضة اتمسحت');
});

test('فيسبوك: مسودة وعنوان، وإنستجرام: Trial Reel ومتعاونين وصورة غلاف', async () => {
  const before = calls.length;
  const r = await fetch(`${base}/api/posts`, { method: 'POST', body: videoForm({
    caption: 'أساسي',
    targets: [
      { platform: 'facebook', accountId: 'P1', settings: { mode: 'draft', title: 'عنوان الريل', caption: 'كابشن فيسبوك' } },
      { platform: 'instagram', accountId: 'P1', settings: { trial: true, trialGraduation: 'SS_PERFORMANCE', collaborators: '@chef.ahmed food_eg', coverSec: 2.5 } },
    ],
  }) });
  assert.equal(r.status, 201, await r.clone().text());
  const p = await waitFor((await r.json()).id, ['done', 'partial', 'failed']);
  assert.equal(p.status, 'done', JSON.stringify(p.results));
  const fb = p.results['facebook:P1'];
  assert.ok(!fb.url, 'المسودة ملهاش لينك');
  assert.match(fb.note, /مسودة/);
  assert.match(p.results['instagram:P1'].note, /Trial Reel/);

  const mine = calls.slice(before);
  const fin = mine.find(c => c.p === 'P1/video_reels' && c.form.upload_phase === 'finish');
  assert.equal(fin.form.video_state, 'DRAFT');
  assert.equal(fin.form.title, 'عنوان الريل');
  assert.equal(fin.form.description, 'كابشن فيسبوك');
  const ig = mine.find(c => c.p === 'IG1/media');
  assert.deepEqual(JSON.parse(ig.form.trial_params), { graduation_strategy: 'SS_PERFORMANCE' });
  assert.equal(ig.form.share_to_feed, undefined, 'التراي ريل مبيتبعتش معاه share_to_feed');
  assert.deepEqual(JSON.parse(ig.form.collaborators), ['chef.ahmed', 'food_eg']);
  assert.equal(ig.form.thumb_offset, '2500');
  assert.equal(ig.form.caption, 'أساسي');
});

test('فيسبوك عادي بيتنشر PUBLISHED وإنستجرام عادي بيبعت share_to_feed', async () => {
  const before = calls.length;
  const r = await fetch(`${base}/api/posts`, { method: 'POST', body: videoForm({
    caption: 'عادي',
    targets: [{ platform: 'facebook', accountId: 'P1' }, { platform: 'instagram', accountId: 'P1', settings: { shareToFeed: false } }],
  }) });
  await waitFor((await r.json()).id, ['done', 'partial', 'failed']);
  const mine = calls.slice(before);
  assert.equal(mine.find(c => c.p === 'P1/video_reels' && c.form.upload_phase === 'finish').form.video_state, 'PUBLISHED');
  const ig = mine.find(c => c.p === 'IG1/media');
  assert.equal(ig.form.share_to_feed, 'false');
  assert.equal(ig.form.trial_params, undefined);
});

test('التحقق من إعدادات فيسبوك وإنستجرام', async () => {
  const send = async t => (await fetch(`${base}/api/posts`, { method: 'POST', body: videoForm({ caption: 'x', targets: [t] }) }));
  let r = await send({ platform: 'instagram', accountId: 'P1', settings: { collaborators: 'a b c d' } });
  assert.equal(r.status, 400);
  assert.match((await r.json()).error, /3/);
  r = await send({ platform: 'instagram', accountId: 'P1', settings: { collaborators: 'not valid!' } });
  assert.equal(r.status, 400);
  r = await send({ platform: 'instagram', accountId: 'P1', settings: { caption: 'ا'.repeat(2201) } });
  assert.equal(r.status, 400);
});

test('الجدولة', async () => {
  const when = new Date(Date.now() + 3600e3).toISOString();
  const r = await fetch(`${base}/api/posts`, { method: 'POST', body: videoForm({ caption: 'later', targets: [{ platform: 'facebook', pageId: 'P1' }], scheduledAt: when }) });
  const id = (await r.json()).id;
  let p = (await (await fetch(`${base}/api/posts`)).json()).find(x => x.id === id);
  assert.equal(p.status, 'scheduled');
  await fetch(`${base}/api/posts/${id}/publish-now`, { method: 'POST' });
  p = await waitFor(id, ['done', 'failed']);
  assert.equal(p.status, 'done');
});

/* ---------------- تيك توك ---------------- */

const ttTarget = (settings) => ({ platform: 'tiktok', accountId: 'TT1', settings });
const direct = { mode: 'direct', privacy: 'PUBLIC_TO_EVERYONE', allowComment: true, allowDuet: true, allowStitch: false };

test('ربط حساب تيك توك', async () => {
  const r = await fetch(`${base}/auth/tiktok`, { redirect: 'manual' });
  const loc = new URL(r.headers.get('location'));
  assert.equal(loc.pathname, '/v2/auth/authorize/');
  assert.equal(loc.searchParams.get('client_key'), 'ttkey');
  assert.match(loc.searchParams.get('scope'), /video\.publish/);
  assert.equal(loc.searchParams.get('redirect_uri'), 'http://localhost:3999/auth/tiktok/callback');
  const cb = await fetch(`${base}/auth/tiktok/callback?code=c1&state=${loc.searchParams.get('state')}`, { redirect: 'manual' });
  assert.equal(cb.headers.get('location'), '/?connected=tiktok');
  const { tiktok } = await (await fetch(`${base}/api/accounts`)).json();
  assert.equal(tiktok.length, 1);
  assert.equal(tiktok[0].username, 'mo.tiktok');
  assert.ok(!('accessToken' in tiktok[0]) && !('refreshToken' in tiktok[0]), 'التوكنات متطلعش للمتصفح');
  const creator = await (await fetch(`${base}/api/tiktok/TT1/creator`)).json();
  assert.deepEqual(creator.privacy_level_options, ['PUBLIC_TO_EVERYONE', 'FOLLOWER_OF_CREATOR', 'SELF_ONLY']);
});

test('نشر مباشر على تيك توك مع فيسبوك في نفس البوست', async () => {
  const r = await fetch(`${base}/api/posts`, { method: 'POST', body: videoForm({
    caption: 'أساسي', captions: { tiktok: 'كابشن تيك توك #fyp' },
    targets: [{ platform: 'facebook', accountId: 'P1' }, ttTarget(direct)],
  }) });
  assert.equal(r.status, 201, JSON.stringify(await r.clone().json()));
  const p = await waitFor((await r.json()).id, ['done', 'partial', 'failed']);
  assert.equal(p.status, 'done', JSON.stringify(p.results));
  assert.equal(p.results['tiktok:TT1'].url, 'https://www.tiktok.com/@mo.tiktok/video/7300000000000000001');

  const init = calls.find(c => c.p === 'v2/post/publish/video/init/');
  assert.equal(init.headers.authorization, 'Bearer TT_ACCESS');
  const up = calls.find(c => c.p === 'tt-upload/D');
  assert.equal(up.headers['content-range'], 'bytes 0-49999/50000');
});

test('إعدادات تيك توك بتتبعت صح (والخصائص المقفولة من صاحب الحساب بتفضل مقفولة)', async () => {
  const init = initBodies.find(b => b.post_info);
  assert.equal(init.post_info.title, 'كابشن تيك توك #fyp');
  assert.equal(init.post_info.privacy_level, 'PUBLIC_TO_EVERYONE');
  assert.equal(init.post_info.disable_comment, false);
  assert.equal(init.post_info.disable_duet, true, 'Duet مقفول من صاحب الحساب');
  assert.equal(init.post_info.disable_stitch, true, 'Stitch مش متعلّم');
  assert.equal(init.source_info.source, 'FILE_UPLOAD');
  assert.equal(init.source_info.video_size, 50000);
  assert.equal(init.source_info.total_chunk_count, 1);
});

test('إرسال كمسودة لتطبيق تيك توك', async () => {
  const r = await fetch(`${base}/api/posts`, { method: 'POST', body: videoForm({ caption: 'x', targets: [ttTarget({ mode: 'inbox' })] }) });
  const p = await waitFor((await r.json()).id, ['done', 'failed']);
  assert.equal(p.status, 'done', JSON.stringify(p.results));
  assert.match(p.results['tiktok:TT1'].note, /تطبيق تيك توك/);
  assert.ok(calls.some(c => c.p === 'v2/post/publish/inbox/video/init/'));
});

test('التحقق من إعدادات تيك توك', async () => {
  const post = (settings) => fetch(`${base}/api/posts`, { method: 'POST', body: videoForm({ caption: 'x', targets: [ttTarget(settings)] }) });
  let r = await post({ mode: 'direct' });
  assert.match((await r.json()).error, /مين يشوف/);
  r = await post({ ...direct, privacy: 'SELF_ONLY', disclose: true, brandedContent: true });
  assert.match((await r.json()).error, /مينفعش/);
  r = await post({ ...direct, disclose: true });
  assert.match((await r.json()).error, /اختار/);
  r = await post({});
  assert.equal(r.status, 400);
});

test('خصوصية مش متاحة للحساب بتفشل برسالة واضحة', async () => {
  const r = await fetch(`${base}/api/posts`, { method: 'POST', body: videoForm({ caption: 'x', targets: [ttTarget({ ...direct, privacy: 'MUTUAL_FOLLOW_FRIENDS' })] }) });
  const p = await waitFor((await r.json()).id, ['done', 'failed']);
  assert.equal(p.status, 'failed');
  assert.match(p.results['tiktok:TT1'].error, /مش متاح للحساب/);
});

test('التوكن بيتجدد لوحده لما يخلص', async () => {
  const db = path.join(tmp, 'data', 'db.json');
  const { store } = await import('../src/store.js');
  store.updateTikTok('TT1', { expiresAt: new Date(Date.now() - 1000).toISOString() });
  const r = await fetch(`${base}/api/posts`, { method: 'POST', body: videoForm({ caption: 'x', targets: [ttTarget({ mode: 'inbox' })] }) });
  const p = await waitFor((await r.json()).id, ['done', 'failed']);
  assert.equal(p.status, 'done', JSON.stringify(p.results));
  assert.ok(calls.some(c => c.p === 'v2/oauth/token/' && c.form.grant_type === 'refresh_token' && c.form.refresh_token === 'R1'));
  assert.equal(JSON.parse(fs.readFileSync(db, 'utf8')).tiktok[0].accessToken, 'TT_NEW');
});

test('تقسيم الفيديوهات الكبيرة لأجزاء', async () => {
  const { chunkPlan } = await import('../src/tiktok.js');
  const MB = 1024 * 1024;
  assert.deepEqual(chunkPlan(30 * MB), { chunkSize: 30 * MB, count: 1 });
  const big = chunkPlan(205 * MB);
  assert.equal(big.count, 20);
  assert.ok(205 * MB - (big.count - 1) * big.chunkSize <= 128 * MB, 'آخر جزء أقل من 128 ميجا');
});

/* ---------------- يوتيوب شورتس ---------------- */

const ytTarget = (settings) => ({ platform: 'youtube', accountId: 'UC1', settings });
const ytOk = { title: 'أول شورت', privacy: 'public', madeForKids: 'no', addShortsTag: true };

test('ربط قناة يوتيوب', async () => {
  const r = await fetch(`${base}/auth/youtube`, { redirect: 'manual' });
  const loc = new URL(r.headers.get('location'));
  assert.equal(loc.pathname, '/o/oauth2/v2/auth');
  assert.equal(loc.searchParams.get('access_type'), 'offline');
  assert.match(loc.searchParams.get('scope'), /youtube\.upload/);
  const cb = await fetch(`${base}/auth/youtube/callback?code=g1&state=${loc.searchParams.get('state')}`, { redirect: 'manual' });
  assert.equal(cb.headers.get('location'), '/?connected=youtube');
  const { youtube } = await (await fetch(`${base}/api/accounts`)).json();
  assert.equal(youtube[0].name, 'قناتي');
  assert.equal(youtube[0].handle, '@mychannel');
  assert.ok(!('accessToken' in youtube[0]) && !('refreshToken' in youtube[0]));
});

test('رفع شورت على يوتيوب مع باقي المنصات في نفس البوست', async () => {
  const r = await fetch(`${base}/api/posts`, { method: 'POST', body: videoForm({
    caption: 'كابشن أساسي', captions: { youtube: 'وصف يوتيوب #تسويق' },
    targets: [{ platform: 'facebook', accountId: 'P1' }, ytTarget(ytOk)],
  }) });
  assert.equal(r.status, 201);
  const p = await waitFor((await r.json()).id, ['done', 'partial', 'failed']);
  assert.equal(p.status, 'done', JSON.stringify(p.results));
  assert.equal(p.results['youtube:UC1'].url, 'https://www.youtube.com/shorts/VID123');
  const init = ytInits.at(-1);
  assert.equal(init.headers.authorization, 'Bearer YA');
  assert.equal(init.headers['x-upload-content-length'], '50000');
  assert.equal(init.body.snippet.title, 'أول شورت');
  assert.equal(init.body.snippet.description, 'وصف يوتيوب #تسويق\n\n#Shorts');
  assert.deepEqual(init.body.snippet.tags, ['تسويق', 'Shorts']);
  assert.equal(init.body.status.privacyStatus, 'public');
  assert.equal(init.body.status.selfDeclaredMadeForKids, false);
});

test('التحقق من إعدادات يوتيوب', async () => {
  const post = (settings) => fetch(`${base}/api/posts`, { method: 'POST', body: videoForm({ caption: 'x', targets: [ytTarget(settings)] }) });
  let r = await post({ ...ytOk, title: '' });
  assert.match((await r.json()).error, /عنوان/);
  r = await post({ ...ytOk, madeForKids: '' });
  assert.match((await r.json()).error, /للأطفال/);
  r = await post({ ...ytOk, title: 'x'.repeat(101) });
  assert.match((await r.json()).error, /100/);
  r = await post({ ...ytOk, privacy: 'friends' });
  assert.equal(r.status, 400);
});

test('أخطاء يوتيوب بتظهر برسالة مفهومة', async () => {
  const r = await fetch(`${base}/api/posts`, { method: 'POST', body: videoForm({ caption: 'x', targets: [ytTarget({ ...ytOk, title: 'QUOTA' })] }) });
  const p = await waitFor((await r.json()).id, ['done', 'failed']);
  assert.equal(p.status, 'failed');
  assert.match(p.results['youtube:UC1'].error, /للحد اليومي/);
});

test('توكن يوتيوب بيتجدد لوحده', async () => {
  const { store } = await import('../src/store.js');
  store.updateYouTube('UC1', { expiresAt: new Date(Date.now() - 1000).toISOString() });
  const r = await fetch(`${base}/api/posts`, { method: 'POST', body: videoForm({ caption: 'x', targets: [ytTarget(ytOk)] }) });
  const p = await waitFor((await r.json()).id, ['done', 'failed']);
  assert.equal(p.status, 'done', JSON.stringify(p.results));
  assert.equal(ytInits.at(-1).headers.authorization, 'Bearer YA2');
  assert.equal(store.youtube('UC1').refreshToken, 'YR', 'الـ refresh token القديم بيفضل محفوظ');
});

test('الوصف: #Shorts مش بيتكرر', async () => {
  const { buildDescription } = await import('../src/youtube.js');
  assert.equal(buildDescription('فيديو #shorts', true), 'فيديو #shorts');
  assert.equal(buildDescription('', true), '#Shorts');
  assert.equal(buildDescription('x', false), 'x');
});
