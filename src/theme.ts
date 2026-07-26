import type { GameId } from "./storage";

/** ゲームごとのアクセントカラー(R,G,B)。トップ画面のタイル装飾にも使う */
export const GAME_ACCENT: Record<GameId, string> = {
  sudoku: "79,147,221",
  minesweeper: "224,138,60",
  lightsout: "217,168,20",
  game2048: "47,156,141",
  queens: "192,57,143"
};

function darkenRgb(rgb: string, amount: number): string {
  const [r, g, b] = rgb.split(",").map(Number);
  const mix = (c: number) => Math.round(c * (1 - amount));
  return `${mix(r)}, ${mix(g)}, ${mix(b)}`;
}

/**
 * ゲーム画面に入る際、そのゲームのアクセントカラーで--color-primary系を上書きする。
 * 生のタイル色は白文字との相性が悪いものがあるため、primary/darkは暗めに調整し、
 * lightだけタイルと同じ鮮やかな色をそのまま使う。
 */
export function applyAccentColor(gameId: GameId): void {
  const accent = GAME_ACCENT[gameId];
  const root = document.documentElement;
  root.style.setProperty("--color-primary", `rgb(${darkenRgb(accent, 0.28)})`);
  root.style.setProperty("--color-primary-dark", `rgb(${darkenRgb(accent, 0.5)})`);
  root.style.setProperty("--color-primary-light", `rgb(${accent})`);
  // rgba()で薄い塗りに使えるよう、raw値も別変数として公開する
  root.style.setProperty("--color-primary-light-rgb", accent);
}

/** トップ画面など、ゲーム専用色を使わない画面で既定の紫に戻す */
export function resetAccentColor(): void {
  const root = document.documentElement;
  root.style.removeProperty("--color-primary");
  root.style.removeProperty("--color-primary-dark");
  root.style.removeProperty("--color-primary-light");
  root.style.removeProperty("--color-primary-light-rgb");
}
