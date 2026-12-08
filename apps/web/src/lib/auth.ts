import { useSyncExternalStore } from 'react';
import { api, type Customer } from './api';

type AuthState = { ready: boolean; customer: Customer | null; admin: boolean };

let state: AuthState = { ready: false, customer: null, admin: false };
const listeners = new Set<() => void>();
const set = (next: AuthState) => { state = next; listeners.forEach(l => l()); };
const subscribe = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; };

let loading: Promise<void> | null = null;

/** Demande une seule fois au serveur qui est connecté (le cookie de session reste invisible pour la page). */
export function loadAuth(): Promise<void> {
  if (state.ready) return Promise.resolve();
  if (!loading) {
    loading = api.account.me()
      .then(res => set({ ready: true, customer: res.customer, admin: res.admin }))
      .catch(() => set({ ready: true, customer: null, admin: false }))
      .finally(() => { loading = null; });
  }
  return loading;
}

export const getAuth = (): AuthState => state;
export const useAuth = (): AuthState => useSyncExternalStore(subscribe, () => state, () => state);

export type LoginResult = { admin: false; customer: Customer } | { admin: true };

/** Connexion unique : un client ou l'administrateur (l'e-mail administrateur ouvre la session d'administration). */
export async function loginCustomer(email: string, password: string): Promise<LoginResult> {
  const res = await api.account.login({ email, password });
  if (res.admin) {
    set({ ready: true, customer: null, admin: true });
    return { admin: true };
  }
  if (!res.customer) throw new Error('Connexion impossible.');
  set({ ready: true, customer: res.customer, admin: false });
  return { admin: false, customer: res.customer };
}

export async function registerCustomer(name: string, email: string, password: string): Promise<Customer> {
  const res = await api.account.register({ name, email, password });
  set({ ready: true, customer: res.customer, admin: false });
  return res.customer;
}

export async function logoutCustomer(): Promise<void> {
  try { await api.account.logout(); } finally { set({ ready: true, customer: null, admin: false }); }
}

/** La session a expiré côté serveur : on repasse en « non connecté » pour redemander la connexion. */
export function sessionExpired(): void { set({ ready: true, customer: null, admin: false }); }

/** Adresse de retour sûre : un chemin du site uniquement (jamais un autre domaine). */
export function safeNext(value: string | null | undefined, fallback = '/compte'): string {
  return value && /^\/(?!\/)[^\s\\]*$/.test(value) ? value : fallback;
}
