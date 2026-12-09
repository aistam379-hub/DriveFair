import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { execute, nextAction, tamperEvidence, tamperLog, timeline, verifyContract } from '../src/core/contract';
import { appendEvent, verifyChain } from '../src/core/log';
import { can, roleIn } from '../src/core/permissions';
import { REFERENCE, seedReference } from '../src/core/seed';
import { feesFromReturn, finalize, outcomesOf, settlementOf, summarize } from '../src/core/settlement';
import { canonical, sha256Hex } from '../src/core/sha256';
import { recordChange, syncNow } from '../src/core/sync';
import { emptyData } from '../src/core/types';

const T = REFERENCE.tenantId;
const O = REFERENCE.officeId;
const R = REFERENCE.reviewerId;
const X = 'u-outsider';
const ctx = { now: '2026-11-20T10:00:00' };

describe('SHA-256 المطبّقة تطابق node:crypto', () => {
  const samples = ['', 'abc', 'مرحبا بالعالم', 'a'.repeat(55), 'a'.repeat(56), 'a'.repeat(64), 'x'.repeat(1000), 'data:image/svg+xml;utf8,%3Csvg%3E'];
  it.each(samples)('عينة %#', (s) => {
    expect(sha256Hex(s)).toBe(createHash('sha256').update(s, 'utf8').digest('hex'));
  });
  it('canonical ثابت مهما كان ترتيب المفاتيح ويتجاهل undefined', () => {
    expect(canonical({ b: 1, a: [2, { d: 1, c: undefined }] })).toBe(canonical({ a: [2, { d: 1 }], b: 1 }));
  });
});

describe('حاسب الوديعة (أرقام اللجنة)', () => {
  const base = { deposit: 300, lateFee: 30, fuelFee: 20, claim: 120 };
  it('الملخص: رسوم 50، مجمَّد 120، يُصرف 130', () => {
    expect(summarize(base)).toEqual({ fees: 50, frozen: 120, refundNow: 130 });
  });
  it('رفض الادعاء: يُعاد 250 ويُخصم 50', () => {
    const f = finalize(base, 0);
    expect([f.totalRefund, f.lessor]).toEqual([250, 50]);
  });
  it('قبول 80: يُعاد 170 ويُخصم 130', () => {
    const f = finalize(base, 80);
    expect([f.totalRefund, f.lessor]).toEqual([170, 130]);
  });
  it('قبول كامل: يُعاد 130 ويُخصم 170', () => {
    const f = finalize(base, 120);
    expect([f.totalRefund, f.lessor]).toEqual([130, 170]);
  });
  it('الشرط الثابت: المسترد + المخصوم = الوديعة لكل التوليفات', () => {
    for (let late = 0; late <= 100; late += 10) {
      for (let fuel = 0; fuel <= 80; fuel += 10) {
        for (let claim = 0; claim <= 300 - late - fuel; claim += 15) {
          const i = { deposit: 300, lateFee: late, fuelFee: fuel, claim };
          for (const accepted of [0, Math.floor(claim / 2), claim]) {
            const f = finalize(i, accepted);
            expect(f.totalRefund + f.lessor).toBe(300);
          }
        }
      }
    }
  });
  it('يرفض ما يتجاوز الوديعة والأرقام غير الصحيحة', () => {
    expect(summarize({ ...base, claim: 250 }).refundNow).toBe(0); // الحد الأقصى المسموح
    expect(() => summarize({ ...base, claim: 251 })).toThrow();
    expect(() => summarize({ ...base, lateFee: -1 })).toThrow();
    expect(() => summarize({ ...base, fuelFee: 1.5 })).toThrow();
    expect(() => finalize(base, 121)).toThrow();
  });
  it('الرسوم تُشتق من الوقائع: 3 ساعات تأخير و2/8 وقود', () => {
    const t = { ...REFERENCE.terms, version: 1 };
    const f = feesFromReturn(t, { ...REFERENCE.handover }, { ...REFERENCE.ret });
    expect(f).toEqual({ lateHours: 3, lateFee: 30, fuelEighths: 2, fuelFee: 20 });
  });
});

