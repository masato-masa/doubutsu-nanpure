// アプリアイコン: 地の上に 2×2 の盤。ねこ・かえる・ぶた・ぺんぎんが 1 ぴきずつ。  node --experimental-strip-types scripts/build-icons.mjs
import { createRequire } from 'node:module';
import { animalBody } from '../src/ui/animal-art.ts';
const sharp = createRequire(import.meta.url)('sharp');

const svg = (size) => {
  const cell = 38;
  const o = 12;
  const g = 3;
  const place = (id, r, c) => {
    const x = o + c * (cell + g);
    const y = o + r * (cell + g);
    return `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="9" fill="${(r + c) % 2 ? '#fcf3ec' : '#ffffff'}"/>` +
      `<g transform="translate(${x + 2} ${y + 2}) scale(${(cell - 4) / 100})">${animalBody(id)}</g>`;
  };
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">` +
    `<rect width="100" height="100" fill="#f6f5ef"/>` +
    `<rect x="8" y="8" width="84" height="84" rx="18" fill="#cdbdb2"/>` +
    place('neko', 0, 0) + place('kaeru', 0, 1) + place('buta', 1, 0) + place('pengin', 1, 1) +
    `</svg>`
  );
};
for (const [size, name] of [[192, 'icon-192.png'], [512, 'icon-512.png'], [180, 'apple-touch-icon.png'], [64, 'favicon.png']]) {
  await sharp(Buffer.from(svg(size))).png({ compressionLevel: 9 }).toFile(`public/${name}`);
}
console.log('icons done');
