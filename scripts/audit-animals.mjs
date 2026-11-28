// どうぶつの見分けやすさの監査（色覚の見え方・白黒）。  node scripts/audit-animals.mjs [--png 出力フォルダ]
//   各どうぶつの SVG を 64×64 に描き、白地に重ねた画像どうしを比べる。
//   ・色覚シミュレーション: Machado 2009（重度 1.0）の P型（1型 = 赤が見えない）・D型（2型 = 緑が見えない）・T型（3型 = 青が見えない）。
//   ・「平均色」の ΔE2000 = 絵の面積で重みづけした平均色どうしの色差（色だけの違い）。
//   ・「絵全体」の ΔE2000 = 同じ位置の画素どうしの色差の平均（色 + 形 = 耳・目・鼻の違い）。
//   ・白黒 = L* だけ。「白黒の絵全体」は L* の差の平均、「輪郭の重なり」は不透明な部分の IoU（形の近さ）。
//   9 種のうち、どの 2 種の組でも（通常・P・D・T・白黒）「絵全体」の色差が FLOOR_FULL 以上であること。
import sharp from 'sharp';
import { mkdirSync, writeFileSync } from 'node:fs';
import { ANIMALS } from '../src/animals.ts';
import { animalSvgString } from '../src/ui/animal-art.ts';

const S = 64;
const FLOOR_FULL = 12; // 絵全体の ΔE2000 の最小（どの型でも）。これ未満は「見分けにくい組」
const FLOOR_SHAPE_IOU = 0.97; // 輪郭がこれ以上重なる組は、白黒の絵全体の差が下の FLOOR_GRAY_SHAPE 以上であること（くま・ぱんだは輪郭が近いが、白と茶で大きく違う）
const FLOOR_GRAY_SHAPE = 15;

const MATS = {
  normal: null,
  P: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  D: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
  T: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
};

const toLin = (c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toLab = (r, g, b) => {
  const [R, G, B] = [toLin(r), toLin(g), toLin(b)];
  const X = (0.4124564 * R + 0.3575761 * G + 0.1804375 * B) / 0.95047;
  const Y = 0.2126729 * R + 0.7151522 * G + 0.072175 * B;
  const Z = (0.0193339 * R + 0.119192 * G + 0.9503041 * B) / 1.08883;
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const [fx, fy, fz] = [f(X), f(Y), f(Z)];
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
};
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const simulate = (m, r, g, b) => {
  const [R, G, B] = [toLin(r), toLin(g), toLin(b)];
  if (!m) return [R, G, B];
  return [clamp01(m[0] * R + m[1] * G + m[2] * B), clamp01(m[3] * R + m[4] * G + m[5] * B), clamp01(m[6] * R + m[7] * G + m[8] * B)];
};
const fromLin = (v) => Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));

