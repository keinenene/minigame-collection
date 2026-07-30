import { navigate, onCleanup } from "../router";
import { renderHeader, wireHeader, formatTime, formatRecord, renderBestLabel, showResultOverlay } from "../ui";
import {
  getCurrentStage,
  clearStage,
  getBestRecord,
  getSetting,
  saveSession,
  loadSession,
  clearSession,
  type GameSession
} from "../storage";
import { getRankLabel, getDifficultyTier } from "../difficulty";
import { generateSudoku, type SudokuPuzzle } from "../games/sudoku/generator";
import { emptyCountForStage } from "../games/sudoku/difficulty";
import { isBoardComplete, findDuplicatePositions, type Board } from "../games/sudoku/solver";
import { applyAccentColor } from "../theme";
import { createActiveTimer, type ActiveTimer } from "../activeTimer";

interface SudokuState {
  stage: number;
  puzzle: SudokuPuzzle;
  board: Board;
  notes: Map<number, Set<number>>;
  selected: number | null;
  memoMode: boolean;
  hintUsed: boolean;
  finished: boolean;
  timerId: number | null;
  history: BoardNotesSnapshot[];
}

/** 画面表示中だけ経過するタイマー。stateとは別に管理し、rerenderのたびに作り直さない */
let activeTimer: ActiveTimer | null = null;

interface BoardNotesSnapshot {
  board: Board;
  notes: Map<number, Set<number>>;
}

function snapshotBoardNotes(): BoardNotesSnapshot {
  return {
    board: [...state.board],
    notes: new Map(Array.from(state.notes.entries()).map(([pos, set]) => [pos, new Set(set)]))
  };
}

let state: SudokuState;

interface SudokuSnapshot {
  puzzle: SudokuPuzzle;
  board: Board;
  notes: [number, number[]][];
  memoMode: boolean;
  hintUsed: boolean;
}

function newPuzzleState(stage: number): SudokuState {
  const puzzle = generateSudoku(emptyCountForStage(stage));
  return {
    stage,
    puzzle,
    board: [...puzzle.givens],
    notes: new Map(),
    selected: null,
    memoMode: false,
    hintUsed: false,
    finished: false,
    timerId: null,
    history: []
  };
}

function stateFromSession(session: GameSession): SudokuState | null {
  try {
    const s = session.snapshot as SudokuSnapshot;
    if (!s || !s.puzzle || !Array.isArray(s.board) || s.board.length !== 81) return null;
    const notes = new Map<number, Set<number>>();
    for (const [pos, arr] of s.notes) notes.set(pos, new Set(arr));
    return {
      stage: session.stage,
      puzzle: s.puzzle,
      board: [...s.board],
      notes,
      selected: null,
      memoMode: s.memoMode,
      hintUsed: s.hintUsed,
      finished: false,
      timerId: null,
      history: []
    };
  } catch {
    return null;
  }
}

function persist(): void {
  if (state.finished) return;
  const snapshot: SudokuSnapshot = {
    puzzle: state.puzzle,
    board: state.board,
    notes: Array.from(state.notes.entries()).map(([pos, set]) => [pos, Array.from(set)]),
    memoMode: state.memoMode,
    hintUsed: state.hintUsed
  };
  saveSession("sudoku", { stage: state.stage, snapshot, elapsedMs: activeTimer!.getElapsedMs() });
}

