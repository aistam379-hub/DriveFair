import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { currentContract, ROLE_LABEL, useApp, useStore, userOf, visibleOutbox } from '../app/ctx';
import { navigate, paths, useRoute } from '../app/router';
import { USERS } from '../core/types';
import type { Role } from '../core/types';
import { Led } from './atoms';
import { Icon, Logo } from './icons';
import type { IconName } from './icons';

interface Props {
  title: string;
  sub?: string;
  /** مسار الرجوع. بدونه يظهر الشعار */
  back?: string;
  tabs?: { labels: string[]; active: number; onChange: (i: number) => void };
  foot?: ReactNode;
  /** شاشة الدخول: بلا أزرار حساب ولا شريط سفلي */
  bare?: boolean;
  hideDock?: boolean;
  children: ReactNode;
}

interface DockItem {
  label: string;
  icon: IconName;
  to: string;
  active: boolean;
}

export function Shell({ title, sub, back, tabs, foot, bare, hideDock, children }: Props) {
  const store = useStore();
  const s = useApp();
  const route = useRoute();
  const [menu, setMenu] = useState(false);
  const bodyRef = useRef<HTMLElement>(null);
  const user = userOf(s.userId);
  const cur = currentContract(s);
  const pending = visibleOutbox(s.data, s.userId).filter((o) => o.status === 'pending').length;

  useEffect(() => {
    document.documentElement.dataset.theme = s.theme;
  }, [s.theme]);

  // تبديل التبويب يبدأ من أعلى الصفحة
  const activeTab = tabs?.active;
  useEffect(() => {
    bodyRef.current?.scrollTo?.({ top: 0 });
  }, [activeTab]);

  const toast = s.toast;
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => store.dismissToast(toast.id), 3600);
    return () => clearTimeout(t);
  }, [toast, store]);

  const dock = bare || hideDock || !user ? null : dockFor(user.role, cur?.id ?? null, route);

  return (
    <div className="am ph" data-theme={s.theme} dir="rtl" lang="ar">
      <header className="top">
        {back ? (
          <button type="button" className="iconbtn" aria-label="رجوع" onClick={() => navigate(back)}>
            <Icon n="back" />
          </button>
        ) : (
          <Logo />
        )}
        <div className="tt">
          <h1>{title}</h1>
          {sub ? <p>{sub}</p> : null}
        </div>
        {bare ? (
          <button type="button" className="iconbtn" aria-label="تبديل المظهر" onClick={() => store.setTheme(s.theme === 'dark' ? 'light' : 'dark')}>
            <Icon n={s.theme === 'dark' ? 'sun' : 'moon'} />
          </button>
        ) : (
          <>
            <button type="button" className="iconbtn" aria-label={s.online ? (pending ? `${pending} تغيير ينتظر المزامنة` : 'متصل ومتزامن') : 'دون اتصال'} onClick={() => navigate('/sync')}>
              <Icon n={s.online ? 'wifi' : 'wifioff'} style={s.online ? undefined : { color: 'var(--warn)' }} />
              {pending > 0 ? <span className="pip">{pending}</span> : null}
            </button>
            <button type="button" className="iconbtn" aria-label="الحساب والدور" aria-haspopup="dialog" onClick={() => setMenu(true)}>
              <Icon n={user ? (user.role === 'office' ? 'office' : user.role === 'reviewer' ? 'scale' : 'user') : 'user'} />
            </button>
          </>
        )}
      </header>

      {tabs ? (
        <div className="tabs" role="tablist" aria-label="أقسام الشاشة">
          {tabs.labels.map((l, i) => (
            <button key={l} type="button" role="tab" aria-selected={tabs.active === i} className={`tab${tabs.active === i ? ' on' : ''}`} onClick={() => tabs.onChange(i)}>
              {l}
            </button>
          ))}
        </div>
      ) : null}

      <main className="body" ref={bodyRef}>{children}</main>
      {foot ? <div className="foot">{foot}</div> : null}

      {dock ? (
        <nav className="dock glass" aria-label="التنقل الرئيسي">
          {dock.map((d) => (
            <a key={d.label} href={`#${d.to}`} aria-current={d.active ? 'page' : undefined}>
              <Icon n={d.icon} />
              <span>{d.label}</span>
            </a>
          ))}
        </nav>
      ) : null}

      {toast ? (
        <div className={`toast ${toast.kind}${dock ? '' : ' nodock'}`} role="status" aria-live="polite">
          <Icon n={toast.kind === 'bad' ? 'warn' : toast.kind === 'ok' ? 'check' : 'info'} />
          <span>{toast.msg}</span>
        </div>
      ) : null}

      {menu ? <AccountSheet onClose={() => setMenu(false)} /> : null}
    </div>
  );
}

