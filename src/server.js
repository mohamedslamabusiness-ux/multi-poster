import express from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { store, newId } from './store.js';
import { loginUrl, exchangeCodeForPages, instagramQuota } from './meta.js';
import * as tiktok from './tiktok.js';
import * as youtube from './youtube.js';
import { installAuth } from './auth.js';
import { legalPage } from './legal.js';
import { runPost, startScheduler, targetKey, accountIdOf } from './publisher.js';

const cap = (s) => String(s?.caption || '');

const pickFacebookSettings = (s = {}) => ({
  caption: cap(s),
  mode: s.mode === 'draft' ? 'draft' : 'publish',
  title: String(s.title || '').trim().slice(0, 255),
});

const pickInstagramSettings = (s = {}) => ({
  caption: cap(s),
  shareToFeed: s.shareToFeed !== false,
  trial: Boolean(s.trial),
  trialGraduation: s.trialGraduation === 'SS_PERFORMANCE' ? 'SS_PERFORMANCE' : 'MANUAL',
  collaborators: parseCollaborators(s.collaborators),
  coverSec: Math.max(0, Number(s.coverSec) || 0),
});

function parseCollaborators(v) {
  const list = (Array.isArray(v) ? v : String(v || '').split(/[\s,،]+/))
    .map(x => String(x).trim().replace(/^@/, '')).filter(Boolean);
  for (const u of list) if (!/^[A-Za-z0-9._]{1,30}$/.test(u)) throw new Error(`اسم المستخدم "${u}" مش صحيح في إنستجرام`);
  if (list.length > 3) throw new Error('إنستجرام بيسمح بـ 3 Collaborators بس');
  return [...new Set(list)];
}

const pickYouTubeSettings = (s = {}) => ({
  caption: cap(s),
  title: String(s.title || '').trim(),
  privacy: s.privacy,
  madeForKids: s.madeForKids,
  addShortsTag: s.addShortsTag !== false,
});

const pickTikTokSettings = (s = {}) => ({
  caption: cap(s),
  mode: s.mode,
  privacy: s.privacy || null,
  allowComment: Boolean(s.allowComment),
  allowDuet: Boolean(s.allowDuet),
  allowStitch: Boolean(s.allowStitch),
  disclose: Boolean(s.disclose),
  yourBrand: Boolean(s.yourBrand),
  brandedContent: Boolean(s.brandedContent),
});

