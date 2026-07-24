export const EMPTY = 0;
export const CROSS = 1;
export const QUEEN = 2;

export function checkWin(cellStates: number[], size: number, regionOf: number[]): boolean {
  const queenPositions = cellStates.map((s, i) => (s === QUEEN ? i : -1)).filter((i) => i !== -1);
  if (queenPositions.length !== size) return false;

  const rows = new Set<number>();
  const cols = new Set<number>();
  const regions = new Set<number>();

  for (const pos of queenPositions) {
    const row = Math.floor(pos / size);
    const col = pos % size;
    if (rows.has(row) || cols.has(col)) return false;
    rows.add(row);
    cols.add(col);
    const region = regionOf[pos];
    if (regions.has(region)) return false;
    regions.add(region);
  }

  for (let i = 0; i < queenPositions.length; i++) {
    const r1 = Math.floor(queenPositions[i] / size);
    const c1 = queenPositions[i] % size;
    for (let j = i + 1; j < queenPositions.length; j++) {
      const r2 = Math.floor(queenPositions[j] / size);
      const c2 = queenPositions[j] % size;
      if (Math.abs(r1 - r2) <= 1 && Math.abs(c1 - c2) <= 1) return false;
    }
  }

  return true;
}

/** ルール違反(同じ行・列・エリア、または8方向隣接)している🐱の位置を返す。消去法の補助として即時フィードバックに使う */
export function findConflictingQueens(cellStates: number[], size: number, regionOf: number[]): Set<number> {
  const queenPositions = cellStates.map((s, i) => (s === QUEEN ? i : -1)).filter((i) => i !== -1);
  const conflicts = new Set<number>();

  for (let i = 0; i < queenPositions.length; i++) {
    const p1 = queenPositions[i];
    const r1 = Math.floor(p1 / size);
    const c1 = p1 % size;
    for (let j = i + 1; j < queenPositions.length; j++) {
      const p2 = queenPositions[j];
      const r2 = Math.floor(p2 / size);
      const c2 = p2 % size;
      const sameRow = r1 === r2;
      const sameCol = c1 === c2;
      const sameRegion = regionOf[p1] === regionOf[p2];
      const adjacent = Math.abs(r1 - r2) <= 1 && Math.abs(c1 - c2) <= 1;
      if (sameRow || sameCol || sameRegion || adjacent) {
        conflicts.add(p1);
        conflicts.add(p2);
      }
    }
  }

  return conflicts;
}
