// تخزين بسيط في ملف JSON — كفاية لأداة شخصية أو وكالة صغيرة.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from './config.js';

const file = () => path.join(config.dataDir, 'db.json');
let db = null;

function load() {
  if (db) return db;
  fs.mkdirSync(config.dataDir, { recursive: true });
  try {
    db = JSON.parse(fs.readFileSync(file(), 'utf8'));
  } catch {
    db = {};
  }
  db.pages ??= [];   // صفحات فيسبوك + حساب إنستجرام المربوط بكل صفحة
  db.tiktok ??= [];  // حسابات تيك توك
  db.youtube ??= []; // قنوات يوتيوب
  db.posts ??= [];
  return db;
}

function save() {
  const tmp = file() + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, file());
}

export const newId = () => crypto.randomUUID();

export const store = {
  pages() { return load().pages; },
  page(id) { return load().pages.find(p => p.id === id); },
  upsertPages(pages) {
    const d = load();
    for (const p of pages) {
      const old = d.pages.find(x => x.id === p.id);
      if (old) Object.assign(old, p, { client: old.client || p.client });
      else d.pages.push(p);
    }
    save();
  },
  updatePage(id, patch) {
    const p = this.page(id);
    if (!p) return null;
    Object.assign(p, patch);
    save();
    return p;
  },
  removePage(id) {
    const d = load();
    d.pages = d.pages.filter(p => p.id !== id);
    save();
  },

  tiktokAccounts() { return load().tiktok; },
  tiktok(id) { return load().tiktok.find(a => a.id === id); },
  upsertTikTok(acc) {
    const d = load();
    const old = d.tiktok.find(a => a.id === acc.id);
    if (old) Object.assign(old, acc, { client: old.client || acc.client });
    else d.tiktok.push(acc);
    save();
  },
  updateTikTok(id, patch) {
    const a = this.tiktok(id);
    if (!a) return null;
    Object.assign(a, patch);
    save();
    return a;
  },
  removeTikTok(id) {
    const d = load();
    d.tiktok = d.tiktok.filter(a => a.id !== id);
    save();
  },

  youtubeAccounts() { return load().youtube; },
  youtube(id) { return load().youtube.find(a => a.id === id); },
  upsertYouTube(acc) {
    const d = load();
    const old = d.youtube.find(a => a.id === acc.id);
    if (old) Object.assign(old, acc, { client: old.client || acc.client });
    else d.youtube.push(acc);
    save();
  },
  updateYouTube(id, patch) {
    const a = this.youtube(id);
    if (!a) return null;
    Object.assign(a, patch);
    save();
    return a;
  },
  removeYouTube(id) {
    const d = load();
    d.youtube = d.youtube.filter(a => a.id !== id);
    save();
  },

  posts() { return load().posts; },
  post(id) { return load().posts.find(p => p.id === id); },
  addPost(post) { load().posts.unshift(post); save(); return post; },
  updatePost(id, fn) {
    const p = this.post(id);
    if (!p) return null;
    fn(p);
    save();
    return p;
  },
  removePost(id) {
    const d = load();
    d.posts = d.posts.filter(p => p.id !== id);
    save();
  },
  _reset() { db = null; },
};
