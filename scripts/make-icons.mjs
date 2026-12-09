// يولّد أيقونات PNG من public/icon.svg (السيارة). التشغيل: npm run icons
import sharp from 'sharp';
import { readFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const svg = readFileSync(join(root, 'public/icon.svg'));
mkdirSync(join(root, 'public/icons'), { recursive: true });

for (const size of [180, 192, 512]) {
  await sharp(svg, { density: 384 }).resize(size, size).png().toFile(join(root, `public/icons/icon-${size}.png`));
}
// نسخة maskable: الأيقونة داخل هامش آمن 20% على خلفية خضراء كاملة
const inner = await sharp(svg, { density: 384 }).resize(360, 360).png().toBuffer();
await sharp({ create: { width: 512, height: 512, channels: 4, background: '#059669' } })
  .composite([{ input: inner, left: 76, top: 76 }])
  .png()
  .toFile(join(root, 'public/icons/icon-maskable-512.png'));
console.log('icons ok');
