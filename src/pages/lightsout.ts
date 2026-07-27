import { navigate, onCleanup } from "../router";
import { renderHeader, wireHeader, formatRecord, renderBestLabel, showResultOverlay } from "../ui";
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
import { targetMinPressesForStage } from "../games/lightsout/difficulty";
import { generateLightsOut, applyPress, solveMinimal, CELL_COUNT } from "../games/lightsout/logic";
import { applyAccentColor } from "../theme";

interface LightsOutState {
  stage: number;
  cells: number[];
  presses: number;
  /** この問題を解くのに必要な最短手数(par)。生成時に確定し以後不変 */
  par: number;
  finished: boolean;
  hintUsed: boolean;
  hintPos: number | null;
}

let state: LightsOutState;

interface LightsOutSnapshot {
  cells: number[];
  presses: number;
  par?: number;
  hintUsed: boolean;
}

function newState(stage: number): LightsOutState {
  const puzzle = generateLightsOut(targetMinPressesForStage(stage));
  return {
    stage,
    cells: [...puzzle.initial],
    presses: 0,
    par: puzzle.minPresses,
    finished: false,
    hintUsed: false,
    hintPos: null
  };
}

function stateFromSession(session: GameSession): LightsOutState | null {
  try {
    const s = session.snapshot as LightsOutSnapshot;
    if (!s || !Array.isArray(s.cells) || s.cells.length !== CELL_COUNT) return null;
    // 旧セッションにparが無い場合は「残り最短手数+既押下数」で近似(以後の新規問題では正確値を保存)
    const par = typeof s.par === "number" ? s.par : solveMinimal(s.cells).weight + s.presses;
    return {
      stage: session.stage,
      cells: [...s.cells],
      presses: s.presses,
      par,
      finished: false,
      hintUsed: s.hintUsed,
      hintPos: null
    };
  } catch {
    return null;
  }
}

function persist(): void {
  if (state.finished) return;
  const snapshot: LightsOutSnapshot = {
    cells: state.cells,
    presses: state.presses,
    par: state.par,
    hintUsed: state.hintUsed
  };
  saveSession("lightsout", { stage: state.stage, snapshot, elapsedMs: 0 });
}

export function renderLightsOut(container: HTMLElement): void {
  applyAccentColor("lightsout");
  const stage = getCurrentStage("lightsout");
  const saved = loadSession("lightsout");
  state = (saved && saved.stage === stage && stateFromSession(saved)) || newState(stage);

  container.innerHTML = `
    ${renderHeader({ title: "ライツアウト", onHint: () => handleHint() })}
    <div style="display:flex;justify-content:space-between;align-items:center;padding:0 16px;margin-top:10px;max-width:480px;margin-left:auto;margin-right:auto;">
      <div class="stage-badge">${getRankLabel(state.stage)}</div>
      <div id="lo-presses" style="font-weight:700;color:var(--color-primary);"></div>
      <button class="btn-ghost" data-action="reset">↻ リセット</button>
    </div>
    ${renderBestLabel("lightsout", getDifficultyTier(state.stage), getBestRecord("lightsout", getDifficultyTier(state.stage)))}
    <main class="app-main center-content">
      <div id="lo-grid" class="lightsout-grid"></div>
      <p style="font-size:0.8rem;color:var(--color-text-muted);text-align:center;">
        タップしたマスと上下左右のマスが反転します。全部消灯でクリア。
      </p>
    </main>
  `;

  wireHeader(container, { title: "ライツアウト", onHint: () => handleHint() });
  container.querySelector('[data-action="reset"]')?.addEventListener("click", () => {
    state = newState(state.stage);
    renderAll(container);
    persist();
  });

  const grid = container.querySelector<HTMLDivElement>("#lo-grid")!;
  grid.addEventListener("click", (e) => {
    const cell = (e.target as HTMLElement).closest<HTMLElement>(".lo-cell");
    if (!cell) return;
    handleCellTap(container, Number(cell.dataset.pos));
  });

  renderAll(container);
  persist();

  onCleanup(() => persist());
}

function renderAll(container: HTMLElement): void {
  renderPresses(container);
  renderGrid(container);
}

function renderPresses(container: HTMLElement): void {
  container.querySelector<HTMLElement>("#lo-presses")!.textContent = `手数: ${state.presses} / 最短 ${state.par}`;
}

function renderGrid(container: HTMLElement): void {
  const grid = container.querySelector<HTMLDivElement>("#lo-grid")!;
  let html = "";
  for (let pos = 0; pos < CELL_COUNT; pos++) {
    const classes = ["lo-cell"];
    if (state.cells[pos] === 1) classes.push("lit");
    if (state.hintPos === pos) classes.push("hint");
    html += `<div class="${classes.join(" ")}" data-pos="${pos}"></div>`;
  }
  grid.innerHTML = html;
}

function handleCellTap(container: HTMLElement, pos: number): void {
  if (state.finished) return;
  applyPress(state.cells, pos);
  state.presses += 1;
  state.hintPos = null;
  renderAll(container);

  if (state.cells.every((v) => v === 0)) {
    finishStage();
  } else {
    persist();
  }
}

function handleHint(): void {
  if (state.finished) return;
  const { presses } = solveMinimal(state.cells);
  if (presses.length === 0) return;
  state.hintUsed = true;
  state.hintPos = presses[0];
  const container = document.getElementById("app")!;
  renderGrid(container);
  persist();
}

function finishStage(): void {
  state.finished = true;
  clearSession("lightsout");

  const result = clearStage("lightsout", state.stage, { moves: state.presses }, (a, b) => a.moves < b.moves, !state.hintUsed);

  const lines = [`手数: ${state.presses}(最短: ${state.par})`];
  if (!state.hintUsed && state.presses === state.par) lines.push("🎉 最短手数クリア!");
  if (state.hintUsed) lines.push("(ヒント使用のため記録対象外)");
  if (result.best) lines.push(`自己ベスト: ${formatRecord("lightsout", result.best)}`);

  showResultOverlay({
    title: `ステージ${state.stage} クリア!`,
    lines,
    newBest: result.isNewBest,
    onNext: () => navigate("/lightsout")
  });
}
