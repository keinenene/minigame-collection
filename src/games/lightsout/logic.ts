export const SIZE = 5;
export const CELL_COUNT = SIZE * SIZE;

function idx(row: number, col: number): number {
  return row * SIZE + col;
}

function affectedCells(pos: number): number[] {
  const row = Math.floor(pos / SIZE);
  const col = pos % SIZE;
  const result = [pos];
  if (row > 0) result.push(idx(row - 1, col));
  if (row < SIZE - 1) result.push(idx(row + 1, col));
  if (col > 0) result.push(idx(row, col - 1));
  if (col < SIZE - 1) result.push(idx(row, col + 1));
  return result;
}

export function applyPress(state: number[], pos: number): void {
  for (const cell of affectedCells(pos)) {
    state[cell] ^= 1;
  }
}

let cachedMatrix: number[][] | null = null;
function matrix(): number[][] {
  if (cachedMatrix) return cachedMatrix;
  const A: number[][] = Array.from({ length: CELL_COUNT }, () => new Array(CELL_COUNT).fill(0));
  for (let pos = 0; pos < CELL_COUNT; pos++) {
    for (const affected of affectedCells(pos)) {
      A[affected][pos] = 1;
    }
  }
  cachedMatrix = A;
  return A;
}

function popcount(vec: number[]): number {
  return vec.reduce((a, b) => a + b, 0);
}

/** GF(2)上でA・P=X(X=現在の点灯状態)を解き、最少押下数の解Pを返す */
export function solveMinimal(state: number[]): { presses: number[]; weight: number } {
  const A = matrix();
  const rows: number[][] = A.map((row, i) => [...row, state[i]]);
  const numCols = CELL_COUNT;
  let pivotRow = 0;
  const pivotCols: number[] = [];

  for (let col = 0; col < numCols && pivotRow < CELL_COUNT; col++) {
    let sel = -1;
    for (let r = pivotRow; r < CELL_COUNT; r++) {
      if (rows[r][col] === 1) {
        sel = r;
        break;
      }
    }
    if (sel === -1) continue;
    [rows[pivotRow], rows[sel]] = [rows[sel], rows[pivotRow]];
    for (let r = 0; r < CELL_COUNT; r++) {
      if (r !== pivotRow && rows[r][col] === 1) {
        for (let c = col; c <= numCols; c++) {
          rows[r][c] ^= rows[pivotRow][c];
        }
      }
    }
    pivotCols.push(col);
    pivotRow++;
  }

  const freeCols: number[] = [];
  for (let col = 0; col < numCols; col++) {
    if (!pivotCols.includes(col)) freeCols.push(col);
  }

  const particular = new Array(numCols).fill(0);
  for (let i = 0; i < pivotCols.length; i++) {
    particular[pivotCols[i]] = rows[i][numCols];
  }

  const kernelBasis: number[][] = freeCols.map((freeCol) => {
    const vec = new Array(numCols).fill(0);
    vec[freeCol] = 1;
    for (let i = 0; i < pivotCols.length; i++) {
      vec[pivotCols[i]] = rows[i][freeCol];
    }
    return vec;
  });

  let best = particular;
  let bestWeight = popcount(particular);
  const k = kernelBasis.length;
  for (let mask = 1; mask < 1 << k; mask++) {
    const vec = [...particular];
    for (let b = 0; b < k; b++) {
      if (mask & (1 << b)) {
        for (let i = 0; i < numCols; i++) vec[i] ^= kernelBasis[b][i];
      }
    }
    const w = popcount(vec);
    if (w < bestWeight) {
      bestWeight = w;
      best = vec;
    }
  }

  const presses: number[] = [];
  best.forEach((v, i) => {
    if (v === 1) presses.push(i);
  });
  return { presses, weight: bestWeight };
}

export interface LightsOutPuzzle {
  initial: number[];
  minPresses: number;
}

/** targetに最も近い最短手数になるまで乱数タップでの生成を繰り返す */
export function generateLightsOut(target: number, maxAttempts = 300): LightsOutPuzzle {
  let best: { state: number[]; weight: number } | null = null;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const state = new Array(CELL_COUNT).fill(0);
    const scrambleTaps = target + 3 + Math.floor(Math.random() * 6);
    for (let t = 0; t < scrambleTaps; t++) {
      applyPress(state, Math.floor(Math.random() * CELL_COUNT));
    }
    const { weight } = solveMinimal(state);
    if (weight === target) {
      return { initial: [...state], minPresses: weight };
    }
    if (!best || Math.abs(weight - target) < Math.abs(best.weight - target)) {
      best = { state: [...state], weight };
    }
  }

  return { initial: [...best!.state], minPresses: best!.weight };
}
