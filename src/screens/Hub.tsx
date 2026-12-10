import { useState } from 'react';
import { navigate } from '../app/router';
import { timeline } from '../core/contract';
import { fmtDateTime } from '../core/format';
import { verifyChain } from '../core/log';
import { shortFp } from '../core/sha256';
import type { Contract, Role } from '../core/types';
import { USERS } from '../core/types';
import { Banner, Card, Chev, Kv, Lamp, Num, Row } from '../ui/atoms';
import { Icon } from '../ui/icons';
import { Shell } from '../ui/Shell';
import { carName, ContractGuard, Money, NextFoot, StatusLed } from './common';

export function HubScreen({ id }: { id: string }) {
  return <ContractGuard id={id} sub="hub">{(c, role) => <Hub c={c} role={role} />}</ContractGuard>;
}

const ROLE_AR: Record<string, string> = { tenant: 'المستأجر', office: 'المكتب', reviewer: 'المراجع', outsider: 'زائر' };

function Hub({ c, role }: { c: Contract; role: Role }) {
  const [tab, setTab] = useState(0);
  const tl = timeline(c);
  const chain = verifyChain(c.log);
  const tenant = USERS.find((u) => u.id === c.tenantId);
  const office = USERS.find((u) => u.id === c.officeId);

  return (
    <Shell title={carName(c)} sub={`${c.id} · ${c.vehicle.plate}`} back="/contracts" tabs={{ labels: ['المراحل', 'التفاصيل', 'السجل'], active: tab, onChange: setTab }} foot={<NextFoot c={c} role={role} />}>
      {tab === 0 ? (
        <>
          <Card>
            <div className="hrow" style={{ marginBottom: 6 }}>
              <span className="sec" style={{ flex: 1 }}>
                رحلة العقد
              </span>
              <StatusLed c={c} />
            </div>
            <ul className="tl" aria-label="مراحل العقد">
              {tl.map((it) => {
                const cls = it.state === 'done' ? 'done' : it.state === 'current' ? 'cur go' : 'todo';
                const body = (
                  <>
                    <span className="nd">{it.state === 'done' ? <Icon n="check" /> : it.state === 'current' ? <i /> : <Icon n="lock" />}</span>
                    <span className="tx">
                      <b>{it.label}</b>
                      <small>{it.sub}</small>
                    </span>
                  </>
                );
                return (
                  <li key={it.key} className={cls} aria-current={it.state === 'current' ? 'step' : undefined}>
                    {it.route && it.state !== 'off' ? (
                      <button type="button" className="rowlink" onClick={() => navigate(it.route as string)}>
                        {body}
                      </button>
                    ) : (
                      <div className="rowlink">{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </Card>
        </>
      ) : null}

      {tab === 1 ? (
        <>
          <Card>
            <Kv k="رقم العقد" v={<Num>{c.id}</Num>} />
            <Kv k="السيارة" v={`${carName(c)} · ${c.vehicle.plate}`} />
            <Kv k="المكتب" v={office?.name ?? '—'} />
            <Kv k="المستأجر" v={tenant?.name ?? '—'} />
            <Kv k="الأجرة" v={<Money n={c.terms.rent} />} />
            <Kv k="الوديعة" v={<Money n={c.terms.deposit} />} />
            <Kv k="التسليم" v={<Num>{fmtDateTime(c.terms.startAt)}</Num>} />
            <Kv k="الإرجاع المتفق" v={<Num>{fmtDateTime(c.terms.dueAt)}</Num>} />
            <Kv k="أُنشئ" v={<Num>{fmtDateTime(c.createdAt)}</Num>} />
          </Card>
          <Card>
            <Row icon="doc" title="شروط العقد" sub={`النسخة ${c.terms.version}`} end={<Chev />} onClick={() => navigate(`/c/${c.id}/terms`)} />
            <Row icon="cmp" title="مقارنة قبل وبعد وسلامة الأدلة" end={<Chev />} onClick={() => navigate(`/c/${c.id}/compare`)} />
            <Row icon="scale" title="كشف التسوية" end={<Chev />} onClick={() => navigate(`/c/${c.id}/settlement`)} />
          </Card>
        </>
      ) : null}

      {tab === 2 ? (
        <>
          <Banner kind={chain.ok ? 'ok' : 'bad'} sub={chain.ok ? 'كل حدث مرتبط بتجزئة الحدث الذي قبله. أي تعديل لاحق يكسر الحلقة.' : `انكسرت السلسلة عند الحدث ${(chain.brokenAt ?? 0) + 1}`}>
            {chain.ok ? `سجل سليم · ${c.log.length} حدثاً` : 'السجل مُعدَّل'}
          </Banner>
          <Card>
            {[...c.log].reverse().map((e) => (
              <div key={e.i} className="lg">
                <Lamp tone={e.syncedAt ? 'ok' : 'wait'} icon={e.syncedAt ? 'check' : 'clock'} />
                <div className="tx">
                  <b>{e.summary}</b>
                  <small>
                    <Num>{fmtDateTime(e.ts)}</Num>
                    <span>{ROLE_AR[e.role] ?? e.role}</span>
                    <span className="fp">{shortFp(e.hash)}</span>
                    <span>{e.syncedAt ? 'متزامن' : 'محلي فقط'}</span>
                  </small>
                </div>
              </div>
            ))}
          </Card>
        </>
      ) : null}
    </Shell>
  );
}
