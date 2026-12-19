// بينفذ البوستات: كل منصة لوحدها، ولو واحدة فشلت التانية تكمل عادي.
import fs from 'node:fs';
import { store } from './store.js';
import { config } from './config.js';
import { publishFacebookReel, publishInstagramReel } from './meta.js';
import { publishTikTok, ensureFreshToken } from './tiktok.js';
import * as youtube from './youtube.js';

const running = new Set();

export const accountIdOf = (t) => t.accountId ?? t.pageId; // pageId: بوستات المرحلة الأولى
export const targetKey = (t) => `${t.platform}:${accountIdOf(t)}`;

// الكابشن: الخاص بالحساب ← الخاص بالمنصة (بوستات قديمة) ← الأساسي
function captionFor(post, target) {
  for (const c of [target.settings?.caption, post.captions?.[target.platform]]) if (c && c.trim()) return c;
  return post.caption;
}

async function runTarget(post, target) {
  const key = targetKey(target);
  const set = (patch) => store.updatePost(post.id, p => {
    p.results[key] = { ...p.results[key], ...patch, updatedAt: new Date().toISOString() };
  });
  set({ status: 'running', step: 'بيبدأ', error: null });
  try {
    const caption = captionFor(post, target);
    const onStep = (step) => set({ step });
    let r;
    if (target.platform === 'tiktok') {
      let account = store.tiktok(accountIdOf(target));
      if (!account) throw new Error('حساب تيك توك اتشال من التول');
      account = await ensureFreshToken(account, (fresh) => store.updateTikTok(fresh.id, fresh));
      r = await publishTikTok({ account, filePath: post.videoPath, caption, settings: target.settings, onStep });
    } else if (target.platform === 'youtube') {
      let account = store.youtube(accountIdOf(target));
      if (!account) throw new Error('قناة اليوتيوب اتشالت من التول');
      account = await youtube.ensureFreshToken(account, (fresh) => store.updateYouTube(fresh.id, fresh));
      r = await youtube.publishShort({ account, filePath: post.videoPath, caption, settings: target.settings, onStep });
    } else {
      const page = store.page(accountIdOf(target));
      if (!page) throw new Error('الصفحة اتشالت من التول');
      // بوستات قديمة كانت بتحفظ "اعرض في الفيد" على مستوى البوست
      const settings = { shareToFeed: post.options?.igShareToFeed !== false, ...target.settings };
      const args = { page, filePath: post.videoPath, caption, settings, onStep };
      if (target.platform === 'facebook') r = await publishFacebookReel(args);
      else if (target.platform === 'instagram') r = await publishInstagramReel(args);
      else throw new Error(`منصة مش مدعومة: ${target.platform}`);
    }
    set({ status: 'done', step: null, remoteId: r.remoteId, url: r.url, note: r.note || null });
  } catch (e) {
    console.error(`[${key}] ${e.message}`, e.details || '');
    set({ status: 'failed', step: null, error: e.message });
  }
}

function finalize(postId) {
  store.updatePost(postId, p => {
    const rs = Object.values(p.results);
    const done = rs.filter(r => r.status === 'done').length;
    p.status = done === rs.length ? 'done' : done === 0 ? 'failed' : 'partial';
    p.finishedAt = new Date().toISOString();
  });
  const p = store.post(postId);
  // نمسح الفيديو بعد ما كل المنصات تنجح عشان المساحة.
  if (p.status === 'done' && !config.keepUploads) fs.rm(p.videoPath, { force: true }, () => {});
}

// onlyFailed: لإعادة المحاولة على المنصات اللي فشلت بس.
export async function runPost(postId, { onlyFailed = false } = {}) {
  if (running.has(postId)) return;
  const post = store.post(postId);
  if (!post) return;
  if (!fs.existsSync(post.videoPath)) {
    store.updatePost(postId, p => { p.status = 'failed'; p.error = 'ملف الفيديو مش موجود'; });
    return;
  }
  running.add(postId);
  try {
    const targets = post.targets.filter(t => !onlyFailed || post.results[targetKey(t)]?.status !== 'done');
    store.updatePost(postId, p => {
      p.status = 'running';
      p.startedAt = new Date().toISOString();
      for (const t of targets) p.results[targetKey(t)] = { status: 'queued' };
    });
    await Promise.all(targets.map(t => runTarget(store.post(postId), t)));
    finalize(postId);
  } finally {
    running.delete(postId);
  }
}

export function startScheduler() {
  // لو التول اتقفلت والبوست كان شغال، نرجعه للطابور.
  for (const p of store.posts()) {
    if (p.status === 'running') {
      store.updatePost(p.id, x => {
        x.status = 'failed';
        for (const r of Object.values(x.results)) {
          if (r.status === 'running' || r.status === 'queued') { r.status = 'failed'; r.error = 'التول اتقفلت أثناء النشر — جرّب تاني'; }
        }
      });
    }
  }
  const tick = () => {
    const now = Date.now();
    for (const p of store.posts()) {
      if (p.status === 'scheduled' && new Date(p.scheduledAt).getTime() <= now) runPost(p.id);
    }
  };
  tick();
  return setInterval(tick, config.schedulerIntervalMs);
}
