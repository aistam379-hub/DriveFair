import type { ButtonHTMLAttributes, CSSProperties, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { shortFp } from '../core/sha256';
import type { Evidence } from '../core/types';
import { Icon } from './icons';
import type { IconName } from './icons';

export type Tone = 'ok' | 'wait' | 'bad' | 'ice' | 'off';

/** رقم لاتيني معزول الاتجاه داخل نص عربي */
export const Num = ({ children }: { children: ReactNode }) => <span className="num">{children}</span>;
export const Digits = ({ children, size, color }: { children: ReactNode; size?: number; color?: string }) => (
  <span className="digits" style={{ fontSize: size, color }}>
    {children}
  </span>
);

export const Lamp = ({ tone = 'ok', icon = 'check' }: { tone?: Tone; icon?: IconName }) => (
  <span className={`lamp${tone === 'ok' ? '' : ` ${tone}`}`}>
    <Icon n={icon} />
  </span>
);

/** مؤشر حالة: مصباح + أيقونة + نص (الحالة لا تعتمد على اللون وحده) */
export const Led = ({ tone = 'ok', icon, children }: { tone?: Tone; icon?: IconName; children: ReactNode }) => (
  <span className={`led${tone === 'ok' ? '' : ` ${tone}`}`}>
    <Lamp tone={tone} icon={icon ?? (tone === 'bad' ? 'x' : tone === 'wait' ? 'clock' : tone === 'ice' ? 'lock' : tone === 'off' ? 'circleminus' : 'check')} />
    {children}
  </span>
);

export const Card = ({ children, style, className }: { children: ReactNode; style?: CSSProperties; className?: string }) => (
  <div className={`card${className ? ` ${className}` : ''}`} style={style}>
    {children}
  </div>
);

export const Sec = ({ children }: { children: ReactNode }) => <div className="sec">{children}</div>;

export const Kv = ({ k, v, color }: { k: ReactNode; v: ReactNode; color?: string }) => (
  <div className="kv">
    <span>{k}</span>
    <b style={color ? { color } : undefined}>{v}</b>
  </div>
);

export const IconBox = ({ n, dark }: { n: IconName; dark?: boolean }) => (
  <span className="ib" style={{ width: 40, height: 40, ...(dark ? { background: 'var(--pri)', color: 'var(--onpri)' } : { background: 'var(--pribg)', color: 'var(--ink)' }) }}>
    <Icon n={n} />
  </span>
);

export function Row({ icon, title, sub, end, onClick, dark, current }: { icon?: IconName; title: ReactNode; sub?: ReactNode; end?: ReactNode; onClick?: () => void; dark?: boolean; current?: boolean }) {
  const inner = (
    <>
      {icon ? <IconBox n={icon} dark={dark} /> : null}
      <div className="tx">
        <b>{title}</b>
        {sub ? <small>{sub}</small> : null}
      </div>
      {end}
    </>
  );
  const cls = `row${current ? ' cur' : ''}`;
  return onClick ? (
    <button type="button" className={`${cls} btnrow`} onClick={onClick}>
      {inner}
    </button>
  ) : (
    <div className={cls}>{inner}</div>
  );
}

export const Chev = () => <Icon n="fwd" size={18} style={{ color: 'var(--mute)' }} />;

export function Banner({ kind = 'info', icon, children, sub }: { kind?: 'ok' | 'wait' | 'bad' | 'info'; icon?: IconName; children: ReactNode; sub?: ReactNode }) {
  const i: IconName = icon ?? (kind === 'ok' ? 'shield' : kind === 'bad' ? 'warn' : kind === 'wait' ? 'clock' : 'info');
  return (
    <div className={`banner ${kind}`} role={kind === 'bad' ? 'alert' : 'status'}>
      <Icon n={i} />
      <div className="tx">
        {children}
        {sub ? <small>{sub}</small> : null}
      </div>
    </div>
  );
}

export function Empty({ icon, title, sub, children }: { icon: IconName; title: string; sub?: string; children?: ReactNode }) {
  return (
    <div className="card empty">
      <div className="ring">
        <Icon n={icon} />
      </div>
      <h2>{title}</h2>
      {sub ? <p>{sub}</p> : null}
      {children}
    </div>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'pri' | 'plain' | 'ghost' | 'danger'; icon?: IconName; small?: boolean };
export function Btn({ variant = 'plain', icon, small, className, children, type = 'button', ...rest }: BtnProps) {
  const v = variant === 'pri' ? ' pri' : variant === 'ghost' ? ' ghost' : variant === 'danger' ? ' danger' : '';
  return (
    <button type={type} className={`btn full${v}${small ? ' sm' : ''}${className ? ` ${className}` : ''}`} {...rest}>
      {children}
      {icon ? <Icon n={icon} size={18} /> : null}
    </button>
  );
}

export function Field({ label, error, hint, children }: { label: string; error?: string | null; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="lab">
      {label}
      {children}
      {hint ? <span className="hint">{hint}</span> : null}
      {error ? (
        <span className="err" role="alert">
          {error}
        </span>
      ) : null}
    </label>
  );
}
export const Input = (p: InputHTMLAttributes<HTMLInputElement>) => <input className="field" {...p} />;
export const Select = (p: SelectHTMLAttributes<HTMLSelectElement>) => <select className="field" {...p} />;
export const Textarea = (p: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea className="field" {...p} />;

/** مفتاح تبديل فيزيائي */
export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className="sw" onClick={() => onChange(!on)} />;
}

/** خيار شبيه بزر الراديو */
export function Opt({ on, title, sub, onClick, disabled }: { on: boolean; title: ReactNode; sub?: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" role="radio" aria-checked={on} className={`opt${on ? ' on' : ''}`} onClick={onClick} disabled={disabled}>
      <span className="rd" />
      <span style={{ flex: 1, minWidth: 0 }}>
        <b>{title}</b>
        {sub ? <small>{sub}</small> : null}
      </span>
    </button>
  );
}

export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: { v: T; t: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.v} type="button" aria-pressed={value === o.v} onClick={() => onChange(o.v)}>
          {o.t}
        </button>
      ))}
    </div>
  );
}

