import { type Board, isValidPlacement, countSolutions } from "./solver";

export interface SudokuPuzzle {
  givens: Board;
  solution: Board;
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function fillCell(board: Board, pos: number): boolean {
  if (pos === 81) return true;
  const row = Math.floor(pos / 9);
  const col = pos % 9;
  for (const val of shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9])) {
    if (isValidPlacement(board, row, col, val)) {
      board[pos] = val;
      if (fillCell(board, pos + 1)) return true;
      board[pos] = 0;
    }
  }
  return false;
}

function makeFullSolution(): Board {
  const board: Board = new Array(81).fill(0);
  fillCell(board, 0);
  return board;
}

export function generateSudoku(emptyTarget: number): SudokuPuzzle {
  const solution = makeFullSolution();
  const board = [...solution];
  let removed = 0;

  const symmetricOrder = shuffle(Array.from({ length: 41 }, (_, i) => i)); // 0..40, 中央(40)は自己対称
  for (const pos of symmetricOrder) {
    if (removed >= emptyTarget) break;
    const mirror = 80 - pos;
    if (board[pos] === 0) continue;
    const backupPos = board[pos];
    const backupMirror = board[mirror];
    const removeCount = mirror === pos ? 1 : 2;
    if (removed + removeCount > emptyTarget) continue;
    board[pos] = 0;
    if (mirror !== pos) board[mirror] = 0;
    if (countSolutions([...board], 2) === 1) {
      removed += removeCount;
    } else {
      board[pos] = backupPos;
      if (mirror !== pos) board[mirror] = backupMirror;
    }
  }

  if (removed < emptyTarget) {
    const remaining = shuffle(Array.from({ length: 81 }, (_, i) => i).filter((p) => board[p] !== 0));
    for (const pos of remaining) {
      if (removed >= emptyTarget) break;
      const backup = board[pos];
      board[pos] = 0;
      if (countSolutions([...board], 2) === 1) {
        removed += 1;
      } else {
        board[pos] = backup;
      }
    }
  }

  return { givens: board, solution };
}
