// موجّه بسيط على hash (#/c/RN-2026-0042/terms) يعمل بلا خادم وبلا اتصال.
import { useSyncExternalStore } from 'react';

export type Sub = 'hub' | 'terms' | 'handover' | 'return' | 'compare' | 'settlement' | 'dispute' | 'record';
export type Route =
  | { name: 'login' }
  | { name: 'contracts' }
  | { name: 'new' }
  | { name: 'sync' }
  | { name: 'tools' }
  | { name: 'cases' }
  | { name: 'case'; id: string }
  | { name: 'contract'; id: string; sub: Sub }
  | { name: 'notfound' };

const SUBS: readonly Sub[] = ['terms', 'handover', 'return', 'compare', 'settlement', 'dispute', 'record'];

export function parseRoute(path: string): Route {
  const seg = path.split('?')[0]!.split('/').filter(Boolean).map(decodeURIComponent);
  const [a, b, c] = seg;
  if (!a || a === 'contracts') return { name: a ? 'contracts' : 'login' };
  if (a === 'login') return { name: 'login' };
  if (a === 'new') return { name: 'new' };
  if (a === 'sync') return { name: 'sync' };
  if (a === 'tools') return { name: 'tools' };
  if (a === 'cases') return { name: 'cases' };
  if (a === 'case' && b) return { name: 'case', id: b };
  if (a === 'c' && b) {
    if (!c) return { name: 'contract', id: b, sub: 'hub' };
    const sub = SUBS.find((s) => s === c);
    if (sub) return { name: 'contract', id: b, sub };
  }
  return { name: 'notfound' };
}

export const currentPath = (): string => (typeof location === 'undefined' ? '/' : location.hash.replace(/^#/, '') || '/');

export function navigate(path: string, replace = false): void {
  if (replace) location.replace(`#${path}`);
  else location.hash = path;
}

const subscribe = (f: () => void): (() => void) => {
  window.addEventListener('hashchange', f);
  return () => window.removeEventListener('hashchange', f);
};

export const usePath = (): string => useSyncExternalStore(subscribe, currentPath, () => '/');
export const useRoute = (): Route => parseRoute(usePath());

export const paths = {
  contract: (id: string, sub?: Sub) => (sub && sub !== 'hub' ? `/c/${id}/${sub}` : `/c/${id}`),
  case: (id: string) => `/case/${id}`,
};
