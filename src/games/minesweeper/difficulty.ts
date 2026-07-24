import { lerpInBand, isSpikeStage } from "../../difficulty";

export interface MinesweeperParams {
  size: number;
  mines: number;
}

export function paramsForStage(stage: number): MinesweeperParams {
  if (stage <= 10) return { size: 9, mines: lerpInBand(stage, 1, 10, 8, 14) };
  if (stage <= 20) return { size: 16, mines: lerpInBand(stage, 11, 20, 40, 55) };
  return { size: 16, mines: isSpikeStage(stage) ? 80 : 60 };
}
