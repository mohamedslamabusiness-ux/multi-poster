// اختبار كامل للتول ضد سيرفر وهمي بيقلّد Meta Graph API.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mp-'));
const calls = [];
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
      json({ error: { message: 'not mocked: ' + p } }, 404);
    }).listen(0, '127.0.0.1', resolve);
  });
}

before(async () => {
  await startMock();
  const m = `http://127.0.0.1:${mock.address().port}`;
  Object.assign(process.env, {
    META_APP_ID: 'app', META_APP_SECRET: 'sec', GRAPH_BASE: m, RUPLOAD_BASE: m, DIALOG_BASE: m,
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
  const accounts = await (await fetch(`${base}/api/accounts`)).json();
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