describe('السيناريو المرجعي بالأوامر الحقيقية', () => {
  it('يصل إلى 50 / 120 / 130 من الأدلة نفسها', () => {
    const { data, contractId } = seedReference(emptyData(), 'claim');
    const c = data.contracts[contractId]!;
    expect(contractId).toBe('RN-2026-0042');
    const s = settlementOf(c);
    expect(s.summary).toEqual({ fees: 50, frozen: 120, refundNow: 130 });
    const o = outcomesOf(c)!;
    expect([o.reject.totalRefund, o.reject.lessor]).toEqual([250, 50]);
    expect([o.partial!.totalRefund, o.partial!.lessor]).toEqual([170, 130]);
    expect([o.full.totalRefund, o.full.lessor]).toEqual([130, 170]);
  });

  it('يكتمل إلى عقد مغلق بختم وسلسلة سليمة', () => {
    const { data, contractId } = seedReference(emptyData(), 'closed');
    const c = data.contracts[contractId]!;
    expect(c.closedAt).not.toBeNull();
    expect(c.recordSeal).toMatch(/^[0-9a-f]{64}$/);
    expect(settlementOf(c).final).toMatchObject({ totalRefund: 170, lessor: 130 });
    const v = verifyContract(c);
    expect(v.allOk).toBe(true);
    expect(v.evidence.length).toBe(4 + 1 + 1 + 4 + 1 + 1);
    expect(timeline(c).every((x) => x.state === 'done' || x.state === 'off')).toBe(true);
  });

  it('عقد بلا ادعاء ينتهي بإعادة 250 مباشرة بعد إقرار الرسوم', () => {
    let { data, contractId } = seedReference(emptyData(), 'returned');
    const run = (cmd: Parameters<typeof execute>[1]) => {
      const r = execute(data, cmd, ctx);
      if (!r.ok) throw new Error(r.error);
      data = r.data;
    };
    run({ type: 'acceptFees', actor: T, contractId });
    run({ type: 'approveSettlement', actor: T, contractId });
    run({ type: 'approveSettlement', actor: O, contractId });
    const c = data.contracts[contractId]!;
    expect(settlementOf(c).final).toMatchObject({ totalRefund: 250, lessor: 50 });
    expect(c.closedAt).not.toBeNull();
  });

  it('موافقة المستأجر على الادعاء تُغني عن المراجعة', () => {
    const { data, contractId } = seedReference(emptyData(), 'claim');
    const r = execute(data, { type: 'acceptClaim', actor: T, contractId }, ctx);
    expect(r.ok).toBe(true);
    if (r.ok) expect(settlementOf(r.data.contracts[contractId]!).final).toMatchObject({ totalRefund: 130, lessor: 170 });
  });
});

describe('منع الطرف غير المخوّل', () => {
  it('الغريب لا يقرأ ولا يكتب، والمحاولة تُسجَّل، والرسالة واحدة', () => {
    const { data, contractId } = seedReference(emptyData(), 'agreed');
    expect(roleIn(data.contracts[contractId], X)).toBe('outsider');
    const a = execute(data, { type: 'approveTerms', actor: X, contractId }, ctx);
    const b = execute(data, { type: 'approveTerms', actor: X, contractId: 'RN-2026-9999' }, ctx);
    expect(a.ok).toBe(false);
    expect(b.ok).toBe(false);
    if (!a.ok && !b.ok) {
      expect(a.code).toBe('forbidden');
      expect(a.error).toBe(b.error); // لا يُكشف أن العقد موجود
      expect(a.data!.accessLog).toHaveLength(1);
      expect(verifyChain(a.data!.accessLog).ok).toBe(true);
      expect(a.data!.contracts[contractId]).toEqual(data.contracts[contractId]); // لم يتغير شيء
    }
  });

  it('الأدوار والأفعال: كل طرف لا يتجاوز دوره', () => {
    const { data, contractId } = seedReference(emptyData(), 'claim');
    const denied = (actor: string, cmd: Parameters<typeof execute>[1]) => {
      const r = execute(data, cmd, ctx);
      expect(r.ok, `${actor} ${cmd.type}`).toBe(false);
      if (!r.ok) expect(r.code).toBe('forbidden');
    };
    denied(T, { type: 'claimDamage', actor: T, contractId, amount: 10, description: 'x' });
    denied(O, { type: 'acceptFees', actor: O, contractId });
    denied(O, { type: 'object', actor: O, contractId, reason: 'x', note: '' });
    denied(T, { type: 'reply', actor: T, contractId, note: 'x' });
    denied(T, { type: 'decide', actor: T, contractId, kind: 'full', acceptedAmount: 120, reason: 'سبب' });
    denied(O, { type: 'decide', actor: O, contractId, kind: 'full', acceptedAmount: 120, reason: 'سبب' });
    // المراجع لا يدخل قبل الإحالة
    denied(R, { type: 'decide', actor: R, contractId, kind: 'full', acceptedAmount: 120, reason: 'سبب' });
    expect(roleIn(data.contracts[contractId], R)).toBe('outsider');
  });

  it('المراجع يصبح مخوّلاً بعد الإحالة فقط، ولا يعدّل الأدلة ولا يوافق على التسوية', () => {
    const { data, contractId } = seedReference(emptyData(), 'escalated');
    expect(roleIn(data.contracts[contractId], R)).toBe('reviewer');
    expect(can('reviewer', 'decide')).toBe(true);
    for (const cmd of [
      { type: 'addPhoto', actor: R, contractId, stage: 'return', slot: 'front', content: 'x' },
      { type: 'approveSettlement', actor: R, contractId },
      { type: 'object', actor: R, contractId, reason: 'x', note: '' },
    ] as const) {
      const r = execute(data, cmd, ctx);
      expect(r.ok).toBe(false);
    }
  });

  it('القرار يحتاج تسبيباً مكتوباً ومبلغاً صحيحاً', () => {
    const { data, contractId } = seedReference(emptyData(), 'escalated');
    const noReason = execute(data, { type: 'decide', actor: R, contractId, kind: 'reject', acceptedAmount: 0, reason: '  ' }, ctx);
    expect(noReason.ok).toBe(false);
    const badPartial = execute(data, { type: 'decide', actor: R, contractId, kind: 'partial', acceptedAmount: 120, reason: 'سبب كافٍ' }, ctx);
    expect(badPartial.ok).toBe(false);
    const ok = execute(data, { type: 'decide', actor: R, contractId, kind: 'partial', acceptedAmount: 80, reason: 'سبب كافٍ' }, ctx);
    expect(ok.ok).toBe(true);
  });
});

