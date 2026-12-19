// دخول بكلمة سر واحدة (التول لصاحبها بس) — بيتفعّل لما APP_PASSWORD يتحط.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

const COOKIE = 'mp_session';
const MAX_AGE_MS = 30 * 24 * 3600 * 1000;
const OPEN_PATHS = new Set(['/login', '/logout', '/style.css', '/prefs.js', '/healthz']);

function secret() {
  if (config.sessionSecret) return config.sessionSecret;
  // لو مفيش SESSION_SECRET بنعمل واحد ونحفظه جنب البيانات.
  const file = path.join(config.dataDir, '.session-secret');
  try { return fs.readFileSync(file, 'utf8'); } catch {}
  fs.mkdirSync(config.dataDir, { recursive: true });
  const s = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(file, s, { mode: 0o600 });
  return s;
}

// تغيير كلمة السر بيخرّج كل الأجهزة اللي كانت داخلة.
const sign = (ts) => crypto.createHmac('sha256', secret()).update(`${ts}.${config.appPassword}`).digest('base64url');

function validCookie(value) {
  const [ts, sig] = String(value || '').split('.');
  if (!ts || !sig || Date.now() - Number(ts) > MAX_AGE_MS) return false;
  const a = Buffer.from(sig), b = Buffer.from(sign(ts));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const readCookie = (req) => (req.headers.cookie || '').split(';').map(c => c.trim().split('=')).find(([k]) => k === COOKIE)?.[1];

function samePassword(input) {
  const a = crypto.createHash('sha256').update(String(input)).digest();
  const b = crypto.createHash('sha256').update(config.appPassword).digest();
  return crypto.timingSafeEqual(a, b);
}

// حماية بسيطة من تجربة كلمات سر كتير.
const attempts = new Map();
function tooMany(ip) {
  const now = Date.now();
  const list = (attempts.get(ip) || []).filter(t => now - t < 15 * 60 * 1000);
  attempts.set(ip, list);
  return list.length >= 10;
}

export function installAuth(app) {
  if (!config.appPassword) return;
  const secure = config.baseUrl.startsWith('https://');

  app.get('/login', (req, res) => res.sendFile(path.join(config.publicDir, 'login.html')));

  app.post('/login', (req, res) => {
    const ip = req.ip;
    if (tooMany(ip)) return res.redirect('/login?e=many');
    if (!samePassword(req.body?.password || '')) {
      attempts.get(ip).push(Date.now());
      return res.redirect('/login?e=wrong');
    }
    attempts.delete(ip);
    const ts = String(Date.now());
    res.cookie(COOKIE, `${ts}.${sign(ts)}`, { httpOnly: true, sameSite: 'lax', secure, maxAge: MAX_AGE_MS, path: '/' });
    res.redirect('/');
  });

  app.get('/logout', (req, res) => {
    res.clearCookie(COOKIE, { path: '/' });
    res.redirect('/login');
  });

  app.use((req, res, next) => {
    if (OPEN_PATHS.has(req.path) || validCookie(readCookie(req))) return next();
    if (req.path.startsWith('/api/')) return res.status(401).json({ error: 'محتاج تسجل دخول' });
    res.redirect('/login');
  });
}
