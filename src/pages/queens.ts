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
import { getRankLabel } from "../difficulty";
import { pickQueensPuzzle, type QueensPuzzle } from "../games/queens/pool";
import { checkWin, findConflictingQueens, EMPTY, CROSS, QUEEN } from "../games/queens/logic";

interface QueensState {
  stage: number;
  puzzle: QueensPuzzle;
  cellStates: number[];
  startTime: number;
  timerId: number | null;
  finished: boolean;
  hintUsed: boolean;
}

let state: QueensState;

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
    startTime: Date.now(),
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
      startTime: Date.now() - session.elapsedMs,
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
  saveSession("queens", { stage: state.stage, snapshot, elapsedMs: Date.now() - state.startTime });
}

export function renderQueens(container: HTMLElement): void {
  const stage = getCurrentStage("queens");
  const saved = loadSession("queens");
  state = (saved && saved.stage === stage && stateFromSession(saved)) || newState(stage);

  container.innerHTML = `
    ${renderHeader({ title: "クイーンズ", onHint: () => handleHint() })}
    <div style="display:flex;justify-content:space-between;align-items:center;padding:0 16px;margin-top:10px;max-width:480px;margin-left:auto;margin-right:auto;">
      <div class="stage-badge">${getRankLabel(state.stage)}</div>
      <div id="queens-timer" style="font-variant-numeric:tabular-nums;font-weight:700;color:var(--color-primary);"></div>
      <button class="btn-ghost" data-action="reset">↻ リセット</button>
    </div>
    ${renderBestLabel("queens", getBestRecord("queens", state.stage))}
    <main class="app-main">
      <div id="queens-grid" class="queens-grid"></div>
      <p style="font-size:0.8rem;color:var(--color-text-muted);text-align:center;">
        1タップ目で✕印、同じマスをもう1回タップで🐱を配置。各エリアに1匹、同じ行・列・隣接マスには置けません。
      </p>
    </main>
  `;

  wireHeader(container, { title: "クイーンズ", onHint: () => handleHint() });
  container.querySelector('[data-action="reset"]')?.addEventListener("click", () => {
    state = newState(state.stage);
    renderGrid(container);
    startTimer(container);
    persist();
  });

  const grid = container.querySelector<HTMLDivElement>("#queens-grid")!;
  grid.addEventListener("click", (e) => {
    const cell = (e.target as HTMLElement).closest<HTMLElement>(".queens-cell");
    if (!cell) return;
    handleCellTap(container, Number(cell.dataset.pos));
  });

  renderGrid(container);
  startTimer(container);
  persist();

  onCleanup(() => {
    if (state.timerId !== null) window.clearInterval(state.timerId);
    persist();
  });
}

function startTimer(container: HTMLElement): void {
  if (state.timerId !== null) window.clearInterval(state.timerId);
  const timerEl = container.querySelector<HTMLElement>("#queens-timer")!;
  const tick = () => {
    timerEl.textContent = formatTime(Date.now() - state.startTime);
  };
  tick();
  state.timerId = window.setInterval(tick, 250);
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

    // 色だけに頼らず、エリアの境界には太線を引いて形でも判別できるようにする
    const rightDiffers = col < size - 1 && regionOf[pos] !== regionOf[pos + 1];
    const bottomDiffers = row < size - 1 && regionOf[pos] !== regionOf[pos + size];
    const borderStyle = `${rightDiffers ? "border-right:2.5px solid var(--color-text);" : ""}${
      bottomDiffers ? "border-bottom:2.5px solid var(--color-text);" : ""
    }`;

    html += `<div class="queens-cell${conflictClass}" data-pos="${pos}" style="background:${color};${borderStyle}">${content}</div>`;
  }
  grid.innerHTML = html;
}

function handleCellTap(container: HTMLElement, pos: number): void {
  if (state.finished) return;
  state.cellStates[pos] = (state.cellStates[pos] + 1) % 3;
  renderGrid(container);

  if (state.cellStates[pos] === QUEEN && checkWin(state.cellStates, state.puzzle.size, state.puzzle.regionOf)) {
    finishStage();
  } else {
    persist();
  }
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
  const elapsedMs = Date.now() - state.startTime;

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
