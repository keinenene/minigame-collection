import { navigate } from "../router";
import {
  getCurrentStage,
  getMaxStageCleared,
  getBestRecord,
  getSetting,
  setSetting,
  resetAllProgress,
  type GameId
} from "../storage";
import { getRankLabel } from "../difficulty";
import { formatRecord, recordMetricLabel } from "../ui";
import { GAME_ACCENT, resetAccentColor } from "../theme";

interface GameMeta {
  id: GameId;
  name: string;
  emoji: string;
  path: string;
}

const GAMES: GameMeta[] = [
  { id: "sudoku", name: "数独", emoji: "🔢", path: "/sudoku" },
  { id: "minesweeper", name: "マインスイーパー", emoji: "💣", path: "/minesweeper" },
  { id: "lightsout", name: "ライツアウト", emoji: "💡", path: "/lightsout" },
  { id: "game2048", name: "2048", emoji: "🔷", path: "/2048" },
  { id: "queens", name: "クイーンズ", emoji: "🐱", path: "/queens" }
];

export function renderMenu(container: HTMLElement): void {
  resetAccentColor();
  const tiles = GAMES.map((game) => {
    const maxCleared = getMaxStageCleared(game.id);
    const current = getCurrentStage(game.id);
    const best = maxCleared > 0 ? getBestRecord(game.id, maxCleared) : undefined;
    const bestLine = best
      ? `<span class="game-tile-best">${recordMetricLabel(game.id)}: ${formatRecord(game.id, best)}</span>`
      : "";
    return `
      <button class="game-tile" data-path="${game.path}" style="--tile-color:${GAME_ACCENT[game.id]};">
        <span class="game-tile-icon">${game.emoji}</span>
        <span class="game-tile-name">${game.name}</span>
        <span class="game-tile-sub">
          ${maxCleared > 0 ? `最高: ${getRankLabel(maxCleared)}` : "未プレイ"}<br>次は ${getRankLabel(current)}
        </span>
        ${bestLine}
      </button>
    `;
  }).join("");

  const dupHighlight = getSetting("sudokuDuplicateHighlight");

  container.innerHTML = `
    <header class="app-header">
      <span style="width:var(--tap-min)"></span>
      <h1>🎮 ミニゲーム集</h1>
      <span style="width:var(--tap-min)"></span>
    </header>
    <main class="app-main">
      <div class="game-tile-grid">${tiles}</div>
      <section class="card">
        <h2 style="font-size:0.95rem;margin-bottom:10px;">設定</h2>
        <label style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:6px 0;">
          <span>数独の重複ハイライト</span>
          <input type="checkbox" data-action="toggle-dup" ${dupHighlight ? "checked" : ""} style="width:22px;height:22px;" />
        </label>
        <button class="btn-secondary" data-action="reset-progress" style="width:100%;margin-top:10px;">進捗をすべてリセット</button>
        <p style="font-size:0.75rem;color:var(--color-text-muted);margin-top:10px;">
          ※ ブラウザのキャッシュ削除やアプリの再インストールで進捗データが消える場合があります。
        </p>
      </section>
    </main>
  `;

  container.querySelectorAll<HTMLButtonElement>(".game-tile").forEach((btn) => {
    btn.addEventListener("click", () => navigate(btn.dataset.path!));
  });

  container.querySelector<HTMLInputElement>('[data-action="toggle-dup"]')?.addEventListener("change", (e) => {
    setSetting("sudokuDuplicateHighlight", (e.target as HTMLInputElement).checked);
  });

  container.querySelector('[data-action="reset-progress"]')?.addEventListener("click", () => {
    if (confirm("すべてのゲームの進捗を削除します。よろしいですか?")) {
      resetAllProgress();
      renderMenu(container);
    }
  });
}