export function renderSudoku(container: HTMLElement): void {
  applyAccentColor("sudoku");
  const stage = getCurrentStage("sudoku");
  const saved = loadSession("sudoku");
  const restored = saved && saved.stage === stage ? stateFromSession(saved) : null;
  state = restored ?? newPuzzleState(stage);
  activeTimer?.dispose();
  activeTimer = createActiveTimer(restored ? saved!.elapsedMs : 0);

  container.innerHTML = `
    ${renderHeader({ title: "数独", onHint: () => handleHint() })}
    <div style="display:flex;justify-content:space-between;align-items:center;padding:0 16px;margin-top:10px;max-width:480px;margin-left:auto;margin-right:auto;">
      <div class="stage-badge">${getRankLabel(state.stage)}</div>
      <div id="sudoku-timer" style="font-variant-numeric:tabular-nums;font-weight:700;color:var(--color-primary);"></div>
      <button class="btn-ghost" data-action="reset">↻ リセット</button>
    </div>
    ${renderBestLabel("sudoku", getDifficultyTier(state.stage), getBestRecord("sudoku", getDifficultyTier(state.stage)))}
    <main class="app-main">
      <div id="sudoku-grid" class="sudoku-grid"></div>
      <div style="display:flex;gap:8px;width:100%;max-width:400px;">
        <button id="sudoku-undo-btn" class="btn-ghost" style="flex:1;border:1px solid var(--color-border);border-radius:var(--radius-sm);">↶ 元に戻す</button>
        <button id="sudoku-memo-toggle" class="memo-toggle-btn" style="flex:1;"></button>
      </div>
      <div id="sudoku-numpad" class="numpad"></div>
      <p style="font-size:0.8rem;color:var(--color-text-muted);text-align:center;line-height:1.6;">
        空きマスをタップし、下の数字ボタンで入力。タテ・ヨコ・太線で囲まれた3×3ブロックのそれぞれに、1〜9を重複なく全部並べたらクリア。
        <br>同じ列などで数字がぶつかると<span style="color:var(--color-danger);font-weight:700;">赤色</span>で警告します。メモモードは候補数字の下書き用です。
      </p>
    </main>
  `;

  wireHeader(container, { title: "数独", onHint: () => handleHint() });
  container.querySelector('[data-action="reset"]')?.addEventListener("click", () => {
    state = newPuzzleState(state.stage);
    activeTimer?.dispose();
    activeTimer = createActiveTimer(0);
    renderAll(container);
    startTimer(container);
    persist();
  });

  const grid = container.querySelector<HTMLDivElement>("#sudoku-grid")!;
  grid.addEventListener("click", (e) => {
    const cell = (e.target as HTMLElement).closest<HTMLElement>(".sudoku-cell");
    if (!cell) return;
    handleCellClick(container, Number(cell.dataset.pos));
  });

  const numpad = container.querySelector<HTMLDivElement>("#sudoku-numpad")!;
  numpad.addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("button");
    if (!btn) return;
    if (btn.dataset.action === "erase") {
      applyInput(container, 0);
    } else if (btn.dataset.value) {
      applyInput(container, Number(btn.dataset.value));
    }
  });

  container.querySelector<HTMLButtonElement>("#sudoku-memo-toggle")?.addEventListener("click", () => {
    state.memoMode = !state.memoMode;
    renderMemoToggle(container);
    persist();
  });

  container.querySelector<HTMLButtonElement>("#sudoku-undo-btn")?.addEventListener("click", () => {
    handleUndo(container);
  });

  renderAll(container);
  startTimer(container);
  persist();

  onCleanup(() => {
    if (state.timerId !== null) window.clearInterval(state.timerId);
    persist();
    activeTimer?.dispose();
  });
}

function startTimer(container: HTMLElement): void {
  if (state.timerId !== null) window.clearInterval(state.timerId);
  const timerEl = container.querySelector<HTMLElement>("#sudoku-timer")!;
  const tick = () => {
    timerEl.textContent = formatTime(activeTimer!.getElapsedMs());
  };
  tick();
  state.timerId = window.setInterval(tick, 1000);
}

function renderAll(container: HTMLElement): void {
  renderGrid(container);
  renderNumpad(container);
  renderMemoToggle(container);
  renderUndoButton(container);
}

function renderUndoButton(container: HTMLElement): void {
  const btn = container.querySelector<HTMLButtonElement>("#sudoku-undo-btn")!;
  btn.disabled = state.history.length === 0;
}

function renderMemoToggle(container: HTMLElement): void {
  const btn = container.querySelector<HTMLButtonElement>("#sudoku-memo-toggle")!;
  btn.textContent = state.memoMode ? "✏️ メモモード: ON" : "✏️ メモモード: OFF";
  btn.classList.toggle("active", state.memoMode);
}

function renderNumpad(container: HTMLElement): void {
  const numpad = container.querySelector<HTMLDivElement>("#sudoku-numpad")!;
  const digitButtons = Array.from({ length: 9 }, (_, i) => i + 1)
    .map((n) => {
      const done = state.board.filter((v) => v === n).length >= 9;
      return `<button data-value="${n}" class="${done ? "numpad-complete" : ""}">${n}</button>`;
    })
    .join("");
  numpad.innerHTML = `${digitButtons}<button data-action="erase">消去</button>`;
}

