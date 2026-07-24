import { lerpInBand, isSpikeStage } from "../../difficulty";

export function emptyCountForStage(stage: number): number {
  if (stage <= 10) return lerpInBand(stage, 1, 10, 36, 40);
  if (stage <= 20) return lerpInBand(stage, 11, 20, 41, 46);
  return isSpikeStage(stage) ? 50 : 46;
}
