import { useState } from 'react';
import { useApp, useStore } from '../app/ctx';
import { navigate, paths } from '../app/router';
import { verifyContract } from '../core/contract';
import { fmtDateTime } from '../core/format';
import { outcomesOf, settlementOf } from '../core/settlement';
import type { Contract, DecisionKind, Role } from '../core/types';
import { Banner, Btn, Card, Field, Input, Kv, Led, Num, Opt, Textarea } from '../ui/atoms';
import { Shell } from '../ui/Shell';
import { Slide } from '../ui/Slide';
import { carName, ContractGuard, Money } from './common';
import { PhotoPairs, ReadingsCompare } from './Compare';
import { Statements } from './Dispute';

export function CaseFileScreen({ id }: { id: string }) {
  return <ContractGuard id={id} sub="hub" allow="case">{(c, role) => <CaseFile c={c} role={role} />}</ContractGuard>;
}

function CaseFile({ c, role }: { c: Contract; role: Role }) {
  const store = useStore();
  const { mode } = useApp();
  const [tab, setTab] = useState(0);
  const s = settlementOf(c);
  const out = outcomesOf(c);
  const v = verifyContract(c);
  const bad = new Set(v.evidence.filter((e) => !e.ok).map((e) => e.id));
  const claim = c.claim?.amount ?? 0;
  const defaultPartial = out?.partial ? out.partial.lessor - (s.fees?.lateFee ?? 0) - (s.fees?.fuelFee ?? 0) : 0;
  const [kind, setKind] = useState<DecisionKind | null>(null);
  const [amount, setAmount] = useState(mode === 'reference' ? String(defaultPartial) : '');
  const [reason, setReason] = useState('');
  const amt = Number(amount);
  const partialOk = Number.isInteger(amt) && amt > 0 && amt < claim;
  const ready = kind !== null && reason.trim().length >= 3 && (kind !== 'partial' || partialOk);

  const decide = () => {
    if (!kind) return false;
    const r = store.run({ type: 'decide', contractId: c.id, kind, acceptedAmount: kind === 'partial' ? amt : kind === 'full' ? claim : 0, reason });
    if (r.ok) store.toast('نُفّذ القرار. ينتظر موافقة الطرفين على المحضر', 'ok');
    return r.ok;
  };

  if (role !== 'reviewer' || !c.claim || !s.fees || !s.summary) return null;

  const preview = (k: DecisionKind): string => {
    if (!out) return '';
    if (k === 'reject') return `يُعاد ${out.reject.totalRefund} · يُخصم ${out.reject.lessor}`;
    if (k === 'full') return `يُعاد ${out.full.totalRefund} · يُخصم ${out.full.lessor}`;
    return partialOk ? `يُعاد ${s.summary!.refundNow + (claim - amt)} · يُخصم ${s.summary!.fees + amt}` : '';
  };

  return (
    <Shell
      title="حزمة القضية"
      sub={`${carName(c)} · ${c.id}`}
      back="/cases"
      tabs={{ labels: ['الملخص', 'الأدلة', 'الأقوال', 'القرار'], active: tab, onChange: setTab }}
      foot={
        c.decision ? (
          <Btn variant="pri" icon="go" onClick={() => navigate(paths.contract(c.id, 'record'))}>
            عرض محضر التسوية
          </Btn>
        ) : tab === 3 ? (
          <Slide key={`${kind}`} label="اسحب لتنفيذ القرار" doneLabel="نُفّذ القرار" onConfirm={decide} disabled={!ready} />
        ) : (
          <Btn variant="pri" icon="go" onClick={() => setTab(3)}>
            إلى القرار
          </Btn>
        )
      }
    >
      {tab === 0 ? (
        <>
          <Banner kind={c.decision ? 'ok' : 'wait'} icon="scale" sub={c.escalationReason === 'no-response' ? 'أُحيلت بما هو متاح لانقضاء المهلة.' : 'أُحيلت بعد رد المكتب على الاعتراض.'}>
            {c.decision ? 'تم القرار' : 'بانتظار قرارك'}
          </Banner>
          <Card>
            <Kv k="الوديعة" v={<Money n={c.terms.deposit} />} />
            <Kv k="رسوم متفق عليها" v={<Money n={s.summary.fees} />} />
            <Kv k="المبلغ المتنازع عليه" v={<Money n={s.summary.frozen} />} color="var(--info)" />
            <Kv k="يُعاد الآن بلا نزاع" v={<Money n={s.summary.refundNow} />} color="var(--ok)" />
          </Card>
          <Card>
            <div className="step">
              <Led tone={v.allOk ? 'ok' : 'bad'}>{v.allOk ? 'الأدلة سليمة' : 'تغيّر في الأدلة'}</Led>
              <div className="tx">{v.allOk ? 'لم يتغير أي دليل منذ التقاطه.' : 'بعض الأدلة لا يطابق بصمته. انظر تبويب الأدلة.'}</div>
            </div>
          </Card>
        </>
      ) : null}

      {tab === 1 ? (
        <>
          <ReadingsCompare c={c} />
          <PhotoPairs c={c} bad={bad} />
        </>
      ) : null}

      {tab === 2 ? <Statements c={c} /> : null}

      {tab === 3 ? (
        c.decision ? (
          <>
            <Banner kind="ok" sub={c.decision.reason}>
              قرارك: {c.decision.kind === 'reject' ? 'رفض الادعاء' : c.decision.kind === 'full' ? 'قبول كامل' : `قبول جزئي ${c.decision.acceptedAmount}`}
            </Banner>
            <Card>
              <Kv k="الوقت" v={<Num>{fmtDateTime(c.decision.at)}</Num>} />
              <Kv k="يُعاد للمستأجر" v={<Money n={s.final?.totalRefund ?? 0} />} />
              <Kv k="يُخصم للمكتب" v={<Money n={s.final?.lessor ?? 0} />} />
            </Card>
          </>
        ) : (
          <>
            <div role="radiogroup" aria-label="القرار" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <Opt on={kind === 'reject'} title="رفض الادعاء" sub={preview('reject')} onClick={() => setKind('reject')} />
              <Opt on={kind === 'partial'} title="قبول جزئي" sub={preview('partial') || 'حدّد المبلغ المقبول'} onClick={() => setKind('partial')} />
              <Opt on={kind === 'full'} title="قبول كامل" sub={preview('full')} onClick={() => setKind('full')} />
            </div>
            {kind === 'partial' ? (
              <Card>
                <Field label={`المبلغ المقبول (1 إلى ${claim - 1})`} error={amount.trim() !== '' && !partialOk ? `بين 1 و${claim - 1}` : null}>
                  <Input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="numeric" dir="ltr" aria-invalid={amount.trim() !== '' && !partialOk} />
                </Field>
              </Card>
            ) : null}
            <Card>
              <Field label="التسبيب المكتوب (إلزامي)" hint="يظهر للطرفين في محضر التسوية.">
                <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="على ماذا بنيت القرار؟" aria-invalid={kind !== null && reason.trim().length < 3} />
              </Field>
            </Card>
            <span className="hint">لا يُنفَّذ القرار دون تسبيب. المراجع لا يعدّل الأدلة ولا يوافق نيابة عن الطرفين.</span>
          </>
        )
      ) : null}
    </Shell>
  );
}
