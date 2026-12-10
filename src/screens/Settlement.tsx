import { useState } from 'react';
import { useApp, useStore } from '../app/ctx';
import { navigate, paths } from '../app/router';
import { fmtDateTime } from '../core/format';
import { handoverReading, outcomesOf, returnReading, settlementOf } from '../core/settlement';
import type { Contract, Role } from '../core/types';
import { Banner, Btn, Card, Kv, Led, Num, Stat } from '../ui/atoms';
import { Shell } from '../ui/Shell';
import { Slide } from '../ui/Slide';
import { carName, ContractGuard, LockedNote, Money, NextFoot } from './common';

export function SettlementScreen({ id }: { id: string }) {
  return <ContractGuard id={id} sub="settlement">{(c, role) => <Settlement c={c} role={role} />}</ContractGuard>;
}

const C_FEE = 'var(--mute)';
const C_FRZ = 'var(--info)';
const C_REF = 'var(--ok)';

function Settlement({ c, role }: { c: Contract; role: Role }) {
  const store = useStore();
  const { mode } = useApp();
  const [tab, setTab] = useState(0);
  const s = settlementOf(c);
  const out = outcomesOf(c);
  const dep = c.terms.deposit;
  const acceptFees = () => store.run({ type: 'acceptFees', contractId: c.id }).ok;

  const foot =
    s.summary && role === 'tenant' && !c.feesAcceptedAt ? (
      <Slide label={`اسحب لإقرار الرسوم (${s.summary.fees})`} doneLabel="أُقرّت الرسوم" onConfirm={acceptFees} />
    ) : role === 'office' && !c.claim && !c.feesAcceptedAt && s.summary ? (
      <Btn variant="pri" icon="go" onClick={() => navigate(paths.contract(c.id, 'dispute'))}>
        ادّعاء ضرر (اختياري)
      </Btn>
    ) : (
      <NextFoot c={c} role={role} />
    );

  if (!s.ready || !s.summary || !s.fees) {
    return (
      <Shell title="كشف التسوية" sub={`${carName(c)} · ${c.id}`} back={paths.contract(c.id)}>
        <LockedNote title="الاحتساب بعد قفل محضر الإرجاع" sub={s.error ?? 'تُحسب الرسوم من وقائع محضري التسليم والإرجاع، لا من أرقام مُدخلة.'} to={paths.contract(c.id, c.handover.lockedAt ? 'return' : 'handover')} cta="إلى المحضر" />
      </Shell>
    );
  }

  const { fees, frozen, refundNow } = s.summary;
  const pct = (n: number) => (dep ? (n / dep) * 100 : 0);
  const h = handoverReading(c);
  const r = returnReading(c);
  const claimAmt = c.claim?.amount ?? 0;
  const rows = out
    ? [
        { label: 'رفض الادعاء', f: out.reject, accepted: 0 },
        ...(out.partial ? [{ label: `قبول ${out.partial.lessor - fees} من ${claimAmt}`, f: out.partial, accepted: out.partial.lessor - fees }] : []),
        { label: 'قبول كامل', f: out.full, accepted: claimAmt },
      ]
    : [];

  return (
    <Shell title="كشف التسوية" sub={`${carName(c)} · ${c.id}`} back={paths.contract(c.id)} tabs={{ labels: ['الكشف', 'الاحتساب', 'النتائج'], active: tab, onChange: setTab }} foot={foot}>
      {tab === 0 ? (
        <>
          <Card className="hero">
            <div className="hrow">
              <span className="sec" style={{ flex: 1 }}>
                توزيع الوديعة <Num>{dep}</Num>
              </span>
              {c.closedAt ? <Led>مغلق</Led> : c.feesAcceptedAt ? <Led tone="ok">الرسوم مُقرّة</Led> : <Led tone="wait">بانتظار إقرار الرسوم</Led>}
            </div>
            <div className="split" role="img" aria-label={`رسوم ${fees} ومجمَّد ${frozen} ومُعاد ${refundNow}`}>
              <i className="s1" style={{ flex: Math.max(fees, 0.0001) }} />
              <i className="s2" style={{ flex: Math.max(frozen, 0.0001) }} />
              <i className="s3" style={{ flex: Math.max(refundNow, 0.0001) }} />
            </div>
            <div className="legend">
              <span>
                <i style={{ ['--c' as string]: '#c7cbd3' }} />
                رسوم متفق عليها
              </span>
              <span>
                <i style={{ ['--c' as string]: '#8db4ff' }} />
                مجمَّد
              </span>
              <span>
                <i style={{ ['--c' as string]: '#6fd39a' }} />
                يُعاد الآن
              </span>
            </div>
          </Card>
          <div className="g2">
            <Stat icon="money" title="الوديعة" sub="المحجوزة عند التسليم" val={dep} pct={100} />
            <Stat icon="clock" title="رسوم" sub={`تأخير ${s.fees.lateFee} + وقود ${s.fees.fuelFee}`} val={fees} color={C_FEE} pct={pct(fees)} />
            <Stat icon="lock" title="مجمَّد" sub="متنازع عليه، لا يُخصم" val={frozen} color={C_FRZ} pct={pct(frozen)} />
            <Stat icon="check" title="يُعاد الآن" sub="الوديعة − الرسوم − المجمَّد" val={refundNow} color={C_REF} pct={pct(refundNow)} />
          </div>
          {s.final ? (
            <Banner kind="ok" sub={`يُعاد للمستأجر ${s.final.totalRefund} ويُخصم للمكتب ${s.final.lessor}`}>
              النتيجة النهائية محسومة
            </Banner>
          ) : c.claim ? (
            <Banner kind="wait" icon="lock" sub="لا يُخصم شيء من المجمَّد إلا بقرار بشري مسبَّب.">
              {frozen} وحدة مجمَّدة بانتظار الحسم
            </Banner>
          ) : null}
        </>
      ) : null}

      {tab === 1 ? (
        <>
          <Card>
            <div className="sec" style={{ marginBottom: 4 }}>
              غرامة التأخير
            </div>
            <Kv k="الإرجاع المتفق" v={<Num>{fmtDateTime(c.terms.dueAt)}</Num>} />
            <Kv k="الإرجاع الفعلي" v={r?.returnedAt ? <Num>{fmtDateTime(r.returnedAt)}</Num> : '—'} />
            <Kv k="ساعات كاملة" v={<Num>{s.fees.lateHours}</Num>} />
            <Kv k={<>× سعر الساعة</>} v={<Money n={c.terms.lateFeePerHour} />} />
            <Kv k="الغرامة" v={<Money n={s.fees.lateFee} />} />
          </Card>
          <Card>
            <div className="sec" style={{ marginBottom: 4 }}>
              الوقود
            </div>
            <Kv k="عند التسليم" v={<><Num>{h?.fuelEighths ?? '—'}</Num>/8</>} />
            <Kv k="عند الإرجاع" v={<><Num>{r?.fuelEighths ?? '—'}</Num>/8</>} />
            <Kv k="أثمان ناقصة" v={<Num>{s.fees.fuelEighths}</Num>} />
            <Kv k="× سعر الثُمن" v={<Money n={c.terms.fuelFeePerEighth} />} />
            <Kv k="التعويض" v={<Money n={s.fees.fuelFee} />} />
          </Card>
          <span className="hint">
            الحساب آلي من محضري التسليم والإرجاع المقفلين وشروط العقد. لا تُحسب ساعة جزئية ولا توجد مهلة سماح، وهما افتراضان للنموذج.
            {mode === 'reference' ? ' أسعار 10 و10 افتراض منا لمطابقة رسوم اللجنة (30 و20).' : ''}
          </span>
        </>
      ) : null}

      {tab === 2 ? (
        <>
          {out ? (
            <Card>
              <div className="sec" style={{ marginBottom: 8 }}>
                نتائج المراجعة المحتملة (ادعاء {c.claim?.amount})
              </div>
              <div className="out" role="table" aria-label="نتائج المراجعة">
                <span className="h">النتيجة</span>
                <span className="h">يُعاد</span>
                <span className="h">يُخصم</span>
                {rows.map((row) => (
                  <div key={row.label} style={{ display: 'contents' }}>
                    <span className={c.decision && c.decision.acceptedAmount === row.accepted ? 'cur' : ''}>{row.label}</span>
                    <b>
                      <Num>{row.f.totalRefund}</Num>
                    </b>
                    <b>
                      <Num>{row.f.lessor}</Num>
                    </b>
                  </div>
                ))}
              </div>
              <span className="hint" style={{ display: 'block', marginTop: 8 }}>
                في كل الحالات: المُعاد + المخصوم = الوديعة ({dep}).
              </span>
            </Card>
          ) : (
            <Banner kind="info" sub={`يُعاد ${s.final?.totalRefund ?? refundNow} للمستأجر عند موافقة الطرفين على المحضر.`}>
              لا ادعاء ضرر على هذا العقد
            </Banner>
          )}
        </>
      ) : null}
    </Shell>
  );
}
