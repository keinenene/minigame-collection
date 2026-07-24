export type Board = number[]; // length 81, row-major, 0 = empty

function idx(row: number, col: number): number {
  return row * 9 + col;
}

export function isValidPlacement(board: Board, row: number, col: number, val: number): boolean {
  for (let i = 0; i < 9; i++) {
    if (board[idx(row, i)] === val) return false;
    if (board[idx(i, col)] === val) return false;
  }
  const br = Math.floor(row / 3) * 3;
  const bc = Math.floor(col / 3) * 3;
  for (let r = br; r < br + 3; r++) {
    for (let c = bc; c < bc + 3; c++) {
      if (board[idx(r, c)] === val) return false;
    }
  }
  return true;
}

export function candidatesFor(board: Board, pos: number): number[] {
  const row = Math.floor(pos / 9);
  const col = pos % 9;
  const cands: number[] = [];
  for (let v = 1; v <= 9; v++) {
    if (isValidPlacement(board, row, col, v)) cands.push(v);
  }
  return cands;
}

/** 空きマスの中で候補数最少(MRV)のマスを選ぶバックトラッキングで1つの解を求め、boardに書き込む */
export function solve(board: Board): boolean {
  let bestPos = -1;
  let bestCands: number[] = [];
  for (let pos = 0; pos < 81; pos++) {
    if (board[pos] !== 0) continue;
    const cands = candidatesFor(board, pos);
    if (cands.length === 0) return false;
    if (bestPos === -1 || cands.length < bestCands.length) {
      bestPos = pos;
      bestCands = cands;
      if (cands.length === 1) break;
    }
  }
  if (bestPos === -1) return true;
  for (const v of bestCands) {
    board[bestPos] = v;
    if (solve(board)) return true;
    board[bestPos] = 0;
  }
  return false;
}

/** 解の個数をlimitまで数える(唯一解判定に使用。limit=2なら1個か2個以上かだけ分かればよい) */
export function countSolutions(board: Board, limit = 2): number {
  let count = 0;

  function backtrack(): boolean {
    let bestPos = -1;
    let bestCands: number[] = [];
    for (let pos = 0; pos < 81; pos++) {
      if (board[pos] !== 0) continue;
      const cands = candidatesFor(board, pos);
      if (cands.length === 0) return false;
      if (bestPos === -1 || cands.length < bestCands.length) {
        bestPos = pos;
        bestCands = cands;
        if (cands.length === 1) break;
      }
    }
    if (bestPos === -1) {
      count++;
      return count >= limit;
    }
    for (const v of bestCands) {
      board[bestPos] = v;
      const stop = backtrack();
      board[bestPos] = 0;
      if (stop) return true;
    }
    return false;
  }

  backtrack();
  return count;
}

export function isBoardComplete(board: Board): boolean {
  for (let pos = 0; pos < 81; pos++) {
    if (board[pos] === 0) return false;
  }
  for (let row = 0; row < 9; row++) {
    for (let col = 0; col < 9; col++) {
      const val = board[idx(row, col)];
      board[idx(row, col)] = 0;
      const ok = isValidPlacement(board, row, col, val);
      board[idx(row, col)] = val;
      if (!ok) return false;
    }
  }
  return true;
}

export function findDuplicatePositions(board: Board): Set<number> {
  const duplicates = new Set<number>();
  for (let row = 0; row < 9; row++) {
    checkGroup(
      board,
      Array.from({ length: 9 }, (_, c) => idx(row, c)),
      duplicates
    );
  }
  for (let col = 0; col < 9; col++) {
    checkGroup(
      board,
      Array.from({ length: 9 }, (_, r) => idx(r, col)),
      duplicates
    );
  }
  for (let br = 0; br < 9; br += 3) {
    for (let bc = 0; bc < 9; bc += 3) {
      const positions: number[] = [];
      for (let r = br; r < br + 3; r++) for (let c = bc; c < bc + 3; c++) positions.push(idx(r, c));
      checkGroup(board, positions, duplicates);
    }
  }
  return duplicates;
}

function checkGroup(board: Board, positions: number[], duplicates: Set<number>): void {
  const seen = new Map<number, number>();
  for (const pos of positions) {
    const val = board[pos];
    if (val === 0) continue;
    if (seen.has(val)) {
      duplicates.add(pos);
      duplicates.add(seen.get(val)!);
    } else {
      seen.set(val, pos);
    }
  }
}