describe('قواعد المحاضر والعقد', () => {
  it('لا محضر قبل موافقة الطرفين، ولا إرجاع قبل قفل التسليم', () => {
    const { data, contractId } = seedReference(emptyData(), 'created');
    const r = execute(data, { type: 'addPhoto', actor: O, contractId, stage: 'handover', slot: 'front', content: 'x' }, ctx);
    expect(r.ok).toBe(false);
    const agreed = seedReference(emptyData(), 'agreed');
    const r2 = execute(agreed.data, { type: 'addPhoto', actor: O, contractId: agreed.contractId, stage: 'return', slot: 'front', content: 'x' }, ctx);
    expect(r2.ok).toBe(false);
  });

  it('تعديل صورة بعد تأكيد طرف يلغي التأكيد، والقفل بعد تأكيد الطرفين', () => {
    let { data, contractId } = seedReference(emptyData(), 'agreed');
    const go = (cmd: Parameters<typeof execute>[1]) => {
      const r = execute(data, cmd, ctx);
      if (!r.ok) throw new Error(`${cmd.type}: ${r.error}`);
      data = r.data;
    };
    for (const slot of ['front', 'back', 'right', 'left']) go({ type: 'addPhoto', actor: O, contractId, stage: 'handover', slot, content: `p-${slot}` });
    go({ type: 'setReading', actor: O, contractId, stage: 'handover', odometer: 100, fuelEighths: 8 });
    go({ type: 'confirmProtocol', actor: T, contractId, stage: 'handover' });
    expect(data.contracts[contractId]!.handover.confirmed.tenant).toBeDefined();
    go({ type: 'addPhoto', actor: O, contractId, stage: 'handover', slot: 'front', content: 'p-front-2' });
    expect(data.contracts[contractId]!.handover.confirmed.tenant).toBeUndefined();
    go({ type: 'confirmProtocol', actor: T, contractId, stage: 'handover' });
    go({ type: 'confirmProtocol', actor: O, contractId, stage: 'handover' });
    expect(data.contracts[contractId]!.handover.lockedAt).not.toBeNull();
    const after = execute(data, { type: 'addPhoto', actor: O, contractId, stage: 'handover', slot: 'front', content: 'late' }, ctx);
    expect(after.ok).toBe(false);
  });

  it('لا تأكيد بلا صور كاملة وقراءة', () => {
    const { data, contractId } = seedReference(emptyData(), 'agreed');
    const r = execute(data, { type: 'confirmProtocol', actor: T, contractId, stage: 'handover' }, ctx);
    expect(r.ok).toBe(false);
  });

  it('الادعاء لا يتجاوز المتاح بعد الرسوم (250)', () => {
    const { data, contractId } = seedReference(emptyData(), 'returned');
    expect(execute(data, { type: 'claimDamage', actor: O, contractId, amount: 251, description: 'ضرر' }, ctx).ok).toBe(false);
    expect(execute(data, { type: 'claimDamage', actor: O, contractId, amount: 250, description: 'ضرر' }, ctx).ok).toBe(true);
    expect(execute(data, { type: 'claimDamage', actor: O, contractId, amount: 0, description: 'ضرر' }, ctx).ok).toBe(false);
  });

  it('تعديل الشروط يلغي الموافقات ويرفع النسخة، وللمكتب فقط', () => {
    const { data, contractId } = seedReference(emptyData(), 'agreed');
    expect(execute(data, { type: 'amendTerms', actor: T, contractId, changes: { deposit: 100 } }, ctx).ok).toBe(false);
    const r = execute(data, { type: 'amendTerms', actor: O, contractId, changes: { deposit: 350 } }, ctx);
    expect(r.ok).toBe(true);
    if (r.ok) {
      const c = r.data.contracts[contractId]!;
      expect(c.terms.version).toBe(2);
      expect(c.approvals).toEqual({});
    }
  });

  it('العقد المغلق لا يقبل تعديلاً', () => {
    const { data, contractId } = seedReference(emptyData(), 'closed');
    expect(execute(data, { type: 'acceptFees', actor: T, contractId }, ctx).ok).toBe(false);
    expect(execute(data, { type: 'amendTerms', actor: O, contractId, changes: { rent: 1 } }, ctx).ok).toBe(false);
  });

  it('الإحالة بلا رد تسجّل السبب', () => {
    const { data, contractId } = seedReference(emptyData(), 'claim');
    const r = execute(data, { type: 'escalateNoResponse', actor: O, contractId }, ctx);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data.contracts[contractId]!.escalationReason).toBe('no-response');
  });

  it('الإجراء التالي يطابق الدور: المكتب لا يرى «اعترض» والمستأجر لا يرى «ردّ»', () => {
    const { data, contractId } = seedReference(emptyData(), 'claim');
    const c = data.contracts[contractId]!;
    expect(nextAction(c, 'tenant').label).toContain('اعترض');
    expect(nextAction(c, 'office').route).toBeNull();
    expect(nextAction(c, 'outsider').route).toBeNull();
  });
});

