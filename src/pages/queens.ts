import { navigate, onCleanup } from "../router";
import { renderHeader, wireHeader, formatTime, formatRecord, renderBestLabel, showResultOverlay } from "../ui";
import {
  getCurrentStage,
  clearStage,
  getBestRecord,
  saveSession,
  loadSession,
  clearSession,
  type GameSession
} from "../storage";
import { getRankLabel, getDifficultyTier } from "../difficulty";
import { pickQueensPuzzle, type QueensPuzzle } from "../games/queens/pool";
import { checkWin, findConflictingQueens, EMPTY, CROSS, QUEEN } from "../games/queens/logic";
import { applyAccentColor } from "../theme";
import { createActiveTimer, type ActiveTimer } from "../activeTimer";

interface QueensState {
  stage: number;
  puzzle: QueensPuzzle;
  cellStates: number[];
  timerId: number | null;
  finished: boolean;
  hintUsed: boolean;
}

let state: QueensState;
let activeTimer: ActiveTimer | null = null;

/** ダブルタップと判定する連続タップの最大間隔(ms) */
const DOUBLE_TAP_MS = 260;
/** 長押しと判定するまでの保持時間(ms)。ダブルタップと同じく🐱を即配置する */
const LONG_PRESS_MS = 450;

interface PointerSession {
  pos: number;
  /** ドラッグで塗り替える対象の値。🐱から始めた場合はnull(ドラッグ無効) */
  paintTarget: number | null;
  /** ドラッグで塗り替え対象になる「開始マスと同じ元の状態」 */
  originState: number;
  moved: boolean;
  painted: Set<number>;
}

let pointerSession: PointerSession | null = null;
let pendingTapTimer: number | null = null;
let lastTapPos = -1;
let lastTapTime = 0;
let longPressTimer: number | null = null;

function clearLongPressTimer(): void {
  if (longPressTimer !== null) {
    window.clearTimeout(longPressTimer);
    longPressTimer = null;
  }
}

function resetInteractionState(): void {
  pointerSession = null;
  if (pendingTapTimer !== null) {
    window.clearTimeout(pendingTapTimer);
    pendingTapTimer = null;
  }
  lastTapPos = -1;
  lastTapTime = 0;
  clearLongPressTimer();
}

interface QueensSnapshot {
  puzzle: QueensPuzzle;
  cellStates: number[];
  hintUsed: boolean;
}

// 色相を40°ずつ均等に分散させ、隣接しがちな色同士(緑/ティール、紫/青など)が
// 混同されないようにする。境界線も別途太線化するため色だけに依存しない。
const REGION_COLORS = [
  "hsl(0, 62%, 84%)",
  "hsl(40, 68%, 78%)",
  "hsl(80, 42%, 74%)",
  "hsl(120, 38%, 78%)",
  "hsl(165, 45%, 74%)",
  "hsl(200, 58%, 80%)",
  "hsl(230, 58%, 85%)",
  "hsl(275, 50%, 85%)",
  "hsl(320, 55%, 85%)"
];

function newState(stage: number): QueensState {
  const puzzle = pickQueensPuzzle(stage);
  return {
    stage,
    puzzle,
    cellStates: new Array(puzzle.size * puzzle.size).fill(EMPTY),
    timerId: null,
    finished: false,
    hintUsed: false
  };
}

function stateFromSession(session: GameSession): QueensState | null {
  try {
    const s = session.snapshot as QueensSnapshot;
    if (!s || !s.puzzle || !Array.isArray(s.cellStates) || s.cellStates.length !== s.puzzle.size * s.puzzle.size) {
      return null;
    }
    return {
      stage: session.stage,
      puzzle: s.puzzle,
      cellStates: [...s.cellStates],
      timerId: null,
      finished: false,
      hintUsed: s.hintUsed
    };
  } catch {
    return null;
  }
}

function persist(): void {
  if (state.finished) return;
  const snapshot: QueensSnapshot = { puzzle: state.puzzle, cellStates: state.cellStates, hintUsed: state.hintUsed };
  saveSession("queens", { stage: state.stage, snapshot, elapsedMs: activeTimer!.getElapsedMs() });
}

