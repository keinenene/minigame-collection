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
import { paramsForStage } from "../games/minesweeper/difficulty";
import { createBoard, placeMines, revealCell, isWin, findSafeCell, type MinesweeperBoard } from "../games/minesweeper/logic";
import { applyAccentColor } from "../theme";
import { createActiveTimer, type ActiveTimer } from "../activeTimer";

type Mode = "open" | "flag";

interface MineState {
  stage: number;
  board: MinesweeperBoard;
  mode: Mode;
  timerId: number | null;
  finished: boolean;
  hintUsed: boolean;
}

let state: MineState;
let activeTimer: ActiveTimer | null = null;

interface MineSnapshot {
  board: MinesweeperBoard;
  mode: Mode;
  hintUsed: boolean;
}

function newState(stage: number): MineState {
  const { size, mines } = paramsForStage(stage);
  return {
    stage,
    board: createBoard(size, mines),
    mode: "open",
    timerId: null,
    finished: false,
    hintUsed: false
  };
}

function stateFromSession(session: GameSession): MineState | null {
  try {
    const s = session.snapshot as MineSnapshot;
    if (!s || !s.board || !Array.isArray(s.board.cells)) return null;
    return {
      stage: session.stage,
      board: s.board,
      mode: s.mode,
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
  const snapshot: MineSnapshot = { board: state.board, mode: state.mode, hintUsed: state.hintUsed };
  saveSession("minesweeper", { stage: state.stage, snapshot, elapsedMs: activeTimer!.getElapsedMs() });
}

export function renderMinesweeper(container: HTMLElement): void {
  applyAccentColor("minesweeper");
  const stage = getCurrentStage("minesweeper");
  const saved = loadSession("minesweeper");
  const restored = saved && saved.stage === stage ? stateFromSession(saved) : null;
  state = restored ?? newState(stage);
  activeTimer?.dispose();
  activeTimer = createActiveTimer(restored ? saved!.elapsedMs : 0);

  container.innerHTML = `
    ${renderHeader({ title: "マインスイーパー", onHint: () => handleHint() })}
    <div style="display:flex;justify-content:space-between;align-items:center;padding:0 16px;margin-top:10px;max-width:480px;margin-left:auto;margin-right:auto;flex-wrap:wrap;gap:8px;">
      <div class="stage-badge">${getRankLabel(state.stage)}</div>
      <div id="mine-timer" style="font-variant-numeric:tabular-nums;font-weight:700;color:var(--color-primary);"></div>
      <button class="btn-ghost" data-action="reset">↻ リセット</button>
    </div>
    ${renderBestLabel("minesweeper", getDifficultyTier(state.stage), getBestRecord("minesweeper", getDifficultyTier(state.stage)))}
    <main class="app-main center-content">
      <div style="display:flex;justify-content:space-between;align-items:center;width:100%;max-width:480px;">
        <div id="mine-counter" style="font-weight:700;"></div>
        <div id="mode-toggle-group" class="mode-toggle-group">
          <button class="mode-toggle-btn" data-mode="open">⛏ 開く</button>
          <button class="mode-toggle-btn" data-mode="flag">🚩 旗</button>
        </div>
      </div>
      <div id="mine-grid" class="minesweeper-grid"></div>
      <p style="font-size:0.8rem;color:var(--color-text-muted);text-align:center;line-height:1.6;">
        マスをタップして開き、💣以外のマスをすべて開けたらクリア。数字はまわり8マスにある💣の数です。
        <br>💣がありそうなマスには、上のボタンで「🚩旗」モードに切り替えて印を付けられます。最初にタップしたマスは必ず安全です。
      </p>
    </main>
  `;

  wireHeader(container, { title: "マインスイーパー", onHint: () => handleHint() });
  container.querySelector('[data-action="reset"]')?.addEventListener("click", () => {
    state = newState(state.stage);
    activeTimer?.dispose();
    activeTimer = createActiveTimer(0);
    renderAll(container);
    startTimer(container);
    persist();
  });

  container.querySelector("#mode-toggle-group")?.addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>(".mode-toggle-btn");
    if (!btn) return;
    state.mode = btn.dataset.mode as Mode;
    renderModeButton(container);
    persist();
  });

  const grid = container.querySelector<HTMLDivElement>("#mine-grid")!;
  grid.addEventListener("click", (e) => {
    const cell = (e.target as HTMLElement).closest<HTMLElement>(".mine-cell");
    if (!cell) return;
    handleCellTap(container, Number(cell.dataset.pos));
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
  const timerEl = container.querySelector<HTMLElement>("#mine-timer")!;
  const tick = () => {
    timerEl.textContent = formatTime(activeTimer!.getElapsedMs());
  };
  tick();
  state.timerId = window.setInterval(tick, 1000);
}

function renderAll(container: HTMLElement): void {
  renderModeButton(container);
  renderCounter(container);
  renderGrid(container);
}

function renderModeButton(container: HTMLElement): void {
  container.querySelectorAll<HTMLButtonElement>(".mode-toggle-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.mode === state.mode);
  });
}

function renderCounter(container: HTMLElement): void {
  const counter = container.querySelector<HTMLElement>("#mine-counter")!;
  const flagged = state.board.cells.filter((c) => c.flagged).length;
  counter.textContent = `💣 残り ${state.board.mineCount - flagged}`;
}

const NUM_COLORS: Record<number, string> = {
  1: "#3f6fd1",
  2: "#3fae6a",
  3: "#d9534f",
  4: "#7452c9",
  5: "#8a4b2f",
  6: "#2f9c9c",
  7: "#2b2440",
  8: "#8a8a8a"
};

function renderGrid(container: HTMLElement): void {
  const grid = container.querySelector<HTMLDivElement>("#mine-grid")!;
  grid.style.setProperty("--mine-size", String(state.board.size));
  let html = "";
  state.board.cells.forEach((cell, pos) => {
    const classes = ["mine-cell"];
    let content = "";
    if (cell.revealed) {
      classes.push("revealed");
      if (cell.isMine) {
        classes.push("mine");
        content = "💣";
      } else if (cell.adjacent > 0) {
        content = `<span style="color:${NUM_COLORS[cell.adjacent]}">${cell.adjacent}</span>`;
      }
    } else if (cell.flagged) {
      classes.push("flagged");
      content = "🚩";
    }
    html += `<div class="${classes.join(" ")}" data-pos="${pos}">${content}</div>`;
  });
  grid.innerHTML = html;
}

function handleCellTap(container: HTMLElement, pos: number): void {
  if (state.finished) return;
  const cell = state.board.cells[pos];

  if (state.mode === "flag") {
    if (cell.revealed) return;
    cell.flagged = !cell.flagged;
    renderCounter(container);
    renderGrid(container);
    persist();
    return;
  }

  if (cell.flagged || cell.revealed) return;

  if (!state.board.minesPlaced) {
    placeMines(state.board, pos);
  }

  if (state.board.cells[pos].isMine) {
    loseGame(container);
    return;
  }

  revealCell(state.board, pos);
  renderGrid(container);

  if (isWin(state.board)) winGame();
  else persist();
}

function handleHint(): void {
  if (state.finished || !state.board.minesPlaced) return;
  const safe = findSafeCell(state.board);
  if (safe === null) return;
  state.hintUsed = true;
  revealCell(state.board, safe);
  const container = document.getElementById("app")!;
  renderGrid(container);
  if (isWin(state.board)) winGame();
  else persist();
}

function winGame(): void {
  state.finished = true;
  if (state.timerId !== null) window.clearInterval(state.timerId);
  clearSession("minesweeper");
  const elapsedMs = activeTimer!.getElapsedMs();
  activeTimer?.dispose();

  const result = clearStage("minesweeper", state.stage, { timeMs: elapsedMs }, (a, b) => a.timeMs < b.timeMs, !state.hintUsed);

  const lines = [`タイム: ${formatTime(elapsedMs)}`];
  if (state.hintUsed) lines.push("(ヒント使用のため記録対象外)");
  if (result.best) lines.push(`自己ベスト: ${formatRecord("minesweeper", result.best)}`);

  showResultOverlay({
    title: `ステージ${state.stage} クリア!`,
    lines,
    newBest: result.isNewBest,
    onNext: () => navigate("/minesweeper")
  });
}

function loseGame(container: HTMLElement): void {
  state.finished = true;
  if (state.timerId !== null) window.clearInterval(state.timerId);
  activeTimer?.dispose();
  clearSession("minesweeper");
  state.board.cells.forEach((c) => {
    if (c.isMine) c.revealed = true;
  });
  renderGrid(container);

  showResultOverlay({
    title: "ゲームオーバー",
    lines: ["爆弾を踏んでしまいました"],
    nextLabel: "もう一度",
    outcome: "lose",
    onNext: () => {
      state = newState(state.stage);
      activeTimer?.dispose();
      activeTimer = createActiveTimer(0);
      renderAll(container);
      startTimer(container);
      persist();
    }
  });
}
