// 盤の表示。DOM はいちど作って、あとは状態に合わせてクラスと中身を差し替える
// （マスを作り直さないので、バネの演出が途中で切れない）。
// グリッドは行・列の両方を明示し、ブロックの境目だけ太い線になるよう「線のトラック」を挟む。
import { blockOf, type Shape } from '../logic.ts';
import { animalIcon } from './animal-art.ts';
import { animalOf } from '../animals.ts';

export interface ViewState {
  vals: number[];
  notes: number[];
  sel: number;
  /** 光らせるどうぶつ（0 = なし） */
  lit: number;
  wrong: ReadonlySet<number>;
  focus: ReadonlySet<number>;
  hintCell: number;
}

// 線とふちの太さは CSS の変数（--thin・--thick・--bpad。game.css）。小さな画面の 9×9 だけ細くして、マスを大きくする。

export class BoardView {
  readonly el: HTMLElement;
  events: { onTap?: (i: number) => void } = {};
  private cells: HTMLElement[] = [];
  private lastVal: number[];
  private lastNote: number[];
  private ro: ResizeObserver;
  private timers = new Set<number>();
  private tapHandler: (ev: PointerEvent) => void;

  constructor(
    private host: HTMLElement,
    private s: Shape,
    private given: readonly number[],
  ) {
    const n = s.n;
    this.lastVal = new Array(n * n).fill(-1);
    this.lastNote = new Array(n * n).fill(-1);
    this.el = document.createElement('div');
    this.el.className = `board n${n}`;
    const track = (len: number, per: number): string => {
      const parts: string[] = [];
      for (let k = 0; k < len; k++) {
        parts.push('minmax(0, 1fr)');
        if (k < len - 1) parts.push((k + 1) % per === 0 ? 'var(--thick)' : 'var(--thin)');
      }
      return parts.join(' ');
    };
    this.el.style.gridTemplateColumns = track(n, s.bw);
    this.el.style.gridTemplateRows = track(n, s.bh);
    for (let i = 0; i < n * n; i++) {
      const r = Math.floor(i / n);
      const c = i % n;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cell';
      const br = Math.floor(r / s.bh);
      const bc = Math.floor(c / s.bw);
      if ((br + bc) % 2 === 1) b.classList.add('alt');
      if (given[i]) b.classList.add('given');
      b.dataset.i = String(i);
      // 線のトラックを挟むので、行・列の番号は 2 倍して 1 を足す
      b.style.gridRow = String(r * 2 + 1);
      b.style.gridColumn = String(c * 2 + 1);
      b.innerHTML = '<span class="cv"></span><span class="cn"></span>';
      this.cells.push(b);
      this.el.appendChild(b);
    }
    host.prepend(this.el);
    // マスのあいだの線とふちを押しても、いちばん近いマスを押したことにする（マスが小さい画面で指が外れにくい）
    this.tapHandler = (ev) => {
      ev.preventDefault();
      this.events.onTap?.(this.cellAt(ev.clientX, ev.clientY));
    };
    this.el.addEventListener('pointerdown', this.tapHandler);
    this.ro = new ResizeObserver(() => this.fit());
    this.ro.observe(host);
    this.fit();
  }

  /** 画面の座標にいちばん近いマス。線やふちの上なら、隣り合うマスの真ん中で分ける。 */
  private cellAt(x: number, y: number): number {
    const n = this.s.n;
    const pick = (at: (k: number) => DOMRect, v: number, lo: 'left' | 'top', hi: 'right' | 'bottom'): number => {
      for (let k = 0; k < n - 1; k++) if (v < (at(k)[hi] + at(k + 1)[lo]) / 2) return k;
      return n - 1;
    };
    const c = pick((k) => this.cells[k]!.getBoundingClientRect(), x, 'left', 'right');
    const r = pick((k) => this.cells[k * n]!.getBoundingClientRect(), y, 'top', 'bottom');
    return r * n + c;
  }

  /** 盤を、置き場所に収まる最大の正方形にする。 */
  private fit(): void {
    const w = this.host.clientWidth;
    // 盤の下にメッセージ欄（.msg）が同じ置き場所にあるので、その高さを引く
    const msg = this.host.querySelector<HTMLElement>('.msg');
    const h = this.host.clientHeight - (msg ? msg.offsetHeight + 6 : 0);
    const size = Math.max(0, Math.floor(Math.min(w, h)));
    this.el.style.width = `${size}px`;
    this.el.style.height = `${size}px`;
  }

