// Test de la connexion « Se connecter avec Vendza » côté Dprinting, avec un faux serveur Vendza.
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';
import { buildApp } from '../src/app';
import { loadConfig } from '../src/config';
import { openDatabase, migrate } from '../src/db';
import { createStorage } from '../src/storage';
import crypto from 'node:crypto';
import { pkceChallenge } from '../src/vendza';
import { signMessage } from '../src/vendzaPublish';

const env = { PGLITE_DIR: ':memory:', STORAGE_DRIVER: 'local', DATA_DIR: '/tmp/dp-vz-test', PUBLIC_URL: 'http://localhost', SESSION_SECRET: 'test-secret-test-secret-test-secret',
  VENDZA_SELLEREX_URL: 'https://sellerex.example/', VENDZA_API_URL: 'https://vendza.example', VENDZA_OAUTH_CLIENT_SECRET: 'x'.repeat(40) } as NodeJS.ProcessEnv;
const config = loadConfig(env);
const sql = await openDatabase(config); await migrate(sql);
const storage = await createStorage(config);
let mode: 'ok' | 'inel' | 'fail' = 'ok';
let lastBody: Record<string, string> = {};
const fakeFetch = (async (_u: unknown, init?: RequestInit) => {
  lastBody = JSON.parse(String(init?.body));
  if (mode === 'inel') return new Response('{}', { status: 403 });
  if (mode === 'fail') return new Response('{}', { status: 400 });
  return new Response(JSON.stringify({ vendor: { id: 'u-1', shop_name: 'Ma Boutique', plan: 'pro_local' } }), { status: 200 });
}) as typeof fetch;
const app = express();
const inner = buildApp({ config, sql, storage });
const { registerVendza } = await import('../src/vendza');
registerVendza(app, config, fakeFetch);
app.use(inner);
const server = app.listen(0); await once(server, 'listening');
const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
const get = (p: string, cookie = '') => fetch(base + p, { redirect: 'manual', headers: cookie ? { cookie } : {} });
const ck = (r: Response) => r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
try {
  const s = await get('/auth/vendza/start');
  assert.equal(s.status, 302);
  const loc = new URL(s.headers.get('location')!);
  assert.equal(loc.origin, 'https://sellerex.example');
  assert.equal(loc.searchParams.get('oauth_client'), 'dprinting');
  assert.equal(loc.searchParams.get('code_challenge_method'), 'S256');
  const state = loc.searchParams.get('state')!;
  const oc = ck(s);
  const code = 'a'.repeat(43);

  assert.match((await get(`/auth/vendza/callback?code=${code}&state=mauvais`, oc)).headers.get('location')!, /erreur=session/);
  assert.match((await get(`/auth/vendza/callback?code=${code}&state=${state}`)).headers.get('location')!, /erreur=session/);

  mode = 'inel';
  assert.match((await get(`/auth/vendza/callback?code=${code}&state=${state}`, oc)).headers.get('location')!, /non_eligible/);
  mode = 'fail';
  assert.match((await get(`/auth/vendza/callback?code=${code}&state=${state}`, oc)).headers.get('location')!, /echec/);

  mode = 'ok';
  const cb = await get(`/auth/vendza/callback?code=${code}&state=${state}`, oc);
  assert.equal(cb.headers.get('location'), '/vendeur');
  assert.equal(pkceChallenge(lastBody.code_verifier), loc.searchParams.get('code_challenge'));
  assert.equal(lastBody.redirect_uri, 'http://localhost/auth/vendza/callback');
  const session = ck(cb);
  const me = await get('/api/vendor/me', session);
  assert.equal(me.status, 200);
  assert.deepEqual((await me.json()).vendor, { id: 'u-1', shop: 'Ma Boutique', plan: 'pro_local' });
  assert.equal((await get('/api/vendor/me')).status, 401);
  assert.equal((await get('/api/vendor/me', 'dp_vendor=truque.faux')).status, 401);
  assert.equal(signMessage('k', '123', '{"a":1}'), crypto.createHmac('sha256', 'k').update('123.{"a":1}').digest('hex'));
  console.log('Dprinting ↔ Vendza (connexion) : OK');
} finally { server.close(); await sql.close(); }
