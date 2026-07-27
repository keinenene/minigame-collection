/**
 * 画面が実際に表示されている間だけ経過時間を積算するタイマー。
 * バックグラウンド/スリープ中(document.visibilityStateがhidden)は積算を止めるため、
 * 就寝前に開始して起床後に再開しても実プレイ時間しか記録されない。
 */
export interface ActiveTimer {
  getElapsedMs(): number;
  dispose(): void;
}

export function createActiveTimer(initialElapsedMs: number): ActiveTimer {
  let accumulated = initialElapsedMs;
  let resumeAt: number | null = document.visibilityState === "visible" ? Date.now() : null;

  const onVisibility = () => {
    if (document.visibilityState === "hidden") {
      if (resumeAt !== null) {
        accumulated += Date.now() - resumeAt;
        resumeAt = null;
      }
    } else if (resumeAt === null) {
      resumeAt = Date.now();
    }
  };

  document.addEventListener("visibilitychange", onVisibility);

  return {
    getElapsedMs: () => accumulated + (resumeAt !== null ? Date.now() - resumeAt : 0),
    dispose: () => {
      document.removeEventListener("visibilitychange", onVisibility);
    }
  };
}
