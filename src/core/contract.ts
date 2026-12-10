// أوامر العقد. كل أمر يتحقق من الصلاحية (الدور يُشتق من العقد) ثم من حالة العقد،
// ثم يضيف حدثاً مرتبطاً بالتجزئة. الدوال نقية: تأخذ البيانات وتعيد نسخة جديدة.
import { appendEvent, headOf, verifyChain } from './log';
import { can, roleIn } from './permissions';
import type { Action } from './permissions';
import { feesFromReturn, handoverReading, returnReading, settlementOf, summarize } from './settlement';
import type { Inputs } from './settlement';
import { canonical, sha256Hex, shortFp } from './sha256';
import { REVIEWER_ID, USERS } from './types';
import type { AppData, Check, Contract, DecisionKind, Evidence, EvKind, PartyRole, Protocol, Role, Stage, Terms, Vehicle } from './types';

export interface Ctx {
  now: string;
}

export type Result =
  | { ok: true; data: AppData; contractId: string; summary: string }
  | { ok: false; code: string; error: string; data?: AppData };

export const SLOTS = [
  { slot: 'front', label: 'أمام' },
  { slot: 'back', label: 'خلف' },
  { slot: 'right', label: 'يمين' },
  { slot: 'left', label: 'يسار' },
] as const;

export type Command =
  | { type: 'create'; actor: string; vehicle: Vehicle; tenantId: string; terms: Omit<Terms, 'version'>; checks: Check[] }
  | { type: 'amendTerms'; actor: string; contractId: string; changes: Partial<Pick<Terms, 'rent' | 'deposit' | 'lateFeePerHour' | 'fuelFeePerEighth'>> }
  | { type: 'approveTerms'; actor: string; contractId: string }
  | { type: 'addPhoto'; actor: string; contractId: string; stage: Stage; slot: string; content: string }
  | { type: 'setReading'; actor: string; contractId: string; stage: Stage; odometer: number; fuelEighths: number; returnedAt?: string }
  | { type: 'addScratch'; actor: string; contractId: string; note: string; content?: string }
  | { type: 'confirmProtocol'; actor: string; contractId: string; stage: Stage }
  | { type: 'claimDamage'; actor: string; contractId: string; amount: number; description: string; content?: string }
  | { type: 'acceptFees'; actor: string; contractId: string }
  | { type: 'acceptClaim'; actor: string; contractId: string }
  | { type: 'object'; actor: string; contractId: string; reason: string; note: string }
  | { type: 'reply'; actor: string; contractId: string; note: string }
  | { type: 'escalateNoResponse'; actor: string; contractId: string }
  | { type: 'decide'; actor: string; contractId: string; kind: DecisionKind; acceptedAmount: number; reason: string }
  | { type: 'approveSettlement'; actor: string; contractId: string };

const fail = (code: string, error: string, data?: AppData): Result => ({ ok: false, code, error, ...(data ? { data } : {}) });

export const contractNo = (n: number): string => `RN-2026-${String(n).padStart(4, '0')}`;

const emptyProtocol = (): Protocol => ({ photos: [], reading: null, scratches: [], confirmed: {}, lockedAt: null, seal: null });

export const makeEvidence = (kind: EvKind, slot: string, label: string, content: string, at: string, by: string): Evidence => {
  const fp = sha256Hex(content);
  return { id: `${kind}-${slot}-${fp.slice(0, 6)}`, kind, slot, label, content, fp, at, by };
};

const termsFpOf = (c: Pick<Contract, 'vehicle' | 'terms' | 'tenantId' | 'officeId'>): string =>
  sha256Hex(canonical({ vehicle: c.vehicle, terms: c.terms, tenantId: c.tenantId, officeId: c.officeId }));

export const sealProtocol = (p: Protocol): string =>
  sha256Hex(
    canonical({
      photos: p.photos.map((e) => [e.slot, e.fp]),
      reading: p.reading?.fp ?? null,
      scratches: p.scratches.map((e) => e.fp),
      confirmed: p.confirmed,
      lockedAt: p.lockedAt,
    }),
  );

const inputsOf = (c: Contract): Inputs | null => {
  const h = handoverReading(c);
  const r = returnReading(c);
  if (!h || !r) return null;
  const f = feesFromReturn(c.terms, h, r);
  return { deposit: c.terms.deposit, lateFee: f.lateFee, fuelFee: f.fuelFee, claim: c.claim?.amount ?? 0 };
};