// CIEDE2000
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;
function de2000(l1, l2) {
  const [L1, a1, b1] = l1;
  const [L2, a2, b2] = l2;
  const C1 = Math.hypot(a1, b1);
  const C2 = Math.hypot(a2, b2);
  const Cb = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cb ** 7 / (Cb ** 7 + 25 ** 7)));
  const a1p = (1 + G) * a1;
  const a2p = (1 + G) * a2;
  const C1p = Math.hypot(a1p, b1);
  const C2p = Math.hypot(a2p, b2);
  const h = (b, a) => (b === 0 && a === 0 ? 0 : (deg(Math.atan2(b, a)) + 360) % 360);
  const h1 = h(b1, a1p);
  const h2 = h(b2, a2p);
  const dL = L2 - L1;
  const dC = C2p - C1p;
  let dh = 0;
  if (C1p * C2p !== 0) {
    dh = h2 - h1;
    if (dh > 180) dh -= 360;
    else if (dh < -180) dh += 360;
  }
  const dH = 2 * Math.sqrt(C1p * C2p) * Math.sin(rad(dh / 2));
  const Lb = (L1 + L2) / 2;
  const Cbp = (C1p + C2p) / 2;
  let hb = h1 + h2;
  if (C1p * C2p === 0) hb = h1 + h2;
  else if (Math.abs(h1 - h2) <= 180) hb = (h1 + h2) / 2;
  else hb = (h1 + h2 + (h1 + h2 < 360 ? 360 : -360)) / 2;
  const T = 1 - 0.17 * Math.cos(rad(hb - 30)) + 0.24 * Math.cos(rad(2 * hb)) + 0.32 * Math.cos(rad(3 * hb + 6)) - 0.2 * Math.cos(rad(4 * hb - 63));
  const dTh = 30 * Math.exp(-(((hb - 275) / 25) ** 2));
  const Rc = 2 * Math.sqrt(Cbp ** 7 / (Cbp ** 7 + 25 ** 7));
  const Sl = 1 + (0.015 * (Lb - 50) ** 2) / Math.sqrt(20 + (Lb - 50) ** 2);
  const Sc = 1 + 0.045 * Cbp;
  const Sh = 1 + 0.015 * Cbp * T;
  const Rt = -Math.sin(rad(2 * dTh)) * Rc;
  return Math.sqrt((dL / Sl) ** 2 + (dC / Sc) ** 2 + (dH / Sh) ** 2 + Rt * ((dC / Sc) * (dH / Sh)));
}

// 描く
const imgs = [];
for (const a of ANIMALS) {
  const { data } = await sharp(Buffer.from(animalSvgString(a.id, S)), { density: 72 * 4 }).resize(S, S).raw().ensureAlpha().toBuffer({ resolveWithObject: true });
  imgs.push(data); // RGBA
}

const modes = Object.keys(MATS);
const names = ANIMALS.map((a) => a.name);
/** mode ごとの {lab: 画素の Lab の配列（白地に重ねたもの）, mean: 平均色の Lab（不透明な画素の平均）, rgb: 色覚シミュレーション後の RGB（PNG 出力用）} */
const view = {};
for (const mode of modes) {
  view[mode] = imgs.map((data) => {
    const lab = [];
    const rgb = Buffer.alloc(S * S * 3);
    let sum = [0, 0, 0];
    let cnt = 0;
    for (let i = 0; i < S * S; i++) {
      const al = data[i * 4 + 3] / 255;
      // 白地に重ねる（アルファ合成は sRGB 値のまま。画面の見え方と同じ）
      const c = [0, 1, 2].map((k) => data[i * 4 + k] * al + 255 * (1 - al));
      const sim = simulate(MATS[mode], ...c).map(fromLin);
      rgb[i * 3] = sim[0];
      rgb[i * 3 + 1] = sim[1];
      rgb[i * 3 + 2] = sim[2];
      const L = toLab(...sim);
      lab.push(L);
      if (al > 0.5) {
        const ls = toLab(...simulate(MATS[mode], data[i * 4], data[i * 4 + 1], data[i * 4 + 2]).map(fromLin));
        sum = sum.map((x, k) => x + ls[k]);
        cnt++;
      }
    }
    return { lab, rgb, mean: sum.map((x) => x / cnt) };
  });
}

const pairs = [];
for (let i = 0; i < ANIMALS.length; i++) for (let j = i + 1; j < ANIMALS.length; j++) pairs.push([i, j]);
const result = {};
for (const mode of modes) {
  const rows = pairs.map(([i, j]) => {
    const A = view[mode][i];
    const B = view[mode][j];
    let sum = 0;
    for (let p = 0; p < S * S; p += 1) sum += de2000(A.lab[p], B.lab[p]);
    return { pair: `${names[i]}-${names[j]}`, mean: de2000(A.mean, B.mean), full: sum / (S * S) };
  });
  result[mode] = rows;
}
// 白黒（L* だけ）と輪郭の重なり
const gray = pairs.map(([i, j]) => {
  const A = view.normal[i].lab;
  const B = view.normal[j].lab;
  let sum = 0;
  for (let p = 0; p < S * S; p++) sum += Math.abs(A[p][0] - B[p][0]);
  let inter = 0;
  let uni = 0;
  for (let p = 0; p < S * S; p++) {
    const a = imgs[i][p * 4 + 3] > 128;
    const b = imgs[j][p * 4 + 3] > 128;
    if (a && b) inter++;
    if (a || b) uni++;
  }
  return { pair: `${names[i]}-${names[j]}`, full: sum / (S * S), iou: inter / uni };
});

