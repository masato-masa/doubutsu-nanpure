import { animalOf } from '../../animals.ts';
import { findHint } from '../../hint.ts';
import { completedUnits, topology } from '../../logic.ts';
import { getLevel, nextLevelId, puzzleOf, shapeOfLevel, solutionOf } from '../../levels.ts';
import { animalIcon } from '../animal-art.ts';
import { BoardView } from '../boardview.ts';
import { iconBack, iconCheck, iconEraser, iconGear, iconHelp, iconHint, iconPencil, iconReset, iconUndo } from '../icons.ts';
import { openHelpSheet, openSettingsSheet } from '../sheets.ts';
import { sfx } from '../sfx.ts';
import type { Deps } from '../types.ts';

const stars = (n: number): string => [0, 1, 2].map((i) => `<span class="star${i < n ? ' on' : ''}">★</span>`).join('');

interface Snap {
  v: number[];
  n: number[];
}

export function renderGame(root: HTMLElement, levelId: string, deps: Deps): () => void {
  const def = getLevel(levelId);
  if (!def) {
    deps.go({ screen: 'home' });
    return () => {};
  }
  const level = def;
  const sh = shapeOfLevel(level);
  const n = sh.n;
  const N = n * n;
  const given = puzzleOf(level);
  const sol = solutionOf(level);
  const next = nextLevelId(level.id);
  const { units, peers } = topology(sh);

  let vals = given.slice();
  let notes: number[] = new Array(N).fill(0);
  let sel = -1;
  let armed = 0; // マスを選ばずにパレットを押したときの「光らせるどうぶつ」
  let pencil = false;
  let hints = 0;
  let wrong: Set<number> = new Set();
  let focus: Set<number> = new Set();
  let hintCell = -1;
  let hintDigit = 0;
  let cleared = false;
  let disposed = false;
  const undo: Snap[] = [];
  let done = new Set<number>(completedUnits(sh, vals, sol));
  const timers = new Set<number>();
  const later = (fn: () => void, ms: number): void => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      if (!disposed) fn();
    }, ms);
    timers.add(id);
  };

  const palette = Array.from({ length: n }, (_, k) => k + 1)
    .map(
      (d) =>
        `<button class="pal" type="button" data-d="${d}" aria-label="${animalOf(d).name}">${animalIcon(d)}</button>`,
    )
    .join('');

  root.innerHTML = `
    <div class="app app-game game-screen n${n}">
      <header class="header">
        <div class="header-row">
          <div class="header-left"><button class="icon-btn back-btn" type="button" aria-label="もどる">${iconBack()}</button></div>
          <h1 class="title">ステージ ${level.id}</h1>
          <div class="header-actions">
            <button class="icon-btn help-btn" type="button" aria-label="遊びかた">${iconHelp()}</button>
            <button class="icon-btn settings-btn" type="button" aria-label="設定">${iconGear()}</button>
          </div>
        </div>
        <div class="status-bar">
          <span class="stat"><span class="stat-label">のこり</span><span class="stat-num left">0</span><span class="stat-label">マス</span></span>
          <span class="stat hints-stat" hidden><span class="stat-label">ヒント</span><span class="stat-num hints">0</span></span>
        </div>
      </header>
      <div class="board-wrap">
        <div class="board-host"><p class="msg" aria-live="polite"></p></div>
      </div>
      <div class="palette">${palette}</div>
      <footer class="footer tools">
        <button class="tool undo-btn" type="button" aria-label="ひとつもどす" disabled>${iconUndo()}</button>
        <button class="tool retry-btn" type="button" aria-label="やりなおし">${iconReset()}</button>
        <button class="tool pencil-btn" type="button" aria-label="えんぴつ（メモ）" aria-pressed="false">${iconPencil()}</button>
        <button class="tool erase-btn" type="button" aria-label="けしごむ">${iconEraser()}</button>
        <button class="tool check-btn" type="button" aria-label="まちがいを見る">${iconCheck()}</button>
        <button class="tool hint-btn" type="button" aria-label="ヒント">${iconHint()}</button>
      </footer>
      <div class="overlay game-message" hidden>
        <div class="sheet message-card">
          <p class="message-title">できた!</p>
          <div class="parade" aria-hidden="true">${Array.from({ length: n }, (_, k) => `<span class="pa" style="--k:${k}">${animalIcon(k + 1)}</span>`).join('')}</div>
          <p class="message-stars"></p>
          <p class="message-sub"></p>
          <div class="message-buttons">
            <button class="sheet-btn next-btn" type="button">つぎへ</button>
            <button class="sheet-btn quiet again-btn" type="button">もういちど</button>
            <button class="sheet-btn quiet select-btn" type="button">ステージへ</button>
          </div>
        </div>
      </div>
    </div>`;
  const q = <T extends HTMLElement>(sel2: string): T => root.querySelector<T>(sel2)!;
  const view = new BoardView(q('.board-host'), sh, given);
  const msgEl = q('.msg');
  const msg = q('.game-message');
  const undoBtn = q<HTMLButtonElement>('.undo-btn');
  const pencilBtn = q<HTMLButtonElement>('.pencil-btn');
  const pals = Array.from(root.querySelectorAll<HTMLButtonElement>('.pal'));
  if (!next) q('.next-btn').setAttribute('hidden', '');

  let msgTimer = 0;
  const say = (html: string, ms = 0): void => {
    window.clearTimeout(msgTimer);
    msgEl.innerHTML = html ? `<span>${html}</span>` : '';
    if (ms > 0) msgTimer = window.setTimeout(() => (msgEl.innerHTML = ''), ms);
  };

  const lit = (): number => (sel >= 0 && vals[sel] ? vals[sel]! : armed);

  const refresh = (): void => {
    view.render({ vals, notes, sel, lit: lit(), wrong, focus, hintCell });
    q('.left').textContent = String(vals.filter((v) => !v).length);
    q('.hints').textContent = String(hints);
    q('.hints-stat').hidden = hints === 0;
    undoBtn.disabled = undo.length === 0 || cleared;
    pencilBtn.setAttribute('aria-pressed', String(pencil));
    pencilBtn.classList.toggle('on', pencil);
    root.classList.toggle('pencil', pencil);
    const count = new Array(n + 1).fill(0) as number[];
    for (const v of vals) if (v) count[v]!++;
    const L = lit();
    pals.forEach((b) => {
      const d = Number(b.dataset.d);
      b.classList.toggle('used', count[d]! >= n);
      b.classList.toggle('armed', L === d && (sel < 0 || !!vals[sel]) && !pencil);
      b.classList.toggle('hintd', hintDigit === d);
      const marked = pencil && sel >= 0 && !vals[sel] && !!(notes[sel]! & (1 << d));
      b.classList.toggle('noted', marked);
    });
  };

  const persist = (): void => {
    if (cleared) return;
    const untouched = vals.every((v, i) => v === given[i]) && notes.every((x) => x === 0);
    if (untouched && hints === 0) deps.store.dropSave(level.id);
    else deps.store.setProgress(level.id, { v: vals.join(''), n: notes.slice(), h: hints });
  };

  // 続きから
  const saved = deps.store.progress(level.id);
  if (saved && saved.v.length === N && saved.n.length === N) {
    const v = Array.from(saved.v, Number);
    const okV = v.every((x, i) => Number.isInteger(x) && x >= 0 && x <= n && (given[i] ? x === given[i] : true));
    const okN = saved.n.every((x) => Number.isInteger(x) && x >= 0 && x < 1 << (n + 1));
    if (okV && okN && !v.every((x, i) => x === sol[i])) {
      vals = v;
      notes = saved.n.slice();
      hints = Math.max(0, Math.floor(saved.h) || 0);
      done = new Set(completedUnits(sh, vals, sol));
    } else deps.store.dropSave(level.id);
  }
  refresh();

  const clearHintMarks = (): void => {
    wrong = new Set();
    focus = new Set();
    hintCell = -1;
    hintDigit = 0;
  };
  const pushUndo = (): void => {
    undo.push({ v: vals.slice(), n: notes.slice() });
  };

  const win = (): void => {
    cleared = true;
    const s = deps.store.record(level.id, hints);
    sel = -1;
    armed = 0;
    clearHintMarks();
    refresh();
    sfx.clear();
    const wait = view.celebrate();
    later(() => {
      q('.message-stars').innerHTML = stars(s);
      q('.message-sub').textContent = hints ? `ヒント ${hints} かい` : 'ヒントなし!';
      msg.hidden = false;
    }, wait);
  };

  /** 置いたあとの共通処理: 完成した行・列・ブロックの演出と、クリア判定。 */
  const afterEdit = (placed = -1): void => {
    clearHintMarks();
    say('');
    if (placed >= 0) view.pop(placed);
    const now = new Set(completedUnits(sh, vals, sol));
    const fresh = [...now].filter((u) => !done.has(u));
    done = now;
    refresh();
    persist();
    if (vals.every((v, i) => v === sol[i])) {
      win();
      return;
    }
    if (fresh.length) {
      // 完成した組ごとに小さな波。クリアのときは大きな演出に任せる
      fresh.forEach((u, k) => later(() => view.wave(units[u]!.cells), k * 140));
      sfx.unit();
    }
    if (vals.every((v) => v)) say('どこかに まちがいが あるよ。「まちがい」ボタンで さがそう');
  };

  const place = (d: number): void => {
    if (sel < 0 || given[sel] || cleared) return;
    pushUndo();
    if (vals[sel] === d) {
      vals[sel] = 0;
      sfx.erase();
      afterEdit();
      return;
    }
    vals[sel] = d;
    notes[sel] = 0;
    // 置いた種類は、同じ行・列・ブロックのメモから自動で外す
    for (const j of peers[sel]!) notes[j]! &= ~(1 << d);
    sfx.place(d);
    afterEdit(sel);
  };

  const toggleNote = (d: number): void => {
    if (sel < 0 || given[sel] || cleared) return;
    if (vals[sel]) {
      sfx.blocked();
      say('メモは あいている マスに おけるよ', 1800);
      return;
    }
    pushUndo();
    notes[sel]! ^= 1 << d;
    sfx.note();
    clearHintMarks();
    refresh();
    persist();
  };

  const onPalette = (d: number): void => {
    if (cleared) return;
    if (sel >= 0 && !given[sel]) {
      if (pencil) toggleNote(d);
      else place(d);
    } else {
      armed = armed === d ? 0 : d;
      sfx.select();
      refresh();
    }
  };

  const doErase = (): void => {
    if (cleared || sel < 0 || given[sel]) return;
    if (!vals[sel] && !notes[sel]) return;
    pushUndo();
    vals[sel] = 0;
    notes[sel] = 0;
    sfx.erase();
    afterEdit();
  };

  const doUndo = (): void => {
    const s = undo.pop();
    if (cleared || !s) return;
    vals = s.v;
    notes = s.n;
    done = new Set(completedUnits(sh, vals, sol));
    clearHintMarks();
    say('');
    sfx.back();
    refresh();
    persist();
  };

  const doReset = (): void => {
    if (cleared) return;
    if (vals.every((v, i) => v === given[i]) && notes.every((x) => !x)) return;
    pushUndo();
    vals = given.slice();
    notes = new Array(N).fill(0);
    done = new Set(completedUnits(sh, vals, sol));
    clearHintMarks();
    say('');
    sfx.back();
    refresh();
    persist();
  };

  const doCheck = (): void => {
    if (cleared) return;
    const bad = new Set<number>();
    vals.forEach((v, i) => {
      if (v && v !== sol[i]) bad.add(i);
    });
    clearHintMarks();
    wrong = bad;
    sfx.check(bad.size === 0);
    say(bad.size ? `まちがいが ${bad.size} マス あるよ（あかい マス）` : 'いまの ところ まちがいは ないよ', bad.size ? 0 : 3000);
    refresh();
  };

  const doHint = (): void => {
    if (cleared) return;
    const h = findHint(sh, vals, sol);
    if (!h) return;
    hints++;
    clearHintMarks();
    sel = h.cell;
    armed = 0;
    sfx.hint();
    if (h.kind === 'wrong') {
      wrong = new Set(h.wrong);
      say(`<b>${h.name}</b> ${h.reason}`);
    } else {
      focus = new Set(h.focus);
      hintCell = h.cell;
      hintDigit = h.digit;
      say(`<b>${h.name}</b> ${h.reason}`);
    }
    refresh();
    persist();
  };

  view.events.onTap = (i) => {
    if (cleared) return;
    if (i === sel) {
      // 選んだマスをもう一度: 光らせる状態はそのまま
      refresh();
      return;
    }
    sel = i;
    armed = 0;
    if (hintCell >= 0 || wrong.size) {
      clearHintMarks();
      say(''); // 見せていたヒントとまちがいは、次の操作で消す
    }
    sfx.select();
    refresh();
  };

  const onClick = (ev: Event): void => {
    const t = ev.target as HTMLElement;
    const pal = t.closest<HTMLElement>('.pal');
    if (t.closest('.back-btn')) deps.go({ screen: 'select' });
    else if (t.closest('.help-btn')) openHelpSheet();
    else if (t.closest('.settings-btn')) openSettingsSheet();
    else if (pal) onPalette(Number(pal.dataset.d));
    else if (t.closest('.undo-btn')) doUndo();
    else if (t.closest('.retry-btn')) doReset();
    else if (t.closest('.pencil-btn')) {
      pencil = !pencil;
      sfx.select();
      refresh();
    } else if (t.closest('.erase-btn')) doErase();
    else if (t.closest('.check-btn')) doCheck();
    else if (t.closest('.hint-btn')) doHint();
    else if (t.closest('.next-btn') && next) deps.go({ screen: 'play', levelId: next });
    else if (t.closest('.again-btn')) {
      deps.store.dropSave(level.id);
      deps.go({ screen: 'play', levelId: level.id });
    } else if (t.closest('.select-btn')) deps.go({ screen: 'select' });
  };
  root.addEventListener('click', onClick);

  // パソコンでは、数字キー・矢印・Backspace・P も使える
  const onKey = (ev: KeyboardEvent): void => {
    if (cleared || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (document.querySelector('.overlay:not([hidden])')) return;
    const k = ev.key;
    if (/^[1-9]$/.test(k) && Number(k) <= n) onPalette(Number(k));
    else if (k === 'Backspace' || k === 'Delete' || k === '0') doErase();
    else if (k === 'p' || k === 'P') {
      pencil = !pencil;
      refresh();
    } else if (k.startsWith('Arrow')) {
      ev.preventDefault();
      const cur = sel < 0 ? 0 : sel;
      const r = Math.floor(cur / n);
      const c = cur % n;
      const nr = Math.min(n - 1, Math.max(0, r + (k === 'ArrowDown' ? 1 : k === 'ArrowUp' ? -1 : 0)));
      const nc = Math.min(n - 1, Math.max(0, c + (k === 'ArrowRight' ? 1 : k === 'ArrowLeft' ? -1 : 0)));
      view.events.onTap?.(sel < 0 ? 0 : nr * n + nc);
    } else return;
    ev.preventDefault();
  };
  document.addEventListener('keydown', onKey);

  return () => {
    disposed = true;
    timers.forEach((t) => window.clearTimeout(t));
    window.clearTimeout(msgTimer);
    root.removeEventListener('click', onClick);
    document.removeEventListener('keydown', onKey);
    view.destroy();
  };
}