export const recordSealOf = (c: Contract): string | null => {
  const s = settlementOf(c);
  if (!s.final) return null;
  return sha256Hex(
    canonical({
      id: c.id,
      terms: termsFpOf(c),
      handover: c.handover.seal,
      ret: c.ret.seal,
      decision: c.decision ? [c.decision.kind, c.decision.acceptedAmount] : null,
      final: s.final,
      approvals: c.settlementApprovals,
    }),
  );
};

// ---------- الرفض وتسجيل المحاولة ----------

function deny(data: AppData, actor: string, contractId: string, action: Action | string, ctx: Ctx): Result {
  const accessLog = appendEvent(data.accessLog, {
    ts: ctx.now,
    actor,
    role: 'outsider',
    type: 'access.denied',
    summary: `محاولة مرفوضة (${action}) على ${contractId}`,
    data: { contractId, action },
  });
  // الرسالة واحدة سواء كان العقد غير موجود أو غير مسموح، فلا يُكشف وجوده
  return fail('forbidden', 'لا تملك صلاحية على هذا العقد. سُجّلت المحاولة.', { ...data, accessLog });
}

/** يسجل محاولة اطلاع مرفوضة (تستعملها الواجهة عند فتح مسار غير مسموح) */
export function logDenied(data: AppData, actor: string, contractId: string, action: string, ctx: Ctx): AppData {
  const r = deny(data, actor, contractId, action, ctx);
  return r.ok ? data : (r.data ?? data);
}

interface Step {
  c: Contract;
  type: string;
  summary: string;
  data?: Record<string, unknown>;
}
interface Err {
  code: string;
  error: string;
}

function commit(data: AppData, step: Step, role: Role, actor: string, ctx: Ctx): Result {
  const log = appendEvent(step.c.log, { ts: ctx.now, actor, role, type: step.type, summary: step.summary, data: step.data });
  const c: Contract = { ...step.c, log };
  return { ok: true, data: { ...data, contracts: { ...data.contracts, [c.id]: c } }, contractId: c.id, summary: step.summary };
}

type Fn = (c: Contract, role: Role) => Step | Err;
type ContractCommand = Exclude<Command, { type: 'create' }>;

function run(data: AppData, cmd: ContractCommand, action: Action, ctx: Ctx, fn: Fn): Result {
  const existing = data.contracts[cmd.contractId];
  const role = roleIn(existing, cmd.actor);
  if (!existing || !can(role, action)) return deny(data, cmd.actor, cmd.contractId, action, ctx);
  if (existing.closedAt) return fail('closed', 'العقد مغلق ولا يقبل تعديلاً');
  const out = fn(structuredClone(existing), role);
  if ('error' in out) return fail(out.code, out.error);
  return commit(data, out, role, cmd.actor, ctx);
}

const errOf = (code: string, error: string): Err => ({ code, error });
const isInt = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n);
const partyName = (r: PartyRole): string => (r === 'tenant' ? 'المستأجر' : 'المكتب');
const stageName = (s: Stage): string => (s === 'handover' ? 'التسليم' : 'الإرجاع');

function protocolFor(c: Contract, stage: Stage): Protocol {
  return stage === 'handover' ? c.handover : c.ret;
}

/** شروط فتح المحضر للتعديل */
function protocolReady(c: Contract, stage: Stage): Err | null {
  const p = protocolFor(c, stage);
  if (!(c.approvals.tenant && c.approvals.office)) return errOf('not_ready', 'العقد لم يُعتمد من الطرفين بعد');
  if (stage === 'return' && !c.handover.lockedAt) return errOf('not_ready', 'لا إرجاع قبل قفل محضر التسليم');
  if (p.lockedAt) return errOf('locked', 'المحضر مقفل ولا يقبل تعديلاً');
  return null;
}

// ---------- التنفيذ ----------