export function renderQueens(container: HTMLElement): void {
  applyAccentColor("queens");
  const stage = getCurrentStage("queens");
  const saved = loadSession("queens");
  const restored = saved && saved.stage === stage ? stateFromSession(saved) : null;
  state = restored ?? newState(stage);
  activeTimer?.dispose();
  activeTimer = createActiveTimer(restored ? saved!.elapsedMs : 0);

  container.innerHTML = `
    ${renderHeader({ title: "クイーンズ", onHint: () => handleHint() })}
    <div style="display:flex;justify-content:space-between;align-items:center;padding:0 16px;margin-top:10px;max-width:480px;margin-left:auto;margin-right:auto;">
      <div class="stage-badge">${getRankLabel(state.stage)}</div>
      <div id="queens-timer" style="font-variant-numeric:tabular-nums;font-weight:700;color:var(--color-primary);"></div>
      <button class="btn-ghost" data-action="reset">↻ リセット</button>
    </div>
    ${renderBestLabel("queens", getDifficultyTier(state.stage), getBestRecord("queens", getDifficultyTier(state.stage)))}
    <main class="app-main">
      <div id="queens-grid" class="queens-grid"></div>
      <p style="font-size:0.8rem;color:var(--color-text-muted);text-align:center;">
        タップで✕印⇄空白、ダブルタップまたは長押しで🐱を配置。ドラッグでなぞったマスをまとめて変更できます。各エリアに1匹、同じ行・列・隣接マスには置けません。
      </p>
    </main>
  `;

  wireHeader(container, { title: "クイーンズ", onHint: () => handleHint() });
  container.querySelector('[data-action="reset"]')?.addEventListener("click", () => {
    state = newState(state.stage);
    activeTimer?.dispose();
    activeTimer = createActiveTimer(0);
    renderGrid(container);
    startTimer(container);
    persist();
  });

  wireGridInteraction(container);

  renderGrid(container);
  startTimer(container);
  persist();

  onCleanup(() => {
    if (state.timerId !== null) window.clearInterval(state.timerId);
    resetInteractionState();
    persist();
    activeTimer?.dispose();
  });
}

function cellPosAtPoint(clientX: number, clientY: number): number | null {
  const el = document.elementFromPoint(clientX, clientY);
  const cell = el ? (el as HTMLElement).closest<HTMLElement>(".queens-cell") : null;
  return cell ? Number(cell.dataset.pos) : null;
}

/**
 * マス操作の入力方式:
 * - シングルタップ: 空白⇄✕をトグル(🐱の場合は空白に戻す)
 * - ダブルタップ: どの状態からでも即座に🐱を配置
 * - ドラッグ: 開始マスが空白なら通過した空白マスを全部✕に、✕なら通過した✕マスを全部空白に一括変換。
 *   🐱から始めたドラッグは無効(誤操作で既存の🐱を消さないため)
 */
function wireGridInteraction(container: HTMLElement): void {
  const grid = container.querySelector<HTMLDivElement>("#queens-grid")!;

  grid.addEventListener("pointerdown", (e) => {
    if (state.finished) return;
    const cell = (e.target as HTMLElement).closest<HTMLElement>(".queens-cell");
    if (!cell) return;
    // グリッド外でポインターが離されてもpointerup/moveを確実に受け取れるようにする
    try {
      grid.setPointerCapture(e.pointerId);
    } catch {
      // 一部環境ではアクティブなポインターと認識されず失敗することがあるが、
      // その場合もタップ/ドラッグ自体は通常のイベント伝播で機能するため無視してよい
    }
    const pos = Number(cell.dataset.pos);
    const originState = state.cellStates[pos];
    pointerSession = {
      pos,
      originState,
      paintTarget: originState === QUEEN ? null : originState === EMPTY ? CROSS : EMPTY,
      moved: false,
      painted: new Set()
    };

    clearLongPressTimer();
    longPressTimer = window.setTimeout(() => {
      longPressTimer = null;
      if (!pointerSession || pointerSession.moved || pointerSession.pos !== pos) return;
      pointerSession = null;
      applyDoubleTap(container, pos);
    }, LONG_PRESS_MS);
  });

  grid.addEventListener("pointermove", (e) => {
    if (!pointerSession || state.finished) return;
    const session = pointerSession;
    const paintTarget = session.paintTarget;
    if (paintTarget === null) return;
    const pos = cellPosAtPoint(e.clientX, e.clientY);
    if (pos === null) return;

    const paint = (p: number) => {
      if (session.painted.has(p)) return;
      if (state.cellStates[p] !== session.originState) return;
      state.cellStates[p] = paintTarget;
      session.painted.add(p);
    };

    if (!session.moved) {
      if (pos === session.pos) return;
      // ドラッグが確定した瞬間、開始マス自身も一括変更の対象に含める
      session.moved = true;
      clearLongPressTimer();
      paint(session.pos);
    }
    paint(pos);
    renderGrid(container);
  });

  const endDrag = () => {
    clearLongPressTimer();
    if (!pointerSession) return;
    const { pos, moved } = pointerSession;
    pointerSession = null;
    if (moved) {
      persist();
      return;
    }
    handleTap(container, pos);
  };

  grid.addEventListener("pointerup", endDrag);
  grid.addEventListener("pointercancel", () => {
    clearLongPressTimer();
    pointerSession = null;
  });
}