describe('كشف التلاعب', () => {
  it('تعديل محتوى صورة يكسر بصمتها ويُحدَّد الدليل', () => {
    const { data, contractId } = seedReference(emptyData(), 'returned');
    expect(verifyContract(data.contracts[contractId]!).allOk).toBe(true);
    const t = tamperEvidence(data, contractId);
    const v = verifyContract(t.contracts[contractId]!);
    expect(v.allOk).toBe(false);
    expect(v.evidence.filter((e) => !e.ok)).toHaveLength(1);
  });

  it('تعديل حدث في السجل يكسر السلسلة عند موضعه', () => {
    const { data, contractId } = seedReference(emptyData(), 'returned');
    const t = tamperLog(data, contractId);
    const v = verifyContract(t.contracts[contractId]!);
    expect(v.chain).toEqual({ ok: false, brokenAt: 1 });
    expect(v.allOk).toBe(false);
  });

  it('حذف حدث من منتصف السجل يُكتشف', () => {
    const { data, contractId } = seedReference(emptyData(), 'returned');
    const c = structuredClone(data.contracts[contractId]!);
    c.log.splice(3, 1);
    expect(verifyChain(c.log).ok).toBe(false);
  });

  it('تغيير ختم المحضر أو حذف صورة بعد القفل يُكتشف', () => {
    const { data, contractId } = seedReference(emptyData(), 'returned');
    const c = structuredClone(data.contracts[contractId]!);
    c.handover.photos.pop();
    expect(verifyContract(c).seals.handover).toBe(false);
  });

  it('سلسلة الأحداث العامة ترتبط بالتجزئة', () => {
    let log = appendEvent([], { ts: 't1', actor: 'a', role: 'r', type: 'x', summary: 's' });
    log = appendEvent(log, { ts: 't2', actor: 'a', role: 'r', type: 'x', summary: 's2' });
    expect(verifyChain(log).ok).toBe(true);
    log[0] = { ...log[0]!, actor: 'z' };
    expect(verifyChain(log)).toEqual({ ok: false, brokenAt: 0 });
  });
});