function create(data: AppData, cmd: Extract<Command, { type: 'create' }>, ctx: Ctx): Result {
  const user = USERS.find((u) => u.id === cmd.actor);
  if (!user || !can(user.role, 'create')) return deny(data, cmd.actor, '-', 'create', ctx);
  const tenant = USERS.find((u) => u.id === cmd.tenantId && u.role === 'tenant');
  if (!tenant) return fail('bad_tenant', 'المستأجر غير موجود');
  const v = cmd.vehicle;
  if (!v.model.trim() || !v.plate.trim() || !isInt(v.year)) return fail('bad_vehicle', 'أكمل بيانات المركبة');
  const t = cmd.terms;
  if (![t.rent, t.deposit, t.days, t.lateFeePerHour, t.fuelFeePerEighth].every((n) => isInt(n) && n >= 0) || t.deposit <= 0 || t.days <= 0 || t.rent <= 0) {
    return fail('bad_terms', 'المبالغ والمدة يجب أن تكون أعداداً صحيحة موجبة');
  }
  if (!(new Date(t.dueAt).getTime() > new Date(t.startAt).getTime())) return fail('bad_dates', 'موعد الإرجاع يجب أن يلي موعد التسليم');
  const bad = cmd.checks.filter((k) => !k.ok);
  if (cmd.checks.length === 0 || bad.length) return fail('checks_failed', `لم يجتز الفحص: ${bad.map((k) => k.label).join('، ') || 'لا فحوص'}`);
  const id = contractNo(data.nextNo);
  const c: Contract = {
    id,
    createdAt: ctx.now,
    vehicle: { ...v },
    tenantId: tenant.id,
    officeId: cmd.actor,
    terms: { ...t, version: 1 },
    checks: cmd.checks,
    approvals: {},
    handover: emptyProtocol(),
    ret: emptyProtocol(),
    feesAcceptedAt: null,
    claim: null,
    objection: null,
    reply: null,
    escalatedAt: null,
    escalationReason: null,
    reviewerId: null,
    decision: null,
    settlementApprovals: {},
    closedAt: null,
    recordSeal: null,
    log: [],
  };
  const summary = `أنشأ المكتب العقد ${id}`;
  const log = appendEvent([], { ts: ctx.now, actor: cmd.actor, role: 'office', type: 'contract.created', summary, data: { termsFp: shortFp(termsFpOf(c)) } });
  return { ok: true, data: { ...data, nextNo: data.nextNo + 1, contracts: { ...data.contracts, [id]: { ...c, log } } }, contractId: id, summary };
}