function dockFor(role: Role, curId: string | null, route: ReturnType<typeof useRoute>): DockItem[] | null {
  if (role === 'outsider') return null;
  const sub = route.name === 'contract' ? route.sub : null;
  if (role === 'reviewer') {
    return [
      { label: 'القضايا', icon: 'briefcase', to: '/cases', active: route.name === 'cases' },
      { label: 'الحزمة', icon: 'folder', to: curId ? paths.case(curId) : '/cases', active: route.name === 'case' },
      { label: 'المحضر', icon: 'shield', to: curId ? paths.contract(curId, 'record') : '/cases', active: sub === 'record' },
      { label: 'الدور', icon: 'user', to: '/login', active: route.name === 'login' },
    ];
  }
  const to = (sub2?: Parameters<typeof paths.contract>[1]) => (curId ? paths.contract(curId, sub2) : '/contracts');
  return [
    { label: 'العقود', icon: 'list', to: '/contracts', active: route.name === 'contracts' || route.name === 'new' },
    { label: 'العقد', icon: 'doc', to: to(), active: route.name === 'contract' && ['hub', 'terms', 'handover', 'return', 'dispute', 'record'].includes(route.sub) },
    { label: 'الأدلة', icon: 'camera', to: to('compare'), active: sub === 'compare' },
    { label: 'التسوية', icon: 'scale', to: to('settlement'), active: sub === 'settlement' },
  ];
}

/** تبديل الدور لتجربة الرحلة على جهاز واحد، مع المظهر وأدوات التجربة */
function AccountSheet({ onClose }: { onClose: () => void }) {
  const store = useStore();
  const s = useApp();
  const pick = (id: string) => {
    store.setUser(id);
    onClose();
    const u = userOf(id);
    navigate(u?.role === 'reviewer' ? '/cases' : '/contracts');
  };
  return (
    <div className="scrim end" role="presentation" onClick={onClose}>
      <div className="sheet glass" role="dialog" aria-modal="true" aria-label="الحساب والدور" onClick={(e) => e.stopPropagation()}>
        <div className="grab" />
        <h2>تبديل الدور (لتجربة الرحلة على جهاز واحد)</h2>
        <div role="radiogroup" aria-label="الدور" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {USERS.map((u) => (
            <button key={u.id} type="button" role="radio" aria-checked={s.userId === u.id} className={`opt${s.userId === u.id ? ' on' : ''}`} onClick={() => pick(u.id)}>
              <span className="rd" />
              <span style={{ flex: 1, minWidth: 0 }}>
                <b>{u.name}</b>
                <small>{ROLE_LABEL[u.role]} · {u.sub}</small>
              </span>
            </button>
          ))}
        </div>
        <div className="hrow" style={{ flexWrap: 'wrap' }}>
          <button type="button" className="btn sm" style={{ flex: 1 }} onClick={() => store.setTheme(s.theme === 'dark' ? 'light' : 'dark')}>
            <Icon n={s.theme === 'dark' ? 'sun' : 'moon'} size={18} />
            {s.theme === 'dark' ? 'مظهر فاتح' : 'مظهر داكن'}
          </button>
          <button type="button" className="btn sm" style={{ flex: 1 }} onClick={() => { onClose(); navigate('/tools'); }}>
            <Icon n="tool" size={18} />
            أدوات التجربة
          </button>
        </div>
        <button type="button" className="btn sm full" onClick={() => { store.setUser(null); onClose(); navigate('/login'); }}>
          <Icon n="back" size={18} />
          تسجيل الخروج
        </button>
      </div>
    </div>
  );
}

/** مؤشر حالة المزامنة المصغّر للقوائم */
export const SyncLed = ({ online, pending }: { online: boolean; pending: number }) =>
  !online ? <Led tone="wait" icon="wifioff">دون اتصال</Led> : pending ? <Led tone="wait" icon="sync">{pending} ينتظر</Led> : <Led icon="check">متزامن</Led>;
