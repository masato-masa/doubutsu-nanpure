// 効果音は WebAudio で合成する（音声ファイルを持たない）。URL に ?mute を付けると鳴らさない。
import { settings } from './storage.ts';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const forceMute = typeof location !== 'undefined' && new URLSearchParams(location.search).has('mute');
let on = !forceMute && settings.sfx();

export const isOn = (): boolean => on;
export function setOn(v: boolean): void {
  on = v && !forceMute;
  settings.setSfx(v);
}

function audio(): AudioContext | null {
  if (!on) return null;
  try {
    if (!ctx) {
      ctx = new AudioContext();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 20;
      comp.ratio.value = 6;
      comp.attack.value = 0.003;
      comp.release.value = 0.15;
      master = ctx.createGain();
      master.gain.value = 0.85;
      master.connect(comp).connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

const last: Record<string, number> = {};
const gate = (k: string, ms: number): boolean => {
  const n = performance.now();
  if (n - (last[k] ?? -1e9) < ms) return false;
  last[k] = n;
  return true;
};

function tone(freq: number, dur: number, type: OscillatorType, vol: number, at = 0, slideTo?: number, lp = 0): void {
  const c = audio();
  if (!c || !master) return;
  const t0 = c.currentTime + at;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  if (lp) {
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = lp;
    o.connect(f).connect(g);
  } else o.connect(g);
  g.connect(master);
  o.start(t0);
  o.stop(t0 + dur + 0.03);
}

const buzz = (ms: number | number[]): void => {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* 無視 */
  }
};

// どうぶつごとの音（ペンタトニック: ド レ ミ ソ ラ を 2 オクターブ）。置いた順がそのままメロディになる。
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19];
const noteHz = (d: number): number => 523.25 * Math.pow(2, PENTA[(d - 1) % PENTA.length]! / 12);

export const sfx = {
  /** マスを選んだ */
  select(): void {
    if (!gate('select', 40)) return;
    tone(420, 0.04, 'sine', 0.03, 0, 0, 2400);
    buzz(3);
  },
  /** どうぶつを置いた */
  place(d: number): void {
    const f = noteHz(d);
    tone(f, 0.26, 'triangle', 0.09, 0, 0, 3600);
    tone(f * 2, 0.14, 'sine', 0.022, 0.01);
    buzz(8);
  },
  /** メモを置いた・外した */
  note(): void {
    if (!gate('note', 30)) return;
    tone(1180, 0.05, 'sine', 0.04, 0, 0, 3000);
    buzz(4);
  },
  erase(): void {
    tone(360, 0.09, 'sine', 0.05, 0, 220, 2000);
  },
  back(): void {
    if (!gate('back', 30)) return;
    tone(380, 0.06, 'sine', 0.04, 0, 250, 2400);
  },
  /** できなかった（手がかりのマス・えんぴつ中の置けないマス） */
  blocked(): void {
    if (!gate('blocked', 120)) return;
    tone(190, 0.12, 'triangle', 0.07, 0, 140, 900);
    buzz(18);
  },
  hint(): void {
    tone(880, 0.12, 'sine', 0.08, 0, 0, 3000);
    tone(1318.5, 0.2, 'sine', 0.07, 0.1, 0, 3000);
    buzz(10);
  },
  /** まちがいを見る: ok = まちがい無し */
  check(ok: boolean): void {
    if (ok) {
      tone(784, 0.12, 'sine', 0.07, 0, 0, 3000);
      tone(1046.5, 0.2, 'sine', 0.07, 0.09, 0, 3000);
    } else {
      tone(300, 0.14, 'triangle', 0.07, 0, 240, 1200);
      tone(300, 0.14, 'triangle', 0.06, 0.12, 240, 1200);
      buzz([10, 40, 10]);
    }
  },
  /** 行・列・ブロックが完成した */
  unit(): void {
    [0, 4, 7].forEach((s, i) => {
      const f = 659.25 * Math.pow(2, s / 12);
      tone(f, 0.22, 'triangle', 0.07, i * 0.07, 0, 3400);
    });
    buzz([8, 30, 12]);
  },
  /** クリア */
  clear(): void {
    [0, 4, 7, 12, 16, 19].forEach((s, i) => {
      const f = 523.25 * Math.pow(2, s / 12);
      tone(f, 0.5, 'triangle', 0.08, i * 0.1, 0, 3400);
      tone(f * 2, 0.3, 'sine', 0.025, i * 0.1 + 0.02);
    });
    buzz(60);
  },
};