export function execute(data: AppData, cmd: Command, ctx: Ctx): Result {
  switch (cmd.type) {
    case 'create':
      return create(data, cmd, ctx);

    case 'amendTerms':
      return run(data, cmd, 'amendTerms', ctx, (c) => {
        if (c.handover.lockedAt) return errOf('locked', 'لا تعديل بعد قفل محضر التسليم');
        const next = { ...c.terms, ...cmd.changes, version: c.terms.version + 1 };
        if (![next.rent, next.deposit, next.lateFeePerHour, next.fuelFeePerEighth].every((n) => isInt(n) && n >= 0) || next.deposit <= 0 || next.rent <= 0) {
          return errOf('bad_terms', 'قيم غير صحيحة');
        }
        c.terms = next;
        c.approvals = {};
        return { c, type: 'terms.amended', summary: `نسخة جديدة من الشروط (${next.version}) تحتاج موافقة جديدة`, data: { version: next.version, termsFp: shortFp(termsFpOf(c)) } };
      });

    case 'approveTerms':
      return run(data, cmd, 'approveTerms', ctx, (c, role) => {
        const r = role as PartyRole;
        if (c.approvals[r]) return errOf('already', 'وافقت على هذه النسخة من قبل');
        const termsFp = termsFpOf(c);
        c.approvals = { ...c.approvals, [r]: { at: ctx.now, termsFp } };
        return { c, type: 'terms.approved', summary: `وافق ${partyName(r)} على النسخة ${c.terms.version}`, data: { role: r, termsFp: shortFp(termsFp), version: c.terms.version } };
      });

    case 'addPhoto':
      return run(data, cmd, 'editProtocol', ctx, (c, role) => {
        const pre = protocolReady(c, cmd.stage);
        if (pre) return pre;
        const slot = SLOTS.find((s) => s.slot === cmd.slot);
        if (!slot) return errOf('bad_slot', 'زاوية غير معروفة');
        if (!cmd.content) return errOf('empty', 'لا توجد صورة');
        const p = protocolFor(c, cmd.stage);
        const ev = makeEvidence('photo', slot.slot, slot.label, cmd.content, ctx.now, cmd.actor);
        p.photos = [...p.photos.filter((e) => e.slot !== slot.slot), ev];
        const cleared = Object.keys(p.confirmed).length > 0;
        p.confirmed = {};
        return {
          c,
          type: `${cmd.stage}.photo`,
          summary: `صورة ${slot.label} (${stageName(cmd.stage)}) · بصمة ${shortFp(ev.fp)}${cleared ? ' · أُلغي التأكيد السابق' : ''}`,
          data: { slot: slot.slot, fp: shortFp(ev.fp), by: role },
        };
      });

    case 'setReading':
      return run(data, cmd, 'editProtocol', ctx, (c, role) => {
        const pre = protocolReady(c, cmd.stage);
        if (pre) return pre;
        if (!isInt(cmd.odometer) || cmd.odometer < 0) return errOf('bad_odometer', 'قراءة العدّاد يجب أن تكون عدداً صحيحاً');
        if (!isInt(cmd.fuelEighths) || cmd.fuelEighths < 0 || cmd.fuelEighths > 8) return errOf('bad_fuel', 'الوقود من 0 إلى 8 أثمان');
        if (cmd.stage === 'return') {
          const h = handoverReading(c);
          if (h && cmd.odometer < h.odometer) return errOf('odometer_back', 'عدّاد الإرجاع أقل من عدّاد التسليم');
          if (!cmd.returnedAt || Number.isNaN(new Date(cmd.returnedAt).getTime())) return errOf('bad_time', 'أدخل وقت الإرجاع');
          if (new Date(cmd.returnedAt).getTime() < new Date(c.terms.startAt).getTime()) return errOf('bad_time', 'وقت الإرجاع قبل وقت التسليم');
        }
        const body = cmd.stage === 'return' ? { odometer: cmd.odometer, fuelEighths: cmd.fuelEighths, returnedAt: cmd.returnedAt } : { odometer: cmd.odometer, fuelEighths: cmd.fuelEighths };
        const ev = makeEvidence('reading', 'reading', 'العدّاد والوقود', canonical(body), ctx.now, cmd.actor);
        const p = protocolFor(c, cmd.stage);
        p.reading = ev;
        p.confirmed = {};
        return {
          c,
          type: `${cmd.stage}.reading`,
          summary: `عدّاد ${cmd.odometer} ووقود ${cmd.fuelEighths}/8 (${stageName(cmd.stage)}) · بصمة ${shortFp(ev.fp)}`,
          data: { fp: shortFp(ev.fp), by: role },
        };
      });

    case 'addScratch':
      return run(data, cmd, 'editProtocol', ctx, (c, role) => {
        const pre = protocolReady(c, 'handover');
        if (pre) return pre;
        const note = cmd.note.trim();
        if (!note) return errOf('empty', 'صف الخدش');
        const ev = makeEvidence('scratch', `scratch-${c.handover.scratches.length + 1}`, note, canonical({ note, photo: cmd.content ?? null }), ctx.now, cmd.actor);
        c.handover.scratches = [...c.handover.scratches, ev];
        c.handover.confirmed = {};
        return { c, type: 'handover.scratch', summary: `خدش موجود مسبقاً: ${note} · بصمة ${shortFp(ev.fp)}`, data: { fp: shortFp(ev.fp), by: role } };
      });

    case 'confirmProtocol':
      return run(data, cmd, 'confirmProtocol', ctx, (c, role) => {
        const r = role as PartyRole;
        const pre = protocolReady(c, cmd.stage);
        if (pre) return pre;
        const p = protocolFor(c, cmd.stage);
        if (p.photos.length < SLOTS.length) return errOf('incomplete', 'صوّر السيارة من الجوانب الأربعة أولاً');
        if (!p.reading) return errOf('incomplete', 'سجّل العدّاد والوقود أولاً');
        if (p.confirmed[r]) return errOf('already', 'أكّدت هذا المحضر من قبل');
        p.confirmed = { ...p.confirmed, [r]: ctx.now };
        const both = Boolean(p.confirmed.tenant && p.confirmed.office);
        if (both) {
          p.lockedAt = ctx.now;
          p.seal = sealProtocol(p);
        }
        const name = stageName(cmd.stage);
        return {
          c,
          type: `${cmd.stage}.${both ? 'locked' : 'confirmed'}`,
          summary: both ? `أُقفل محضر ${name} · ختم ${shortFp(p.seal as string)}` : `أكّد ${partyName(r)} محضر ${name}`,
          data: { role: r, seal: p.seal ? shortFp(p.seal) : null },
        };
      });

    case 'claimDamage':
      return run(data, cmd, 'claim', ctx, (c) => {
        if (!c.ret.lockedAt) return errOf('not_ready', 'لا ادعاء قبل قفل محضر الإرجاع');
        if (c.claim) return errOf('exists', 'يوجد ادعاء قائم على هذا العقد');
        if (c.settlementApprovals.tenant || c.settlementApprovals.office) return errOf('late', 'بدأت الموافقة على محضر التسوية فلا ادعاء جديد');
        if (!isInt(cmd.amount) || cmd.amount <= 0) return errOf('bad_amount', 'مبلغ الادعاء يجب أن يكون عدداً صحيحاً موجباً');
        const description = cmd.description.trim();
        if (!description) return errOf('empty', 'صف الضرر');
        const base = inputsOf(c);
        if (!base) return errOf('not_ready', 'لا بيانات إرجاع');
        try {
          summarize({ ...base, claim: cmd.amount });
        } catch {
          const room = c.terms.deposit - base.lateFee - base.fuelFee;
          return errOf('exceeds_available', `المتاح للمطالبة ${room} وحدة فقط بعد الرسوم`);
        }
        const ev = cmd.content ? makeEvidence('damage', 'damage', 'صورة الضرر', cmd.content, ctx.now, cmd.actor) : null;
        c.claim = { amount: cmd.amount, description, evidence: ev, at: ctx.now, by: cmd.actor };
        return { c, type: 'claim.opened', summary: `ادعى المكتب ضرراً بقيمة ${cmd.amount} فجُمّد المبلغ`, data: { amount: cmd.amount, fp: ev ? shortFp(ev.fp) : null } };
      });

    case 'acceptFees':
      return run(data, cmd, 'acceptFees', ctx, (c) => {
        if (!c.ret.lockedAt) return errOf('not_ready', 'احتساب الرسوم بعد قفل محضر الإرجاع');
        if (c.feesAcceptedAt) return errOf('already', 'أقررت الرسوم من قبل');
        const s = settlementOf(c);
        if (!s.summary) return errOf('calc', s.error ?? 'تعذر الحساب');
        c.feesAcceptedAt = ctx.now;
        return { c, type: 'fees.accepted', summary: `أقرّ المستأجر رسوماً ${s.summary.fees} ويُصرف ${s.summary.refundNow}`, data: { fees: s.summary.fees, refundNow: s.summary.refundNow } };
      });

    case 'acceptClaim':
      return run(data, cmd, 'object', ctx, (c) => {
        if (!c.claim) return errOf('no_claim', 'لا ادعاء للموافقة عليه');
        if (c.decision || c.escalatedAt) return errOf('late', 'القضية عند المراجعة أو محسومة');
        if (c.objection) return errOf('already', 'سُجّل اعتراضك من قبل');
        c.decision = { kind: 'full', acceptedAmount: c.claim.amount, reason: 'وافق المستأجر على الادعاء دون مراجعة', at: ctx.now, by: cmd.actor };
        return { c, type: 'claim.accepted', summary: `وافق المستأجر على الادعاء كاملاً (${c.claim.amount}) فلا حاجة للمراجعة`, data: { amount: c.claim.amount } };
      });

    case 'object':
      return run(data, cmd, 'object', ctx, (c) => {
        if (!c.claim) return errOf('no_claim', 'لا ادعاء للاعتراض عليه');
        if (c.decision || c.escalatedAt) return errOf('late', 'القضية عند المراجعة أو محسومة');
        if (c.objection) return errOf('already', 'سُجّل اعتراضك من قبل');
        const reason = cmd.reason.trim();
        if (!reason) return errOf('empty', 'اختر سبب الاعتراض');
        c.objection = { reason, note: cmd.note.trim(), at: ctx.now, by: cmd.actor };
        return { c, type: 'objection.sent', summary: `اعترض المستأجر: ${reason}`, data: { reason } };
      });

    case 'reply':
      return run(data, cmd, 'reply', ctx, (c) => {
        if (!c.objection) return errOf('no_objection', 'لا اعتراض للرد عليه');
        if (c.reply) return errOf('already', 'سُجّل ردّك من قبل');
        const note = cmd.note.trim();
        if (!note) return errOf('empty', 'اكتب الرد');
        c.reply = { note, at: ctx.now, by: cmd.actor };
        c.escalatedAt = ctx.now;
        c.escalationReason = 'replied';
        c.reviewerId = REVIEWER_ID;
        return { c, type: 'case.escalated', summary: 'ردّ المكتب فأُحيلت القضية للمراجع وقُفلت الأدلة', data: { reason: 'replied' } };
      });

    case 'escalateNoResponse':
      // يحاكي انقضاء المهلة. المدة نفسها قرار مفتوح، فالتجربة تستدعيها يدوياً.
      return run(data, cmd, 'view', ctx, (c) => {
        if (!c.claim) return errOf('no_claim', 'لا قضية');
        if (c.escalatedAt || c.decision) return errOf('already', 'القضية محالة أو محسومة');
        const missing = [!c.objection ? 'اعتراض المستأجر' : null, c.objection && !c.reply ? 'رد المكتب' : null].filter((x): x is string => x !== null);
        c.escalatedAt = ctx.now;
        c.escalationReason = 'no-response';
        c.reviewerId = REVIEWER_ID;
        return { c, type: 'case.escalated', summary: `انقضت المهلة دون ${missing.join(' و')} فأُحيلت القضية بما هو متاح`, data: { reason: 'no-response', missing } };
      });

    case 'decide':
      return run(data, cmd, 'decide', ctx, (c) => {
        if (!c.claim || !c.escalatedAt) return errOf('no_case', 'لا قضية محالة');
        if (c.decision) return errOf('already', 'سُجّل القرار من قبل');
        const reason = cmd.reason.trim();
        if (reason.length < 3) return errOf('reason', 'التسبيب المكتوب مطلوب');
        const amount = c.claim.amount;
        let accepted = cmd.acceptedAmount;
        if (cmd.kind === 'reject') accepted = 0;
        else if (cmd.kind === 'full') accepted = amount;
        else if (!isInt(accepted) || accepted <= 0 || accepted >= amount) return errOf('bad_amount', `القبول الجزئي بين 1 و${amount - 1}`);
        c.decision = { kind: cmd.kind, acceptedAmount: accepted, reason, at: ctx.now, by: cmd.actor };
        const label = cmd.kind === 'reject' ? 'رفض الادعاء' : cmd.kind === 'full' ? 'قبول كامل' : `قبول ${accepted} من ${amount}`;
        return { c, type: 'decision.made', summary: `قرر المراجع: ${label}`, data: { kind: cmd.kind, accepted } };
      });

    case 'approveSettlement':
      return run(data, cmd, 'approveSettlement', ctx, (c, role) => {
        const r = role as PartyRole;
        const s = settlementOf(c);
        if (!s.final || !c.feesAcceptedAt) return errOf('not_ready', c.claim && !c.decision ? 'بانتظار قرار المراجع' : 'يجب إقرار الرسوم أولاً');
        if (c.settlementApprovals[r]) return errOf('already', 'وافقت على المحضر من قبل');
        c.settlementApprovals = { ...c.settlementApprovals, [r]: ctx.now };
        const both = Boolean(c.settlementApprovals.tenant && c.settlementApprovals.office);
        if (both) {
          c.closedAt = ctx.now;
          c.recordSeal = recordSealOf(c);
        }
        return {
          c,
          type: both ? 'record.sealed' : 'record.approved',
          summary: both ? `أُغلق العقد · ختم المحضر ${shortFp(c.recordSeal as string)}` : `وافق ${partyName(r)} على محضر التسوية`,
          data: { role: r, seal: c.recordSeal ? shortFp(c.recordSeal) : null },
        };
      });
  }
}

