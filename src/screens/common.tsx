import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { roleOf, useApp, useStore, userOf } from '../app/ctx';
import { navigate, paths } from '../app/router';
import type { Sub } from '../app/router';
import { nextAction } from '../core/contract';
import { fmtDateTime } from '../core/format';
import type { Contract, Role } from '../core/types';
import { Banner, Btn, Led, Num } from '../ui/atoms';
import type { Tone } from '../ui/atoms';
import { Shell } from '../ui/Shell';
import { Icon } from '../ui/icons';

/** إعادة توجيه آمنة (تُنفَّذ بعد العرض لا أثناءه) */
export function Redirect({ to }: { to: string }) {
  useEffect(() => navigate(to, true), [to]);
  return null;
}

export const Money = ({ n }: { n: number }) => (
  <>
    <Num>{n}</Num> وحدة
  </>
);

export const when = (iso: string): ReactNode => <Num>{fmtDateTime(iso)}</Num>;

export const carName = (c: Contract): string => `${c.vehicle.model} ${c.vehicle.year}`;

/** حالة العقد للقوائم: لون + نص */
export function statusOf(c: Contract): { tone: Tone; label: string } {
  if (c.closedAt) return { tone: 'ok', label: 'مغلق' };
  if (c.escalatedAt && !c.decision) return { tone: 'ice', label: 'عند المراجع' };
  if (c.decision) return { tone: 'wait', label: 'بانتظار موافقة المحضر' };
  if (c.claim) return { tone: 'wait', label: `نزاع على ${c.claim.amount}` };
  if (c.ret.lockedAt) return { tone: 'wait', label: 'الاحتساب' };
  if (c.handover.lockedAt) return { tone: 'ok', label: 'مؤجَّرة الآن' };
  if (c.approvals.tenant && c.approvals.office) return { tone: 'wait', label: 'بانتظار التسليم' };
  return { tone: 'wait', label: 'بانتظار الموافقات' };
}

/** يرسل الغريب إلى شاشة المنع ويسجل المحاولة مرة واحدة. الرسالة واحدة سواء كان العقد موجوداً أو لا. */
export function Denied({ contractId, action }: { contractId: string; action: string }) {
  const store = useStore();
  const s = useApp();
  // كل (عقد، إجراء) يُسجَّل مرة واحدة. النسخة نفسها تبقى عند تغيّر الرقم فلا يكفي مؤشر منطقي.
  const logged = useRef('');
  useEffect(() => {
    const key = `${contractId}|${action}`;
    if (logged.current === key) return;
    logged.current = key;
    store.denied(contractId, action);
  }, [store, contractId, action]);
  return (
    <Shell title="لا تملك صلاحية" sub="هذا المحتوى غير متاح لحسابك" back={s.userId ? '/contracts' : '/login'} hideDock>
      <div className="card empty" role="alert">
        <div className="ring" style={{ color: 'var(--bad)' }}>
          <Icon n="block" />
        </div>
        <h2>تعذّر فتح العقد</h2>
        <p>العقد غير متاح لحسابك. لا نكشف إن كان موجوداً أم لا، وقد سُجّلت المحاولة في سجل الوصول.</p>
        <Btn variant="pri" onClick={() => navigate('/contracts')}>
          العودة إلى العقود
        </Btn>
        <Btn onClick={() => navigate('/login')}>تبديل الدور</Btn>
      </div>
    </Shell>
  );
}

/**
 * حارس العقد: الدور يُشتق من العقد نفسه. الغريب يُمنع ويُسجَّل، والمراجع لا يرى إلا المحضر والأدلة.
 * يمرّر العقد والدور إلى الشاشة.
 */
export function ContractGuard({ id, sub, allow, children }: { id: string; sub: Sub; allow?: 'case'; children: (c: Contract, role: Role) => ReactNode }) {
  const store = useStore();
  const s = useApp();
  const user = userOf(s.userId);
  const c = s.data.contracts[id];
  const role = roleOf(s.data, id, s.userId);
  const isCase = allow === 'case';
  const reviewerOnly = !isCase && role === 'reviewer' && sub !== 'record' && sub !== 'compare';
  const partyOnCase = isCase && (role === 'tenant' || role === 'office');

  useEffect(() => {
    if (!user) navigate('/login', true);
    else if (reviewerOnly) navigate(paths.case(id), true);
    else if (partyOnCase) navigate(paths.contract(id), true);
  }, [user, reviewerOnly, partyOnCase, id]);

  useEffect(() => {
    if (c && role !== 'outsider' && s.currentId !== id) store.setCurrent(id);
  }, [c, role, s.currentId, id, store]);

  if (!user || reviewerOnly || partyOnCase) return null;
  if (!c || role === 'outsider') return <Denied contractId={id} action={`view:${sub}`} />;
  return <>{children(c, role)}</>;
}

/** زر الإجراء التالي للدور، أو سبب الانتظار */
export function NextFoot({ c, role }: { c: Contract; role: Role }) {
  const n = nextAction(c, role);
  if (n.route) {
    const to = n.route;
    return (
      <Btn variant="pri" icon="go" onClick={() => navigate(to)}>
        {n.label}
      </Btn>
    );
  }
  if (n.waiting) return <Banner kind="wait">{n.waiting}</Banner>;
  return null;
}

/** شاشة مقفلة لحين استيفاء شرط مسبق */
export function LockedNote({ title, sub, to, cta }: { title: string; sub: string; to?: string; cta?: string }) {
  return (
    <div className="card empty">
      <div className="ring">
        <Icon n="lock" />
      </div>
      <h2>{title}</h2>
      <p>{sub}</p>
      {to ? (
        <Btn variant="pri" onClick={() => navigate(to)}>
          {cta ?? 'متابعة'}
        </Btn>
      ) : null}
    </div>
  );
}

export const StatusLed = ({ c }: { c: Contract }) => {
  const st = statusOf(c);
  return <Led tone={st.tone}>{st.label}</Led>;
};

export function partyName(role: 'tenant' | 'office'): string {
  return role === 'tenant' ? 'المستأجر' : 'المكتب';
}
