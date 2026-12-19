// بينفذ البوستات: كل منصة لوحدها، ولو واحدة فشلت التانية تكمل عادي.
import fs from 'node:fs';
import { store } from './store.js';
import { config } from './config.js';
import { publishFacebookReel, publishInstagramReel } from './meta.js';

const running = new Set();

export const targetKey = (t) => `${t.platform}:${t.pageId}`;

function captionFor(post, platform) {
  const c = post.captions?.[platform];
  return c && c.trim() ? c : post.caption;
}

async function runTarget(post, target) {
  const key = targetKey(target);
  const set = (patch) => store.updatePost(post.id, p => {
    p.results[key] = { ...p.results[key], ...patch, updatedAt: new Date().toISOString() };
  });
  const page = store.page(target.pageId);
  if (!page) { set({ status: 'failed', error: 'الصفحة اتشالت من التول' }); return; }

  set({ status: 'running', step: 'بيبدأ', error: null });
  try {
    const args = {
      page,
      filePath: post.videoPath,
      caption: captionFor(post, target.platform),
      onStep: (step) => set({ step }),
    };
    const r = target.platform === 'facebook'
      ? await publishFacebookReel(args)
      : target.platform === 'instagram'
        ? await publishInstagramReel({ ...args, shareToFeed: post.options?.igShareToFeed !== false })
        : (() => { throw new Error(`منصة مش مدعومة: ${target.platform}`); })();
    set({ status: 'done', step: null, remoteId: r.remoteId, url: r.url });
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
