import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as RPointerEvent } from 'react';
import { Icon } from './icons';

interface Props {
  label: string;
  doneLabel: string;
  /** يعيد false إن فشل التنفيذ فيعود المقبض إلى مكانه */
  onConfirm: () => boolean | void;
  disabled?: boolean;
}

const KNOB = 52;
const PAD = 6;

/**
 * شريط «اسحب للتأكيد»: السحب يؤكد مباشرة، والنقر مرتين (للمن لا يستطيع السحب) يؤكد، ولوحة المفاتيح (Enter) تؤكد.
 * النقرة الأولى تُظهر تلميحاً فقط حتى لا تحدث موافقة بالخطأ.
 */
export function Slide({ label, doneLabel, onConfirm, disabled }: Props) {
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x0: number; range: number; moved: number } | null>(null);
  const [p, setP] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [done, setDone] = useState(false);
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(t);
  }, [armed]);

  const complete = () => {
    setArmed(false);
    setP(0);
    setDone(true);
    if (onConfirm() === false) setDone(false);
  };

  const range = () => (track.current ? Math.max(1, track.current.clientWidth - KNOB - PAD * 2) : 1);

  const down = (e: RPointerEvent<HTMLButtonElement>) => {
    if (disabled || done) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x0: e.clientX, range: range(), moved: 0 };
    setDragging(true);
  };
  const move = (e: RPointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d) return;
    // الواجهة RTL: المقبض يبدأ يميناً ويُسحب يساراً
    const rtl = track.current ? getComputedStyle(track.current).direction === 'rtl' : true;
    const dx = rtl ? d.x0 - e.clientX : e.clientX - d.x0;
    d.moved = Math.max(d.moved, Math.abs(dx));
    setP(Math.max(0, Math.min(1, dx / d.range)));
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    setDragging(false);
    if (!d) return;
    if (d.moved < 6) return; // نقرة: يعالجها onClick
    if (p >= 0.85) complete();
    else setP(0);
  };
  const click = (e: React.MouseEvent) => {
    if (disabled || done) return;
    if (e.detail === 0) return complete(); // لوحة المفاتيح
    if (drag.current === null && p === 0 && !dragging) {
      if (armed) complete();
      else setArmed(true);
    }
  };

  const style = dragging || p > 0 ? { insetInlineStart: PAD + p * (track.current ? range() : 0), transition: dragging ? 'none' : undefined } : undefined;

  return (
    <div ref={track} className={`slide${done ? ' done' : ''}`} aria-disabled={disabled || undefined} style={disabled ? { opacity: 0.5 } : undefined}>
      <div className="fill" style={!done && p > 0 ? { width: `${p * 100}%`, transition: 'none' } : undefined} />
      <div className={`lbl${armed ? ' hintc' : ''}`} aria-live="polite">
        {done ? doneLabel : armed ? 'اضغط مرة أخرى للتأكيد' : label}
      </div>
      <button type="button" className="knob" disabled={disabled || done} aria-label={`${label}. اسحب المقبض أو اضغط مرتين أو استعمل Enter`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={click} style={style}>
        <Icon n={done ? 'check' : 'go'} />
      </button>
    </div>
  );
}