export function createApp() {
  const app = express();
  app.use(express.json());

  app.set('trust proxy', 1);
  app.use(express.urlencoded({ extended: false }));
  app.get('/healthz', (req, res) => res.send('ok'));
  // سياسة الخصوصية والشروط مفتوحين من غير دخول (المنصات بتطلب لينكاتهم)
  app.get('/privacy', (req, res) => res.type('html').send(legalPage('privacy')));
  app.get('/terms', (req, res) => res.type('html').send(legalPage('terms')));
  installAuth(app);

  app.use(express.static(config.publicDir));

  fs.mkdirSync(config.uploadsDir, { recursive: true });
  const upload = multer({
    storage: multer.diskStorage({
      destination: config.uploadsDir,
      filename: (req, file, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(4).toString('hex')}${path.extname(file.originalname).toLowerCase() || '.mp4'}`),
    }),
    limits: { fileSize: 1024 * 1024 * 1024 },
    fileFilter: (req, file, cb) => cb(null, /^video\//.test(file.mimetype) || /\.(mp4|mov)$/i.test(file.originalname)),
  });

  /* ---------- ربط حسابات Meta ---------- */
  const states = new Map();

  app.get('/auth/meta', (req, res) => {
    if (!config.meta.appId || !config.meta.appSecret) {
      return res.status(400).send('لازم تحط META_APP_ID و META_APP_SECRET في ملف .env الأول (شوف README).');
    }
    const state = crypto.randomBytes(16).toString('hex');
    states.set(state, Date.now());
    res.redirect(loginUrl(state));
  });

  app.get('/auth/meta/callback', async (req, res) => {
    const { code, state, error_description } = req.query;
    if (error_description) return res.redirect(`/?error=${encodeURIComponent(error_description)}`);
    if (!state || !states.has(state)) return res.redirect('/?error=' + encodeURIComponent('طلب الدخول انتهى، جرّب تاني'));
    states.delete(state);
    try {
      const { pages } = await exchangeCodeForPages(code);
      store.upsertPages(pages);
      res.redirect(`/?connected=${pages.length}`);
    } catch (e) {
      res.redirect('/?error=' + encodeURIComponent(e.message));
    }
  });

  /* ---------- ربط حسابات تيك توك ---------- */
  app.get('/auth/tiktok', (req, res) => {
    if (!config.tiktok.clientKey || !config.tiktok.clientSecret) {
      return res.status(400).send('لازم تحط TIKTOK_CLIENT_KEY و TIKTOK_CLIENT_SECRET في ملف .env الأول (شوف README).');
    }
    const state = crypto.randomBytes(16).toString('hex');
    states.set(state, Date.now());
    res.redirect(tiktok.loginUrl(state));
  });

  app.get('/auth/tiktok/callback', async (req, res) => {
    const { code, state, error, error_description } = req.query;
    if (error) return res.redirect(`/?error=${encodeURIComponent(error_description || error)}`);
    if (!state || !states.has(state)) return res.redirect('/?error=' + encodeURIComponent('طلب الدخول انتهى، جرّب تاني'));
    states.delete(state);
    try {
      const acc = await tiktok.exchangeCode(code);
      store.upsertTikTok(acc);
      res.redirect(`/?connected=tiktok`);
    } catch (e) {
      res.redirect('/?error=' + encodeURIComponent(e.message));
    }
  });

  /* ---------- ربط قنوات يوتيوب ---------- */
  app.get('/auth/youtube', (req, res) => {
    if (!config.google.clientId || !config.google.clientSecret) {
      return res.status(400).send('لازم تحط GOOGLE_CLIENT_ID و GOOGLE_CLIENT_SECRET في الإعدادات الأول (شوف README).');
    }
    const state = crypto.randomBytes(16).toString('hex');
    states.set(state, Date.now());
    res.redirect(youtube.loginUrl(state));
  });

  app.get('/auth/youtube/callback', async (req, res) => {
    const { code, state, error } = req.query;
    if (error) return res.redirect(`/?error=${encodeURIComponent(error === 'access_denied' ? 'إلغيت ربط يوتيوب' : error)}`);
    if (!state || !states.has(state)) return res.redirect('/?error=' + encodeURIComponent('طلب الدخول انتهى، جرّب تاني'));
    states.delete(state);
    try {
      store.upsertYouTube(await youtube.exchangeCode(code));
      res.redirect('/?connected=youtube');
    } catch (e) {
      res.redirect('/?error=' + encodeURIComponent(e.message));
    }
  });

  /* ---------- الحسابات ---------- */
  const publicPage = ({ token, ...p }) => p;
  const publicTikTok = ({ accessToken, refreshToken, ...a }) => a;
  const publicYouTube = ({ accessToken, refreshToken, ...a }) => a;

  app.get('/api/status', (req, res) => {
    res.json({
      metaConfigured: Boolean(config.meta.appId && config.meta.appSecret),
      tiktokConfigured: Boolean(config.tiktok.clientKey && config.tiktok.clientSecret),
      youtubeConfigured: Boolean(config.google.clientId && config.google.clientSecret),
      baseUrl: config.baseUrl,
    });
  });

  app.get('/api/accounts', (req, res) => res.json({
    pages: store.pages().map(publicPage),
    tiktok: store.tiktokAccounts().map(publicTikTok),
    youtube: store.youtubeAccounts().map(publicYouTube),
  }));

  app.patch('/api/youtube/:id', (req, res) => {
    const a = store.updateYouTube(req.params.id, { client: String(req.body.client || '').trim() });
    a ? res.json(publicYouTube(a)) : res.status(404).json({ error: 'مش موجودة' });
  });

  app.delete('/api/youtube/:id', (req, res) => { store.removeYouTube(req.params.id); res.json({ ok: true }); });

  app.patch('/api/tiktok/:id', (req, res) => {
    const a = store.updateTikTok(req.params.id, { client: String(req.body.client || '').trim() });
    a ? res.json(publicTikTok(a)) : res.status(404).json({ error: 'مش موجود' });
  });

  app.delete('/api/tiktok/:id', (req, res) => { store.removeTikTok(req.params.id); res.json({ ok: true }); });

  // بيانات صاحب الحساب الحالية (خيارات الخصوصية، أقصى مدة، ...) — تيك توك بيطلب نعرضها قبل النشر.
  app.get('/api/tiktok/:id/creator', async (req, res) => {
    let a = store.tiktok(req.params.id);
    if (!a) return res.status(404).json({ error: 'مش موجود' });
    try {
      a = await tiktok.ensureFreshToken(a, (fresh) => store.updateTikTok(fresh.id, fresh));
      const info = await tiktok.creatorInfo(a);
      store.updateTikTok(a.id, { username: info.creator_username, name: info.creator_nickname, picture: info.creator_avatar_url });
      res.json(info);
    } catch (e) { res.status(502).json({ error: e.message }); }
  });

  app.patch('/api/accounts/:id', (req, res) => {
    const p = store.updatePage(req.params.id, { client: String(req.body.client || '').trim() });
    p ? res.json(publicPage(p)) : res.status(404).json({ error: 'مش موجودة' });
  });

  app.delete('/api/accounts/:id', (req, res) => { store.removePage(req.params.id); res.json({ ok: true }); });

  app.get('/api/accounts/:id/quota', async (req, res) => {
    const p = store.page(req.params.id);
    if (!p) return res.status(404).json({ error: 'مش موجودة' });
    try { res.json(await instagramQuota(p)); } catch (e) { res.status(502).json({ error: e.message }); }
  });

  /* ---------- البوستات ---------- */
  app.get('/api/posts', (req, res) => res.json(store.posts().map(({ videoPath, ...p }) => p)));

  app.post('/api/posts', upload.single('video'), (req, res) => {
    const cleanup = () => req.file && fs.rm(req.file.path, { force: true }, () => {});
    try {
      if (!req.file) throw new Error('ارفع فيديو (MP4 أو MOV)');
      const body = req.body;
      const targets = JSON.parse(body.targets || '[]');
      if (!Array.isArray(targets) || !targets.length) throw new Error('اختار منصة واحدة على الأقل');
      for (const t of targets) {
        if (t.platform === 'tiktok') {
          const acc = store.tiktok(accountIdOf(t));
          if (!acc) throw new Error('حساب تيك توك مش موجود');
          try { tiktok.validateSettings(t.settings); } catch (e) { throw new Error(`${acc.name || 'تيك توك'}: ${e.message}`); }
          continue;
        }
        if (t.platform === 'youtube') {
          const acc = store.youtube(accountIdOf(t));
          if (!acc) throw new Error('قناة اليوتيوب مش موجودة');
          try { youtube.validateSettings(t.settings); } catch (e) { throw new Error(`يوتيوب (${acc.name}): ${e.message}`); }
          continue;
        }
        const page = store.page(accountIdOf(t));
        if (!page) throw new Error('حساب مش موجود');
        if (!['facebook', 'instagram'].includes(t.platform)) throw new Error('منصة مش مدعومة');
        if (t.platform === 'instagram' && !page.instagram) throw new Error(`صفحة ${page.name} مش مربوط بيها إنستجرام`);
        if (t.platform === 'instagram') t.settings = pickInstagramSettings(t.settings); // بيرمي خطأ لو الـ Collaborators غلط
      }
      let scheduledAt = null;
      if (body.scheduledAt) {
        scheduledAt = new Date(body.scheduledAt);
        if (isNaN(scheduledAt)) throw new Error('معاد النشر مش صحيح');
        if (scheduledAt.getTime() < Date.now() - 60000) throw new Error('معاد النشر فات');
      }
      const caption = String(body.caption || '');
      const captions = JSON.parse(body.captions || '{}');
      const LIMITS = { instagram: 2200, tiktok: 2200, youtube: 5000 };
      for (const t of targets) {
        const limit = LIMITS[t.platform];
        if (!limit) continue;
        const own = String(t.settings?.caption || '').trim() ? t.settings.caption : (String(captions[t.platform] || '').trim() ? captions[t.platform] : caption);
        if (String(own).length > limit) {
          const name = { instagram: 'إنستجرام', tiktok: 'تيك توك', youtube: 'وصف يوتيوب' }[t.platform];
          throw new Error(`كابشن ${name} أقصاه ${limit} حرف`);
        }
      }

      const post = store.addPost({
        id: newId(),
        title: String(body.title || req.file.originalname).slice(0, 120),
        videoPath: req.file.path,
        videoName: req.file.originalname,
        videoSize: req.file.size,
        caption,
        captions,
        options: { igShareToFeed: body.igShareToFeed !== 'false' },
        targets: targets.map(t => ({
          platform: t.platform,
          accountId: accountIdOf(t),
          ...(t.platform === 'tiktok' ? { settings: pickTikTokSettings(t.settings) } : {}),
          ...(t.platform === 'youtube' ? { settings: pickYouTubeSettings(t.settings) } : {}),
          ...(t.platform === 'facebook' ? { settings: pickFacebookSettings(t.settings) } : {}),
          ...(t.platform === 'instagram' ? { settings: t.settings } : {}),
        })),
        results: Object.fromEntries(targets.map(t => [targetKey(t), { status: 'pending' }])),
        scheduledAt: scheduledAt ? scheduledAt.toISOString() : null,
        status: scheduledAt ? 'scheduled' : 'queued',
        createdAt: new Date().toISOString(),
      });
      if (!scheduledAt) runPost(post.id);
      res.status(201).json({ id: post.id });
    } catch (e) {
      cleanup();
      res.status(400).json({ error: e.message });
    }
  });

  app.post('/api/posts/:id/retry', (req, res) => {
    const p = store.post(req.params.id);
    if (!p) return res.status(404).json({ error: 'مش موجود' });
    if (p.status === 'running') return res.status(409).json({ error: 'البوست شغال دلوقتي' });
    runPost(p.id, { onlyFailed: true });
    res.json({ ok: true });
  });

  app.post('/api/posts/:id/publish-now', (req, res) => {
    const p = store.post(req.params.id);
    if (!p || p.status !== 'scheduled') return res.status(400).json({ error: 'البوست مش متجدول' });
    runPost(p.id);
    res.json({ ok: true });
  });

  app.delete('/api/posts/:id', (req, res) => {
    const p = store.post(req.params.id);
    if (!p) return res.json({ ok: true });
    if (p.status === 'running') return res.status(409).json({ error: 'استنى لحد ما النشر يخلص' });
    fs.rm(p.videoPath, { force: true }, () => {});
    store.removePost(p.id);
    res.json({ ok: true });
  });

  app.use((err, req, res, next) => {
    const msg = err.code === 'LIMIT_FILE_SIZE' ? 'الفيديو أكبر من 1 جيجا' : err.message;
    res.status(400).json({ error: msg });
  });

  return app;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (config.isHosted && !config.appPassword) {
    console.error('❌ التول شغالة على سيرفر على النت من غير كلمة سر. حط APP_PASSWORD في الإعدادات وشغّلها تاني.');
    process.exit(1);
  }
  // على الجهاز: مفتوحة من الجهاز ده بس. على سيرفر: مفتوحة للنت (ومحمية بكلمة السر).
  const host = process.env.HOST || (config.isHosted ? '0.0.0.0' : '127.0.0.1');
  createApp().listen(config.port, host, () => {
    console.log(`✅ التول شغالة: ${config.baseUrl}`);
    if (!config.meta.appId) console.log('⚠️  لسه محتاج تحط بيانات تطبيق Meta في ملف .env (شوف README)');
    if (!config.tiktok.clientKey) console.log('ℹ️  عشان تيك توك: حط بيانات تطبيق TikTok في ملف .env (شوف README)');
  });
  startScheduler();
}
