import express from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { store, newId } from './store.js';
import { loginUrl, exchangeCodeForPages, instagramQuota } from './meta.js';
import { runPost, startScheduler, targetKey } from './publisher.js';

export function createApp() {
  const app = express();
  app.use(express.json());

  // كلمة سر اختيارية — مهمة لو التول هتشتغل على سيرفر على النت.
  if (config.appPassword) {
    app.use((req, res, next) => {
      if (req.path === '/auth/meta/callback') return next();
      const [, b64] = (req.headers.authorization || '').split(' ');
      const pass = b64 ? Buffer.from(b64, 'base64').toString().split(':').slice(1).join(':') : '';
      const ok = pass.length === config.appPassword.length &&
        crypto.timingSafeEqual(Buffer.from(pass), Buffer.from(config.appPassword));
      if (ok) return next();
      res.set('WWW-Authenticate', 'Basic realm="multi-poster"').status(401).send('محتاج كلمة السر');
    });
  }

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

  /* ---------- الحسابات ---------- */
  const publicPage = ({ token, ...p }) => p;

  app.get('/api/status', (req, res) => {
    res.json({ metaConfigured: Boolean(config.meta.appId && config.meta.appSecret), baseUrl: config.baseUrl });
  });

  app.get('/api/accounts', (req, res) => res.json(store.pages().map(publicPage)));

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
        const page = store.page(t.pageId);
        if (!page) throw new Error('حساب مش موجود');
        if (!['facebook', 'instagram'].includes(t.platform)) throw new Error('منصة مش مدعومة');
        if (t.platform === 'instagram' && !page.instagram) throw new Error(`صفحة ${page.name} مش مربوط بيها إنستجرام`);
      }
      let scheduledAt = null;
      if (body.scheduledAt) {
        scheduledAt = new Date(body.scheduledAt);
        if (isNaN(scheduledAt)) throw new Error('معاد النشر مش صحيح');
        if (scheduledAt.getTime() < Date.now() - 60000) throw new Error('معاد النشر فات');
      }
      const caption = String(body.caption || '');
      const captions = JSON.parse(body.captions || '{}');
      if (caption.length > 2200 || String(captions.instagram || '').length > 2200) throw new Error('كابشن إنستجرام أقصاه 2200 حرف');

      const post = store.addPost({
        id: newId(),
        title: String(body.title || req.file.originalname).slice(0, 120),
        videoPath: req.file.path,
        videoName: req.file.originalname,
        videoSize: req.file.size,
        caption,
        captions,
        options: { igShareToFeed: body.igShareToFeed !== 'false' },
        targets: targets.map(t => ({ platform: t.platform, pageId: t.pageId })),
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
  createApp().listen(config.port, () => {
    console.log(`✅ التول شغالة: ${config.baseUrl}`);
    if (!config.meta.appId) console.log('⚠️  لسه محتاج تحط بيانات تطبيق Meta في ملف .env (شوف README)');
  });
  startScheduler();
}
