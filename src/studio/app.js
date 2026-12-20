// The redesign studio, folded in from the old WinTech Website Builder so there
// is one builder (Steve, 2026-12-20). Everything lives under /studio:
//   /studio/                 the operator page (APP_PASSWORD, like before)
//   /studio/api/redesign/*   three-option redesign runs
//   /studio/r/:id            public page with the three options
//   /studio/demo/:slug       public demo links used in outreach
//   /studio/public/gallery.json            the /100 "Fresh off the line" feed
//   /studio/public/homeservice/request     the home-service sign-up
// Data goes to PUBLISH_DIR (set it to /data/studio on the volume).
import express from 'express';
import OpenAI from 'openai';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { registerRedesign } from './redesign/routes.js';
import { DEFAULT_IMAGE_MODEL } from './media.js';

const here = path.dirname(fileURLToPath(import.meta.url));
if (!process.env.PUBLISH_DIR) process.env.PUBLISH_DIR = path.join(process.env.DATA_DIR || path.join(here, '..', '..', '.data'), 'studio');
fs.mkdirSync(process.env.PUBLISH_DIR, { recursive: true });

const BASE_URL = process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1';
const APP_PASSWORD = process.env.APP_PASSWORD || '';
const origin = () => (process.env.PUBLIC_URL || 'http://localhost:4173/studio').replace(/\/$/, '');
let model = process.env.OPENROUTER_MODEL_ID || process.env.STUDIO_MODEL_ID || '';
const apiKey = () => process.env.OPENROUTER_API_KEY || '';

function client() {
  return new OpenAI({ apiKey: apiKey(), baseURL: BASE_URL, defaultHeaders: { 'HTTP-Referer': origin(), 'X-Title': 'Channel Evolved Site Builder' } });
}

function describe(err) {
  const status = err?.status, detail = err?.error?.message || err?.message || '';
  if (status === 401) return 'That OpenRouter key was rejected.';
  if (status === 402) return 'OpenRouter reports insufficient credits.';
  if (status === 404) return `Model "${model}" was not found on OpenRouter.`;
  if (status === 429) return 'Rate limited by OpenRouter. Wait a moment and try again.';
  return detail || 'Request failed.';
}

const inner = express();
inner.disable('x-powered-by');
inner.use(express.json({ limit: '8mb' }));
inner.use('/api', (req, res, next) => {
  if (req.path === '/health') return next();
  if (!APP_PASSWORD) return res.status(503).json({ error: 'Set APP_PASSWORD on this service to use the studio.' });
  if ((req.get('x-app-password') || '') === APP_PASSWORD) return next();
  res.status(401).json({ error: 'Wrong or missing app password.' });
});
inner.get('/api/health', (req, res) => {
  res.json({ ok: true, hasKey: !!apiKey(), model, needsPassword: true, canSaveKey: false, canScanLocal: false, canRender: true, hasMediaKey: !!process.env.RUNWARE_API_KEY, imageModel: DEFAULT_IMAGE_MODEL });
});
inner.get('/api/models', async (req, res) => {
  try {
    const list = await client().models.list();
    res.json({ ok: true, models: (list.data || []).map((m) => ({ id: m.id, name: m.name || m.id })).sort((a, b) => a.id.localeCompare(b.id)) });
  } catch (err) { res.status(400).json({ ok: false, error: describe(err) }); }
});
inner.post('/api/verify', async (req, res) => {
  const next = String(req.body?.model || '').trim() || model;
  if (!apiKey()) return res.status(400).json({ ok: false, error: 'OPENROUTER_API_KEY is not set on this service.' });
  if (!next) return res.status(400).json({ ok: false, error: 'Choose a model.' });
  try {
    await client().chat.completions.create({ model: next, max_tokens: 1, messages: [{ role: 'user', content: 'hi' }] });
    model = next;
    res.json({ ok: true, model });
  } catch (err) { res.status(400).json({ ok: false, error: describe(err) }); }
});

registerRedesign(inner, { client, getModel: () => model, origin });

const ui = path.join(here, 'ui');
if (fs.existsSync(ui)) {
  inner.use(express.static(ui, { index: 'index.html' }));
  inner.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/r/') || req.path.startsWith('/demo') || req.path.startsWith('/public/')) return next();
    res.sendFile(path.join(ui, 'index.html'));
  });
}

const outer = express();
outer.disable('x-powered-by');
outer.use('/studio', inner);
export const studio = (req, res) => outer(req, res);
export const isStudioPath = (p) => p === '/studio' || p.startsWith('/studio/');
