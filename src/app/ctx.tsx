import { createContext, useContext, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { roleIn } from '../core/permissions';
import type { AppData, Contract, Role, User } from '../core/types';
import { USERS } from '../core/types';
import type { AppState, Store } from './store';

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ store, children }: { store: Store; children: ReactNode }) {
  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('StoreProvider مفقود');
  return s;
}

export function useApp(): AppState {
  const store = useStore();
  return useSyncExternalStore(store.subscribe, store.getState, store.getState);
}

export const userOf = (id: string | null): User | null => USERS.find((u) => u.id === id) ?? null;

/** عقود المستخدم كطرف (مستأجر أو مكتب)، الأحدث أولاً */
export function partyContracts(data: AppData, userId: string | null): Contract[] {
  if (!userId) return [];
  return Object.values(data.contracts)
    .filter((c) => c.tenantId === userId || c.officeId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
}

/** القضايا المحالة إلى المراجع (غير المحسومة أولاً) */
export function reviewerCases(data: AppData, userId: string | null): Contract[] {
  if (!userId) return [];
  return Object.values(data.contracts)
    .filter((c) => c.reviewerId === userId && c.escalatedAt)
    .sort((a, b) => Number(Boolean(a.decision)) - Number(Boolean(b.decision)) || b.id.localeCompare(a.id));
}

/** العقد «الحالي» للتنقل من الشريط السفلي: المفتوح أخيراً إن كان للمستخدم، وإلا الأحدث */
export function currentContract(s: AppState): Contract | null {
  const list = s.userId && userOf(s.userId)?.role === 'reviewer' ? reviewerCases(s.data, s.userId) : partyContracts(s.data, s.userId);
  const cur = s.currentId ? list.find((c) => c.id === s.currentId) : undefined;
  return cur ?? list[0] ?? null;
}

export const roleOf = (data: AppData, id: string, userId: string | null): Role => (userId ? roleIn(data.contracts[id], userId) : 'outsider');

export const ROLE_LABEL: Record<Role, string> = { tenant: 'مستأجر', office: 'مكتب', reviewer: 'مراجع', outsider: 'من خارج العقد' };
