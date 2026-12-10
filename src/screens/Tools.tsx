import { useState } from 'react';
import { useApp, useStore, userOf, visibleContracts } from '../app/ctx';
import { verifyContract } from '../core/contract';
import { fmtDateTime } from '../core/format';
import { verifyChain } from '../core/log';
import { SEED_STAGES } from '../core/seed';
import { shortFp } from '../core/sha256';
import type { Mode } from '../app/store';
import { Banner, Btn, Card, Empty, Field, Lamp, Num, Sec, Select, Seg } from '../ui/atoms';
import { Shell } from '../ui/Shell';

export function Tools() {
  const store = useStore();
  const s = useApp();
  const [tab, setTab] = useState(0);
  const [sure, setSure] = useState(false);
  const ids = visibleContracts(s.data, s.userId).map((c) => c.id);
  const [pick, setPick] = useState('');
  const target = ids.includes(pick) ? pick : ids.includes(s.currentId ?? '') ? (s.currentId as string) : ids[ids.length - 1] ?? '';
  const c = target ? s.data.contracts[target] : undefined;
  const v = c ? verifyContract(c) : null;
  // كل مستخدم يرى محاولاته هو فقط. سلامة السلسلة تُفحص على السجل كله.
  const log = s.data.accessLog.filter((e) => e.actor === s.userId);
  const accessChain = verifyChain(s.data.accessLog);
  const server = target ? s.data.server[target] : undefined;
  const serverOk = server ? verifyContract(server).allOk : null;

  return (
    <Shell title="أدوات التجربة" sub="للعرض والاختبار فقط، ليست جزءاً من المنتج" back="/contracts" tabs={{ labels: ['البيانات', 'التلاعب', 'سجل الوصول'], active: tab, onChange: setTab }}>
      {tab === 0 ? (
        <>
          <Card>
            <div className="sec" style={{ marginBottom: 8 }}>
              وضع التجربة
            </div>
            <Seg<Mode>
              label="وضع التجربة"
              value={s.mode}
              onChange={(m) => store.setMode(m)}
              options={[
                { v: 'reference', t: 'السيناريو المرجعي' },
                { v: 'free', t: 'تجربة حرة' },
              ]}
            />
            <p className="hint" style={{ marginTop: 8 }}>
              المرجعي: الحقول معبأة بأرقام اللجنة وصور تجريبية. الحر: كل شيء فارغ.
            </p>
          </Card>
          <Sec>جهّز العقد المرجعي حتى مرحلة</Sec>
          <div className="stagebtns">
            {SEED_STAGES.map((st) => (
              <Btn
                key={st.key}
                small
                onClick={() => {
                  const id = store.seed(st.key);
                  store.toast(`جُهّز ${id} · ${st.label}`, 'ok');
                }}
              >
                {st.label}
              </Btn>
            ))}
          </div>
          <span className="hint">كل مرحلة تُبنى بالأوامر الحقيقية نفسها، فالسجل والبصمات والأختام حقيقية وليست بيانات جاهزة.</span>
          <Card>
            {sure ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <b>مسح كل العقود والسجلات على هذا الجهاز؟</b>
                <Btn
                  variant="danger"
                  icon="trash"
                  onClick={() => {
                    store.reset();
                    setSure(false);
                  }}
                >
                  نعم، امسح كل شيء
                </Btn>
                <Btn onClick={() => setSure(false)}>تراجع</Btn>
              </div>
            ) : (
              <Btn variant="danger" icon="trash" onClick={() => setSure(true)}>
                مسح البيانات التجريبية
              </Btn>
            )}
          </Card>
        </>
      ) : null}

      {tab === 1 ? (
        ids.length === 0 || !c || !v ? (
          <Empty icon="inbox" title="لا عقود للاختبار" sub="جهّز عقداً مرجعياً حتى مرحلة الإرجاع من تبويب البيانات." />
        ) : (
          <>
            <Field label="العقد">
              <Select value={target} onChange={(e) => setPick(e.target.value)}>
                {ids.map((id) => (
                  <option key={id} value={id}>
                    {id}
                  </option>
                ))}
              </Select>
            </Field>
            <Banner kind={v.allOk ? 'ok' : 'bad'} sub={v.allOk ? 'السجل والأدلة والأختام مطابقة.' : `${v.evidence.filter((e) => !e.ok).length} دليل · السجل ${v.chain.ok ? 'سليم' : `منكسر عند ${(v.chain.brokenAt ?? 0) + 1}`}`}>
              {v.allOk ? 'نسخة الجهاز سليمة' : 'اكتُشف تلاعب في نسخة الجهاز'}
            </Banner>
            <div className="g2">
              <Btn small icon="camera" onClick={() => store.tamper('evidence', target)} disabled={v.evidence.length === 0}>
                عدّل صورة
              </Btn>
              <Btn small icon="list" onClick={() => store.tamper('log', target)} disabled={c.log.length < 2}>
                عدّل السجل
              </Btn>
            </div>
            <span className="hint">«عدّل صورة» يغيّر محتوى صورة دون تحديث بصمتها، و«عدّل السجل» يغيّر نص حدث دون إعادة حساب تجزئته. يجب أن يكتشف التطبيق الحالتين.</span>
            {server ? (
              <Card>
                <div className="step">
                  <Lamp tone={serverOk ? 'ok' : 'bad'} icon={serverOk ? 'check' : 'x'} />
                  <div className="tx">
                    <b>نسخة الخادم</b>
                    <small className="mut">
                      <Num>{server.log.length}</Num> حدثاً · {serverOk ? 'سليمة' : 'تالفة'}
                    </small>
                  </div>
                </div>
                <div style={{ marginTop: 8 }}>
                  <Btn small icon="dl" onClick={() => store.restoreFromServer(target)}>
                    استعد النسخة السليمة من الخادم
                  </Btn>
                </div>
              </Card>
            ) : null}
            {v.evidence.some((e) => !e.ok) ? (
              <Card>
                {v.evidence
                  .filter((e) => !e.ok)
                  .map((e) => (
                    <div key={e.id} className="step">
                      <Lamp tone="bad" icon="x" />
                      <div className="tx">
                        <b>
                          {e.label} · {e.stage}
                        </b>
                        <small className="mut">
                          البصمة المسجلة <span className="fp">{shortFp(e.fp)}</span> لا تطابق المحتوى الحالي
                        </small>
                      </div>
                    </div>
                  ))}
              </Card>
            ) : null}
          </>
        )
      ) : null}

      {tab === 2 ? (
        <>
          <Banner kind={accessChain.ok ? 'ok' : 'bad'} icon="shield" sub="كل محاولة وصول مرفوضة تُسجَّل هنا بسلسلة تجزئة لا تُعدَّل.">
            {accessChain.ok ? `سجل الوصول سليم · ${log.length} محاولة` : 'سجل الوصول مُعدَّل'}
          </Banner>
          {log.length === 0 ? (
            <Empty icon="block" title="لا محاولات مرفوضة" sub="سجّل الدخول كزائر وافتح عقداً برقمه ليُمنع وتظهر المحاولة هنا." />
          ) : (
            <Card>
              {[...log].reverse().map((e) => (
                <div key={e.i} className="lg">
                  <Lamp tone="bad" icon="block" />
                  <div className="tx">
                    <b>{e.summary}</b>
                    <small>
                      <Num>{fmtDateTime(e.ts)}</Num>
                      <span>{userOf(e.actor)?.name ?? e.actor}</span>
                      <span className="fp">{shortFp(e.hash)}</span>
                    </small>
                  </div>
                </div>
              ))}
            </Card>
          )}
        </>
      ) : null}
    </Shell>
  );
}
