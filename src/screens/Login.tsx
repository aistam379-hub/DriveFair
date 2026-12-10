import { useApp, useStore } from '../app/ctx';
import { navigate } from '../app/router';
import type { Mode } from '../app/store';
import { USERS } from '../core/types';
import type { User } from '../core/types';
import { Card, IconBox, Seg } from '../ui/atoms';
import type { IconName } from '../ui/icons';
import { Icon } from '../ui/icons';
import { Shell } from '../ui/Shell';

const ICON: Record<User['role'], IconName> = { tenant: 'user', office: 'office', reviewer: 'scale', outsider: 'block' };
const CAN: Record<User['role'], string[]> = {
  tenant: ['يوافق على الشروط', 'يوثّق التسليم والإرجاع', 'يقرّ الرسوم ويعترض'],
  office: ['ينشئ العقد', 'يوثّق المحاضر', 'يدّعي الضرر ويرد على الاعتراض'],
  reviewer: ['يرى حزمة القضية بعد الإحالة فقط', 'يقرّر بتسبيب مكتوب'],
  outsider: ['لا صلاحية على أي عقد. جرّب فتح عقد برقمه'],
};

export function Login() {
  const store = useStore();
  const s = useApp();
  const choose = (u: User) => {
    store.setUser(u.id);
    navigate(u.role === 'reviewer' ? '/cases' : '/contracts');
  };
  return (
    <Shell bare title="DriveFair" sub="تأجير موثّق بأدلة لا تُنكر · نموذج أولي">
      <p className="hint">اختر دوراً لتجربة الرحلة. الدور داخل أي عقد يُشتق من العقد نفسه، وليس من الحساب.</p>
      <div className="roles" role="list">
        {USERS.map((u) => (
          <button key={u.id} type="button" role="listitem" className={`role${s.userId === u.id ? ' on' : ''}`} onClick={() => choose(u)} style={{ padding: 14, gap: 8 }}>
            <span className="head">
              <IconBox n={ICON[u.role]} dark />
              <span style={{ flex: 1, minWidth: 0 }}>
                <b style={{ display: 'block', fontSize: 15 }}>{u.name}</b>
                <small style={{ color: 'var(--mute)' }}>{u.sub}</small>
              </span>
              <Icon n="fwd" size={18} style={{ color: 'var(--mute)' }} />
            </span>
            <span className="perm">
              <Icon n={u.role === 'outsider' ? 'block' : 'check'} size={14} style={{ marginInlineEnd: 6, color: u.role === 'outsider' ? 'var(--bad)' : 'var(--ok)' }} />
              {CAN[u.role].join(' · ')}
            </span>
          </button>
        ))}
      </div>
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
          {s.mode === 'reference' ? 'الحقول تأتي معبأة بأرقام اللجنة (وديعة 300) مع صور تجريبية، وتجد في «أدوات التجربة» اختصارات لكل مرحلة.' : 'كل الحقول فارغة. أدخل بياناتك وصورك بنفسك من أول زر.'}
        </p>
      </Card>
    </Shell>
  );
}
