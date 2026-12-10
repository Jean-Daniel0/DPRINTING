import type { Express, NextFunction, Request, Response } from 'express';
import type { AppConfig } from './config';
import type { Sql } from './db';
import type { Storage } from './storage';
import { assetUrl, createAsset } from './assets';
import { badRequest, HttpError } from './errors';

/**
 * Bibliothèque de cliparts (clipart.free, domaine public CC0).
 * - La clé d'API reste sur le serveur (CLIPART_API_KEY) : le navigateur ne la voit jamais.
 * - Seules les œuvres CC0 / domaine public sont proposées et importables.
 * - À l'import, le fichier est copié dans NOTRE stockage (pas de lien direct vers leur CDN).
 */
const API = 'https://clipart.free/api/clipart';
const SEARCH_TTL_MS = 10 * 60_000;
const SUGGESTIONS_TTL_MS = 6 * 3600_000;
// [titre affiché, mot cherché dans le catalogue (en anglais)]
const SUGGESTION_TOPICS: [string, string][] = [
  ['Streetwear', 'streetwear'], ['Graffiti', 'graffiti'], ['Hip-hop', 'hip hop'], ['Sneakers', 'sneakers'],
  ['Cool et animaux', 'cool animal'], ['Tropical', 'tropical'], ['Crâne', 'skull'], ['Lion', 'lion'],
];

type Json = Record<string, unknown>;
export type LibraryItem = { slug: string; title: string; thumb: string };

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const obj = (v: unknown): Json => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : {});

/** Choisit l'adresse PNG de la taille demandée (ou la plus proche) dans « png_urls ». */
export function pickPng(pngUrls: unknown, target: number): string | null {
  const entries = Object.entries(obj(pngUrls))
    .map(([k, v]) => ({ size: Number(k), url: str(v) }))
    .filter(e => Number.isFinite(e.size) && e.url);
  if (!entries.length) return null;
  entries.sort((a, b) => Math.abs(a.size - target) - Math.abs(b.size - target));
  return entries[0].url;
}

/** Vrai seulement si la licence indiquée est CC0 ou domaine public. */
export function isOpenLicense(meta: Json): boolean {
  const raw = meta.license ?? meta.license_name ?? meta.license_slug ?? meta.licence;
  const text = typeof raw === 'string' ? raw : JSON.stringify(raw ?? '');
  return /cc0|public[\s_-]?domain|\bpd\b|publicdomain/i.test(text);
}

function safeHttps(raw: string): URL {
  let url: URL;
  try { url = new URL(raw); } catch { throw badRequest('LIBRARY_URL', 'Adresse d’image invalide.'); }
  const host = url.hostname;
  if (url.protocol !== 'https:' || host === 'localhost' || /^[\d.]+$/.test(host) || host.includes(':') || host.endsWith('.local') || host.endsWith('.internal')) {
    throw badRequest('LIBRARY_URL', 'Adresse d’image refusée.');
  }
  return url;
}

