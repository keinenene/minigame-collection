export type Rank = "初級" | "中級" | "上級";

export function getRank(stage: number): Rank {
  if (stage <= 10) return "初級";
  if (stage <= 20) return "中級";
  return "上級";
}

/** 21以降、5の倍数ステージだけ超上級パラメータにスパイクする共通ルール */
export function isSpikeStage(stage: number): boolean {
  return stage >= 25 && stage % 5 === 0;
}

/** ベスト記録の集計単位。ステージは無限に増え続けるため、ランク+スパイクの4区分でまとめる */
export type DifficultyTier = Rank | "超上級";

export function getDifficultyTier(stage: number): DifficultyTier {
  if (isSpikeStage(stage)) return "超上級";
  return getRank(stage);
}

/** スパイクステージは表示上も「超上級」にし、ベスト記録の区分(getDifficultyTier)と一致させる */
export function getRankLabel(stage: number): string {
  return `ステージ${stage}(${getDifficultyTier(stage)})`;
}

/** stageをband内(例:1-10)での0〜1の位置に正規化し、start~endの整数値に線形補間する */
export function lerpInBand(stage: number, bandStart: number, bandEnd: number, start: number, end: number): number {
  const clamped = Math.min(Math.max(stage, bandStart), bandEnd);
  const t = bandEnd === bandStart ? 0 : (clamped - bandStart) / (bandEnd - bandStart);
  return Math.round(start + (end - start) * t);
}