// ---------- أدوات اختبار التلاعب (تتجاوز الصلاحيات عمداً، لشاشة الأدوات فقط) ----------

/** يغيّر محتوى أول صورة دون تحديث بصمتها، فيجب أن يكتشفه التحقق */
export function tamperEvidence(data: AppData, contractId: string): AppData {
  const c = data.contracts[contractId];
  if (!c) return data;
  const clone = structuredClone(c);
  const target = clone.ret.photos[0] ?? clone.handover.photos[0];
  if (!target) return data;
  target.content = `${target.content}<!-- معدّل -->`;
  return { ...data, contracts: { ...data.contracts, [contractId]: clone } };
}

/** يعدّل نص حدث في السجل دون إعادة حساب تجزئته */
export function tamperLog(data: AppData, contractId: string): AppData {
  const c = data.contracts[contractId];
  if (!c || c.log.length < 2) return data;
  const clone = structuredClone(c);
  const e = clone.log[1];
  if (e) e.summary = `${e.summary} (معدّل)`;
  return { ...data, contracts: { ...data.contracts, [contractId]: clone } };
}

// ---------- التحقق من السلامة ----------

export interface EvidenceCheck {
  id: string;
  label: string;
  stage: string;
  fp: string;
  ok: boolean;
}
export interface Verification {
  chain: { ok: boolean; brokenAt?: number };
  evidence: EvidenceCheck[];
  seals: { handover: boolean | null; ret: boolean | null; record: boolean | null };
  allOk: boolean;
}

