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
import { paramsForStage } from "../games/game2048/difficulty";
import {
  createEmptyBoard,
  spawnTile,
  rollTileValue,
  move,
  hasReachedTarget,
  isGameOver,
  ensureIdCounterAbove,
  SIZE,
  type Board,
  type Cell,
  type Direction
} from "../games/game2048/logic";
import { applyAccentColor } from "../theme";

interface Game2048State {
  stage: number;
  target: number;
  fourProbability: number;
  board: Board;
  score: number;
  nextValue: number;
  finished: boolean;
  hintUsed: boolean;
  showNextPreview: boolean;
}

let state: Game2048State;

interface Game2048Snapshot {
  board: Board;
  score: number;
  nextValue: number;
  hintUsed: boolean;
  showNextPreview: boolean;
}

function isValidCell(c: unknown): c is Cell {
  if (c === null) return true;
  const t = c as Partial<{ id: unknown; value: unknown }>;
  return typeof t === "object" && typeof t.id === "number" && typeof t.value === "number";
}

function newState(stage: number): Game2048State {
  const params = paramsForStage(stage);
  let board = createEmptyBoard();
  board = spawnTile(board, rollTileValue(params.fourProbability)).board;
  board = spawnTile(board, rollTileValue(params.fourProbability)).board;
  return {
    stage,
    target: params.target,
    fourProbability: params.fourProbability,
    board,
    score: 0,
    nextValue: rollTileValue(params.fourProbability),
    finished: false,
    hintUsed: false,
    showNextPreview: false
  };
}

function stateFromSession(session: GameSession): Game2048State | null {
  try {
    const s = session.snapshot as Game2048Snapshot;
    if (!s || !Array.isArray(s.board) || s.board.length !== 16 || !s.board.every(isValidCell)) return null;
    const params = paramsForStage(session.stage);
    ensureIdCounterAbove(s.board);
    return {
      stage: session.stage,
      target: params.target,
      fourProbability: params.fourProbability,
      board: [...s.board],
      score: s.score,
      nextValue: s.nextValue,
      finished: false,
      hintUsed: s.hintUsed,
      showNextPreview: s.showNextPreview
    };
  } catch {
    return null;
  }
}

function persist(): void {
  if (state.finished) return;
  const snapshot: Game2048Snapshot = {
    board: state.board,
    score: state.score,
    nextValue: state.nextValue,
    hintUsed: state.hintUsed,
    showNextPreview: state.showNextPreview
  };
  saveSession("game2048", { stage: state.stage, snapshot, elapsedMs: 0 });
}

export function render2048(container: HTMLElement): void {
  applyAccentColor("game2048");
  const stage = getCurrentStage("game2048");
  const saved = loadSession("game2048");
  state = (saved && saved.stage === stage && stateFromSession(saved)) || newState(stage);

  container.innerHTML = `
    ${renderHeader({ title: "2048", onHint: () => handleHint() })}
    <div style="display:flex;justify-content:space-between;align-items:center;padding:0 16px;margin-top:10px;max-width:480px;margin-left:auto;margin-right:auto;flex-wrap:wrap;gap:8px;">
      <div class="stage-badge">${getRankLabel(state.stage)}</div>
      <div id="g2048-score" style="font-weight:700;color:var(--color-primary);"></div>
      <button class="btn-ghost" data-action="reset">↻ リセット</button>
    </div>
    ${renderBestLabel("game2048", getDifficultyTier(state.stage), getBestRecord("game2048", getDifficultyTier(state.stage)))}
    <main class="app-main center-content">
      <div style="display:flex;justify-content:space-between;align-items:center;width:100%;max-width:360px;">
        <span style="font-size:0.85rem;color:var(--color-text-muted);">目標: ${state.target}</span>
        <span id="g2048-next" style="font-size:0.85rem;color:var(--color-text-muted);"></span>
      </div>
      <div id="g2048-grid" class="g2048-grid">
        <div id="g2048-bg" class="g2048-layer"></div>
        <div id="g2048-tiles" class="g2048-layer"></div>
      </div>
      <div class="g2048-dpad">
        <button data-dir="up" style="grid-area:up;">▲</button>
        <button data-dir="left" style="grid-area:left;">◀</button>
        <button data-dir="right" style="grid-area:right;">▶</button>
        <button data-dir="down" style="grid-area:down;">▼</button>
      </div>
      <p style="font-size:0.8rem;color:var(--color-text-muted);text-align:center;">
        スワイプまたはボタンでタイルを動かします。同じ数字が合体して2倍に。
      </p>
    </main>
  `;

  wireHeader(container, { title: "2048", onHint: () => handleHint() });
  container.querySelector('[data-action="reset"]')?.addEventListener("click", () => {
    state = newState(state.stage);
    renderAll(container);
    persist();
  });

  container.querySelectorAll<HTMLButtonElement>(".g2048-dpad button").forEach((btn) => {
    btn.addEventListener("click", () => handleMove(container, btn.dataset.dir as Direction));
  });

  const grid = container.querySelector<HTMLDivElement>("#g2048-grid")!;
  let touchStartX = 0;
  let touchStartY = 0;
  grid.addEventListener("touchstart", (e) => {
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
  });
  grid.addEventListener("touchend", (e) => {
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;
    const threshold = 24;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < threshold) return;
    if (Math.abs(dx) > Math.abs(dy)) {
      handleMove(container, dx > 0 ? "right" : "left");
    } else {
      handleMove(container, dy > 0 ? "down" : "up");
    }
  });

  const keyHandler = (e: KeyboardEvent) => {
    const map: Record<string, Direction> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" };
    const dir = map[e.key];
    if (dir) handleMove(container, dir);
  };
  window.addEventListener("keydown", keyHandler);

  renderBgCells(container);
  renderAll(container);
  persist();

  onCleanup(() => {
    window.removeEventListener("keydown", keyHandler);
    persist();
  });
}

