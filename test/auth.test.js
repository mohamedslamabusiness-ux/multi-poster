// صفحة الدخول بكلمة سر (لما التول تكون على سيرفر).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mp-auth-'));
let app, base;

before(async () => {
  Object.assign(process.env, { APP_PASSWORD: 'سر-قوي-123', DATA_DIR: path.join(tmp, 'data'), UPLOADS_DIR: path.join(tmp, 'up'), BASE_URL: 'http://localhost:3999' });
  const { createApp } = await import('../src/server.js');
  await new Promise(r => { app = createApp().listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${app.address().port}`;
});
after(() => { app?.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

const login = (password) => fetch(`${base}/login`, {
  method: 'POST', redirect: 'manual',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ password }),
});

test('من غير دخول: الصفحات بتروح لصفحة الدخول والـ API بيرفض', async () => {
  let r = await fetch(`${base}/`, { redirect: 'manual' });
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('location'), '/login');
  r = await fetch(`${base}/api/accounts`);
  assert.equal(r.status, 401);
  r = await fetch(`${base}/auth/meta/callback?code=x&state=y`, { redirect: 'manual' });
  assert.equal(r.headers.get('location'), '/login');
  assert.equal((await fetch(`${base}/login`)).status, 200);
  assert.equal((await fetch(`${base}/style.css`)).status, 200);
  assert.equal(await (await fetch(`${base}/healthz`)).text(), 'ok');
  for (const p of ['/privacy', '/terms']) {
    const res = await fetch(base + p, { redirect: 'manual' });
    assert.equal(res.status, 200, p + ' لازم تبقى مفتوحة');
    assert.match(await res.text(), /Octopus/);
  }
});

test('كلمة سر غلط بترفض', async () => {
  const r = await login('غلط');
  assert.equal(r.headers.get('location'), '/login?e=wrong');
  assert.equal(r.headers.get('set-cookie'), null);
});

test('كلمة السر الصح بتدخل، والكوكي متقدرش تتزوّر', async () => {
  const r = await login('سر-قوي-123');
  assert.equal(r.headers.get('location'), '/');
  const cookie = r.headers.get('set-cookie').split(';')[0];
  assert.match(r.headers.get('set-cookie'), /HttpOnly/i);
  let res = await fetch(`${base}/api/accounts`, { headers: { cookie } });
  assert.equal(res.status, 200);
  const forged = cookie.replace(/\.[^.]+$/, '.AAAA');
  res = await fetch(`${base}/api/accounts`, { headers: { cookie: forged } });
  assert.equal(res.status, 401);
});

test('محاولات كتير غلط بتتقفل مؤقتًا', async () => {
  for (let i = 0; i < 10; i++) await login('غلط' + i);
  const r = await login('سر-قوي-123');
  assert.equal(r.headers.get('location'), '/login?e=many');
});
