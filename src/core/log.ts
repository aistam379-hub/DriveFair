import { canonical, sha256Hex } from './sha256';
import type { LogEvent } from './types';

export const GENESIS = '0'.repeat(64);

export interface NewEvent {
  ts: string;
  actor: string;
  role: string;
  type: string;
  summary: string;
  data?: Record<string, unknown>;
}

const eventHash = (e: Omit<LogEvent, 'hash' | 'syncedAt'>): string =>
  sha256Hex([e.prev, e.i, e.ts, e.actor, e.role, e.type, e.summary, canonical(e.data)].join('|'));

/** يضيف حدثاً مرتبطاً بتجزئة الحدث السابق (سجل مرتبط بالتجزئة). يعيد مصفوفة جديدة. */
export function appendEvent(log: LogEvent[], e: NewEvent): LogEvent[] {
  const last = log[log.length - 1];
  const base = {
    i: log.length,
    ts: e.ts,
    actor: e.actor,
    role: e.role,
    type: e.type,
    summary: e.summary,
    data: e.data ?? {},
    prev: last ? last.hash : GENESIS,
  };
  return [...log, { ...base, hash: eventHash(base) }];
}

export interface ChainReport {
  ok: boolean;
  /** فهرس أول حدث تالف */
  brokenAt?: number;
}

export function verifyChain(log: LogEvent[]): ChainReport {
  let prev = GENESIS;
  for (let k = 0; k < log.length; k++) {
    const e = log[k] as LogEvent;
    const { hash, syncedAt: _s, ...rest } = e;
    void _s;
    if (e.i !== k || e.prev !== prev || eventHash(rest) !== hash) return { ok: false, brokenAt: k };
    prev = hash;
  }
  return { ok: true };
}

export const headOf = (log: LogEvent[]): string => (log.length ? (log[log.length - 1] as LogEvent).hash : GENESIS);