function renderGrid(container: HTMLElement): void {
  const grid = container.querySelector<HTMLDivElement>("#sudoku-grid")!;
  const dupHighlight = getSetting("sudokuDuplicateHighlight");
  const duplicates = dupHighlight ? findDuplicatePositions(state.board) : new Set<number>();
  const selectedVal = state.selected !== null ? state.board[state.selected] : 0;

  let html = "";
  for (let pos = 0; pos < 81; pos++) {
    const row = Math.floor(pos / 9);
    const col = pos % 9;
    const isGiven = state.puzzle.givens[pos] !== 0;
    const val = state.board[pos];
    const classes = ["sudoku-cell"];
    if (isGiven) classes.push("given");
    if (state.selected === pos) classes.push("selected");
    else if (state.selected !== null) {
      const sr = Math.floor(state.selected / 9);
      const sc = state.selected % 9;
      const sameBox = Math.floor(sr / 3) === Math.floor(row / 3) && Math.floor(sc / 3) === Math.floor(col / 3);
      if (sr === row || sc === col || sameBox) classes.push("peer");
    }
    if (val !== 0 && selectedVal !== 0 && val === selectedVal) classes.push("same-value");
    if (duplicates.has(pos)) classes.push("duplicate");

    const borderRight = col % 3 === 2 && col !== 8 ? "border-right:2px solid var(--color-text);" : "";
    const borderBottom = row % 3 === 2 && row !== 8 ? "border-bottom:2px solid var(--color-text);" : "";

    let content = "";
    if (val !== 0) {
      content = `<span>${val}</span>`;
    } else {
      const notes = state.notes.get(pos);
      if (notes && notes.size > 0) {
        content = `<div class="sudoku-notes">${Array.from({ length: 9 }, (_, i) => i + 1)
          .map((n) => `<span>${notes.has(n) ? n : ""}</span>`)
          .join("")}</div>`;
      }
    }

    html += `<div class="${classes.join(" ")}" data-pos="${pos}" style="${borderRight}${borderBottom}">${content}</div>`;
  }
  grid.innerHTML = html;
}

function handleCellClick(container: HTMLElement, pos: number): void {
  if (state.finished) return;
  // 与えられた数字(givens)のマスも選択可能にし、同じ行・列・ブロックや同値ハイライトの起点にできるようにする
  // (値の編集自体はapplyInput側でgivensを弾いているため不可のまま)
  state.selected = state.selected === pos ? null : pos;
  renderGrid(container);
}

function applyInput(container: HTMLElement, value: number): void {
  if (state.finished || state.selected === null) return;
  const pos = state.selected;
  if (state.puzzle.givens[pos] !== 0) return;

  state.history.push(snapshotBoardNotes());

  if (value === 0) {
    state.board[pos] = 0;
    state.notes.delete(pos);
  } else if (state.memoMode) {
    const notes = state.notes.get(pos) ?? new Set<number>();
    if (notes.has(value)) notes.delete(value);
    else notes.add(value);
    state.notes.set(pos, notes);
  } else {
    state.board[pos] = value;
    state.notes.delete(pos);
  }

  renderGrid(container);
  renderUndoButton(container);
  renderNumpad(container);

  if (value !== 0 && !state.memoMode && isBoardComplete(state.board)) {
    finishStage();
  } else {
    persist();
  }
}

function handleUndo(container: HTMLElement): void {
  if (state.finished || state.history.length === 0) return;
  const prev = state.history.pop()!;
  state.board = prev.board;
  state.notes = prev.notes;
  renderGrid(container);
  renderUndoButton(container);
  renderNumpad(container);
  persist();
}

function handleHint(): void {
  if (state.finished) return;
  const emptyPos = state.board.findIndex((v) => v === 0);
  if (emptyPos === -1) return;
  state.history.push(snapshotBoardNotes());
  state.hintUsed = true;
  state.board[emptyPos] = state.puzzle.solution[emptyPos];
  state.notes.delete(emptyPos);
  state.selected = emptyPos;
  const container = document.getElementById("app")!;
  renderGrid(container);
  renderUndoButton(container);
  renderNumpad(container);
  if (isBoardComplete(state.board)) finishStage();
  else persist();
}

function finishStage(): void {
  state.finished = true;
  if (state.timerId !== null) window.clearInterval(state.timerId);
  clearSession("sudoku");
  const elapsedMs = activeTimer!.getElapsedMs();
  activeTimer?.dispose();

  const result = clearStage(
    "sudoku",
    state.stage,
    { timeMs: elapsedMs },
    (a, b) => a.timeMs < b.timeMs,
    !state.hintUsed
  );

  const lines = [`タイム: ${formatTime(elapsedMs)}`];
  if (state.hintUsed) lines.push("(ヒント使用のため記録対象外)");
  if (result.best) lines.push(`自己ベスト: ${formatRecord("sudoku", result.best)}`);

  showResultOverlay({
    title: `ステージ${state.stage} クリア!`,
    lines,
    newBest: result.isNewBest,
    onNext: () => {
      navigate("/sudoku");
    }
  });
}
