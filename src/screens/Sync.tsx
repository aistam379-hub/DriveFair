import { useState } from 'react';
import { useApp, useStore } from '../app/ctx';
import { fmtDateTime } from '../core/format';
import { failedCount, pendingCount, unsyncedCount } from '../core/sync';
import { Banner, Btn, Card, Empty, Led, Num, Sec, Switch } from '../ui/atoms';
import { Shell } from '../ui/Shell';

export function SyncScreen() {
  const store = useStore();
  const s = useApp();
  const [tab, setTab] = useState(0);
  const pending = pendingCount(s.data);
  const failed = failedCount(s.data);
  const ids = Object.keys(s.data.contracts);
  return (
    <Shell
      title="المزامنة"
      sub={s.online ? (pending + failed ? `${pending + failed} تغيير ينتظر` : 'كل شيء متزامن') : 'دون اتصال'}
      back="/contracts"
      tabs={{ labels: ['الاتصال', 'الصادر', 'الخادم'], active: tab, onChange: setTab }}
      foot={
        <Btn variant="pri" icon="sync" onClick={() => store.sync()} disabled={!s.online || pending + failed === 0}>
          مزامنة الآن
        </Btn>
      }
    >
      {tab === 0 ? (
        <>
          <Card>
            <div className="swrow">
              <div className="tx">
                <b>{s.online ? 'متصل' : 'دون اتصال'}</b>
                <small className="mut">{s.online ? 'التغييرات تُرسل فوراً إلى الخادم المحاكى' : 'التغييرات تُحفظ على الجهاز وتنتظر الاتصال'}</small>
              </div>
              <Switch on={s.online} label="الاتصال بالشبكة" onChange={(v) => store.setOnline(v)} />
            </div>
          </Card>
          <Banner kind={s.online ? 'info' : 'wait'} icon={s.online ? 'wifi' : 'wifioff'} sub="هذا المفتاح يحاكي انقطاع الشبكة داخل التطبيق ليسهل اختبار العمل دون اتصال. التطبيق مخزَّن على الجهاز فيعمل أيضاً مع فصل الشبكة فعلياً.">
            التسليم دون اتصال
          </Banner>
          <Card>
            <div className="step">
              <Led tone={pending ? 'wait' : 'ok'} icon={pending ? 'clock' : 'check'}>
                {pending ? `${pending} ينتظر` : 'لا ينتظر شيء'}
              </Led>
              <div className="tx">آخر مزامنة ناجحة: {s.data.lastSyncAt ? <Num>{fmtDateTime(s.data.lastSyncAt)}</Num> : '—'}</div>
            </div>
            {failed ? (
              <div className="step">
                <Led tone="bad">{failed} مرفوض</Led>
                <div className="tx">رفضه الخادم. السبب في تبويب الصادر.</div>
              </div>
            ) : null}
          </Card>
        </>
      ) : null}

      {tab === 1 ? (
        s.data.outbox.length === 0 ? (
          <Empty icon="check" title="الصادر فارغ" sub="كل ما فعلته وصل إلى الخادم." />
        ) : (
          <Card>
            {s.data.outbox.map((o) => (
              <div key={o.id} className="lg">
                <Led tone={o.status === 'failed' ? 'bad' : 'wait'} icon={o.status === 'failed' ? 'x' : 'clock'}>
                  {o.status === 'failed' ? 'مرفوض' : 'ينتظر'}
                </Led>
                <div className="tx">
                  <b>{o.summary}</b>
                  <small>
                    <Num>{o.contractId}</Num>
                    <Num>{fmtDateTime(o.at)}</Num>
                  </small>
                  {o.error ? <small style={{ color: 'var(--bad)' }}>{o.error}</small> : null}
                </div>
              </div>
            ))}
          </Card>
        )
      ) : null}

      {tab === 2 ? (
        ids.length === 0 ? (
          <Empty icon="inbox" title="لا عقود" sub="تظهر هنا نسخة كل عقد على الخادم المحاكى." />
        ) : (
          <>
            <Sec>نسخة الخادم مقابل نسخة الجهاز</Sec>
            <Card>
              {ids.map((id) => {
                const local = s.data.contracts[id]!;
                const server = s.data.server[id];
                const behind = unsyncedCount(local);
                return (
                  <div key={id} className="step">
                    {!server ? (
                      <Led tone="wait" icon="clock">
                        لم يصل
                      </Led>
                    ) : behind ? (
                      <Led tone="wait" icon="sync">
                        {behind} متأخر
                      </Led>
                    ) : (
                      <Led>مطابق</Led>
                    )}
                    <div className="tx">
                      <b>
                        <Num>{id}</Num>
                      </b>
                      <small className="mut">
                        الجهاز <Num>{local.log.length}</Num> حدثاً · الخادم <Num>{server?.log.length ?? 0}</Num>
                      </small>
                    </div>
                  </div>
                );
              })}
            </Card>
            <span className="hint">يفحص الخادم أن السجل سليم ويمتد من نسخته، وأن كل دليل يطابق بصمته، قبل أن يقبل أي تغيير.</span>
          </>
        )
      ) : null}
    </Shell>
  );
}
