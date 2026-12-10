import { useRef, useState } from 'react';
import { useApp, useStore } from '../app/ctx';
import { paths } from '../app/router';
import { fmtDateTime } from '../core/format';
import { resizeImage, syntheticPhoto } from '../core/photos';
import { REFERENCE } from '../core/seed';
import { settlementOf } from '../core/settlement';
import type { Contract, Role } from '../core/types';
import { Banner, Btn, Card, Empty, Field, Input, Kv, Num, Opt, Photo, Sec, Textarea } from '../ui/atoms';
import { Shell } from '../ui/Shell';
import { Slide } from '../ui/Slide';
import { carName, ContractGuard, LockedNote, Money, NextFoot } from './common';

export function DisputeScreen({ id }: { id: string }) {
  return <ContractGuard id={id} sub="dispute">{(c, role) => <Dispute c={c} role={role} />}</ContractGuard>;
}

const REASONS = ['المبلغ مبالغ فيه', 'الضرر كان موجوداً عند التسليم', 'لم أتسبب بهذا الضرر', 'سبب آخر'];

/** أقوال الطرفين كما سُجّلت (تُستعمل أيضاً في حزمة المراجع) */
export function Statements({ c }: { c: Contract }) {
  return (
    <>
      <Sec>ادعاء المكتب</Sec>
      <Card>
        {c.claim ? (
          <>
            <Kv k="المبلغ المطالَب به" v={<Money n={c.claim.amount} />} />
            <Kv k="وقت الادعاء" v={<Num>{fmtDateTime(c.claim.at)}</Num>} />
            <p style={{ marginTop: 6 }}>{c.claim.description}</p>
            {c.claim.evidence ? (
              <div style={{ marginTop: 10 }}>
                <Photo ev={c.claim.evidence} tag="صورة الضرر" />
              </div>
            ) : (
              <span className="hint">لم تُرفق صورة بالادعاء.</span>
            )}
          </>
        ) : (
          <span className="hint">لا ادعاء.</span>
        )}
      </Card>
      <Sec>اعتراض المستأجر</Sec>
      <Card>
        {c.objection ? (
          <>
            <Kv k="السبب" v={c.objection.reason} />
            <Kv k="الوقت" v={<Num>{fmtDateTime(c.objection.at)}</Num>} />
            {c.objection.note ? <p style={{ marginTop: 6 }}>{c.objection.note}</p> : null}
          </>
        ) : (
          <span className="hint">{c.decision && !c.objection ? 'وافق المستأجر على الادعاء دون اعتراض.' : 'لم يُسجَّل اعتراض.'}</span>
        )}
      </Card>
      <Sec>رد المكتب</Sec>
      <Card>
        {c.reply ? (
          <>
            <Kv k="الوقت" v={<Num>{fmtDateTime(c.reply.at)}</Num>} />
            <p style={{ marginTop: 6 }}>{c.reply.note}</p>
          </>
        ) : (
          <span className="hint">لم يُسجَّل رد.</span>
        )}
      </Card>
    </>
  );
}

