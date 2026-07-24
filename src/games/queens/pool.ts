import poolsData from "./puzzles.generated.json";
import { isSpikeStage } from "../../difficulty";

interface RawPuzzle {
  regions: number[];
  solution: number[];
}

type Pools = Record<string, RawPuzzle[]>;

const pools = poolsData as Pools;

function tierForStage(stage: number): { tier: string; size: number } {
  if (stage <= 3) return { tier: "intro", size: 6 };
  if (stage <= 10) return { tier: "low", size: 7 };
  if (stage <= 20) return { tier: "mid", size: 8 };
  if (isSpikeStage(stage)) return { tier: "max", size: 9 };
  return { tier: "high", size: 9 };
}

function transformCoord(size: number, row: number, col: number, variant: number): [number, number] {
  let r = row;
  let c = col;
  const rot = variant % 4;
  for (let i = 0; i < rot; i++) {
    const nr = c;
    const nc = size - 1 - r;
    r = nr;
    c = nc;
  }
  if (variant >= 4) c = size - 1 - c;
  return [r, c];
}

export interface QueensPuzzle {
  size: number;
  regionOf: number[];
  solution: number[];
}

export function pickQueensPuzzle(stage: number): QueensPuzzle {
  const { tier, size } = tierForStage(stage);
  const pool = pools[tier];
  const base = pool[Math.floor(Math.random() * pool.length)];
  const variant = Math.floor(Math.random() * 8);

  const regionOf = new Array(size * size).fill(-1);
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const [nr, nc] = transformCoord(size, row, col, variant);
      regionOf[nr * size + nc] = base.regions[row * size + col];
    }
  }

  const solution = new Array(size).fill(0);
  for (let row = 0; row < size; row++) {
    const col = base.solution[row];
    const [nr, nc] = transformCoord(size, row, col, variant);
    solution[nr] = nc;
  }

  return { size, regionOf, solution };
}
