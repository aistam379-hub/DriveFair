// السيناريو المرجعي للجنة (وديعة 300، رسوم 50، ادعاء 120). يُبنى بنفس الأوامر الحقيقية، لا ببيانات جاهزة،
// فكل ما في السجل والبصمات ناتج عن المحرك نفسه. الأجرة 500 افتراض منا، فلجنة التحكيم أعطت الوديعة فقط.
import { execute, SLOTS } from './contract';
import type { Command } from './contract';
import { syntheticPhoto } from './photos';
import type { AppData, Check, Stage, Terms, Vehicle } from './types';

export const REFERENCE = {
  vehicle: { model: 'Kia Cerato', plate: '482 913', year: 2019 } satisfies Vehicle,
  terms: {
    rent: 500,
    deposit: 300,
    days: 5,
    lateFeePerHour: 10,
    fuelFeePerEighth: 10,
    startAt: '2026-11-10T09:40:00',
    dueAt: '2026-11-15T09:40:00',
  } satisfies Omit<Terms, 'version'>,
  handover: { odometer: 48210, fuelEighths: 7 },
  ret: { odometer: 48790, fuelEighths: 5, returnedAt: '2026-11-15T13:05:00' },
  claim: { amount: 120, description: 'خدش عميق في الباب الأمامي الأيمن لم يكن موجوداً عند التسليم' },
  scratch: 'خدش صغير في المصد الخلفي',
  objection: { reason: 'المبلغ مبالغ فيه', note: 'الخدش صغير وسطحي ولا يستحق هذا المبلغ' },
  reply: 'الصور تظهر عمق الخدش، وكلفة الإصلاح موثّقة لدى الورشة.',
  decisionReason: 'الصور تثبت الضرر لكن التقدير مبالغ فيه، فيُقبل 80 من 120',
  tenantId: 'u-tenant',
  officeId: 'u-office',
  reviewerId: 'u-reviewer',
};

/** فحوص الأهلية في شاشة الإنشاء. كلها محاكاة، فلا ربط بجهات رسمية */
export const DEFAULT_CHECKS: Check[] = [
  { id: 'id', label: 'هوية المستأجر موثّقة (محاكاة)', ok: true },
  { id: 'license', label: 'رخصة القيادة سارية (محاكاة)', ok: true },
  { id: 'insurance', label: 'تأمين المركبة ساري (محاكاة)', ok: true },
  { id: 'free', label: 'المركبة غير مؤجرة في هذه الفترة', ok: true },
];

export type SeedStage = 'created' | 'agreed' | 'handover' | 'returned' | 'claim' | 'escalated' | 'decided' | 'closed';
export const SEED_STAGES: { key: SeedStage; label: string }[] = [
  { key: 'created', label: 'عقد جديد' },
  { key: 'agreed', label: 'بعد الاتفاق' },
  { key: 'handover', label: 'بعد التسليم' },
  { key: 'returned', label: 'بعد الإرجاع' },
  { key: 'claim', label: 'ادعاء ضرر' },
  { key: 'escalated', label: 'عند المراجع' },
  { key: 'decided', label: 'بعد القرار' },
  { key: 'closed', label: 'مغلق' },
];
const ORDER = SEED_STAGES.map((s) => s.key);

/** يبني العقد المرجعي حتى المرحلة المطلوبة. يرمي خطأ إن فشل أي أمر، فالبذور لا تتجاوز القواعد. */
export function seedReference(data: AppData, upTo: SeedStage): { data: AppData; contractId: string } {
  const stop = ORDER.indexOf(upTo);
  let cur = data;
  let cid = '';
  const step = (at: string, cmd: Command | ((id: string) => Command)): void => {
    const c = typeof cmd === 'function' ? cmd(cid) : cmd;
    const r = execute(cur, c, { now: at });
    if (!r.ok) throw new Error(`فشل بناء البذرة عند ${c.type}: ${r.error}`);
    cur = r.data;
    cid = r.contractId;
  };
  const O = REFERENCE.officeId;
  const T = REFERENCE.tenantId;
  const photos = (stage: Stage, at: string, actor: string): void => {
    SLOTS.forEach((s, k) => step(at, (id) => ({ type: 'addPhoto', actor, contractId: id, stage, slot: s.slot, content: syntheticPhoto(s.slot, stage, k + 1) })));
  };

  step('2026-11-08T10:00:00', { type: 'create', actor: O, vehicle: REFERENCE.vehicle, tenantId: T, terms: REFERENCE.terms, checks: DEFAULT_CHECKS });
  if (stop < 1) return { data: cur, contractId: cid };

  step('2026-11-08T10:20:00', (id) => ({ type: 'approveTerms', actor: T, contractId: id }));
  step('2026-11-08T10:21:00', (id) => ({ type: 'approveTerms', actor: O, contractId: id }));
  if (stop < 2) return { data: cur, contractId: cid };

  photos('handover', '2026-11-10T09:30:00', O);
  step('2026-11-10T09:36:00', (id) => ({ type: 'setReading', actor: O, contractId: id, stage: 'handover', ...REFERENCE.handover }));
  step('2026-11-10T09:37:00', (id) => ({ type: 'addScratch', actor: O, contractId: id, note: REFERENCE.scratch }));
  step('2026-11-10T09:41:00', (id) => ({ type: 'confirmProtocol', actor: T, contractId: id, stage: 'handover' }));
  step('2026-11-10T09:42:00', (id) => ({ type: 'confirmProtocol', actor: O, contractId: id, stage: 'handover' }));
  if (stop < 3) return { data: cur, contractId: cid };

  photos('return', '2026-11-15T13:06:00', O);
  step('2026-11-15T13:08:00', (id) => ({ type: 'setReading', actor: O, contractId: id, stage: 'return', ...REFERENCE.ret }));
  step('2026-11-15T13:10:00', (id) => ({ type: 'confirmProtocol', actor: T, contractId: id, stage: 'return' }));
  step('2026-11-15T13:12:00', (id) => ({ type: 'confirmProtocol', actor: O, contractId: id, stage: 'return' }));
  if (stop < 4) return { data: cur, contractId: cid };

  step('2026-11-15T13:30:00', (id) => ({ type: 'claimDamage', actor: O, contractId: id, ...REFERENCE.claim, content: syntheticPhoto('damage', 'damage', 1) }));
  step('2026-11-15T13:40:00', (id) => ({ type: 'acceptFees', actor: T, contractId: id }));
  if (stop < 5) return { data: cur, contractId: cid };

  step('2026-11-16T10:00:00', (id) => ({ type: 'object', actor: T, contractId: id, ...REFERENCE.objection }));
  step('2026-11-17T09:00:00', (id) => ({ type: 'reply', actor: O, contractId: id, note: REFERENCE.reply }));
  if (stop < 6) return { data: cur, contractId: cid };

  step('2026-11-18T11:00:00', (id) => ({ type: 'decide', actor: REFERENCE.reviewerId, contractId: id, kind: 'partial', acceptedAmount: 80, reason: REFERENCE.decisionReason }));
  if (stop < 7) return { data: cur, contractId: cid };

  step('2026-11-18T12:00:00', (id) => ({ type: 'approveSettlement', actor: T, contractId: id }));
  step('2026-11-18T12:05:00', (id) => ({ type: 'approveSettlement', actor: O, contractId: id }));
  return { data: cur, contractId: cid };
}
