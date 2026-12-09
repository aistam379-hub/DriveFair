// المزامنة: كل تغيير يُحفظ على الجهاز أولاً. عند الاتصال يُرسَل فوراً إلى نسخة الخادم المحاكاة،
// وعند الانقطاع يدخل صندوق الصادر. الخادم يرفض أي سجل تالف أو دليل لا يطابق بصمته أو سجلاً لا يمتد من نسخته.
import { verifyContract } from './contract';
import type { Contract, AppData, OutboxItem } from './types';

const markSynced = (c: Contract, at: string): Contract => ({
  ...c,
  log: c.log.map((e) => (e.syncedAt ? e : { ...e, syncedAt: at })),
});

/** ما الذي ينقص الخادم من هذا العقد؟ عدد الأحداث غير المتزامنة */
export const unsyncedCount = (c: Contract): number => c.log.filter((e) => !e.syncedAt).length;

export const pendingCount = (d: AppData): number => d.outbox.filter((o) => o.status === 'pending').length;
export const failedCount = (d: AppData): number => d.outbox.filter((o) => o.status === 'failed').length;

/** فحص الخادم لنسخة واردة. يعيد نص الخطأ أو null عند القبول */
export function serverCheck(local: Contract, server: Contract | undefined): string | null {
  const v = verifyContract(local);
  if (!v.chain.ok) return `السجل تالف عند الحدث ${(v.chain.brokenAt ?? 0) + 1}`;
  const bad = v.evidence.find((e) => !e.ok);
  if (bad) return `الدليل «${bad.label}» لا يطابق بصمته`;
  if (v.seals.handover === false || v.seals.ret === false || v.seals.record === false) return 'ختم المحضر لا يطابق محتواه';
  if (server) {
    if (server.log.length > local.log.length) return 'نسخة الخادم أحدث من نسخة الجهاز';
    for (let k = 0; k < server.log.length; k++) {
      if (server.log[k]?.hash !== local.log[k]?.hash) return `السجل لا يمتد من نسخة الخادم عند الحدث ${k + 1}`;
    }
  }
  return null;
}

/** يدفع عقداً إلى الخادم إن اجتاز الفحص */
function push(data: AppData, contractId: string, at: string): { data: AppData; error: string | null } {
  const local = data.contracts[contractId];
  if (!local) return { data, error: 'العقد غير موجود على الجهاز' };
  const error = serverCheck(local, data.server[contractId]);
  if (error) return { data, error };
  const synced = markSynced(local, at);
  return {
    data: { ...data, contracts: { ...data.contracts, [contractId]: synced }, server: { ...data.server, [contractId]: structuredClone(synced) }, lastSyncAt: at },
    error: null,
  };
}

const newItem = (data: AppData, contractId: string, summary: string, at: string, status: OutboxItem['status'], error?: string): OutboxItem => ({
  id: `ob-${data.outbox.length + 1}-${at.slice(11, 19)}`,
  contractId,
  at,
  summary,
  status,
  ...(error ? { error } : {}),
});

/** يُستدعى بعد كل تغيير ناجح على عقد */
export function recordChange(data: AppData, contractId: string, summary: string, online: boolean, at: string): AppData {
  if (online) {
    const r = push(data, contractId, at);
    if (!r.error) return r.data;
    return { ...data, outbox: [...data.outbox, newItem(data, contractId, summary, at, 'failed', r.error)] };
  }
  return { ...data, outbox: [...data.outbox, newItem(data, contractId, summary, at, 'pending')] };
}

export interface SyncReport {
  data: AppData;
  synced: number;
  failed: number;
}

/** مزامنة كل ما في الصادر. الفاشل يبقى ظاهراً بسببه ويُعاد تجريبه في المرة التالية. */
export function syncNow(data: AppData, at: string): SyncReport {
  let cur = data;
  let synced = 0;
  let failed = 0;
  const ids = [...new Set(data.outbox.map((o) => o.contractId))];
  for (const id of ids) {
    const items = cur.outbox.filter((o) => o.contractId === id);
    const r = push(cur, id, at);
    if (r.error) {
      failed += items.length;
      cur = { ...cur, outbox: cur.outbox.map((o) => (o.contractId === id ? { ...o, status: 'failed' as const, error: r.error ?? undefined } : o)) };
    } else {
      synced += items.length;
      cur = { ...r.data, outbox: r.data.outbox.filter((o) => o.contractId !== id) };
    }
  }
  return { data: cur, synced, failed };
}
