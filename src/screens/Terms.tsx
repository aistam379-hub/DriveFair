import { useState } from 'react';
import { useStore } from '../app/ctx';
import { navigate, paths } from '../app/router';
import { fmtDateTime } from '../core/format';
import { shortFp } from '../core/sha256';
import type { Contract, PartyRole, Role } from '../core/types';
import { USERS } from '../core/types';
import { Banner, Btn, Card, Field, Input, Kv, Led, Num, Sec } from '../ui/atoms';
import { Icon } from '../ui/icons';
import { Shell } from '../ui/Shell';
import { Slide } from '../ui/Slide';
import { carName, ContractGuard, Money, partyName } from './common';

export function TermsScreen({ id }: { id: string }) {
  return <ContractGuard id={id} sub="terms">{(c, role) => <Terms c={c} role={role} />}</ContractGuard>;
}

function Terms({ c, role }: { c: Contract; role: Role }) {
  const store = useStore();
  const [tab, setTab] = useState(0);
  const [edit, setEdit] = useState(false);
  const party = role === 'tenant' || role === 'office' ? (role as PartyRole) : null;
  const tenant = USERS.find((u) => u.id === c.tenantId);
  const office = USERS.find((u) => u.id === c.officeId);
  const both = Boolean(c.approvals.tenant && c.approvals.office);
  const mine = party ? c.approvals[party] : undefined;
  const t = c.terms;

  const approve = () => store.run({ type: 'approveTerms', contractId: c.id }).ok;

  return (
    <Shell
      title="شروط العقد"
      sub={`${c.id} · النسخة ${t.version}`}
      back={paths.contract(c.id)}
      tabs={{ labels: ['الملخص', 'الأطراف', 'الموافقات'], active: tab, onChange: setTab }}
      foot={
        both ? (
          <Btn variant="pri" icon="go" onClick={() => navigate(paths.contract(c.id, 'handover'))}>
            متابعة إلى محضر التسليم
          </Btn>
        ) : party && !mine ? (
          <Slide key={`${t.version}-${party}`} label="اسحب للموافقة على الشروط" doneLabel="تمت الموافقة" onConfirm={approve} />
        ) : (
          <Banner kind="wait">{mine ? `وافقت. بانتظار موافقة ${party === 'tenant' ? 'المكتب' : 'المستأجر'}` : 'بانتظار موافقة الطرفين'}</Banner>
        )
      }
    >
      {tab === 0 ? (
        <>
          <Card>
            <Kv k="السيارة" v={carName(c)} />
            <Kv k="اللوحة" v={<Num>{c.vehicle.plate}</Num>} />
            <Kv k="الأجرة" v={<Money n={t.rent} />} />
            <Kv k="الوديعة" v={<Money n={t.deposit} />} />
            <Kv k="المدة" v={<><Num>{t.days}</Num> أيام</>} />
            <Kv k="التسليم" v={<Num>{fmtDateTime(t.startAt)}</Num>} />
            <Kv k="الإرجاع المتفق" v={<Num>{fmtDateTime(t.dueAt)}</Num>} />
          </Card>
          <Card>
            <div className="sec" style={{ marginBottom: 4 }}>
              ما يُخصم من الوديعة عند الإرجاع
            </div>
            <Kv k="كل ساعة تأخير كاملة" v={<Money n={t.lateFeePerHour} />} />
            <Kv k="كل ثُمن وقود ناقص" v={<Money n={t.fuelFeePerEighth} />} />
            <span className="hint">أي مبلغ متنازع عليه يُجمَّد ولا يُخصم قبل مراجعة بشرية.</span>
          </Card>
          {party === 'office' && !c.handover.lockedAt ? (
            <Btn small icon="pen" onClick={() => setEdit(true)}>
              تعديل الشروط (يلغي الموافقات)
            </Btn>
          ) : null}
        </>
      ) : null}

      {tab === 1 ? (
        <>
          <Card>
            <div className="step">
              <Icon n="office" />
              <div className="tx">
                <b>{office?.name}</b>
                <small className="mut">المكتب · يُنشئ العقد ويدّعي</small>
              </div>
            </div>
            <div className="step">
              <Icon n="user" />
              <div className="tx">
                <b>{tenant?.name}</b>
                <small className="mut">المستأجر · يوافق ويقرّ ويعترض</small>
              </div>
            </div>
          </Card>
          <Sec>فحوص الأهلية (محاكاة)</Sec>
          <Card>
            {c.checks.map((k) => (
              <div key={k.id} className="step">
                <Led tone={k.ok ? 'ok' : 'bad'}>{k.ok ? 'اجتاز' : 'لم يجتز'}</Led>
                <div className="tx">{k.label}</div>
              </div>
            ))}
          </Card>
        </>
      ) : null}

      {tab === 2 ? (
        <>
          <Banner kind={both ? 'ok' : 'wait'}>{both ? 'اعتمد الطرفان النسخة نفسها. بصمتها مختومة في السجل.' : 'لا يبدأ التسليم قبل موافقة الطرفين على النسخة نفسها.'}</Banner>
          <Card>
            {(['office', 'tenant'] as const).map((r) => {
              const a = c.approvals[r];
              return (
                <div key={r} className="step">
                  <Led tone={a ? 'ok' : 'wait'}>{a ? 'وافق' : 'بانتظار'}</Led>
                  <div className="tx">
                    <b>{partyName(r)}</b>
                    <small className="mut">{a ? <><Num>{fmtDateTime(a.at)}</Num> · بصمة <span className="fp">{shortFp(a.termsFp)}</span></> : 'لم يوافق بعد'}</small>
                  </div>
                </div>
              );
            })}
          </Card>
        </>
      ) : null}

      {edit ? <AmendSheet c={c} onClose={() => setEdit(false)} /> : null}
    </Shell>
  );
}

