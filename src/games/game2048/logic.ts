export const SIZE = 4;

export interface Tile {
  id: number;
  value: number;
}

export type Cell = Tile | null;
export type Board = Cell[]; // length 16

export type Direction = "up" | "down" | "left" | "right";

let idCounter = 0;
function nextId(): number {
  idCounter += 1;
  return idCounter;
}

/** セッション復元時、既存タイルのidと新規発行idが衝突しないよう採番の起点をずらす */
export function ensureIdCounterAbove(board: Board): void {
  for (const cell of board) {
    if (cell && cell.id > idCounter) idCounter = cell.id;
  }
}

function idx(r: number, c: number): number {
  return r * SIZE + c;
}

function slideAndMergeLine(line: Cell[]): { line: Cell[]; scoreGained: number; mergedIds: number[] } {
  const compact = line.filter((c): c is Tile => c !== null);
  const result: Cell[] = [];
  const mergedIds: number[] = [];
  let scoreGained = 0;
  let i = 0;
  while (i < compact.length) {
    if (i + 1 < compact.length && compact[i].value === compact[i + 1].value) {
      const mergedValue = compact[i].value * 2;
      result.push({ id: compact[i].id, value: mergedValue });
      mergedIds.push(compact[i].id);
      scoreGained += mergedValue;
      i += 2;
    } else {
      result.push(compact[i]);
      i += 1;
    }
  }
  while (result.length < SIZE) result.push(null);
  return { line: result, scoreGained, mergedIds };
}

function getLine(board: Board, direction: Direction, index: number): Cell[] {
  const line: Cell[] = [];
  for (let i = 0; i < SIZE; i++) {
    if (direction === "left" || direction === "right") line.push(board[idx(index, i)]);
    else line.push(board[idx(i, index)]);
  }
  if (direction === "right" || direction === "down") line.reverse();
  return line;
}

function setLine(board: Board, direction: Direction, index: number, line: Cell[]): void {
  const ordered = direction === "right" || direction === "down" ? [...line].reverse() : line;
  for (let i = 0; i < SIZE; i++) {
    if (direction === "left" || direction === "right") board[idx(index, i)] = ordered[i];
    else board[idx(i, index)] = ordered[i];
  }
}

export interface MoveResult {
  board: Board;
  scoreGained: number;
  moved: boolean;
  /** このターンで合体が発生し、値が倍になった生存側タイルのid一覧(演出用) */
  mergedIds: number[];
}

export function move(board: Board, direction: Direction): MoveResult {
  const next = [...board];
  let scoreGained = 0;
  const mergedIds: number[] = [];
  for (let i = 0; i < SIZE; i++) {
    const line = getLine(next, direction, i);
    const merged = slideAndMergeLine(line);
    scoreGained += merged.scoreGained;
    mergedIds.push(...merged.mergedIds);
    setLine(next, direction, i, merged.line);
  }
  const moved = next.some((c, i) => (c?.id ?? -1) !== (board[i]?.id ?? -1) || (c?.value ?? -1) !== (board[i]?.value ?? -1));
  return { board: next, scoreGained, moved, mergedIds };
}

export interface SpawnResult {
  board: Board;
  spawnedId: number | null;
}

export function spawnTile(board: Board, value: number): SpawnResult {
  const emptyPositions = board.map((c, i) => (c === null ? i : -1)).filter((i) => i !== -1);
  if (emptyPositions.length === 0) return { board, spawnedId: null };
  const pos = emptyPositions[Math.floor(Math.random() * emptyPositions.length)];
  const next = [...board];
  const tile: Tile = { id: nextId(), value };
  next[pos] = tile;
  return { board: next, spawnedId: tile.id };
}

export function rollTileValue(fourProbability: number): number {
  return Math.random() < fourProbability ? 4 : 2;
}

export function hasReachedTarget(board: Board, target: number): boolean {
  return board.some((c) => c !== null && c.value >= target);
}

export function isGameOver(board: Board): boolean {
  if (board.some((c) => c === null)) return false;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const v = board[idx(r, c)]!.value;
      if (c < SIZE - 1 && board[idx(r, c + 1)]!.value === v) return false;
      if (r < SIZE - 1 && board[idx(r + 1, c)]!.value === v) return false;
    }
  }
  return true;
}

export function createEmptyBoard(): Board {
  return new Array(SIZE * SIZE).fill(null);
}
