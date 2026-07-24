import { lerpInBand, isSpikeStage } from "../../difficulty";

/**
 * 5×5ライツアウトは行列のランクの都合上、最短手数の理論上限が15程度に収まる。
 * そのため「タップ回数」ではなく「目標最短手数」をステージパラメータとし、
 * 生成後にsolveMinimalで検証して目標に最も近い盤面を採用する。
 */
export function targetMinPressesForStage(stage: number): number {
  if (stage <= 10) return lerpInBand(stage, 1, 10, 3, 6);
  if (stage <= 20) return lerpInBand(stage, 11, 20, 7, 10);
  return isSpikeStage(stage) ? 15 : 12;
}