let bad = 0;
const fmt = (x) => x.toFixed(1);
console.log('組ごとの最小（絵全体の ΔE2000 / 平均色の ΔE2000）');
for (const mode of modes) {
  const byFull = [...result[mode]].sort((a, b) => a.full - b.full);
  const byMean = [...result[mode]].sort((a, b) => a.mean - b.mean);
  console.log(
    `${mode.padEnd(6)} 絵全体 最小 ${fmt(byFull[0].full)} (${byFull[0].pair}) 2 番目 ${fmt(byFull[1].full)} (${byFull[1].pair}) | 平均色 最小 ${fmt(byMean[0].mean)} (${byMean[0].pair}) 2 番目 ${fmt(byMean[1].mean)} (${byMean[1].pair})`,
  );
  for (const r of byFull) if (r.full < FLOOR_FULL) { bad++; console.log(`  × ${mode}: ${r.pair} 絵全体 ${fmt(r.full)} < ${FLOOR_FULL}`); }
}
const gFull = [...gray].sort((a, b) => a.full - b.full);
const gIou = [...gray].sort((a, b) => b.iou - a.iou);
console.log(`白黒   絵全体(ΔL*) 最小 ${fmt(gFull[0].full)} (${gFull[0].pair}) 2 番目 ${fmt(gFull[1].full)} (${gFull[1].pair}) | 輪郭の重なり 最大 ${gIou[0].iou.toFixed(3)} (${gIou[0].pair}) 2 番目 ${gIou[1].iou.toFixed(3)} (${gIou[1].pair})`);
for (const g of gray) {
  if (g.full < FLOOR_FULL) { bad++; console.log(`  × 白黒: ${g.pair} 絵全体 ${fmt(g.full)} < ${FLOOR_FULL}`); }
  if (g.iou > FLOOR_SHAPE_IOU && g.full < FLOOR_GRAY_SHAPE) { bad++; console.log(`  × 輪郭: ${g.pair} 重なり ${g.iou.toFixed(3)} で白黒の差 ${fmt(g.full)} < ${FLOOR_GRAY_SHAPE}`); }
}

const png = process.argv.indexOf('--png');
if (png > 0) {
  const dir = process.argv[png + 1];
  mkdirSync(dir, { recursive: true });
  const cell = 96;
  const all = [...modes, 'gray'];
  const W = ANIMALS.length * cell;
  const H = all.length * cell;
  const out = Buffer.alloc(W * H * 3, 255);
  all.forEach((mode, row) => {
    ANIMALS.forEach((_, col) => {
      const src = mode === 'gray' ? view.normal[col].lab.map(([L]) => [Math.round((L / 100) * 255)]) : null;
      for (let y = 0; y < cell; y++) {
        for (let x = 0; x < cell; x++) {
          const p = Math.floor((y * S) / cell) * S + Math.floor((x * S) / cell);
          const o = ((row * cell + y) * W + col * cell + x) * 3;
          if (src) out[o] = out[o + 1] = out[o + 2] = src[p][0];
          else {
            out[o] = view[mode][col].rgb[p * 3];
            out[o + 1] = view[mode][col].rgb[p * 3 + 1];
            out[o + 2] = view[mode][col].rgb[p * 3 + 2];
          }
        }
      }
    });
  });
  await sharp(out, { raw: { width: W, height: H, channels: 3 } }).png().toFile(`${dir}/animals-cvd.png`);
  writeFileSync(`${dir}/animals-cvd.txt`, `行: ${all.join(' / ')}\n列: ${names.join(' ')}\n`);
}
console.log(bad ? `\n見分けにくい組 ${bad} 件` : '\nすべて合格');
process.exit(bad ? 1 : 0);