function Dispute({ c, role }: { c: Contract; role: Role }) {
  const store = useStore();
  const { mode } = useApp();
  const ref = mode === 'reference';
  const s = settlementOf(c);
  const [tab, setTab] = useState(c.claim ? 1 : 0);
  const [amount, setAmount] = useState(ref ? String(REFERENCE.claim.amount) : '');
  const [desc, setDesc] = useState(ref ? REFERENCE.claim.description : '');
  const [photo, setPhoto] = useState<string | null>(ref ? syntheticPhoto('damage', 'damage', 1) : null);
  const [choice, setChoice] = useState<'accept' | 'object' | null>(null);
  const [reason, setReason] = useState(ref ? REASONS[0]! : '');
  const [note, setNote] = useState(ref ? REFERENCE.objection.note : '');
  const [replyNote, setReplyNote] = useState(ref ? REFERENCE.reply : '');
  const fileRef = useRef<HTMLInputElement>(null);

  if (!c.ret.lockedAt || !s.fees) {
    return (
      <Shell title="النزاع" sub={`${carName(c)} · ${c.id}`} back={paths.contract(c.id)}>
        <LockedNote title="لا ادعاء قبل قفل محضر الإرجاع" sub="الادعاء يعتمد على أدلة التسليم والإرجاع المقفلة." to={paths.contract(c.id, 'return')} cta="إلى محضر الإرجاع" />
      </Shell>
    );
  }

  const room = c.terms.deposit - s.fees.lateFee - s.fees.fuelFee;
  const amt = Number(amount);
  const amtOk = amount.trim() !== '' && Number.isInteger(amt) && amt > 0 && amt <= room;
  const open = Boolean(c.claim) && !c.escalatedAt && !c.decision;

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      setPhoto(await resizeImage(f));
    } catch (err) {
      store.toast(err instanceof Error ? err.message : 'تعذر قراءة الصورة', 'bad');
    }
  };

  const claim = () => store.run({ type: 'claimDamage', contractId: c.id, amount: amt, description: desc, content: photo ?? undefined }).ok;
  const acceptClaim = () => store.run({ type: 'acceptClaim', contractId: c.id }).ok;
  const objectNow = () => store.run({ type: 'object', contractId: c.id, reason, note }).ok;
  const replyNow = () => store.run({ type: 'reply', contractId: c.id, note: replyNote }).ok;

  let foot: React.ReactNode;
  if (role === 'office' && !c.claim) {
    foot = <Slide label={`اسحب لرفع الادعاء وتجميد ${amtOk ? amt : ''}`} doneLabel="رُفع الادعاء" onConfirm={claim} disabled={!amtOk || !desc.trim()} />;
  } else if (role === 'tenant' && open && !c.objection) {
    foot =
      choice === 'accept' ? (
        <Slide key="accept" label="اسحب للموافقة على الادعاء كاملاً" doneLabel="وافقت على الادعاء" onConfirm={acceptClaim} />
      ) : choice === 'object' ? (
        <Slide key="object" label="اسحب لإرسال الاعتراض" doneLabel="أُرسل الاعتراض" onConfirm={objectNow} disabled={!reason} />
      ) : (
        <Banner kind="info">اختر موقفك من الادعاء في تبويب «الاعتراض والرد»</Banner>
      );
  } else if (role === 'office' && open && c.objection && !c.reply) {
    foot = <Slide label="اسحب للرد وإحالة القضية للمراجع" doneLabel="أُحيلت القضية" onConfirm={replyNow} disabled={!replyNote.trim()} />;
  } else {
    foot = <NextFoot c={c} role={role} />;
  }

  return (
    <Shell title="الادعاء والاعتراض" sub={`${carName(c)} · ${c.id}`} back={paths.contract(c.id)} tabs={{ labels: ['الادعاء', 'الاعتراض والرد'], active: tab, onChange: setTab }} foot={foot}>
      {tab === 0 ? (
        c.claim ? (
          <>
            <Banner kind="wait" icon="lock" sub="يبقى المبلغ محجوزاً ولا يُخصم قبل حسم بشري مسبَّب.">
              {c.claim.amount} وحدة مجمَّدة
            </Banner>
            <Card>
              <Kv k="المبلغ" v={<Money n={c.claim.amount} />} />
              <Kv k="الوقت" v={<Num>{fmtDateTime(c.claim.at)}</Num>} />
              <p style={{ marginTop: 6 }}>{c.claim.description}</p>
              {c.claim.evidence ? (
                <div style={{ marginTop: 10 }}>
                  <Photo ev={c.claim.evidence} tag="صورة الضرر" />
                </div>
              ) : null}
            </Card>
          </>
        ) : role === 'office' ? (
          <>
            <Banner kind="info" icon="info" sub={`المتاح للمطالبة بعد الرسوم: ${room} وحدة. الادعاء يُجمّد مبلغه ولا يخصمه.`}>
              ادّعاء ضرر
            </Banner>
            <Card>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <Field label="مبلغ الادعاء (وحدة)" error={amount.trim() !== '' && !amtOk ? `بين 1 و${room}` : null}>
                  <Input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="numeric" dir="ltr" aria-invalid={amount.trim() !== '' && !amtOk} />
                </Field>
                <Field label="وصف الضرر">
                  <Textarea value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="ما الضرر وأين؟" />
                </Field>
                <div className="g2">
                  {photo ? (
                    <div className="shot well">
                      <img src={photo} alt="صورة الضرر المرفقة" />
                      <span className="tag">الضرر</span>
                    </div>
                  ) : <Photo ev={null} tag="صورة الضرر" onClick={() => fileRef.current?.click()} />}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <Btn small icon="camera" onClick={() => fileRef.current?.click()}>
                      {photo ? 'استبدال' : 'إرفاق صورة'}
                    </Btn>
                    {photo ? (
                      <Btn small variant="ghost" onClick={() => setPhoto(null)}>
                        إزالة
                      </Btn>
                    ) : null}
                  </div>
                </div>
                <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={onFile} />
              </div>
            </Card>
          </>
        ) : (
          <Empty icon="shield" title="لا ادعاء على هذا العقد" sub="إن ادّعى المكتب ضرراً سيظهر هنا ويُجمَّد مبلغه، ولك أن تقبل أو تعترض." />
        )
      ) : null}

      {tab === 1 ? (
        !c.claim ? (
          <Empty icon="inbox" title="لا نزاع" sub="يظهر الاعتراض والرد بعد أن يرفع المكتب ادعاءً." />
        ) : c.escalatedAt || c.decision ? (
          <>
            <Banner kind={c.decision ? 'ok' : 'wait'} icon={c.decision ? 'check' : 'scale'} sub={c.decision && !c.escalatedAt ? 'لا حاجة للمراجعة.' : c.escalationReason === 'no-response' ? 'أُحيلت بما هو متاح لانقضاء المهلة.' : 'أُحيلت بعد رد المكتب.'}>
              {c.decision ? (c.escalatedAt ? 'قرّر المراجع' : 'وافق المستأجر على الادعاء') : 'القضية عند المراجع البشري'}
            </Banner>
            <Statements c={c} />
          </>
        ) : role === 'tenant' && !c.objection ? (
          <>
            <Banner kind="wait" icon="lock" sub="موقفك يحدد ما يحدث للمبلغ المجمَّد.">
              {c.claim.amount} وحدة مجمَّدة من وديعتك
            </Banner>
            <div role="radiogroup" aria-label="موقفك من الادعاء" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <Opt on={choice === 'accept'} title="أوافق على الادعاء" sub="يُخصم المبلغ كاملاً ولا حاجة للمراجعة" onClick={() => setChoice('accept')} />
              <Opt on={choice === 'object'} title="أعترض" sub="تُحال القضية لمراجع بشري بعد رد المكتب" onClick={() => setChoice('object')} />
            </div>
            {choice === 'object' ? (
              <Card>
                <div role="radiogroup" aria-label="سبب الاعتراض" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {REASONS.map((r) => (
                    <Opt key={r} on={reason === r} title={r} onClick={() => setReason(r)} />
                  ))}
                </div>
                <div style={{ marginTop: 10 }}>
                  <Field label="تفاصيل (اختياري)">
                    <Textarea value={note} onChange={(e) => setNote(e.target.value)} />
                  </Field>
                </div>
              </Card>
            ) : null}
          </>
        ) : c.objection && role === 'office' && !c.reply ? (
          <>
            <Banner kind="wait" sub="ردّك يُحيل القضية إلى المراجع ويقفل الأدلة.">
              اعترض المستأجر
            </Banner>
            <Card>
              <Kv k="السبب" v={c.objection.reason} />
              {c.objection.note ? <p style={{ marginTop: 6 }}>{c.objection.note}</p> : null}
            </Card>
            <Card>
              <Field label="ردّ المكتب">
                <Textarea value={replyNote} onChange={(e) => setReplyNote(e.target.value)} placeholder="اشرح موقفك بإيجاز" />
              </Field>
            </Card>
          </>
        ) : (
          <>
            <Banner kind="wait" sub={c.objection ? 'بانتظار رد المكتب.' : 'بانتظار موقف المستأجر من الادعاء.'}>
              {c.objection ? 'سُجّل الاعتراض' : 'لم يُسجَّل موقف بعد'}
            </Banner>
            <Statements c={c} />
          </>
        )
      ) : null}

      {open && tab === 1 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <Btn small variant="ghost" icon="clock" onClick={() => store.run({ type: 'escalateNoResponse', contractId: c.id })}>
            محاكاة انقضاء المهلة (للتجربة)
          </Btn>
          <span className="hint">المهلة الفعلية قرار مفتوح. هذا الزر يُحيل القضية كما لو انقضت دون رد.</span>
        </div>
      ) : null}
    </Shell>
  );
}
