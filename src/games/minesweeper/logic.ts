export interface Cell {
  isMine: boolean;
  revealed: boolean;
  flagged: boolean;
  adjacent: number;
}

export interface MinesweeperBoard {
  size: number;
  mineCount: number;
  cells: Cell[];
  minesPlaced: boolean;
}

export function createBoard(size: number, mineCount: number): MinesweeperBoard {
  return {
    size,
    mineCount,
    minesPlaced: false,
    cells: Array.from({ length: size * size }, () => ({ isMine: false, revealed: false, flagged: false, adjacent: 0 }))
  };
}

function neighbors(size: number, pos: number): number[] {
  const row = Math.floor(pos / size);
  const col = pos % size;
  const result: number[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const r = row + dr;
      const c = col + dc;
      if (r >= 0 && r < size && c >= 0 && c < size) result.push(r * size + c);
    }
  }
  return result;
}

/** 初回タップの周辺3x3を避けて爆弾を配置し、隣接数を計算する */
export function placeMines(board: MinesweeperBoard, firstTapPos: number): void {
  const safeZone = new Set([firstTapPos, ...neighbors(board.size, firstTapPos)]);
  const candidates = Array.from({ length: board.cells.length }, (_, i) => i).filter((i) => !safeZone.has(i));

  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }

  for (const pos of candidates.slice(0, board.mineCount)) {
    board.cells[pos].isMine = true;
  }

  for (let pos = 0; pos < board.cells.length; pos++) {
    if (board.cells[pos].isMine) continue;
    board.cells[pos].adjacent = neighbors(board.size, pos).filter((n) => board.cells[n].isMine).length;
  }

  board.minesPlaced = true;
}

/** 隣接数0のマスから連鎖的に開示するフラッドフィル。開いたマスの位置一覧を返す */
export function revealCell(board: MinesweeperBoard, pos: number): number[] {
  const revealed: number[] = [];
  const stack = [pos];
  const visited = new Set<number>();

  while (stack.length > 0) {
    const current = stack.pop()!;
    if (visited.has(current)) continue;
    visited.add(current);
    const cell = board.cells[current];
    if (cell.revealed || cell.flagged) continue;
    cell.revealed = true;
    revealed.push(current);
    if (cell.adjacent === 0 && !cell.isMine) {
      for (const n of neighbors(board.size, current)) {
        if (!board.cells[n].revealed && !board.cells[n].flagged) stack.push(n);
      }
    }
  }
  return revealed;
}

export function isWin(board: MinesweeperBoard): boolean {
  return board.cells.every((c) => c.isMine || c.revealed);
}

/** 確定安全マスを探す(旗の数=隣接数のマスの残り未開示隣接)。見つからなければ未開示の非爆弾マスをランダムに返す */
export function findSafeCell(board: MinesweeperBoard): number | null {
  for (let pos = 0; pos < board.cells.length; pos++) {
    const cell = board.cells[pos];
    if (!cell.revealed || cell.adjacent === 0) continue;
    const neighborList = neighbors(board.size, pos);
    const flaggedCount = neighborList.filter((n) => board.cells[n].flagged).length;
    if (flaggedCount !== cell.adjacent) continue;
    const safeNeighbor = neighborList.find((n) => !board.cells[n].revealed && !board.cells[n].flagged);
    if (safeNeighbor !== undefined) return safeNeighbor;
  }
  const randomSafe = board.cells
    .map((c, i) => ({ c, i }))
    .filter(({ c }) => !c.isMine && !c.revealed && !c.flagged)
    .map(({ i }) => i);
  if (randomSafe.length === 0) return null;
  return randomSafe[Math.floor(Math.random() * randomSafe.length)];
}