export function verifyContract(c: Contract): Verification {
  const items: EvidenceCheck[] = [];
  const add = (e: Evidence | null, stage: string) => {
    if (e) items.push({ id: e.id, label: e.label, stage, fp: e.fp, ok: sha256Hex(e.content) === e.fp });
  };
  for (const [stage, p] of [['تسليم', c.handover], ['إرجاع', c.ret]] as const) {
    p.photos.forEach((e) => add(e, stage));
    add(p.reading, stage);
    p.scratches.forEach((e) => add(e, stage));
  }
  add(c.claim?.evidence ?? null, 'ادعاء');
  const chain = verifyChain(c.log);
  const seals = {
    handover: c.handover.seal ? sealProtocol(c.handover) === c.handover.seal : null,
    ret: c.ret.seal ? sealProtocol(c.ret) === c.ret.seal : null,
    record: c.recordSeal ? recordSealOf(c) === c.recordSeal : null,
  };
  const allOk = chain.ok && items.every((i) => i.ok) && seals.handover !== false && seals.ret !== false && seals.record !== false;
  return { chain, evidence: items, seals, allOk };
}

export const headHash = (c: Contract): string => headOf(c.log);

// ---------- المراحل والإجراء التالي ----------

export type StageState = 'done' | 'current' | 'off';
export interface TimelineItem {
  key: string;
  label: string;
  sub: string;
  state: StageState;
  route: string | null;
}

