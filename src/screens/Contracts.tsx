import { useState } from 'react';
import { partyContracts, userOf, useApp } from '../app/ctx';
import { navigate, paths } from '../app/router';
import { nextAction } from '../core/contract';
import { roleIn } from '../core/permissions';
import { Btn, Card, Chev, Empty, Field, Input, Row, Sec } from '../ui/atoms';
import { Shell } from '../ui/Shell';
import { carName, Redirect, StatusLed } from './common';

export function Contracts() {
  const s = useApp();
  const user = userOf(s.userId);
  const [no, setNo] = useState('');
  if (!user) return <Redirect to="/login" />;
  if (user.role === 'reviewer') return <Redirect to="/cases" />;
  const list = partyContracts(s.data, user.id);
  const open = () => {
    const id = no.trim().toUpperCase();
    if (id) navigate(paths.contract(id));
  };
  return (
    <Shell
      title="العقود"
      sub={`${user.name} · ${user.role === 'office' ? 'مكتب' : user.role === 'tenant' ? 'مستأجر' : 'زائر'}`}
      foot={
        user.role === 'office' ? (
          <Btn variant="pri" icon="plus" onClick={() => navigate('/new')}>
            عقد جديد
          </Btn>
        ) : null
      }
    >
      {list.length === 0 ? (
        <Empty icon="inbox" title="لا عقود بعد" sub={user.role === 'office' ? 'أنشئ أول عقد، أو جهّز السيناريو المرجعي من أدوات التجربة.' : user.role === 'tenant' ? 'ستظهر هنا العقود التي ينشئها المكتب لك.' : 'ليس لحسابك عقود. يمكنك تجربة فتح عقد برقمه أدناه فيُمنع وتُسجَّل المحاولة.'}>
          {user.role !== 'outsider' ? (
            <Btn onClick={() => navigate('/tools')} icon="tool">
              أدوات التجربة
            </Btn>
          ) : null}
        </Empty>
      ) : (
        <Card>
          {list.map((c) => {
            const role = roleIn(c, user.id);
            const n = nextAction(c, role);
            return (
              <Row
                key={c.id}
                icon="car"
                dark
                title={carName(c)}
                sub={
                  <>
                    <span className="num">{c.id}</span> · {n.route ? n.label : n.waiting}
                  </>
                }
                end={
                  <>
                    <StatusLed c={c} />
                    <Chev />
                  </>
                }
                onClick={() => navigate(paths.contract(c.id))}
              />
            );
          })}
        </Card>
      )}
      <Sec>فتح عقد برقمه</Sec>
      <Card>
        <Field label="رقم العقد" hint="مثال: RN-2026-0042. غير الأطراف يُمنعون وتُسجَّل المحاولة.">
          <Input value={no} onChange={(e) => setNo(e.target.value)} placeholder="RN-2026-0042" dir="ltr" onKeyDown={(e) => e.key === 'Enter' && open()} />
        </Field>
        <div style={{ marginTop: 10 }}>
          <Btn small onClick={open} disabled={!no.trim()}>
            فتح
          </Btn>
        </div>
      </Card>
    </Shell>
  );
}
