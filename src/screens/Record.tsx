import { useState } from 'react';
import { useStore } from '../app/ctx';
import { navigate, paths } from '../app/router';
import { verifyContract } from '../core/contract';
import { fmtDateTime } from '../core/format';
import { settlementOf } from '../core/settlement';
import { shortFp } from '../core/sha256';
import type { Contract, PartyRole, Role } from '../core/types';
import { REVIEWER_ID } from '../core/types';
import { Banner, Btn, Card, Kv, Led, Num, Seal } from '../ui/atoms';
import { Shell } from '../ui/Shell';
import { Slide } from '../ui/Slide';
import { carName, ContractGuard, LockedNote, Money, NextFoot, partyName } from './common';

export function RecordScreen({ id }: { id: string }) {
  return <ContractGuard id={id} sub="record">{(c, role) => <Record c={c} role={role} />}</ContractGuard>;
}

function Record({ c, role }: { c: Contract; role: Role }) {
  const store = useStore();
  const [tab, setTab] = useState(0);
  const s = settlementOf(c);
  const party = role === 'tenant' || role === 'office' ? (role as PartyRole) : null;
  const v = verifyContract(c);
  const back = role === 'reviewer' ? paths.case(c.id) : paths.contract(c.id);
  const approve = () => store.run({ type: 'approveSettlement', contractId: c.id }).ok;

  if (!s.final || !s.summary || !s.fees) {
    return (
      <Shell title="محضر التسوية" sub={`${carName(c)} · ${c.id}`} back={back} foot={<NextFoot c={c} role={role} />}>
        <LockedNote title="المحضر يُنشأ بعد حسم التسوية" sub={c.claim && !c.decision ? 'بانتظار قرار المراجع أو موافقة المستأجر على الادعاء.' : 'أقرّ المستأجر الرسوم ليكتمل الاحتساب.'} />
      </Shell>
    );
  }

  const f = s.final;
  const accepted = c.decision?.acceptedAmount ?? 0;
  const foot = c.closedAt ? (
    <Banner kind="ok" sub="لا يقبل العقد تعديلاً بعد الآن.">
      أُغلق العقد بختم المحضر
    </Banner>
  ) : party && c.feesAcceptedAt && !c.settlementApprovals[party] ? (
    <Slide key={`rec-${Object.keys(c.settlementApprovals).length}`} label="اسحب للموافقة على المحضر" doneLabel="وافقت على المحضر" onConfirm={approve} />
  ) : party && c.feesAcceptedAt ? (
    <Banner kind="wait">وافقت. بانتظار موافقة {partyName(party === 'tenant' ? 'office' : 'tenant')}</Banner>
  ) : (
    <NextFoot c={c} role={role} />
  );

  return (
    <Shell title="محضر التسوية" sub={`${carName(c)} · ${c.id}`} back={back} tabs={{ labels: ['المحضر', 'الأختام'], active: tab, onChange: setTab }} foot={foot}>
      {tab === 0 ? (
        <>
          <Card>
            <div className="sealrow">
              <Seal hash={c.recordSeal} />
              <div className="tx">
                <b>{c.closedAt ? 'محضر موثّق ومغلق' : 'محضر بانتظار الموافقة'}</b>
                <small>{c.closedAt ? <Num>{fmtDateTime(c.closedAt)}</Num> : 'يُختم بموافقة الطرفين'}</small>
              </div>
            </div>
          </Card>
          <Card>
            <Kv k="الوديعة" v={<Money n={c.terms.deposit} />} />
            <Kv k="رسوم التأخير" v={<Money n={s.fees.lateFee} />} />
            <Kv k="رسوم الوقود" v={<Money n={s.fees.fuelFee} />} />
            <Kv k={c.claim ? `المقبول من ادعاء ${c.claim.amount}` : 'ادعاء الضرر'} v={<Money n={accepted} />} />
            <Kv k="يُعاد للمستأجر" v={<Money n={f.totalRefund} />} color="var(--ok)" />
            <Kv k="يُخصم للمكتب" v={<Money n={f.lessor} />} />
          </Card>
          {c.decision ? (
            <Card>
              <div className="sec" style={{ marginBottom: 6 }}>
                {c.decision.by === REVIEWER_ID ? 'قرار المراجع البشري' : 'موافقة المستأجر على الادعاء'}
              </div>
              <Kv k="القرار" v={c.decision.kind === 'reject' ? 'رفض الادعاء' : c.decision.kind === 'full' ? 'قبول كامل' : `قبول جزئي ${c.decision.acceptedAmount}`} />
              <Kv k="الوقت" v={<Num>{fmtDateTime(c.decision.at)}</Num>} />
              <p style={{ marginTop: 6 }}>{c.decision.reason}</p>
            </Card>
          ) : null}
          <Card>
            {(['tenant', 'office'] as const).map((r) => (
              <div key={r} className="step">
                <Led tone={c.settlementApprovals[r] ? 'ok' : 'wait'}>{c.settlementApprovals[r] ? 'وافق' : 'بانتظار'}</Led>
                <div className="tx">
                  <b>{partyName(r)}</b>
                  {c.settlementApprovals[r] ? (
                    <small className="mut">
                      <Num>{fmtDateTime(c.settlementApprovals[r] as string)}</Num>
                    </small>
                  ) : null}
                </div>
              </div>
            ))}
          </Card>
        </>
      ) : (
        <>
          <Banner kind={v.allOk ? 'ok' : 'bad'}>{v.allOk ? 'كل الأختام والأدلة والسجل سليمة' : 'اكتُشف تغيير. راجع الأدلة'}</Banner>
          <Card>
            {(
              [
                ['ختم محضر التسليم', c.handover.seal, v.seals.handover],
                ['ختم محضر الإرجاع', c.ret.seal, v.seals.ret],
                ['ختم المحضر النهائي', c.recordSeal, v.seals.record],
              ] as const
            ).map(([label, hash, ok]) => (
              <div key={label} className="step">
                {ok === null ? <Led tone="off">لم يُختم</Led> : <Led tone={ok ? 'ok' : 'bad'}>{ok ? 'سليم' : 'غير مطابق'}</Led>}
                <div className="tx">
                  <b>{label}</b>
                  {hash ? <small className="fp">{shortFp(hash)}</small> : null}
                </div>
              </div>
            ))}
          </Card>
          <Btn icon="cmp" onClick={() => navigate(paths.contract(c.id, 'compare'))}>
            فتح الأدلة والسلامة
          </Btn>
        </>
      )}
    </Shell>
  );
}
