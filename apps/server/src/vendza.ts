import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';
import type { AppConfig } from './config';
import { parseCookies, rateLimit } from './auth';

/** Connexion « Se connecter avec Vendza » : code d'autorisation + PKCE. Aucun mot de passe vendeur n'existe sur Dprinting. */
export const VENDOR_COOKIE = 'dp_vendor';
export const OAUTH_COOKIE = 'dp_vz_oauth';
const VENDOR_TTL_MS = 8 * 60 * 60 * 1000;
const OAUTH_TTL_MS = 10 * 60 * 1000;

export type VendorSession = { sub: 'vendor'; exp: number; id: string; shop: string | null; plan: string };

const sign = (secret: string, body: string): string => crypto.createHmac('sha256', secret).update(body).digest('base64url');

export function packSigned(secret: string, payload: object): string {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${sign(secret, body)}`;
}

export function unpackSigned<T extends { exp: number }>(secret: string, token: string | undefined, now = Date.now()): T | null {
  if (!token) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const a = Buffer.from(sig), b = Buffer.from(sign(secret, body));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as T;
    return Number.isFinite(p.exp) && p.exp >= now ? p : null;
  } catch { return null; }
}

export const pkceChallenge = (verifier: string): string => crypto.createHash('sha256').update(verifier).digest('base64url');

function cookie(name: string, value: string, maxAgeS: number, secure: boolean): string {
  return `${name}=${encodeURIComponent(value)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAgeS}${secure ? '; Secure' : ''}`;
}

export function readVendor(config: AppConfig, req: Request): VendorSession | null {
  const p = unpackSigned<VendorSession>(config.sessionSecret, parseCookies(req.headers.cookie)[VENDOR_COOKIE]);
  return p && p.sub === 'vendor' ? p : null;
}

export function registerVendza(app: Express, config: AppConfig, fetchFn: typeof fetch = fetch): void {
  const cfg = config.vendza;
  const secure = config.nodeEnv === 'production';
  const limit = rateLimit(30, 60_000);

  app.get('/api/vendor/status', (_req, res) => { res.json({ enabled: !!cfg }); });

  app.get('/api/vendor/me', (req, res) => {
    const v = readVendor(config, req);
    if (!v) { res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Connexion vendeur requise.' } }); return; }
    res.json({ vendor: { id: v.id, shop: v.shop, plan: v.plan } });
  });

  app.post('/api/vendor/logout', (req, res) => {
    if (req.headers['x-dprinting-csrf'] !== '1') { res.status(403).json({ error: { code: 'CSRF', message: 'En-tête de sécurité manquant.' } }); return; }
    res.setHeader('Set-Cookie', cookie(VENDOR_COOKIE, '', 0, secure));
    res.json({ ok: true });
  });

  const back = (res: Response, reason?: string): void => {
    res.setHeader('Set-Cookie', cookie(OAUTH_COOKIE, '', 0, secure));
    res.redirect(302, reason ? `/vendeur?erreur=${encodeURIComponent(reason)}` : '/vendeur');
  };

  app.get('/auth/vendza/start', limit, (_req: Request, res: Response) => {
    if (!cfg) { res.redirect(302, '/vendeur?erreur=indisponible'); return; }
    const state = crypto.randomBytes(24).toString('base64url');
    const verifier = crypto.randomBytes(48).toString('base64url');
    res.setHeader('Set-Cookie', cookie(OAUTH_COOKIE, packSigned(config.sessionSecret, { exp: Date.now() + OAUTH_TTL_MS, state, verifier }), OAUTH_TTL_MS / 1000, secure));
    const url = new URL(cfg.sellerexUrl);
    url.searchParams.set('oauth_client', cfg.clientId);
    url.searchParams.set('redirect_uri', `${config.publicUrl}/auth/vendza/callback`);
    url.searchParams.set('state', state);
    url.searchParams.set('code_challenge', pkceChallenge(verifier));
    url.searchParams.set('code_challenge_method', 'S256');
    res.redirect(302, url.toString());
  });

  app.get('/auth/vendza/callback', limit, async (req: Request, res: Response) => {
    if (!cfg) return back(res, 'indisponible');
    const saved = unpackSigned<{ exp: number; state: string; verifier: string }>(config.sessionSecret, parseCookies(req.headers.cookie)[OAUTH_COOKIE]);
    const state = String(req.query.state || ''), code = String(req.query.code || '');
    if (req.query.error) return back(res, 'refuse');
    if (!saved || !state || state.length !== saved.state.length || !crypto.timingSafeEqual(Buffer.from(state), Buffer.from(saved.state))) return back(res, 'session');
    if (!/^[A-Za-z0-9_-]{40,64}$/.test(code)) return back(res, 'code');
    try {
      const r = await fetchFn(`${cfg.apiUrl}/api/sellerex/oauth/token`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ client_id: cfg.clientId, client_secret: cfg.clientSecret, code, code_verifier: saved.verifier, redirect_uri: `${config.publicUrl}/auth/vendza/callback` }),
        signal: AbortSignal.timeout(10_000),
      });
      if (r.status === 403) return back(res, 'non_eligible');
      if (!r.ok) return back(res, 'echec');
      const data = (await r.json()) as { vendor?: { id?: string; shop_name?: string | null; plan?: string } };
      const v = data.vendor;
      if (!v?.id || typeof v.id !== 'string') return back(res, 'echec');
      const session: VendorSession = { sub: 'vendor', exp: Date.now() + VENDOR_TTL_MS, id: v.id, shop: v.shop_name ?? null, plan: String(v.plan || '') };
      res.setHeader('Set-Cookie', [
        cookie(VENDOR_COOKIE, packSigned(config.sessionSecret, session), VENDOR_TTL_MS / 1000, secure),
        cookie(OAUTH_COOKIE, '', 0, secure),
      ]);
      res.redirect(302, '/vendeur');
    } catch {
      back(res, 'echec');
    }
  });
}