function AmendSheet({ c, onClose }: { c: Contract; onClose: () => void }) {
  const store = useStore();
  const [v, setV] = useState({ rent: String(c.terms.rent), deposit: String(c.terms.deposit), late: String(c.terms.lateFeePerHour), fuel: String(c.terms.fuelFeePerEighth) });
  const save = () => {
    const r = store.run({
      type: 'amendTerms',
      contractId: c.id,
      changes: { rent: Number(v.rent), deposit: Number(v.deposit), lateFeePerHour: Number(v.late), fuelFeePerEighth: Number(v.fuel) },
    });
    if (r.ok) {
      store.toast('نسخة جديدة من الشروط. يحتاج الطرفان موافقة جديدة', 'info');
      onClose();
    }
  };
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((p) => ({ ...p, [k]: e.target.value }));
  return (
    <div className="scrim end" role="presentation" onClick={onClose}>
      <div className="sheet glass" role="dialog" aria-modal="true" aria-label="تعديل الشروط" onClick={(e) => e.stopPropagation()}>
        <div className="grab" />
        <h2>تعديل الشروط</h2>
        <Banner kind="wait">أي تعديل ينشئ نسخة جديدة ويلغي الموافقات السابقة.</Banner>
        <div className="g2">
          <Field label="الأجرة">
            <Input value={v.rent} onChange={set('rent')} inputMode="numeric" dir="ltr" />
          </Field>
          <Field label="الوديعة">
            <Input value={v.deposit} onChange={set('deposit')} inputMode="numeric" dir="ltr" />
          </Field>
          <Field label="غرامة الساعة">
            <Input value={v.late} onChange={set('late')} inputMode="numeric" dir="ltr" />
          </Field>
          <Field label="تعويض الثُمن">
            <Input value={v.fuel} onChange={set('fuel')} inputMode="numeric" dir="ltr" />
          </Field>
        </div>
        <Btn variant="pri" onClick={save}>
          حفظ نسخة جديدة
        </Btn>
        <Btn onClick={onClose}>إلغاء</Btn>
      </div>
    </div>
  );
}
