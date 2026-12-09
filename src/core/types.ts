// الأنواع المشتركة. الأرقام مبالغ صحيحة بوحدات افتراضية. الأوقات ISO محلية بلا منطقة (2026-11-15T13:05:00).

export type Role = 'tenant' | 'office' | 'reviewer' | 'outsider';
export type PartyRole = 'tenant' | 'office';
export type Stage = 'handover' | 'return';

export interface User {
  id: string;
  role: Role;
  name: string;
  sub: string;
}

export const USERS: User[] = [
  { id: 'u-tenant', role: 'tenant', name: 'رنا الأحمد', sub: 'مستأجرة · حساب تجريبي' },
  { id: 'u-office', role: 'office', name: 'مكتب الشاطئ', sub: 'مكتب تأجير · اللاذقية' },
  { id: 'u-reviewer', role: 'reviewer', name: 'المراجع البشري', sub: 'مراجع قضايا · حساب تجريبي' },
  { id: 'u-outsider', role: 'outsider', name: 'زائر', sub: 'بلا عضوية في أي عقد' },
];

export const REVIEWER_ID = 'u-reviewer';

export interface Vehicle {
  model: string;
  plate: string;
  year: number;
}

export interface Terms {
  rent: number;
  deposit: number;
  days: number;
  /** افتراض منا: غرامة كل ساعة تأخير كاملة */
  lateFeePerHour: number;
  /** افتراض منا: تعويض كل ثُمن وقود ناقص */
  fuelFeePerEighth: number;
  startAt: string;
  dueAt: string;
  version: number;
}

export interface Check {
  id: string;
  label: string;
  ok: boolean;
}

export type EvKind = 'photo' | 'reading' | 'scratch' | 'damage';

export interface Evidence {
  id: string;
  kind: EvKind;
  slot: string;
  label: string;
  /** صورة (data URL) أو نص أو JSON للقراءة */
  content: string;
  /** SHA-256 كاملة للمحتوى وقت التقاطه */
  fp: string;
  at: string;
  by: string;
}

export interface Reading {
  odometer: number;
  fuelEighths: number;
  returnedAt?: string;
}

export interface Protocol {
  photos: Evidence[];
  reading: Evidence | null;
  scratches: Evidence[];
  confirmed: Partial<Record<PartyRole, string>>;
  lockedAt: string | null;
  seal: string | null;
}

export interface Claim {
  amount: number;
  description: string;
  evidence: Evidence | null;
  at: string;
  by: string;
}
export interface Objection {
  reason: string;
  note: string;
  at: string;
  by: string;
}
export interface Reply {
  note: string;
  at: string;
  by: string;
}
export type DecisionKind = 'reject' | 'partial' | 'full';
export interface Decision {
  kind: DecisionKind;
  acceptedAmount: number;
  reason: string;
  at: string;
  by: string;
}

export interface LogEvent {
  i: number;
  ts: string;
  actor: string;
  role: string;
  type: string;
  summary: string;
  data: Record<string, unknown>;
  prev: string;
  hash: string;
  syncedAt?: string;
}

export interface Contract {
  id: string;
  createdAt: string;
  vehicle: Vehicle;
  tenantId: string;
  officeId: string;
  terms: Terms;
  checks: Check[];
  approvals: Partial<Record<PartyRole, { at: string; termsFp: string }>>;
  handover: Protocol;
  ret: Protocol;
  feesAcceptedAt: string | null;
  claim: Claim | null;
  objection: Objection | null;
  reply: Reply | null;
  escalatedAt: string | null;
  escalationReason: 'replied' | 'no-response' | null;
  reviewerId: string | null;
  decision: Decision | null;
  settlementApprovals: Partial<Record<PartyRole, string>>;
  closedAt: string | null;
  recordSeal: string | null;
  log: LogEvent[];
}

export interface OutboxItem {
  id: string;
  contractId: string;
  at: string;
  summary: string;
  status: 'pending' | 'failed';
  error?: string;
}

export interface AppData {
  version: 1;
  contracts: Record<string, Contract>;
  nextNo: number;
  accessLog: LogEvent[];
  outbox: OutboxItem[];
  /** نسخة الخادم المحاكى: تتحدث فوراً عند الاتصال وبالمزامنة بعد انقطاعه */
  server: Record<string, Contract>;
  lastSyncAt: string | null;
}

export const emptyData = (): AppData => ({
  version: 1,
  contracts: {},
  nextNo: 42,
  accessLog: [],
  outbox: [],
  server: {},
  lastSyncAt: null,
});
