import type { CSSProperties } from 'react';

// أيقونات خطية (stroke 1.8) بنفس مجموعة التصميم المعتمد. لا emoji.
const PATHS = {
  back: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
  go: '<path d="M19 12H5"/><path d="m11 18-6-6 6-6"/>',
  fwd: '<path d="m15 6-6 6 6 6"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  office: '<path d="M4 21V5a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v16"/><path d="M14 10h5a1 1 0 0 1 1 1v10"/><path d="M8 8h2M8 12h2M8 16h2M3 21h18"/>',
  scale: '<path d="M12 3v18M6 21h12M5 7h14"/><path d="m5 7-3 7a3 3 0 0 0 6 0z"/><path d="m19 7-3 7a3 3 0 0 0 6 0z"/>',
  block: '<circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/>',
  check: '<path d="m5 12 4.5 4.5L19 7"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  warn: '<path d="M12 3 2 20h20z"/><path d="M12 10v4.5M12 17.5h.01"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h6"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  shield: '<path d="M12 3 4 6v6c0 4.5 3.2 7.8 8 9 4.8-1.2 8-4.5 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12"/><path d="M4 6h.01M4 12h.01M4 18h.01"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/><path d="M3 13h18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  car: '<path d="M5 17v-5l2-5h10l2 5v5"/><path d="M5 17h14M6.5 17v2M17.5 17v2M7 12h10"/>',
  fuel: '<path d="M5 20V6a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v14M4 20h11M14 9h2a2 2 0 0 1 2 2v5a1.5 1.5 0 0 0 3 0V9l-3-3"/>',
  gauge: '<path d="M4 16a8 8 0 1 1 16 0"/><path d="m12 16 4-5"/>',
  wifioff: '<path d="M3 3l18 18"/><path d="M8.5 16.4a5 5 0 0 1 7 0"/><path d="M5 12.9a10 10 0 0 1 5.1-2.7"/><path d="M2 9a15 15 0 0 1 5.2-3.2"/><path d="M12 20h.01"/>',
  wifi: '<path d="M2 9a15 15 0 0 1 20 0"/><path d="M5 12.9a10 10 0 0 1 14 0"/><path d="M8.5 16.4a5 5 0 0 1 7 0"/><path d="M12 20h.01"/>',
  sync: '<path d="M20 8a8 8 0 0 0-14-2L4 8M4 4v4h4"/><path d="M4 16a8 8 0 0 0 14 2l2-2M20 20v-4h-4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  hash: '<path d="M5 9h14M5 15h14M10 4 8 20M16 4l-2 16"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  money: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/>',
  pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  inbox: '<path d="M4 13h4l1.5 3h5L16 13h4"/><path d="M4 13 6 5h12l2 8v6H4z"/>',
  dl: '<path d="M12 4v12M7 11l5 5 5-5M5 20h14"/>',
  circleminus: '<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>',
  cmp: '<rect x="3" y="5" width="8" height="14" rx="2"/><rect x="13" y="5" width="8" height="14" rx="2"/>',
  swap: '<path d="M7 4 3 8l4 4"/><path d="M3 8h14"/><path d="m17 20 4-4-4-4"/><path d="M21 16H7"/>',
  tool: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.7 2.7-2.3-.7-.7-2.3z"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6"/><path d="M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ n, size, style, className }: { n: IconName; size?: number; style?: CSSProperties; className?: string }) {
  const s: CSSProperties | undefined = size ? { width: size, height: size, ...style } : style;
  return <svg className={`ic${className ? ` ${className}` : ''}`} style={s} viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: PATHS[n] }} />;
}

/** شعار DriveFair: نفس public/icon.svg (سيارة بيضاء على مربع زمردي) */
export function Logo({ size = 36 }: { size?: number }) {
  return (
    <svg className="logo" viewBox="0 0 64 64" width={size} height={size} role="img" aria-label="DriveFair">
      <defs>
        <linearGradient id="df-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#0a8f66" />
          <stop offset="1" stopColor="#047857" />
        </linearGradient>
        <linearGradient id="df-s" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity=".28" />
          <stop offset=".5" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#df-g)" />
      <rect width="64" height="64" rx="16" fill="url(#df-s)" />
      <path fill="#fff" d="M9 40v-5.2c0-2.2 1.5-4 3.6-4.5l6.2-1.4 4.6-7.3c.9-1.4 2.4-2.1 4-2.1h14.4c1.7 0 3.3.8 4.3 2.2l4.9 6.6 3.2.7c2.4.5 4.2 2.6 4.2 5V40c0 1.7-1.3 3-3 3h-3.4a6.6 6.6 0 0 0-13 0H29.5a6.6 6.6 0 0 0-13 0H12c-1.7 0-3-1.3-3-3z" />
      <path fill="#059669" d="M25 30.4l3.6-5.7c.3-.5.8-.7 1.3-.7H34v6.4zM37 30.4V24h3.3c.6 0 1.1.3 1.5.8l4.2 5.6z" />
      <g fill="#fff" stroke="#047857" strokeWidth="2.4">
        <circle cx="23" cy="43" r="5.6" />
        <circle cx="46" cy="43" r="5.6" />
      </g>
      <g fill="#047857">
        <circle cx="23" cy="43" r="1.8" />
        <circle cx="46" cy="43" r="1.8" />
      </g>
      <path d="M50.5 34.5h3.2" stroke="#34d399" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}