export function registerClipart(app: Express, config: AppConfig, sql: Sql, storage: Storage, csrf: (q: Request, s: Response, n: NextFunction) => void, rateLimit: (max: number, windowMs: number) => (q: Request, s: Response, n: NextFunction) => void): void {
  const key = config.clipartKey;
  const searches = new Map<string, { at: number; body: { items: LibraryItem[]; page: number; hasMore: boolean } }>();
  const thumbs = new Map<string, string>(); // slug → adresse de la vignette (renseignée par les recherches : aucune adresse libre acceptée)

  const needKey = (): string => {
    if (!key) throw new HttpError(503, 'LIBRARY_OFF', 'La bibliothèque de designs n’est pas encore activée.');
    return key;
  };

  const call = async (path: string, params: Record<string, string>): Promise<Json> => {
    const url = new URL(`${API}${path}`);
    for (const [k, v] of Object.entries(params)) if (v) url.searchParams.set(k, v);
    url.searchParams.set('key', needKey());
    const res = await fetch(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(12_000) }).catch(() => null);
    if (!res) throw new HttpError(502, 'LIBRARY_DOWN', 'La bibliothèque ne répond pas. Réessayez dans un instant.');
    if (res.status === 429) throw new HttpError(503, 'LIBRARY_BUSY', 'La bibliothèque est très sollicitée. Réessayez dans quelques minutes.');
    if (!res.ok) throw new HttpError(502, 'LIBRARY_DOWN', 'La bibliothèque est indisponible pour le moment.');
    return obj(await res.json().catch(() => ({})));
  };

  app.get('/api/library/status', (_req, res) => { res.json({ enabled: Boolean(key) }); });

  type Page = { items: LibraryItem[]; page: number; hasMore: boolean };
  const searchItems = async (q: string, category: string, page: number): Promise<Page> => {
    const cacheKey = `${q.toLowerCase()}|${category}|${page}`;
    const hit = searches.get(cacheKey);
    if (hit && Date.now() - hit.at < SEARCH_TTL_MS) return hit.body;
    const data = await call('/search', { q, category, license: 'cc0', page: String(page) });
    const results = Array.isArray(data.results) ? data.results : [];
    const items: LibraryItem[] = [];
    for (const r of results) {
      const item = obj(r);
      const slug = str(item.slug) || str(item.id);
      const thumb = pickPng(item.png_urls, 400);
      if (!/^[a-z0-9][a-z0-9-]{0,120}$/i.test(slug) || !thumb) continue;
      try { safeHttps(thumb); } catch { continue; }
      thumbs.set(slug, thumb);
      items.push({ slug, title: str(item.title).slice(0, 80) || 'Clipart', thumb: `/api/library/thumb/${slug}` });
    }
    if (thumbs.size > 5000) for (const k of [...thumbs.keys()].slice(0, 2500)) thumbs.delete(k);
    const body = { items, page, hasMore: results.length >= 30 };
    searches.set(cacheKey, { at: Date.now(), body });
    if (searches.size > 300) for (const k of [...searches.keys()].slice(0, 150)) searches.delete(k);
    return body;
  };

  app.get('/api/library/search', rateLimit(90, 60_000), async (req, res) => {
    needKey();
    const q = String(req.query.q ?? '').trim().slice(0, 60);
    const category = /^[a-z0-9-]{1,40}$/.test(String(req.query.category ?? '')) ? String(req.query.category) : '';
    const page = Math.min(Math.max(Number(req.query.page) || 1, 1), 50);
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.json(await searchItems(q, category, page));
  });

  // Suggestions : les styles qui plaisent aux jeunes, mis en avant (résultats gardés en mémoire pour économiser les appels).
  let suggestions: { at: number; sections: { label: string; q: string; items: LibraryItem[] }[] } | null = null;
  app.get('/api/library/suggestions', rateLimit(30, 60_000), async (_req, res) => {
    needKey();
    if (!suggestions || Date.now() - suggestions.at > SUGGESTIONS_TTL_MS) {
      const sections = await Promise.all(SUGGESTION_TOPICS.map(async ([label, q]) => {
        const page = await searchItems(q, '', 1).catch(() => null);
        return { label, q, items: (page?.items ?? []).slice(0, 8) };
      }));
      const filled = sections.filter(s => s.items.length);
      if (filled.length) suggestions = { at: Date.now(), sections: filled };
      else { res.json({ sections: [] }); return; }
    }
    res.setHeader('Cache-Control', 'private, max-age=600');
    res.json({ sections: suggestions.sections });
  });

  // Vignettes servies par notre domaine (la politique de sécurité du site n'autorise pas d'images externes).
  app.get('/api/library/thumb/:slug', rateLimit(600, 60_000), async (req, res) => {
    const raw = thumbs.get(String(req.params.slug));
    if (!raw) { res.status(404).end(); return; }
    const url = safeHttps(raw);
    const r = await fetch(url, { signal: AbortSignal.timeout(12_000) }).catch(() => null);
    if (!r || !r.ok) { res.status(502).end(); return; }
    const type = r.headers.get('content-type') ?? '';
    if (!/^image\/(png|webp|jpeg)/.test(type)) { res.status(502).end(); return; }
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 2_000_000) { res.status(502).end(); return; }
    res.setHeader('Content-Type', type);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(buf);
  });

  // Copie le clipart choisi dans notre stockage : le design ne dépend plus de leur site.
  app.post('/api/library/import', rateLimit(30, 60_000), csrf, async (req, res) => {
    needKey();
    const slug = String(req.body?.slug ?? '');
    if (!/^[a-z0-9][a-z0-9-]{0,120}$/i.test(slug)) throw badRequest('LIBRARY_SLUG', 'Clipart inconnu.');
    const meta = await call(`/${slug}/`, {});
    if (!isOpenLicense(meta)) throw badRequest('LIBRARY_LICENSE', 'Ce clipart n’est pas en domaine public : il ne peut pas être utilisé.');
    const source = pickPng(meta.png_urls, 1600) ?? pickPng(obj(meta.files).png_urls, 1600);
    if (!source) throw badRequest('LIBRARY_FILE', 'Aucun fichier PNG disponible pour ce clipart.');
    const r = await fetch(safeHttps(source), { signal: AbortSignal.timeout(20_000) }).catch(() => null);
    if (!r || !r.ok) throw new HttpError(502, 'LIBRARY_DOWN', 'Le clipart n’a pas pu être téléchargé.');
    const buffer = Buffer.from(await r.arrayBuffer());
    const asset = await createAsset(sql, storage, config, { kind: 'source', buffer });
    res.status(201).json({ id: asset.id, url: await assetUrl(storage, asset, 24 * 3600), name: str(meta.title).slice(0, 40) || 'Clipart', width: asset.width, height: asset.height });
  });
}
