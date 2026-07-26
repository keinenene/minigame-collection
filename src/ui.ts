import { navigate } from "./router";
import { getRankLabel } from "./difficulty";
import type { GameId, RecordMap } from "./storage";

/** 対応端末のみ無音の触覚フィードバックを鳴らす(非対応環境では何もしない) */
export function vibrate(pattern: number | number[]): void {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    navigator.vibrate(pattern);
  }
}

export function formatTime(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const centis = Math.floor((ms % 1000) / 10);
  return `${minutes}:${String(seconds).padStart(2, "0")}.${String(centis).padStart(2, "0")}`;
}

/** ゲームごとに異なる記録(タイム/手数/スコア)を表示用文字列に変換する */
export function formatRecord(gameId: GameId, record: RecordMap[GameId]): string {
  switch (gameId) {
    case "sudoku":
    case "minesweeper":
    case "queens":
      return formatTime((record as RecordMap["sudoku"]).timeMs);
    case "lightsout":
      return `${(record as RecordMap["lightsout"]).moves}手`;
    case "game2048":
      return `${(record as RecordMap["game2048"]).score}点`;
  }
}

/** 各ゲームの記録指標のラベル(結果画面や入場時のベスト表示に使う) */
export function recordMetricLabel(gameId: GameId): string {
  switch (gameId) {
    case "lightsout":
      return "手数";
    case "game2048":
      return "スコア";
    default:
      return "タイム";
  }
}

/** ステージ入場時に表示する「このステージのベスト」ラベルのHTML */
export function renderBestLabel(gameId: GameId, best: RecordMap[GameId] | undefined): string {
  const text = best
    ? `このステージのベスト${recordMetricLabel(gameId)}: ${formatRecord(gameId, best)}`
    : "このステージのベスト記録: まだなし";
  return `<div class="best-label" style="text-align:center;margin-top:6px;">${text}</div>`;
}

export interface HeaderOptions {
  title: string;
  stage?: number;
  onReset?: () => void;
  onHint?: () => void;
}

export function renderHeader(options: HeaderOptions): string {
  const stageBadge = options.stage !== undefined ? `<div class="stage-badge">${getRankLabel(options.stage)}</div>` : "";
  return `
    <header class="app-header">
      <button class="icon-btn" data-action="back" aria-label="メニューに戻る">←</button>
      <h1>${options.title}</h1>
      ${options.onHint ? `<button class="icon-btn" data-action="hint" aria-label="ヒント">💡</button>` : `<span style="width:var(--tap-min)"></span>`}
    </header>
    ${stageBadge ? `<div style="display:flex;justify-content:center;margin-top:10px;">${stageBadge}</div>` : ""}
  `;
}

export function wireHeader(root: HTMLElement, options: HeaderOptions): void {
  root.querySelector('[data-action="back"]')?.addEventListener("click", () => navigate("/"));
  if (options.onReset) {
    root.querySelector('[data-action="reset"]')?.addEventListener("click", options.onReset);
  }
  if (options.onHint) {
    root.querySelector('[data-action="hint"]')?.addEventListener("click", options.onHint);
  }
}

export interface ResultOverlayOptions {
  title: string;
  lines: string[];
  onNext: () => void;
  nextLabel?: string;
  /** 自己ベスト更新時に表示する祝福バッジ */
  newBest?: boolean;
  /** クリア(win, 既定)かゲームオーバー(lose)かで演出を変える */
  outcome?: "win" | "lose";
}

export function showResultOverlay(options: ResultOverlayOptions): void {
  const outcome = options.outcome ?? "win";
  const overlay = document.createElement("div");
  overlay.className = "overlay";
  overlay.innerHTML = `
    <div class="overlay-panel outcome-${outcome}">
      <h2>${outcome === "win" ? "🎉 " : "💥 "}${options.title}</h2>
      ${options.newBest ? `<div class="best-badge">🎉 自己ベスト更新！</div>` : ""}
      ${options.lines.map((l) => `<p>${l}</p>`).join("")}
      <button class="btn-primary" data-action="next">${options.nextLabel ?? "次へ"}</button>
      <button class="btn-secondary" data-action="home">🏠 ホームに戻る</button>
    </div>
  `;
  document.body.appendChild(overlay);
  vibrate(outcome === "lose" ? [30] : options.newBest ? [15, 40, 15, 40, 15] : [20, 40, 20]);
  overlay.querySelector('[data-action="next"]')?.addEventListener("click", () => {
    overlay.remove();
    options.onNext();
  });
  overlay.querySelector('[data-action="home"]')?.addEventListener("click", () => {
    overlay.remove();
    navigate("/");
  });
}
