type RouteHandler = () => void;

const routes = new Map<string, RouteHandler>();
let fallback: RouteHandler = () => {};
let currentCleanup: (() => void) | null = null;

export function registerRoute(path: string, handler: RouteHandler): void {
  routes.set(path, handler);
}

export function setFallbackRoute(handler: RouteHandler): void {
  fallback = handler;
}

/** タイマーなど、画面遷移時に後始末が必要な処理を登録する(次の遷移直前に自動実行される) */
export function onCleanup(fn: () => void): void {
  currentCleanup = fn;
}

function currentPath(): string {
  const hash = location.hash.replace(/^#/, "");
  return hash || "/";
}

function render(): void {
  if (currentCleanup) {
    currentCleanup();
    currentCleanup = null;
  }
  // showResultOverlay等が#appの外(document.body直下)に残していく可能性があるため、遷移のたびに掃除する
  document.querySelectorAll(".overlay").forEach((el) => el.remove());
  const handler = routes.get(currentPath());
  (handler ?? fallback)();

  const app = document.getElementById("app");
  if (app) {
    app.classList.remove("page-enter");
    void app.offsetWidth; // アニメーションを再始動させるための強制リフロー
    app.classList.add("page-enter");
  }
}

export function startRouter(): void {
  window.addEventListener("hashchange", render);
  render();
}

export function navigate(path: string): void {
  if (currentPath() === path) {
    render();
    return;
  }
  location.hash = path;
}
