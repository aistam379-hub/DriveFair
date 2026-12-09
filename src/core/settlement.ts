// حاسب الوديعة: الدالة النقية التي تنفّذ قواعد القسم 5 من المطلوب.
// الرسوم المتفق عليها = غرامة التأخير + الوقود. المتنازع عليه يُجمَّد ولا يُخصم.
// المسترد فوراً = الوديعة - الرسوم - المجمَّد. الشرط الثابت: المسترد + المخصوم = الوديعة.
import type { Contract, Reading, Terms } from './types';

export class SettlementError extends Error {
  constructor(
    public code: 'invalid_number' | 'exceeds_deposit' | 'invalid_accepted',
    message: string,
  ) {
    super(message);
  }
}

export interface Inputs {
  deposit: number;
  lateFee: number;
  fuelFee: number;
  /** المبلغ المتنازع عليه (0 إن لم يوجد ادعاء) */
  claim: number;
}

export interface Summary {
  fees: number;
  frozen: number;
  refundNow: number;
}

const isMoney = (n: number): boolean => Number.isInteger(n) && n >= 0;

export function summarize(i: Inputs): Summary {
  for (const [k, v] of Object.entries(i)) {
    if (!isMoney(v)) throw new SettlementError('invalid_number', `القيمة ${k} يجب أن تكون عدداً صحيحاً غير سالب`);
  }
  const fees = i.lateFee + i.fuelFee;
  const frozen = i.claim;
  const refundNow = i.deposit - fees - frozen;
  if (refundNow < 0) throw new SettlementError('exceeds_deposit', 'الرسوم مع المبلغ المتنازع عليه تتجاوز الوديعة');
  return { fees, frozen, refundNow };
}

export interface Final {
  refundNow: number;
  /** المسترد بعد المراجعة من المبلغ المجمَّد */
  refundAfterReview: number;
  /** ما يُخصم للمؤجّر: الرسوم + المقبول من الادعاء */
  lessor: number;
  /** إجمالي المسترد للمستأجر */
  totalRefund: number;
}

/** accepted: المقبول من الادعاء (0 رفض كامل، claim قبول كامل) */
export function finalize(i: Inputs, accepted: number): Final {
  const s = summarize(i);
  if (!Number.isInteger(accepted) || accepted < 0 || accepted > i.claim) {
    throw new SettlementError('invalid_accepted', 'المبلغ المقبول يجب أن يكون بين 0 وقيمة الادعاء');
  }
  const refundAfterReview = i.claim - accepted;
  const f: Final = {
    refundNow: s.refundNow,
    refundAfterReview,
    lessor: s.fees + accepted,
    totalRefund: s.refundNow + refundAfterReview,
  };
  if (f.totalRefund + f.lessor !== i.deposit) throw new Error('الشرط الثابت اختل: المسترد + المخصوم ≠ الوديعة');
  return f;
}

// ---------- من وقائع التسليم والإرجاع إلى الرسوم ----------

export interface Fees {
  lateHours: number;
  lateFee: number;
  fuelEighths: number;
  fuelFee: number;
}

/** كل ساعة تأخير كاملة تُحتسب (افتراض بلا مهلة سماح). كل ثُمن وقود ناقص يُحتسب. */
export function feesFromReturn(terms: Terms, handover: Reading, ret: Reading): Fees {
  const dueMs = new Date(terms.dueAt).getTime();
  const backMs = new Date(ret.returnedAt ?? terms.dueAt).getTime();
  const lateHours = Math.max(0, Math.floor((backMs - dueMs) / 3_600_000));
  const fuelEighths = Math.max(0, handover.fuelEighths - ret.fuelEighths);
  return {
    lateHours,
    lateFee: lateHours * terms.lateFeePerHour,
    fuelEighths,
    fuelFee: fuelEighths * terms.fuelFeePerEighth,
  };
}

const readingOf = (e: { content: string } | null): Reading | null => {
  if (!e) return null;
  try {
    return JSON.parse(e.content) as Reading;
  } catch {
    return null;
  }
};
export const handoverReading = (c: Contract): Reading | null => readingOf(c.handover.reading);
export const returnReading = (c: Contract): Reading | null => readingOf(c.ret.reading);

export interface ContractSettlement {
  ready: boolean;
  fees: Fees | null;
  summary: Summary | null;
  final: Final | null;
  error: string | null;
}

/** حساب حالة العقد الحالية من أدلته. لا يقرأ أي رقم ثابت. */
export function settlementOf(c: Contract): ContractSettlement {
  const h = handoverReading(c);
  const r = returnReading(c);
  if (!h || !r) return { ready: false, fees: null, summary: null, final: null, error: null };
  const fees = feesFromReturn(c.terms, h, r);
  const inputs: Inputs = {
    deposit: c.terms.deposit,
    lateFee: fees.lateFee,
    fuelFee: fees.fuelFee,
    claim: c.claim?.amount ?? 0,
  };
  try {
    const summary = summarize(inputs);
    // بلا ادعاء لا حاجة لقرار: النتيجة النهائية معروفة (لا شيء مقبول). مع ادعاء تنتظر القرار.
    const accepted = c.decision ? c.decision.acceptedAmount : c.claim ? null : 0;
    const final = accepted === null ? null : finalize(inputs, accepted);
    return { ready: true, fees, summary, final, error: null };
  } catch (e) {
    return { ready: true, fees, summary: null, final: null, error: e instanceof Error ? e.message : String(e) };
  }
}

/** النتائج المحتملة للمراجعة، تُعرض قبل القرار */
export function outcomesOf(c: Contract): { reject: Final; partial: Final | null; full: Final } | null {
  const s = settlementOf(c);
  if (!s.fees || !s.summary || !c.claim) return null;
  const i: Inputs = { deposit: c.terms.deposit, lateFee: s.fees.lateFee, fuelFee: s.fees.fuelFee, claim: c.claim.amount };
  const half = Math.round((c.claim.amount * 2) / 3);
  return {
    reject: finalize(i, 0),
    partial: half > 0 && half < c.claim.amount ? finalize(i, half) : null,
    full: finalize(i, c.claim.amount),
  };
}
