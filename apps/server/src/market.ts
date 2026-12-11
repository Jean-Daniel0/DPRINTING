import type { Express, NextFunction, Request, Response, Router } from 'express';
import type { DesignDocument } from '@dprinting/core';
import type { AppConfig } from './config';
import { newId, type Sql } from './db';
import type { Storage } from './storage';
import { assetUrl, getAsset, type AssetRow } from './assets';
import { badRequest, HttpError, notFound } from './errors';

/**
 * Boutique de designs : un designer dépose un design et fixe son prix ; l'administrateur valide ;
 * à chaque commande qui utilise ce design, le prix s'ajoute au produit et se partage entre le designer et la plateforme.
 * Le calcul se fait toujours côté serveur, à partir des fichiers réellement utilisés dans le design commandé.
 */
export const MIN_DESIGN_PRICE = 25;
export const MAX_DESIGN_PRICE = 5000;
const PAID = "('confirmed','in_production','shipped')";

type Csrf = (q: Request, s: Response, n: NextFunction) => void;
type Limiter = (max: number, windowMs: number) => (q: Request, s: Response, n: NextFunction) => void;

export type DesignLicense = { id: string; title: string; designerId: string; designerName: string; unitCents: number };

const cid = (req: Request): string => (req as Request & { customerId?: string }).customerId!;
const text = (v: unknown, max: number): string => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

export function imageAssetIds(doc: DesignDocument | { zones?: Record<string, { layers?: { type?: string; assetId?: string }[] }> }): string[] {
  const ids = new Set<string>();
  for (const z of Object.values((doc as { zones?: Record<string, { layers?: { type?: string; assetId?: string }[] }> }).zones ?? {})) {
    for (const l of z.layers ?? []) if (l.type === 'image' && l.assetId) ids.add(l.assetId);
  }
  return [...ids];
}

/** Designs payants utilisés par un document (ou par une liste de fichiers). Seuls les designs approuvés comptent. */
export async function licensesForAssets(sql: Sql, assetIds: string[]): Promise<DesignLicense[]> {
  const ids = assetIds.filter(id => /^[0-9a-f-]{36}$/i.test(id));
  if (!ids.length) return [];
  const { rows } = await sql.query<{ id: string; title: string; designer_id: string; display_name: string; price_cents: number }>(
    `select m.id, m.title, m.designer_id, d.display_name, m.price_cents
       from market_designs m join designers d on d.customer_id = m.designer_id
      where m.status = 'approved' and (m.source_asset_id = any($1::uuid[]) or m.preview_asset_id = any($1::uuid[]))
      order by m.created_at`, [ids],
  );
  return rows.map(r => ({ id: r.id, title: r.title, designerId: r.designer_id, designerName: r.display_name, unitCents: r.price_cents }));
}

export const licensesForDocument = (sql: Sql, doc: DesignDocument): Promise<DesignLicense[]> => licensesForAssets(sql, imageAssetIds(doc));

/** Fige, pour une commande, la part du designer et la commission de la plateforme. */
export async function recordRoyalties(sql: Sql, config: AppConfig, orderId: string, lines: { license: DesignLicense; quantity: number }[]): Promise<void> {
  const merged = new Map<string, { license: DesignLicense; quantity: number }>();
  for (const l of lines) {
    const prev = merged.get(l.license.id);
    merged.set(l.license.id, { license: l.license, quantity: (prev?.quantity ?? 0) + l.quantity });
  }
  for (const { license, quantity } of merged.values()) {
    const gross = license.unitCents * quantity;
    const platform = Math.round((gross * config.marketCommissionPct) / 100);
    await sql.query(
      'insert into design_royalties (id, order_id, market_design_id, designer_id, quantity, gross_cents, designer_cents, platform_cents) values ($1,$2,$3,$4,$5,$6,$7,$8)',
      [newId(), orderId, license.id, license.designerId, quantity, gross, gross - platform, platform],
    );
  }
}

