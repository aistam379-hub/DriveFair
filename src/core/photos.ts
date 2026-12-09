// صور تركيبية (SVG) تُستعمل في التجربة المرجعية وعند عدم توفر كاميرا، وتصغير الصور الحقيقية قبل حفظها.
// الصورة تُخزَّن كنص (data URL) فتُجزَّأ ببصمة SHA-256 مباشرة.

export type PhotoTag = 'handover' | 'return' | 'damage';

const TAG_COLOR: Record<PhotoTag, { bg: string; body: string }> = {
  handover: { bg: '#e8f1ec', body: '#b9c4cc' },
  return: { bg: '#e9eef4', body: '#aab7c2' },
  damage: { bg: '#f3e8e6', body: '#c4b3b0' },
};

const SLOT_LABEL: Record<string, string> = { front: 'أمام', back: 'خلف', right: 'يمين', left: 'يسار', damage: 'الضرر' };

function carShape(slot: string, body: string): string {
  const dark = '#2b323a';
  if (slot === 'front' || slot === 'back') {
    const lamp = slot === 'front' ? '#fff3b0' : '#ef6a5b';
    return `
      <rect x="78" y="86" width="164" height="62" rx="16" fill="${body}"/>
      <path d="M100 88 L116 56 Q120 50 128 50 L192 50 Q200 50 204 56 L220 88 Z" fill="${body}"/>
      <path d="M112 86 L124 60 L196 60 L208 86 Z" fill="${dark}" opacity=".85"/>
      <rect x="88" y="104" width="30" height="14" rx="6" fill="${lamp}"/>
      <rect x="202" y="104" width="30" height="14" rx="6" fill="${lamp}"/>
      <rect x="132" y="116" width="56" height="18" rx="4" fill="#fff"/>
      <rect x="86" y="146" width="30" height="16" rx="5" fill="${dark}"/>
      <rect x="204" y="146" width="30" height="16" rx="5" fill="${dark}"/>`;
  }
  const flip = slot === 'left' ? 'translate(320 0) scale(-1 1)' : '';
  return `
    <g transform="${flip}">
      <path d="M40 132 L58 102 Q64 94 76 92 L122 86 Q134 68 152 64 L206 64 Q224 64 236 82 L252 102 Q282 106 286 126 L286 142 L40 142 Z" fill="${body}"/>
      <path d="M132 88 Q142 72 156 70 L200 70 Q214 70 222 86 Z" fill="${dark}" opacity=".85"/>
      <line x1="176" y1="70" x2="176" y2="90" stroke="${body}" stroke-width="3"/>
      <rect x="270" y="112" width="14" height="8" rx="3" fill="#fff3b0"/>
      <rect x="40" y="112" width="10" height="8" rx="3" fill="#ef6a5b"/>
      <circle cx="96" cy="144" r="21" fill="${dark}"/><circle cx="96" cy="144" r="9" fill="#cfd6dc"/>
      <circle cx="232" cy="144" r="21" fill="${dark}"/><circle cx="232" cy="144" r="9" fill="#cfd6dc"/>
    </g>`;
}

/** صورة تركيبية لزاوية معينة. variant يغيّر اللون قليلاً فتختلف بصمات الصور. */
export function syntheticPhoto(slot: string, tag: PhotoTag, variant = 0): string {
  const c = TAG_COLOR[tag];
  const label = SLOT_LABEL[slot] ?? slot;
  const scratch =
    tag === 'damage'
      ? '<path d="M150 100 L196 112 M156 112 L204 124 M148 120 L190 130" stroke="#b42318" stroke-width="3" stroke-linecap="round" fill="none"/>'
      : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200" width="640" height="400">
    <rect width="320" height="200" fill="${c.bg}"/>
    <ellipse cx="160" cy="166" rx="120" ry="9" fill="#000" opacity=".12"/>
    ${carShape(slot === 'damage' ? 'right' : slot, c.body)}
    ${scratch}
    <text x="14" y="26" font-family="sans-serif" font-size="14" fill="#444" direction="rtl">${label} · تجريبية #${variant}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/** يصغّر صورة حقيقية إلى JPEG بحد أقصى للضلع الأطول، لتبقى مساحة التخزين صغيرة */
export function resizeImage(file: File, maxSide = 900, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, maxSide / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * k);
      canvas.height = Math.round(img.height * k);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error('تعذر معالجة الصورة'));
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('الملف ليس صورة صالحة'));
    };
    img.src = url;
  });
}