export function timeline(c: Contract): TimelineItem[] {
  const agreed = Boolean(c.approvals.tenant && c.approvals.office);
  const hLocked = Boolean(c.handover.lockedAt);
  const rLocked = Boolean(c.ret.lockedAt);
  const sum = settlementOf(c);
  const st = (done: boolean, current: boolean): StageState => (done ? 'done' : current ? 'current' : 'off');
  const base = `/c/${c.id}`;
  const settled = Boolean(c.decision) || (Boolean(c.feesAcceptedAt) && !c.claim);
  return [
    { key: 'agreement', label: 'الاتفاق', sub: agreed ? 'اعتمده الطرفان' : 'بانتظار موافقة الطرفين', state: st(agreed, true), route: `${base}/terms` },
    { key: 'handover', label: 'التسليم', sub: hLocked ? `ختم ${shortFp(c.handover.seal as string)}` : 'محضر الصور والعدّاد والوقود', state: st(hLocked, agreed), route: `${base}/handover` },
    { key: 'return', label: 'الإرجاع', sub: rLocked ? `ختم ${shortFp(c.ret.seal as string)}` : 'محضر الإرجاع', state: st(rLocked, hLocked), route: `${base}/return` },
    { key: 'calc', label: 'الاحتساب', sub: sum.fees ? `رسوم ${sum.fees.lateFee + sum.fees.fuelFee}` : 'بعد قفل الإرجاع', state: st(Boolean(c.feesAcceptedAt), rLocked), route: `${base}/settlement` },
    { key: 'claim', label: 'المطالبة', sub: c.claim ? `ضرر ${c.claim.amount}` : rLocked ? 'لا ادعاء حتى الآن' : 'بعد الإرجاع', state: st(Boolean(c.claim), false), route: c.claim ? `${base}/dispute` : null },
    { key: 'freeze', label: 'التجميد', sub: c.claim ? `${c.claim.amount} محجوزة` : 'لا مبلغ محجوز', state: st(Boolean(c.claim), false), route: c.claim ? `${base}/settlement` : null },
    { key: 'objection', label: 'الاعتراض والرد', sub: c.escalatedAt ? 'اكتمل' : c.decision ? 'لم يلزم' : c.claim ? 'بانتظار الأطراف' : 'عند وجود ادعاء', state: st(Boolean(c.escalatedAt) || Boolean(c.decision), Boolean(c.claim) && !c.escalatedAt), route: c.claim ? `${base}/dispute` : null },
    { key: 'review', label: 'المراجعة', sub: c.decision ? (c.decision.by === REVIEWER_ID ? 'قُرّر' : 'لم تلزم') : c.escalatedAt ? 'عند المراجع' : 'بعد الاعتراض', state: st(Boolean(c.decision), Boolean(c.escalatedAt) && !c.decision), route: null },
    { key: 'record', label: 'القرار والتسوية', sub: c.closedAt ? `ختم ${shortFp(c.recordSeal as string)}` : 'محضر موثّق بموافقة الطرفين', state: st(Boolean(c.closedAt), settled), route: `${base}/record` },
  ];
}