  private later(fn: () => void, ms: number): void {
    const id = window.setTimeout(() => {
      this.timers.delete(id);
      fn();
    }, ms);
    this.timers.add(id);
  }

  private notesHtml(mask: number): string {
    const cols = this.s.n === 4 ? 2 : 3;
    let html = '';
    for (let d = 1; d <= this.s.n; d++) {
      if (!(mask & (1 << d))) continue;
      const k = d - 1;
      html += `<i class="nt" style="grid-column:${(k % cols) + 1};grid-row:${Math.floor(k / cols) + 1}">${animalIcon(d)}</i>`;
    }
    return html;
  }

  render(v: ViewState): void {
    const { s } = this;
    const n = s.n;
    const selR = v.sel >= 0 ? Math.floor(v.sel / n) : -1;
    const selC = v.sel >= 0 ? v.sel % n : -1;
    const selB = v.sel >= 0 ? blockOf(s, v.sel) : -1;
    const cols = n === 4 ? 2 : 3;
    const rows = n === 4 ? 2 : n === 6 ? 2 : 3;
    for (let i = 0; i < n * n; i++) {
      const el = this.cells[i]!;
      const val = v.vals[i]!;
      const cv = el.firstElementChild as HTMLElement;
      const cn = el.lastElementChild as HTMLElement;
      if (this.lastVal[i] !== val) {
        cv.innerHTML = val ? animalIcon(val) : '';
        el.setAttribute('aria-label', `${Math.floor(i / n) + 1} 行 ${(i % n) + 1} 列 ${val ? animalOf(val).name : 'あき'}`);
        this.lastVal[i] = val;
      }
      const note = val ? 0 : v.notes[i]!;
      if (this.lastNote[i] !== note) {
        cn.innerHTML = note ? this.notesHtml(note) : '';
        cn.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
        cn.style.gridTemplateRows = `repeat(${rows}, 1fr)`;
        this.lastNote[i] = note;
      }
      const r = Math.floor(i / n);
      const c = i % n;
      const peer = v.sel >= 0 && i !== v.sel && (r === selR || c === selC || blockOf(s, i) === selB);
      el.classList.toggle('sel', i === v.sel);
      el.classList.toggle('peer', peer);
      el.classList.toggle('same', v.lit > 0 && val === v.lit);
      el.classList.toggle('wrong', v.wrong.has(i));
      el.classList.toggle('focus', v.focus.has(i));
      el.classList.toggle('hint', i === v.hintCell);
    }
  }

  /** 置いた直後の小さなバネ。 */
  pop(i: number): void {
    const cv = this.cells[i]?.firstElementChild as HTMLElement | undefined;
    if (!cv) return;
    cv.classList.remove('pop');
    void cv.offsetWidth; // アニメーションを頭から
    cv.classList.add('pop');
  }

  /** 行・列・ブロックが完成したときの、順に跳ねる波。 */
  wave(cells: number[]): void {
    cells.forEach((i, k) => {
      const el = this.cells[i]!;
      el.style.setProperty('--d', `${k * 45}ms`);
      el.classList.remove('wave');
      void el.offsetWidth;
      el.classList.add('wave');
    });
    this.later(() => cells.forEach((i) => this.cells[i]!.classList.remove('wave')), cells.length * 45 + 700);
  }

  /** クリアの演出: 左上から斜めに、動物たちが順に跳ねる。待つべきミリ秒を返す。 */
  celebrate(): number {
    const n = this.s.n;
    this.el.classList.add('win');
    this.cells.forEach((el, i) => {
      const r = Math.floor(i / n);
      const c = i % n;
      el.style.setProperty('--d', `${(r + c) * 70}ms`);
      el.classList.remove('sel', 'peer', 'same', 'focus', 'hint', 'wrong');
    });
    return (2 * (n - 1)) * 70 + 700;
  }

  destroy(): void {
    this.timers.forEach((t) => window.clearTimeout(t));
    this.ro.disconnect();
    this.el.removeEventListener('pointerdown', this.tapHandler);
    this.el.remove();
  }
}