/** عدّاد الوقود: 8 أثمان */
export function FuelGauge({ value, onChange, disabled }: { value: number | null; onChange: (n: number) => void; disabled?: boolean }) {
  return (
    <div className="fuel" role="radiogroup" aria-label="مستوى الوقود بالأثمان">
      {Array.from({ length: 8 }, (_, i) => i + 1).map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} من 8`} className={value !== null && n <= value ? 'on' : ''} disabled={disabled} onClick={() => onChange(n)}>
          {n}
        </button>
      ))}
    </div>
  );
}

/** ختم سلامة: يعرض البصمة القصيرة */
export function Seal({ hash }: { hash: string | null }) {
  return (
    <div className="seal" role="img" aria-label={hash ? `ختم ${shortFp(hash)}` : 'غير مختوم'}>
      <div>
        <Icon n={hash ? 'shield' : 'lock'} />
        <Digits>{hash ? shortFp(hash) : '----'}</Digits>
      </div>
    </div>
  );
}

/** صورة دليل مع بصمتها. bad يعني أن البصمة لا تطابق المحتوى. */
export function Photo({ ev, tag, bad, onClick }: { ev: Evidence | null; tag: string; bad?: boolean; onClick?: () => void }) {
  if (!ev) {
    return (
      <button type="button" className="shot slot well" onClick={onClick} disabled={!onClick} aria-label={`التقاط صورة ${tag}`}>
        <span className="cap">
          <Icon n="camera" />
          {tag}
        </span>
      </button>
    );
  }
  const isImage = ev.content.startsWith('data:image');
  const inner = (
    <>
      {isImage ? <img src={ev.content} alt={tag} loading="lazy" /> : null}
      <span className="lampwrap">
        <Lamp tone={bad ? 'bad' : 'ok'} icon={bad ? 'x' : 'check'} />
      </span>
      <span className="tag">
        {tag} · <span className="fp">{shortFp(ev.fp)}</span>
      </span>
    </>
  );
  const cls = `shot well${bad ? ' bad' : ''}`;
  return onClick ? (
    <button type="button" className={`${cls} tap`} onClick={onClick} aria-label={`استبدال صورة ${tag}`}>
      {inner}
    </button>
  ) : (
    <div className={cls}>{inner}</div>
  );
}

/** بطاقة رقم بنقاط Doto ومقياس منقّط */
export function Stat({ icon, title, sub, val, color, pct, unit = 'وحدة' }: { icon: IconName; title: string; sub: string; val: number; color?: string; pct: number; unit?: string }) {
  return (
    <div className="tile stat sm">
      <div>
        <div className="tt">
          <Icon n={icon} />
          {title}
        </div>
        <div className="ts">{sub}</div>
      </div>
      <div className="dg">
        <Digits color={color}>{val}</Digits>
        <span className="u">{unit}</span>
      </div>
      <div className="meter" aria-hidden="true">
        <b style={{ insetInlineStart: `${Math.max(0, Math.min(100, pct))}%` }} />
      </div>
    </div>
  );
}
