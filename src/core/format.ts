// تنسيق الأوقات والأرقام. الأرقام لاتينية دائماً، والأوقات ISO محلية بلا منطقة زمنية.

const p2 = (n: number): string => String(n).padStart(2, '0');

/** الوقت الحالي بصيغة 2026-11-15T13:05:00 بتوقيت الجهاز */
export function nowIso(d: Date = new Date()): string {
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
}

export const fmtDate = (iso: string): string => iso.slice(0, 10);
export const fmtTime = (iso: string): string => iso.slice(11, 16);
export const fmtDateTime = (iso: string): string => `${fmtDate(iso)} ${fmtTime(iso)}`;

/** قيمة حقل datetime-local (بلا ثوانٍ) إلى ISO محلي */
export const fromInput = (v: string): string => (v.length === 16 ? `${v}:00` : v);
/** ISO محلي إلى قيمة حقل datetime-local */
export const toInput = (iso: string): string => iso.slice(0, 16);

/** يضيف مدة بالساعات إلى ISO محلي */
export function addHours(iso: string, hours: number): string {
  const d = new Date(iso);
  d.setHours(d.getHours() + hours);
  return nowIso(d);
}

/** يضيف أياماً إلى ISO محلي */
export function addDays(iso: string, days: number): string {
  const d = new Date(iso);
  d.setDate(d.getDate() + days);
  return nowIso(d);
}

/** وصف مدة بين وقتين بالساعات الكاملة، للعرض */
export function hoursBetween(fromIso: string, toIso: string): number {
  return Math.floor((new Date(toIso).getTime() - new Date(fromIso).getTime()) / 3_600_000);
}