async function balanceOf(sql: Sql, designerId: string): Promise<{ earned: number; paid: number; pending: number; sold: number }> {
  const earned = await sql.query<{ earned: string | null; sold: string | null }>(
    `select coalesce(sum(r.designer_cents),0) as earned, coalesce(sum(r.quantity),0) as sold
       from design_royalties r join orders o on o.id = r.order_id where r.designer_id = $1 and o.status in ${PAID}`, [designerId]);
  const pending = await sql.query<{ p: string | null }>(
    `select coalesce(sum(r.designer_cents),0) as p from design_royalties r join orders o on o.id = r.order_id where r.designer_id = $1 and o.status = 'pending'`, [designerId]);
  const paid = await sql.query<{ p: string | null }>('select coalesce(sum(amount_cents),0) as p from designer_payouts where designer_id = $1', [designerId]);
  return { earned: Number(earned.rows[0]?.earned ?? 0), sold: Number(earned.rows[0]?.sold ?? 0), pending: Number(pending.rows[0]?.p ?? 0), paid: Number(paid.rows[0]?.p ?? 0) };
}

type MarketRow = { id: string; title: string; tags: string; price_cents: number; status: string; reject_reason: string | null; created_at: string | Date; designer_id: string; display_name?: string; preview_asset_id: string; source_asset_id: string };

