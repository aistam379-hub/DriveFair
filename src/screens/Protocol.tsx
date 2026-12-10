import { useRef, useState } from 'react';
import { useApp, useStore } from '../app/ctx';
import { navigate, paths } from '../app/router';
import { SLOTS } from '../core/contract';
import { fromInput, fmtDateTime, nowIso, toInput } from '../core/format';
import { resizeImage, syntheticPhoto } from '../core/photos';
import { REFERENCE } from '../core/seed';
import { handoverReading, returnReading } from '../core/settlement';
import { shortFp } from '../core/sha256';
import type { Contract, PartyRole, Role, Stage } from '../core/types';
import { Banner, Btn, Card, Field, FuelGauge, Input, Kv, Led, Num, Photo, Seal, Sec, Textarea } from '../ui/atoms';
import { Icon } from '../ui/icons';
import { Shell } from '../ui/Shell';
import { Slide } from '../ui/Slide';
import { ContractGuard, LockedNote, NextFoot, partyName } from './common';

export function ProtocolScreen({ id, stage }: { id: string; stage: Stage }) {
  return <ContractGuard id={id} sub={stage}>{(c, role) => <Protocol c={c} role={role} stage={stage} />}</ContractGuard>;
}

function Protocol({ c, role, stage }: { c: Contract; role: Role; stage: Stage }) {
  const store = useStore();
  const { mode } = useApp();
  const ref = mode === 'reference';
  const handover = stage === 'handover';
  const p = handover ? c.handover : c.ret;
  const party = role === 'tenant' || role === 'office' ? (role as PartyRole) : null;
  const names = handover ? ['الصور', 'القراءات', 'الخدوش', 'التأكيد'] : ['الصور', 'القراءات', 'التأكيد'];
  const [tab, setTab] = useState(0);
  const [sheet, setSheet] = useState<string | null>(null);
  const existing = handover ? handoverReading(c) : returnReading(c);
  const R = handover ? REFERENCE.handover : REFERENCE.ret;
  const [odo, setOdo] = useState(existing ? String(existing.odometer) : ref ? String(R.odometer) : '');
  const [fuel, setFuel] = useState<number | null>(existing ? existing.fuelEighths : ref ? R.fuelEighths : null);
  const [returnedAt, setReturnedAt] = useState(existing?.returnedAt ?? (ref ? REFERENCE.ret.returnedAt : nowIso()));
  const [note, setNote] = useState(ref ? REFERENCE.scratch : '');
  const fileRef = useRef<HTMLInputElement>(null);
  const pending = useRef('');

  const agreed = Boolean(c.approvals.tenant && c.approvals.office);
  const locked = Boolean(p.lockedAt);
  const photoBy = (slot: string) => p.photos.find((e) => e.slot === slot) ?? null;
  const ready = p.photos.length === SLOTS.length && Boolean(p.reading);
  const title = handover ? 'محضر التسليم' : 'محضر الإرجاع';
  const tabName = names[tab];

  const gate =
    !agreed ? (
      <LockedNote title="لا محضر قبل موافقة الطرفين" sub="يبدأ التسليم بعد أن يوافق المستأجر والمكتب على النسخة نفسها من الشروط." to={paths.contract(c.id, 'terms')} cta="إلى الشروط" />
    ) : !handover && !c.handover.lockedAt ? (
      <LockedNote title="لا إرجاع قبل قفل محضر التسليم" sub="يُقفل محضر التسليم عندما يؤكده الطرفان." to={paths.contract(c.id, 'handover')} cta="إلى محضر التسليم" />
    ) : null;

  const put = (slot: string, content: string): boolean => {
    const r = store.run({ type: 'addPhoto', contractId: c.id, stage, slot, content });
    if (r.ok) setSheet(null);
    return r.ok;
  };
  const demoPhoto = (slot: string) => put(slot, syntheticPhoto(slot, stage, 1 + Math.floor(Math.random() * 8)));
  const fillAll = () => SLOTS.filter((s) => !photoBy(s.slot)).forEach((s) => put(s.slot, syntheticPhoto(s.slot, stage, 1 + Math.floor(Math.random() * 8))));
  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      put(pending.current, await resizeImage(f));
    } catch (err) {
      store.toast(err instanceof Error ? err.message : 'تعذر قراءة الصورة', 'bad');
    }
  };

  const saveReading = () => {
    const o = Number(odo);
    if (odo.trim() === '' || !Number.isInteger(o) || o < 0) return store.toast('أدخل قراءة العدّاد (عدد صحيح)', 'bad');
    if (fuel === null) return store.toast('اختر مستوى الوقود', 'bad');
    const r = store.run({ type: 'setReading', contractId: c.id, stage, odometer: o, fuelEighths: fuel, returnedAt: handover ? undefined : returnedAt });
    if (r.ok) store.toast('حُفظت القراءة وبصمتها', 'ok');
  };
  const addScratch = () => {
    const r = store.run({ type: 'addScratch', contractId: c.id, note });
    if (r.ok) {
      setNote('');
      store.toast('سُجّل الخدش الموجود مسبقاً', 'ok');
    }
  };
  const confirm = () => store.run({ type: 'confirmProtocol', contractId: c.id, stage }).ok;

  const other = party === 'tenant' ? 'office' : 'tenant';
  const foot = !agreed || (!handover && !c.handover.lockedAt) ? null : locked ? (
    <NextFoot c={c} role={role} />
  ) : party && !p.confirmed[party] ? (
    <Slide key={`${stage}-${party}-${Object.keys(p.confirmed).length}`} label={`اسحب لتأكيد ${title}`} doneLabel="تم التأكيد" onConfirm={confirm} disabled={!ready} />
  ) : (
    <Banner kind="wait">{party ? `أكّدت. بانتظار تأكيد ${partyName(other)}` : 'بانتظار تأكيد الطرفين'}</Banner>
  );

  return (
    <Shell title={title} sub={`${c.id} · ${locked ? 'مقفل' : 'مفتوح للتوثيق'}`} back={paths.contract(c.id)} tabs={gate ? undefined : { labels: names, active: tab, onChange: setTab }} foot={foot}>
      {gate}

      {!gate && tabName === 'الصور' ? (
        <>
          {locked ? (
            <Banner kind="ok" sub="الصور مقفلة ببصماتها. لا تعديل بعد التأكيد.">
              أُقفل المحضر
            </Banner>
          ) : (
            <Banner kind="info" icon="camera" sub="كل صورة تُجزَّأ ببصمة SHA-256 لحظة التقاطها. أي تعديل لاحق على الصورة يُكتشف.">
              صوّر السيارة من الجوانب الأربعة
            </Banner>
          )}
          <div className="g2">
            {SLOTS.map((s) => (
              <Photo key={s.slot} ev={photoBy(s.slot)} tag={s.label} onClick={locked ? undefined : () => setSheet(s.slot)} />
            ))}
          </div>
          {ref && !locked ? (
            <Btn small icon="camera" onClick={fillAll} disabled={p.photos.length === SLOTS.length}>
              ملء الزوايا الأربع بصور تجريبية
            </Btn>
          ) : null}
        </>
      ) : null}

      {!gate && tabName === 'القراءات' ? (
        <>
          {!handover && handoverReading(c) ? (
            <Card>
              <Kv k="عدّاد التسليم" v={<Num>{handoverReading(c)?.odometer}</Num>} />
              <Kv k="وقود التسليم" v={<><Num>{handoverReading(c)?.fuelEighths}</Num>/8</>} />
              <Kv k="الإرجاع المتفق" v={<Num>{fmtDateTime(c.terms.dueAt)}</Num>} />
            </Card>
          ) : null}
          <Card>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <Field label="قراءة العدّاد (كم)">
                <Input value={odo} onChange={(e) => setOdo(e.target.value)} inputMode="numeric" dir="ltr" disabled={locked} />
              </Field>
              <div className="lab">
                مستوى الوقود (من 8)
                <FuelGauge value={fuel} onChange={setFuel} disabled={locked} />
              </div>
              {!handover ? (
                <Field label="وقت الإرجاع الفعلي" hint="منه تُحسب ساعات التأخير تلقائياً">
                  <Input type="datetime-local" value={toInput(returnedAt)} onChange={(e) => setReturnedAt(fromInput(e.target.value))} dir="ltr" disabled={locked} />
                </Field>
              ) : null}
              {!locked ? (
                <Btn variant="pri" icon="check" onClick={saveReading}>
                  حفظ القراءة
                </Btn>
              ) : null}
            </div>
          </Card>
          {p.reading ? (
            <Card>
              <div className="step">
                <Led>محفوظة</Led>
                <div className="tx">
                  <small className="mut">
                    بصمة <span className="fp">{shortFp(p.reading.fp)}</span> · <Num>{fmtDateTime(p.reading.at)}</Num>
                  </small>
                </div>
              </div>
            </Card>
          ) : null}
        </>
      ) : null}

      {!gate && tabName === 'الخدوش' ? (
        <>
          <Banner kind="info" icon="info">
            سجّل أي خدش أو ضرر موجود قبل التسليم حتى لا يُنسب للمستأجر لاحقاً.
          </Banner>
          {p.scratches.length ? (
            <Card>
              {p.scratches.map((e) => (
                <div key={e.id} className="lg">
                  <Led icon="pen">مسجّل</Led>
                  <div className="tx">
                    <b>{e.label}</b>
                    <small>
                      <span className="fp">{shortFp(e.fp)}</span>
                    </small>
                  </div>
                </div>
              ))}
            </Card>
          ) : null}
          {!locked ? (
            <Card>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <Field label="وصف الخدش">
                  <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="مثال: خدش صغير في المصد الخلفي" />
                </Field>
                <Btn icon="plus" onClick={addScratch} disabled={!note.trim()}>
                  إضافة خدش
                </Btn>
              </div>
            </Card>
          ) : null}
        </>
      ) : null}

      {!gate && tabName === 'التأكيد' ? (
        <>
          {locked ? (
            <Card>
              <div className="sealrow">
                <Seal hash={p.seal} />
                <div className="tx">
                  <b>أُقفل {title}</b>
                  <small>
                    <Num>{fmtDateTime(p.lockedAt as string)}</Num>
                  </small>
                  <small>الختم يجمع بصمات الصور والقراءة وتأكيد الطرفين.</small>
                </div>
              </div>
            </Card>
          ) : null}
          <Sec>الجاهزية</Sec>
          <Card>
            <div className="step">
              <Led tone={p.photos.length === SLOTS.length ? 'ok' : 'wait'}>{p.photos.length === SLOTS.length ? 'مكتملة' : 'ناقصة'}</Led>
              <div className="tx">
                الصور الأربع (<Num>{p.photos.length}</Num>/4)
              </div>
            </div>
            <div className="step">
              <Led tone={p.reading ? 'ok' : 'wait'}>{p.reading ? 'محفوظة' : 'ناقصة'}</Led>
              <div className="tx">العدّاد والوقود</div>
            </div>
            {handover ? (
              <div className="step">
                <Led tone="off" icon="pen">
                  <Num>{p.scratches.length}</Num>
                </Led>
                <div className="tx">خدوش مسجّلة مسبقاً</div>
              </div>
            ) : null}
          </Card>
          <Sec>تأكيد الطرفين</Sec>
          <Card>
            {(['office', 'tenant'] as const).map((r) => (
              <div key={r} className="step">
                <Led tone={p.confirmed[r] ? 'ok' : 'wait'}>{p.confirmed[r] ? 'أكّد' : 'بانتظار'}</Led>
                <div className="tx">
                  <b>{partyName(r)}</b>
                  {p.confirmed[r] ? (
                    <small className="mut">
                      <Num>{fmtDateTime(p.confirmed[r] as string)}</Num>
                    </small>
                  ) : null}
                </div>
              </div>
            ))}
          </Card>
          <span className="hint">أي تعديل على الصور أو القراءة قبل القفل يلغي التأكيدات السابقة، فلا يؤكد أحد شيئاً لم يره.</span>
          {locked && !handover ? (
            <div className="g2">
              <Btn small icon="cmp" onClick={() => navigate(paths.contract(c.id, 'compare'))}>
                قبل وبعد
              </Btn>
              <Btn small icon="scale" onClick={() => navigate(paths.contract(c.id, 'settlement'))}>
                كشف التسوية
              </Btn>
            </div>
          ) : null}
        </>
      ) : null}

      <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={onFile} />

      {sheet ? (
        <div className="scrim end" role="presentation" onClick={() => setSheet(null)}>
          <div className="sheet glass" role="dialog" aria-modal="true" aria-label="التقاط صورة" onClick={(e) => e.stopPropagation()}>
            <div className="grab" />
            <h2>صورة {SLOTS.find((s) => s.slot === sheet)?.label}</h2>
            <Btn
              variant="pri"
              icon="camera"
              onClick={() => {
                pending.current = sheet;
                fileRef.current?.click();
              }}
            >
              التقاط أو اختيار صورة
            </Btn>
            {ref ? (
              <Btn icon="car" onClick={() => demoPhoto(sheet)}>
                صورة تجريبية
              </Btn>
            ) : null}
            <Btn onClick={() => setSheet(null)}>إلغاء</Btn>
            <span className="hint">
              <Icon n="hash" size={14} style={{ verticalAlign: 'middle', marginInlineEnd: 4 }} />
              تُصغَّر الصورة وتُحفظ على الجهاز، وتُجزَّأ ببصمة لا تتغير.
            </span>
          </div>
        </div>
      ) : null}
    </Shell>
  );
}