export interface Next {
  label: string;
  route: string | null;
  waiting: string | null;
}

const other = (r: PartyRole): string => (r === 'tenant' ? 'المكتب' : 'المستأجر');

/** الإجراء التالي لدور في عقد. route فارغ يعني أنه لا إجراء عليه الآن ويظهر سبب الانتظار. */
export function nextAction(c: Contract, role: Role): Next {
  const base = `/c/${c.id}`;
  const go = (label: string, path: string): Next => ({ label, route: `${base}/${path}`, waiting: null });
  const wait = (w: string): Next => ({ label: '', route: null, waiting: w });
  if (role === 'outsider') return wait('لا إجراء');
  if (c.closedAt) return { label: 'اطّلع على المحضر الموثّق', route: `${base}/record`, waiting: null };
  if (role === 'reviewer') {
    if (c.decision) return wait('تم القرار وينتظر موافقة الطرفين');
    return { label: 'افتح الحزمة وقرّر', route: `/case/${c.id}`, waiting: null };
  }
  const r = role as PartyRole;
  const agreed = Boolean(c.approvals.tenant && c.approvals.office);
  if (!agreed) return c.approvals[r] ? wait(`بانتظار موافقة ${other(r)}`) : go('راجع الشروط ووافق', 'terms');
  if (!c.handover.lockedAt) return c.handover.confirmed[r] ? wait(`بانتظار تأكيد ${other(r)} لمحضر التسليم`) : go('وثّق محضر التسليم', 'handover');
  if (!c.ret.lockedAt) return c.ret.confirmed[r] ? wait(`بانتظار تأكيد ${other(r)} لمحضر الإرجاع`) : go('وثّق محضر الإرجاع', 'return');
  const settled = Boolean(c.decision) || (Boolean(c.feesAcceptedAt) && !c.claim);
  if (settled && c.feesAcceptedAt) {
    return c.settlementApprovals[r] ? wait(`بانتظار موافقة ${other(r)} على المحضر`) : go('وافق على محضر التسوية', 'record');
  }
  if (c.decision && !c.feesAcceptedAt) return r === 'tenant' ? go('أقرّ الرسوم', 'settlement') : wait('بانتظار إقرار المستأجر للرسوم');
  if (c.escalatedAt) return wait('القضية عند المراجع البشري');
  if (r === 'tenant') {
    if (!c.feesAcceptedAt) return go('أقرّ الرسوم', 'settlement');
    if (c.claim && !c.objection) return go('اقبل الادعاء أو اعترض', 'dispute');
    return wait('بانتظار رد المكتب');
  }
  if (c.claim && c.objection && !c.reply) return go('ردّ على الاعتراض', 'dispute');
  if (c.claim) return wait('بانتظار موقف المستأجر من الادعاء');
  return c.feesAcceptedAt ? wait('بانتظار موافقة المستأجر على المحضر') : { label: 'ادعاء ضرر (اختياري)', route: `${base}/dispute`, waiting: null };
}