describe('التسليم دون اتصال ثم المزامنة', () => {
  it('الأحداث تُحفظ محلياً بلا اتصال وتصل إلى الخادم بعد الاتصال بسلسلة سليمة', () => {
    let { data, contractId } = seedReference(emptyData(), 'agreed');
    // العقد حتى الاتفاق يُعدّ مزامناً (كان الاتصال متاحاً)
    data = recordChange(data, contractId, 'الاتفاق', true, '2026-11-10T09:00:00');
    expect(data.server[contractId]!.log).toHaveLength(3);
    expect(data.outbox).toHaveLength(0);

    // انقطاع الاتصال: محضر التسليم كاملاً
    const off = (cmd: Parameters<typeof execute>[1]) => {
      const r = execute(data, cmd, ctx);
      if (!r.ok) throw new Error(`${cmd.type}: ${r.error}`);
      data = recordChange(r.data, contractId, r.summary, false, ctx.now);
    };
    for (const slot of ['front', 'back', 'right', 'left']) off({ type: 'addPhoto', actor: O, contractId, stage: 'handover', slot, content: `p-${slot}` });
    off({ type: 'setReading', actor: O, contractId, stage: 'handover', odometer: 48210, fuelEighths: 7 });
    off({ type: 'confirmProtocol', actor: T, contractId, stage: 'handover' });
    off({ type: 'confirmProtocol', actor: O, contractId, stage: 'handover' });
    expect(data.contracts[contractId]!.handover.lockedAt).not.toBeNull();
    expect(data.outbox.length).toBe(7);
    expect(data.server[contractId]!.log).toHaveLength(3); // الخادم لم يستلم شيئاً

    const rep = syncNow(data, '2026-11-10T10:00:00');
    expect(rep.synced).toBe(7);
    expect(rep.failed).toBe(0);
    expect(rep.data.outbox).toHaveLength(0);
    const server = rep.data.server[contractId]!;
    expect(server.log).toHaveLength(data.contracts[contractId]!.log.length);
    expect(verifyChain(server.log).ok).toBe(true);
    expect(server.handover.seal).toBe(data.contracts[contractId]!.handover.seal);
    expect(rep.data.contracts[contractId]!.log.every((e) => e.syncedAt)).toBe(true);
    // الأحداث القديمة لم تتغير تجزئتها بإضافة علامة المزامنة
    expect(verifyChain(rep.data.contracts[contractId]!.log).ok).toBe(true);
  });

  it('الخادم يرفض سجلاً تالفاً أو دليلاً معدّلاً ويُبقي السبب ظاهراً', () => {
    let { data, contractId } = seedReference(emptyData(), 'handover');
    data = recordChange(data, contractId, 'x', false, ctx.now);
    const bad = tamperEvidence(data, contractId);
    // التلاعب بدليل في محضر الإرجاع غير موجود هنا، فنعدّل صورة التسليم
    const c = structuredClone(bad.contracts[contractId]!);
    c.handover.photos[0]!.content += 'x';
    const rejected = syncNow({ ...data, contracts: { ...data.contracts, [contractId]: c } }, ctx.now);
    expect(rejected.synced).toBe(0);
    expect(rejected.failed).toBe(1);
    expect(rejected.data.outbox[0]).toMatchObject({ status: 'failed' });
    expect(rejected.data.outbox[0]!.error).toMatch(/بصمته/);
    expect(rejected.data.server[contractId]).toBeUndefined();

    const tl = syncNow(tamperLog(data, contractId), ctx.now);
    expect(tl.failed).toBe(1);
    expect(tl.data.outbox[0]!.error).toMatch(/السجل تالف/);
  });

  it('السجل لا يُقبل إن لم يمتد من نسخة الخادم', () => {
    let { data, contractId } = seedReference(emptyData(), 'agreed');
    data = recordChange(data, contractId, 'x', true, ctx.now);
    // نسخة خادم بتاريخ مختلف عند الحدث الثاني (البذور حتمية فنغيّر التجزئة نفسها)
    const alt = structuredClone(data.contracts[contractId]!);
    alt.log[1] = { ...alt.log[1]!, hash: 'f'.repeat(64) };
    const forked = { ...data, server: { [contractId]: alt }, outbox: [{ id: 'o', contractId, at: ctx.now, summary: 's', status: 'pending' as const }] };
    const r = syncNow(forked, ctx.now);
    expect(r.failed).toBe(1);
  });
});