function handleTap(container: HTMLElement, pos: number): void {
  const now = Date.now();
  if (pos === lastTapPos && now - lastTapTime < DOUBLE_TAP_MS) {
    if (pendingTapTimer !== null) {
      window.clearTimeout(pendingTapTimer);
      pendingTapTimer = null;
    }
    lastTapPos = -1;
    lastTapTime = 0;
    applyDoubleTap(container, pos);
  } else {
    lastTapPos = pos;
    lastTapTime = now;
    pendingTapTimer = window.setTimeout(() => {
      pendingTapTimer = null;
      applySingleTap(container, pos);
    }, DOUBLE_TAP_MS);
  }
}

function applySingleTap(container: HTMLElement, pos: number): void {
  if (state.finished) return;
  state.cellStates[pos] = state.cellStates[pos] === EMPTY ? CROSS : EMPTY;
  renderGrid(container);
  persist();
}

function applyDoubleTap(container: HTMLElement, pos: number): void {
  if (state.finished) return;
  state.cellStates[pos] = QUEEN;
  renderGrid(container);

  if (checkWin(state.cellStates, state.puzzle.size, state.puzzle.regionOf)) {
    finishStage();
  } else {
    persist();
  }
}

function startTimer(container: HTMLElement): void {
  if (state.timerId !== null) window.clearInterval(state.timerId);
  const timerEl = container.querySelector<HTMLElement>("#queens-timer")!;
  const tick = () => {
    timerEl.textContent = formatTime(activeTimer!.getElapsedMs());
  };
  tick();
  state.timerId = window.setInterval(tick, 1000);
}

function renderGrid(container: HTMLElement): void {
  const grid = container.querySelector<HTMLDivElement>("#queens-grid")!;
  const { size, regionOf } = state.puzzle;
  grid.style.setProperty("--queens-size", String(size));

  const conflicts = findConflictingQueens(state.cellStates, size, regionOf);

  let html = "";
  for (let pos = 0; pos < size * size; pos++) {
    const row = Math.floor(pos / size);
    const col = pos % size;
    const color = REGION_COLORS[regionOf[pos] % REGION_COLORS.length];
    const cellState = state.cellStates[pos];
    const content = cellState === QUEEN ? "🐱" : cellState === CROSS ? "✕" : "";
    const conflictClass = conflicts.has(pos) ? " conflict" : "";
    const queenClass = cellState === QUEEN ? " has-queen" : "";

    // 色だけに頼らず、エリアの境界には太線を引いて形でも判別できるようにする
    const rightDiffers = col < size - 1 && regionOf[pos] !== regionOf[pos + 1];
    const bottomDiffers = row < size - 1 && regionOf[pos] !== regionOf[pos + size];
    const borderStyle = `${rightDiffers ? "border-right:2.5px solid var(--color-text);" : ""}${
      bottomDiffers ? "border-bottom:2.5px solid var(--color-text);" : ""
    }`;

    html += `<div class="queens-cell${conflictClass}${queenClass}" data-pos="${pos}" style="background:${color};${borderStyle}">${content}</div>`;
  }
  grid.innerHTML = html;
}

function handleHint(): void {
  if (state.finished) return;
  const { size, solution } = state.puzzle;
  const correctRows = new Set<number>();
  for (let row = 0; row < size; row++) {
    const col = solution[row];
    if (state.cellStates[row * size + col] === QUEEN) correctRows.add(row);
  }
  const candidateRows = Array.from({ length: size }, (_, r) => r).filter((r) => !correctRows.has(r));
  if (candidateRows.length === 0) return;

  const row = candidateRows[Math.floor(Math.random() * candidateRows.length)];
  const col = solution[row];
  state.hintUsed = true;
  state.cellStates[row * size + col] = QUEEN;

  const container = document.getElementById("app")!;
  renderGrid(container);

  if (checkWin(state.cellStates, size, state.puzzle.regionOf)) finishStage();
  else persist();
}

function finishStage(): void {
  state.finished = true;
  if (state.timerId !== null) window.clearInterval(state.timerId);
  clearSession("queens");
  const elapsedMs = activeTimer!.getElapsedMs();
  activeTimer?.dispose();

  const result = clearStage("queens", state.stage, { timeMs: elapsedMs }, (a, b) => a.timeMs < b.timeMs, !state.hintUsed);

  const lines = [`タイム: ${formatTime(elapsedMs)}`];
  if (state.hintUsed) lines.push("(ヒント使用のため記録対象外)");
  if (result.best) lines.push(`自己ベスト: ${formatRecord("queens", result.best)}`);

  showResultOverlay({
    title: `ステージ${state.stage} クリア!`,
    lines,
    newBest: result.isNewBest,
    onNext: () => navigate("/queens")
  });
}
