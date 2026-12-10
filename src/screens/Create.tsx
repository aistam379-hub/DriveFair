import { useState } from 'react';
import { useApp, useStore, userOf } from '../app/ctx';
import { navigate, paths } from '../app/router';
import { addDays, fromInput, nowIso, toInput } from '../core/format';
import { DEFAULT_CHECKS, REFERENCE } from '../core/seed';
import { USERS } from '../core/types';
import { Banner, Btn, Card, Field, Input, Kv, Num, Select, Switch } from '../ui/atoms';
import { Shell } from '../ui/Shell';
import { Denied, Redirect } from './common';

const roundNow = (): string => nowIso().slice(0, 16) + ':00';

export function Create() {
  const store = useStore();
  const s = useApp();
  const user = userOf(s.userId);
  const ref = s.mode === 'reference';
  const [tab, setTab] = useState(0);
  const [f, setF] = useState(() => ({
    tenantId: REFERENCE.tenantId,
    model: ref ? REFERENCE.vehicle.model : '',
    plate: ref ? REFERENCE.vehicle.plate : '',
    year: ref ? String(REFERENCE.vehicle.year) : '',
    rent: ref ? String(REFERENCE.terms.rent) : '',
    deposit: ref ? String(REFERENCE.terms.deposit) : '',
    days: ref ? String(REFERENCE.terms.days) : '',
    late: ref ? String(REFERENCE.terms.lateFeePerHour) : '',
    fuel: ref ? String(REFERENCE.terms.fuelFeePerEighth) : '',
    startAt: ref ? REFERENCE.terms.startAt : roundNow(),
  }));
  const [checks, setChecks] = useState<boolean[]>(() => DEFAULT_CHECKS.map(() => ref));
  const [touched, setTouched] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }));

  if (!user) return <Redirect to="/login" />;
  if (user.role !== 'office') return <Denied contractId="-" action="create" />;

  const num = (v: string): number => (v.trim() === '' ? NaN : Number(v));
  const int = (v: string): boolean => Number.isInteger(num(v)) && num(v) > 0;
  const days = num(f.days);
  const dueAt = Number.isInteger(days) && days > 0 ? addDays(f.startAt, days) : null;
  const err = {
    model: touched && !f.model.trim() ? 'أدخل طراز السيارة' : null,
    plate: touched && !f.plate.trim() ? 'أدخل رقم اللوحة' : null,
    year: touched && !int(f.year) ? 'سنة صحيحة' : null,
    rent: touched && !int(f.rent) ? 'عدد صحيح موجب' : null,
    deposit: touched && !int(f.deposit) ? 'عدد صحيح موجب' : null,
    days: touched && !int(f.days) ? 'عدد أيام صحيح' : null,
    late: touched && !(Number.isInteger(num(f.late)) && num(f.late) >= 0) ? 'عدد صحيح (0 أو أكثر)' : null,
    fuel: touched && !(Number.isInteger(num(f.fuel)) && num(f.fuel) >= 0) ? 'عدد صحيح (0 أو أكثر)' : null,
  };
  const vehicleBad = Boolean(err.model || err.plate || err.year);
  const termsBad = Boolean(err.rent || err.deposit || err.days || err.late || err.fuel);

  const submit = () => {
    setTouched(true);
    const bad = !f.model.trim() || !f.plate.trim() || !int(f.year) || !int(f.rent) || !int(f.deposit) || !int(f.days) || !(num(f.late) >= 0 && Number.isInteger(num(f.late))) || !(num(f.fuel) >= 0 && Number.isInteger(num(f.fuel)));
    if (bad || !dueAt) {
      setTab(!f.model.trim() || !f.plate.trim() || !int(f.year) ? 0 : 1);
      store.toast('أكمل الحقول المطلوبة', 'bad');
      return;
    }
    const r = store.run({
      type: 'create',
      vehicle: { model: f.model.trim(), plate: f.plate.trim(), year: num(f.year) },
      tenantId: f.tenantId,
      terms: { rent: num(f.rent), deposit: num(f.deposit), days, lateFeePerHour: num(f.late), fuelFeePerEighth: num(f.fuel), startAt: f.startAt, dueAt },
      checks: DEFAULT_CHECKS.map((c, i) => ({ ...c, ok: checks[i] ?? false })),
    });
    if (r.ok) {
      store.toast(`أُنشئ العقد ${r.contractId}. بانتظار موافقة الطرفين`, 'ok');
      navigate(paths.contract(r.contractId, 'terms'));
    } else if (r.code === 'checks_failed') setTab(2);
  };

  return (
    <Shell
      title="عقد جديد"
      sub="المكتب ينشئ، والمستأجر يوافق"
      back="/contracts"
      tabs={{ labels: ['المركبة', 'الشروط', 'الفحص'], active: tab, onChange: setTab }}
      foot={
        <Btn variant="pri" icon="go" onClick={submit}>
          إنشاء العقد
        </Btn>
      }
    >
      {tab === 0 ? (
        <Card>
          <div className="stack" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <Field label="المستأجر">
              <Select value={f.tenantId} onChange={set('tenantId')}>
                {USERS.filter((u) => u.role === 'tenant').map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="طراز السيارة" error={err.model}>
              <Input value={f.model} onChange={set('model')} placeholder="Kia Cerato" aria-invalid={Boolean(err.model)} />
            </Field>
            <div className="g2">
              <Field label="رقم اللوحة" error={err.plate}>
                <Input value={f.plate} onChange={set('plate')} placeholder="482 913" dir="ltr" aria-invalid={Boolean(err.plate)} />
              </Field>
              <Field label="سنة الصنع" error={err.year}>
                <Input value={f.year} onChange={set('year')} inputMode="numeric" placeholder="2019" dir="ltr" aria-invalid={Boolean(err.year)} />
              </Field>
            </div>
            {vehicleBad ? null : <span className="hint">بيانات المركبة تُدخل بنفسك. لا ربط بسجلات رسمية في هذا النموذج.</span>}
          </div>
        </Card>
      ) : null}

      {tab === 1 ? (
        <>
          <Card>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="g2">
                <Field label="الأجرة (وحدة)" error={err.rent}>
                  <Input value={f.rent} onChange={set('rent')} inputMode="numeric" dir="ltr" aria-invalid={Boolean(err.rent)} />
                </Field>
                <Field label="الوديعة (وحدة)" error={err.deposit}>
                  <Input value={f.deposit} onChange={set('deposit')} inputMode="numeric" dir="ltr" aria-invalid={Boolean(err.deposit)} />
                </Field>
              </div>
              <div className="g2">
                <Field label="غرامة كل ساعة تأخير" error={err.late}>
                  <Input value={f.late} onChange={set('late')} inputMode="numeric" dir="ltr" aria-invalid={Boolean(err.late)} />
                </Field>
                <Field label="تعويض كل ثُمن وقود ناقص" error={err.fuel}>
                  <Input value={f.fuel} onChange={set('fuel')} inputMode="numeric" dir="ltr" aria-invalid={Boolean(err.fuel)} />
                </Field>
              </div>
              <div className="g2">
                <Field label="موعد التسليم">
                  <Input type="datetime-local" value={toInput(f.startAt)} onChange={(e) => setF((p) => ({ ...p, startAt: fromInput(e.target.value) }))} dir="ltr" />
                </Field>
                <Field label="المدة (أيام)" error={err.days}>
                  <Input value={f.days} onChange={set('days')} inputMode="numeric" dir="ltr" aria-invalid={Boolean(err.days)} />
                </Field>
              </div>
            </div>
          </Card>
          <Card>
            <Kv k="موعد الإرجاع المتفق" v={dueAt ? <Num>{dueAt.slice(0, 10)} {dueAt.slice(11, 16)}</Num> : '—'} />
          </Card>
          {ref && !termsBad ? <Banner kind="info">أسعار الساعة والثُمن (10 و10) افتراض منا لمطابقة رسوم اللجنة: 3 ساعات = 30 و2/8 وقود = 20. عدّلها كما تشاء.</Banner> : null}
        </>
      ) : null}

      {tab === 2 ? (
        <>
          <Banner kind="wait" icon="info">
            فحوص الأهلية محاكاة. لا ربط بالأحوال المدنية أو شركات التأمين أو الجهات الرسمية.
          </Banner>
          <Card>
            {DEFAULT_CHECKS.map((c, i) => (
              <div key={c.id} className="swrow">
                <div className="tx">
                  <b>{c.label}</b>
                </div>
                <Switch on={checks[i] ?? false} label={c.label} onChange={(v) => setChecks((p) => p.map((x, j) => (j === i ? v : x)))} />
              </div>
            ))}
          </Card>
          <span className="hint">لا يُنشأ العقد إلا إذا اجتازت كل الفحوص.</span>
        </>
      ) : null}
    </Shell>
  );
}
