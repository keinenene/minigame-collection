import "./style.css";
import { registerRoute, setFallbackRoute, startRouter, navigate } from "./router";
import { renderMenu } from "./pages/menu";
import { renderSudoku } from "./pages/sudoku";
import { renderMinesweeper } from "./pages/minesweeper";
import { renderLightsOut } from "./pages/lightsout";
import { render2048 } from "./pages/game2048";
import { renderQueens } from "./pages/queens";
import { vibrate } from "./ui";

const app = document.getElementById("app")!;

// ボタンやゲーム盤面のマスをタップした瞬間に短い触覚フィードバックを鳴らす(非対応端末は無音でスキップ)
const TAP_TARGET_SELECTOR = "button, .sudoku-cell, .mine-cell, .lo-cell, .queens-cell";
app.addEventListener("click", (e) => {
  if ((e.target as HTMLElement).closest(TAP_TARGET_SELECTOR)) {
    vibrate(6);
  }
});

registerRoute("/", () => renderMenu(app));
registerRoute("/sudoku", () => renderSudoku(app));
registerRoute("/minesweeper", () => renderMinesweeper(app));
registerRoute("/lightsout", () => renderLightsOut(app));
registerRoute("/2048", () => render2048(app));
registerRoute("/queens", () => renderQueens(app));

setFallbackRoute(() => navigate("/"));

startRouter();

if ("serviceWorker" in navigator) {
  import("virtual:pwa-register").then(({ registerSW }) => registerSW({ immediate: true }));
}
