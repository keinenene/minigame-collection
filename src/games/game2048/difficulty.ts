import { isSpikeStage } from "../../difficulty";

export interface Game2048Params {
  target: number;
  fourProbability: number;
}

export function paramsForStage(stage: number): Game2048Params {
  if (stage <= 3) return { target: 64, fourProbability: 0.05 };
  if (stage <= 6) return { target: 128, fourProbability: 0.08 };
  if (stage <= 10) return { target: 256, fourProbability: 0.1 };
  if (stage <= 20) return { target: 512, fourProbability: 0.15 };
  if (isSpikeStage(stage)) return { target: 2048, fourProbability: 0.3 };
  return { target: 1024, fourProbability: 0.2 };
}
