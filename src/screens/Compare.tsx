import { useState } from 'react';
import { useStore } from '../app/ctx';
import { paths } from '../app/router';
import { SLOTS, verifyContract } from '../core/contract';
import { fmtDateTime } from '../core/format';
import { handoverReading, returnReading } from '../core/settlement';
import { shortFp } from '../core/sha256';
import type { Contract, Role } from '../core/types';
import { Banner, Btn, Card, Kv, Lamp, Led, Num, Photo, Sec } from '../ui/atoms';
import { Shell } from '../ui/Shell';
import { carName, ContractGuard, LockedNote } from './common';

export function CompareScreen({ id }: { id: string }) {
  return <ContractGuard id={id} sub="compare">{(c, role) => <Compare c={c} role={role} />}</ContractGuard>;
}

/** أزواج صور التسليم والإرجاع لكل زاوية (يُعاد استعمالها في حزمة المراجع) */
export function PhotoPairs({ c, bad }: { c: Contract; bad: Set<string> }) {
  return (
    <>
      {SLOTS.map((s) => {
        const a = c.handover.photos.find((e) => e.slot === s.slot) ?? null;
        const b = c.ret.photos.find((e) => e.slot === s.slot) ?? null;
        return (
          <div key={s.slot}>
            <div className="pair">
              <div>
                <div className="cap">{s.label} · تسليم</div>
                <Photo ev={a} tag="تسليم" bad={a ? bad.has(a.id) : false} />
              </div>
              <div>
                <div className="cap">{s.label} · إرجاع</div>
                <Photo ev={b} tag="إرجاع" bad={b ? bad.has(b.id) : false} />
              </div>
            </div>
          </div>
        );
      })}
    </>
  );
}

export function ReadingsCompare({ c }: { c: Contract }) {
  const h = handoverReading(c);
  const r = returnReading(c);
  return (
    <Card>
      <Kv k="العدّاد" v={h || r ? <><Num>{h?.odometer ?? '—'}</Num> ← <Num>{r?.odometer ?? '—'}</Num></> : '—'} />
      <Kv k="المسافة" v={h && r ? <><Num>{r.odometer - h.odometer}</Num> كم</> : '—'} />
      <Kv k="الوقود (من 8)" v={h || r ? <><Num>{h?.fuelEighths ?? '—'}</Num> ← <Num>{r?.fuelEighths ?? '—'}</Num></> : '—'} />
      <Kv k="الإرجاع المتفق" v={<Num>{fmtDateTime(c.terms.dueAt)}</Num>} />
      <Kv k="الإرجاع الفعلي" v={r?.returnedAt ? <Num>{fmtDateTime(r.returnedAt)}</Num> : '—'} />
    </Card>
  );
}

function Compare({ c, role }: { c: Contract; role: Role }) {
  const store = useStore();
  const [tab, setTab] = useState(0);
  const [runs, setRuns] = useState(0);
  const v = verifyContract(c);
  const bad = new Set(v.evidence.filter((e) => !e.ok).map((e) => e.id));
  const hasAny = c.handover.photos.length + c.ret.photos.length > 0;
  const badCount = bad.size + (v.chain.ok ? 0 : 1) + [v.seals.handover, v.seals.ret, v.seals.record].filter((x) => x === false).length;

  const recheck = () => {
    setRuns((n) => n + 1);
    store.toast(v.allOk ? 'كل الأدلة والأختام والسجل سليمة' : 'وُجد تلاعب. راجع العناصر الحمراء', v.allOk ? 'ok' : 'bad');
  };

  return (
    <Shell title="الأدلة" sub={`${carName(c)} · ${c.id}`} back={role === 'reviewer' ? paths.case(c.id) : paths.contract(c.id)} tabs={{ labels: ['قبل وبعد', 'السلامة'], active: tab, onChange: setTab }}>
      {tab === 0 ? (
        hasAny ? (
          <>
            <ReadingsCompare c={c} />
            <PhotoPairs c={c} bad={bad} />
          </>
        ) : (
          <LockedNote title="لا أدلة بعد" sub="تظهر هنا صور التسليم والإرجاع جنباً إلى جنب بعد توثيقها." to={paths.contract(c.id, 'handover')} cta="إلى محضر التسليم" />
        )
      ) : (
        <>
          <Banner kind={v.allOk ? 'ok' : 'bad'} sub={v.allOk ? 'لم يتغير أي دليل منذ التقاطه.' : `${badCount} عنصراً لا يطابق بصمته أو ختمه.`}>
            {v.allOk ? 'كل الأدلة سليمة' : 'اكتُشف تغيير في الأدلة'}
          </Banner>
          <Card>
            <div className="step">
              <Lamp tone={v.chain.ok ? 'ok' : 'bad'} icon={v.chain.ok ? 'check' : 'x'} />
              <div className="tx">
                <b>سجل الأحداث</b>
                <small className="mut">{v.chain.ok ? `${c.log.length} حدثاً مرتبطاً بالتجزئة` : `انكسر عند الحدث ${(v.chain.brokenAt ?? 0) + 1}`}</small>
              </div>
            </div>
            {(
              [
                ['ختم التسليم', v.seals.handover],
                ['ختم الإرجاع', v.seals.ret],
                ['ختم المحضر النهائي', v.seals.record],
              ] as const
            ).map(([label, ok]) => (
              <div key={label} className="step">
                {ok === null ? <Led tone="off">لم يُختم</Led> : <Led tone={ok ? 'ok' : 'bad'}>{ok ? 'سليم' : 'غير مطابق'}</Led>}
                <div className="tx">{label}</div>
              </div>
            ))}
          </Card>
          <Sec>بصمات الأدلة ({v.evidence.length})</Sec>
          <Card>
            {v.evidence.length === 0 ? <span className="hint">لا أدلة بعد.</span> : null}
            {v.evidence.map((e) => (
              <div key={`${e.stage}-${e.id}`} className="step">
                <Lamp tone={e.ok ? 'ok' : 'bad'} icon={e.ok ? 'check' : 'x'} />
                <div className="tx">
                  <b>
                    {e.label} · {e.stage}
                  </b>
                  <small className="mut">
                    <span className="fp">{shortFp(e.fp)}</span> {e.ok ? '' : '· المحتوى تغيّر بعد التقاطه'}
                  </small>
                </div>
              </div>
            ))}
          </Card>
          <Btn icon="shield" onClick={recheck} key={runs}>
            تحقق الآن
          </Btn>
        </>
      )}
    </Shell>
  );
}