function renderAll(container: HTMLElement): void {
  renderScore(container);
  renderTiles(container);
  renderNextPreview(container);
}

function renderScore(container: HTMLElement): void {
  container.querySelector<HTMLElement>("#g2048-score")!.textContent = `スコア: ${state.score}`;
}

function renderNextPreview(container: HTMLElement): void {
  const el = container.querySelector<HTMLElement>("#g2048-next")!;
  el.textContent = state.showNextPreview ? `次に出現: ${state.nextValue}` : "次に出現: ？(ヒントで表示)";
}

/** 16マスの背景(常に空のセル)は初回のみ描画し、以後は触らない */
function renderBgCells(container: HTMLElement): void {
  const bg = container.querySelector<HTMLDivElement>("#g2048-bg")!;
  let html = "";
  for (let i = 0; i < SIZE * SIZE; i++) {
    const row = Math.floor(i / SIZE);
    const col = i % SIZE;
    html += `<div class="g2048-cell" style="left:${col * 25}%;top:${row * 25}%;"></div>`;
  }
  bg.innerHTML = html;
}

interface RenderTilesOptions {
  mergedIds?: Set<number>;
  spawnedId?: number | null;
}

/** タイルをid付きで再描画し、直前のDOM位置とのFLIP差分でスライド/出現/合体を演出する */
function renderTiles(container: HTMLElement, options: RenderTilesOptions = {}): void {
  const layer = container.querySelector<HTMLDivElement>("#g2048-tiles")!;

  const oldRects = new Map<string, DOMRect>();
  layer.querySelectorAll<HTMLElement>(".g2048-tile").forEach((el) => {
    oldRects.set(el.dataset.id!, el.getBoundingClientRect());
  });

  let html = "";
  state.board.forEach((cell, i) => {
    if (!cell) return;
    const row = Math.floor(i / SIZE);
    const col = i % SIZE;
    const cls = `tile-${cell.value > 4096 ? "max" : cell.value}`;
    html += `<div class="g2048-tile ${cls}" data-id="${cell.id}" style="left:${col * 25}%;top:${row * 25}%;">${cell.value}</div>`;
  });
  layer.innerHTML = html;

  layer.querySelectorAll<HTMLElement>(".g2048-tile").forEach((el) => {
    const idStr = el.dataset.id!;
    const id = Number(idStr);

    if (id === options.spawnedId) {
      el.classList.add("spawn-in");
      el.addEventListener("animationend", () => el.classList.remove("spawn-in"), { once: true });
    } else if (oldRects.has(idStr)) {
      const oldRect = oldRects.get(idStr)!;
      const newRect = el.getBoundingClientRect();
      const dx = oldRect.left - newRect.left;
      const dy = oldRect.top - newRect.top;
      if (dx !== 0 || dy !== 0) {
        el.style.transition = "none";
        el.style.transform = `translate(${dx}px, ${dy}px)`;
        el.getBoundingClientRect(); // reflow
        requestAnimationFrame(() => {
          el.style.transition = "";
          el.style.transform = "";
        });
      }
    }

    if (options.mergedIds?.has(id)) {
      el.classList.add("merge-pop");
      el.addEventListener("animationend", () => el.classList.remove("merge-pop"), { once: true });
    }
  });
}

function handleMove(container: HTMLElement, direction: Direction): void {
  if (state.finished) return;
  const result = move(state.board, direction);
  if (!result.moved) return;

  const spawn = spawnTile(result.board, state.nextValue);
  state.board = spawn.board;
  state.score += result.scoreGained;
  state.nextValue = rollTileValue(state.fourProbability);
  state.showNextPreview = false;

  renderScore(container);
  renderTiles(container, { mergedIds: new Set(result.mergedIds), spawnedId: spawn.spawnedId });
  renderNextPreview(container);

  if (hasReachedTarget(state.board, state.target)) {
    winGame();
  } else if (isGameOver(state.board)) {
    loseGame(container);
  } else {
    persist();
  }
}

function handleHint(): void {
  if (state.finished) return;
  state.hintUsed = true;
  state.showNextPreview = true;
  const container = document.getElementById("app")!;
  renderNextPreview(container);
  persist();
}

function winGame(): void {
  state.finished = true;
  clearSession("game2048");
  const result = clearStage("game2048", state.stage, { score: state.score }, (a, b) => a.score > b.score, !state.hintUsed);

  const lines = [`スコア: ${state.score}`];
  if (state.hintUsed) lines.push("(ヒント使用のため記録対象外)");
  if (result.best) lines.push(`自己ベスト: ${formatRecord("game2048", result.best)}`);

  showResultOverlay({
    title: `ステージ${state.stage} クリア!`,
    lines,
    newBest: result.isNewBest,
    onNext: () => navigate("/2048")
  });
}

function loseGame(container: HTMLElement): void {
  state.finished = true;
  clearSession("game2048");
  showResultOverlay({
    title: "ゲームオーバー",
    lines: [`スコア: ${state.score}`, "空きマスがなくなりました"],
    nextLabel: "もう一度",
    outcome: "lose",
    onNext: () => {
      state = newState(state.stage);
      renderAll(container);
      persist();
    }
  });
}