export function registerMarket(app: Express, adminRouter: Router, config: AppConfig, sql: Sql, storage: Storage, csrf: Csrf, rateLimit: Limiter, customerAuth: (q: Request, s: Response, n: NextFunction) => void): void {
  const previewOf = async (assetId: string): Promise<string | null> => {
    try { return await assetUrl(storage, await getAsset(sql, assetId), 3600); } catch { return null; }
  };
  const card = async (r: MarketRow) => ({
    id: r.id, title: r.title, tags: r.tags, priceCents: r.price_cents, designer: r.display_name ?? '', previewUrl: await previewOf(r.preview_asset_id),
  });

  // ---------- vitrine publique ----------
  app.get('/api/market/designs', rateLimit(120, 60_000), async (req, res) => {
    const q = text(req.query.q, 60).toLowerCase();
    const page = Math.min(Math.max(Number(req.query.page) || 1, 1), 100);
    const like = `%${q.replace(/[%_]/g, '')}%`;
    const { rows } = await sql.query<MarketRow>(
      `select m.*, d.display_name from market_designs m join designers d on d.customer_id = m.designer_id
        where m.status = 'approved' and ($1 = '' or lower(m.title) like $2 or lower(m.tags) like $2)
        order by m.reviewed_at desc nulls last, m.created_at desc limit 31 offset $3`, [q, like, (page - 1) * 30],
    );
    res.json({ items: await Promise.all(rows.slice(0, 30).map(card)), page, hasMore: rows.length > 30 });
  });

  // Ajoute le design au studio : on renvoie le fichier complet. Le prix n'est facturé qu'à la commande.
  app.post('/api/market/designs/:id/use', rateLimit(60, 60_000), csrf, async (req, res) => {
    const { rows } = await sql.query<MarketRow>("select * from market_designs where id = $1 and status = 'approved'", [String(req.params.id)]);
    const row = rows[0];
    if (!row) throw notFound('Ce design n’est plus disponible.');
    const asset: AssetRow = await getAsset(sql, row.source_asset_id);
    res.json({ id: asset.id, url: await assetUrl(storage, asset, 24 * 3600), width: asset.width, height: asset.height, name: row.title.slice(0, 40), priceCents: row.price_cents });
  });

  // Prix des designs payants contenus dans une liste de fichiers (le studio l'utilise pour afficher le devis).
  app.get('/api/market/by-assets', rateLimit(120, 60_000), async (req, res) => {
    const ids = String(req.query.ids ?? '').split(',').slice(0, 60);
    const found = await licensesForAssets(sql, ids);
    const map: Record<string, { id: string; title: string; unitCents: number }> = {};
    if (found.length) {
      const links = await sql.query<{ id: string; source_asset_id: string; preview_asset_id: string }>('select id, source_asset_id, preview_asset_id from market_designs where id = any($1::uuid[])', [found.map(f => f.id)]);
      for (const l of links.rows) {
        const lic = found.find(f => f.id === l.id)!;
        for (const a of [l.source_asset_id, l.preview_asset_id]) if (ids.includes(a)) map[a] = { id: lic.id, title: lic.title, unitCents: lic.unitCents };
      }
    }
    res.json({ designs: map });
  });

  // ---------- espace designer ----------
  app.get('/api/designer/me', customerAuth, async (req, res) => {
    const { rows } = await sql.query<{ display_name: string; payout_phone: string }>('select display_name, payout_phone from designers where customer_id = $1', [cid(req)]);
    if (!rows[0]) { res.json({ designer: null, commissionPct: config.marketCommissionPct }); return; }
    res.json({ designer: { displayName: rows[0].display_name, payoutPhone: rows[0].payout_phone }, commissionPct: config.marketCommissionPct, balance: await balanceOf(sql, cid(req)) });
  });

  app.put('/api/designer/me', customerAuth, csrf, async (req, res) => {
    const displayName = text(req.body?.displayName, 40);
    const phone = text(req.body?.payoutPhone, 20).replace(/[^\d+ ]/g, '');
    if (displayName.length < 2) throw badRequest('DESIGNER_NAME', 'Entrez le nom sous lequel vos designs seront présentés.');
    if (phone.replace(/\D/g, '').length < 8) throw badRequest('DESIGNER_PHONE', 'Entrez le numéro MonCash où recevoir vos gains.');
    await sql.query(
      `insert into designers (customer_id, display_name, payout_phone) values ($1,$2,$3)
       on conflict (customer_id) do update set display_name = excluded.display_name, payout_phone = excluded.payout_phone`, [cid(req), displayName, phone]);
    res.json({ ok: true });
  });

  const needDesigner = async (req: Request): Promise<void> => {
    const { rows } = await sql.query('select 1 from designers where customer_id = $1', [cid(req)]);
    if (!rows.length) throw new HttpError(403, 'DESIGNER_REQUIRED', 'Créez d’abord votre profil de designer.');
  };

  app.post('/api/designer/designs', customerAuth, csrf, rateLimit(20, 60_000), async (req, res) => {
    await needDesigner(req);
    const title = text(req.body?.title, 60);
    const tags = text(req.body?.tags, 120).toLowerCase();
    const price = Number(req.body?.priceHtg);
    if (title.length < 2) throw badRequest('TITLE', 'Donnez un titre à votre design.');
    if (!Number.isInteger(price) || price < MIN_DESIGN_PRICE || price > MAX_DESIGN_PRICE) throw badRequest('PRICE', `Le prix doit être un nombre entier entre ${MIN_DESIGN_PRICE} et ${MAX_DESIGN_PRICE} HTG.`);
    const source = await getAsset(sql, String(req.body?.assetId ?? '')).catch(() => null);
    const preview = await getAsset(sql, String(req.body?.previewAssetId ?? '')).catch(() => null);
    if (!source || !preview || source.kind !== 'source' || preview.kind !== 'source') throw badRequest('ASSET', 'Les fichiers du design sont introuvables. Réessayez l’envoi.');
    if (Math.max(preview.width ?? 0, preview.height ?? 0) > 640) throw badRequest('PREVIEW', 'L’aperçu doit mesurer 640 pixels au plus.');
    if (Math.min(source.width ?? 0, source.height ?? 0) < 600) throw badRequest('SOURCE', 'Le design doit mesurer au moins 600 pixels de côté pour s’imprimer proprement.');
    const taken = await sql.query('select 1 from market_designs where source_asset_id = $1 or preview_asset_id = any($2::uuid[])', [source.id, [source.id, preview.id]]);
    if (taken.rows.length) throw badRequest('ASSET_USED', 'Ce fichier est déjà utilisé par un design de la boutique.');
    const id = newId();
    await sql.query('insert into market_designs (id, designer_id, title, tags, price_cents, source_asset_id, preview_asset_id) values ($1,$2,$3,$4,$5,$6,$7)', [id, cid(req), title, tags, price, source.id, preview.id]);
    res.status(201).json({ id, status: 'pending' });
  });

  app.get('/api/designer/designs', customerAuth, async (req, res) => {
    await needDesigner(req);
    const { rows } = await sql.query<MarketRow & { sold: string | null; earned: string | null }>(
      `select m.*, (select coalesce(sum(r.quantity),0) from design_royalties r join orders o on o.id = r.order_id where r.market_design_id = m.id and o.status in ${PAID}) as sold,
              (select coalesce(sum(r.designer_cents),0) from design_royalties r join orders o on o.id = r.order_id where r.market_design_id = m.id and o.status in ${PAID}) as earned
         from market_designs m where m.designer_id = $1 and m.status <> 'withdrawn' order by m.created_at desc`, [cid(req)]);
    res.json({ designs: await Promise.all(rows.map(async r => ({ ...(await card(r)), status: r.status, rejectReason: r.reject_reason, createdAt: new Date(r.created_at).toISOString(), sold: Number(r.sold ?? 0), earnedCents: Number(r.earned ?? 0) }))), balance: await balanceOf(sql, cid(req)), commissionPct: config.marketCommissionPct });
  });

  app.delete('/api/designer/designs/:id', customerAuth, csrf, async (req, res) => {
    await sql.query("update market_designs set status = 'withdrawn' where id = $1 and designer_id = $2 and status in ('pending','approved','rejected')", [String(req.params.id), cid(req)]);
    res.json({ ok: true });
  });

  // ---------- administration ----------
  adminRouter.get('/market/designs', async (req, res) => {
    const status = ['pending', 'approved', 'rejected'].includes(String(req.query.status)) ? String(req.query.status) : 'pending';
    const { rows } = await sql.query<MarketRow>(
      `select m.*, d.display_name from market_designs m join designers d on d.customer_id = m.designer_id where m.status = $1 order by m.created_at desc limit 100`, [status]);
    res.json({
      designs: await Promise.all(rows.map(async r => ({ ...(await card(r)), status: r.status, createdAt: new Date(r.created_at).toISOString(), fullUrl: await previewOf(r.source_asset_id) }))),
      commissionPct: config.marketCommissionPct,
    });
  });

  adminRouter.post('/market/designs/:id/review', async (req, res) => {
    const decision = String(req.body?.decision);
    if (decision !== 'approve' && decision !== 'reject') throw badRequest('DECISION', 'Décision inconnue.');
    const reason = text(req.body?.reason, 200);
    if (decision === 'reject' && reason.length < 3) throw badRequest('REASON', 'Indiquez au designer pourquoi le design est refusé.');
    const result = await sql.query(
      "update market_designs set status = $2, reject_reason = $3, reviewed_at = now() where id = $1 and status in ('pending','approved','rejected') returning id",
      [String(req.params.id), decision === 'approve' ? 'approved' : 'rejected', decision === 'reject' ? reason : null]);
    if (!result.rows.length) throw notFound('Design introuvable.');
    res.json({ ok: true });
  });

  adminRouter.get('/market/designers', async (_req, res) => {
    const { rows } = await sql.query<{ customer_id: string; display_name: string; payout_phone: string; email: string }>(
      'select d.customer_id, d.display_name, d.payout_phone, c.email from designers d join customers c on c.id = d.customer_id order by d.created_at');
    const list = await Promise.all(rows.map(async r => {
      const b = await balanceOf(sql, r.customer_id);
      return { id: r.customer_id, displayName: r.display_name, payoutPhone: r.payout_phone, email: r.email, ...b, dueCents: b.earned - b.paid };
    }));
    res.json({ designers: list.sort((a, b) => b.dueCents - a.dueCents) });
  });

  adminRouter.post('/market/payouts', async (req, res) => {
    const designerId = String(req.body?.designerId ?? '');
    const amount = Number(req.body?.amountCents);
    if (!Number.isInteger(amount) || amount < 1) throw badRequest('AMOUNT', 'Montant invalide.');
    const exists = await sql.query('select 1 from designers where customer_id = $1', [designerId]);
    if (!exists.rows.length) throw notFound('Designer introuvable.');
    const b = await balanceOf(sql, designerId);
    if (amount > b.earned - b.paid) throw badRequest('AMOUNT_TOO_HIGH', 'Ce montant dépasse ce que vous devez à ce designer.');
    await sql.query('insert into designer_payouts (id, designer_id, amount_cents, note) values ($1,$2,$3,$4)', [newId(), designerId, amount, text(req.body?.note, 120)]);
    res.status(201).json({ ok: true });
  });
}
