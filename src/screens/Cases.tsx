import { reviewerCases, useApp, userOf } from '../app/ctx';
import { navigate, paths } from '../app/router';
import { Card, Chev, Empty, Led, Row } from '../ui/atoms';
import { Shell } from '../ui/Shell';
import { carName, Redirect } from './common';

export function Cases() {
  const s = useApp();
  const user = userOf(s.userId);
  if (!user) return <Redirect to="/login" />;
  if (user.role !== 'reviewer') return <Redirect to="/contracts" />;
  const list = reviewerCases(s.data, user.id);
  const waiting = list.filter((c) => !c.decision).length;
  return (
    <Shell title="القضايا" sub={`${user.name} · ${waiting} بانتظار القرار`}>
      {list.length === 0 ? (
        <Empty icon="briefcase" title="لا قضايا محالة" sub="تصلك القضية بعد رد المكتب على الاعتراض أو انقضاء المهلة. قبل ذلك لا ترى أي عقد.">
          <button type="button" className="btn sm" onClick={() => navigate('/tools')}>
            أدوات التجربة
          </button>
        </Empty>
      ) : (
        <Card>
          {list.map((c) => (
            <Row
              key={c.id}
              icon="scale"
              dark
              title={`${carName(c)} · ادعاء ${c.claim?.amount ?? 0}`}
              sub={<><span className="num">{c.id}</span> · {c.escalationReason === 'no-response' ? 'أُحيلت لانقضاء المهلة' : 'أُحيلت بعد الرد'}</>}
              end={
                <>
                  {c.decision ? <Led>تم القرار</Led> : <Led tone="ice" icon="scale">بانتظار القرار</Led>}
                  <Chev />
                </>
              }
              onClick={() => navigate(paths.case(c.id))}
            />
          ))}
        </Card>
      )}
    </Shell>
  );
}
