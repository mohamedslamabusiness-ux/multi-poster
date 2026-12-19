import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const config = {
  port: Number(process.env.PORT || 3000),
  baseUrl: (process.env.BASE_URL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/$/, ''),
  appPassword: process.env.APP_PASSWORD || '',
  meta: {
    appId: process.env.META_APP_ID || '',
    appSecret: process.env.META_APP_SECRET || '',
    configId: process.env.META_CONFIG_ID || '',
    graphVersion: process.env.GRAPH_VERSION || 'v26.0',
    // يتغيروا بس في الاختبارات
    graphBase: process.env.GRAPH_BASE || 'https://graph.facebook.com',
    ruploadBase: process.env.RUPLOAD_BASE || 'https://rupload.facebook.com',
    dialogBase: process.env.DIALOG_BASE || 'https://www.facebook.com',
  },
  tiktok: {
    clientKey: process.env.TIKTOK_CLIENT_KEY || '',
    clientSecret: process.env.TIKTOK_CLIENT_SECRET || '',
    // يتغيروا بس في الاختبارات
    apiBase: process.env.TIKTOK_API_BASE || 'https://open.tiktokapis.com',
    authBase: process.env.TIKTOK_AUTH_BASE || 'https://www.tiktok.com',
  },
  dataDir: process.env.DATA_DIR || path.join(root, 'data'),
  uploadsDir: process.env.UPLOADS_DIR || path.join(root, 'uploads'),
  publicDir: path.join(root, 'public'),
  keepUploads: process.env.KEEP_UPLOADS === 'true',
  schedulerIntervalMs: Number(process.env.SCHEDULER_INTERVAL_MS || 20000),
  pollIntervalMs: Number(process.env.POLL_INTERVAL_MS || 5000),
  pollTimeoutMs: Number(process.env.POLL_TIMEOUT_MS || 10 * 60 * 1000),
};

export const META_SCOPES = [
  'pages_show_list',
  'pages_read_engagement',
  'pages_manage_posts',
  'business_management',
  'instagram_basic',
  'instagram_content_publish',
];

export const TIKTOK_SCOPES = ['user.info.basic', 'video.publish', 'video.upload'];
