import { getDifficultyTier, type DifficultyTier } from "./difficulty";

export type GameId = "sudoku" | "minesweeper" | "lightsout" | "game2048" | "queens";

export interface SudokuRecord {
  timeMs: number;
}
export interface MinesweeperRecord {
  timeMs: number;
}
export interface LightsOutRecord {
  moves: number;
}
export interface Game2048Record {
  score: number;
}
export interface QueensRecord {
  timeMs: number;
}

export interface RecordMap {
  sudoku: SudokuRecord;
  minesweeper: MinesweeperRecord;
  lightsout: LightsOutRecord;
  game2048: Game2048Record;
  queens: QueensRecord;
}

interface GameProgress<T> {
  maxStageCleared: number;
  /** 難易度区分(初級/中級/上級/超上級)ごとのベスト記録。ステージは無限に進むため区分単位でまとめる */
  bestRecords: Partial<Record<DifficultyTier, T>>;
}

interface StoreShape {
  version: 1;
  games: {
    [K in GameId]: GameProgress<RecordMap[K]>;
  };
  settings: {
    sudokuDuplicateHighlight: boolean;
  };
}

const STORAGE_KEY = "minigame-collection:v1";

function emptyProgress<T>(): GameProgress<T> {
  return { maxStageCleared: 0, bestRecords: {} };
}

function defaultStore(): StoreShape {
  return {
    version: 1,
    games: {
      sudoku: emptyProgress(),
      minesweeper: emptyProgress(),
      lightsout: emptyProgress(),
      game2048: emptyProgress(),
      queens: emptyProgress()
    },
    settings: {
      sudokuDuplicateHighlight: true
    }
  };
}

function load(): StoreShape {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultStore();
    const parsed = JSON.parse(raw) as Partial<StoreShape>;
    const base = defaultStore();
    return {
      version: 1,
      games: { ...base.games, ...parsed.games },
      settings: { ...base.settings, ...parsed.settings }
    };
  } catch {
    return defaultStore();
  }
}

function save(store: StoreShape): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
}

export function getCurrentStage(gameId: GameId): number {
  const store = load();
  return store.games[gameId].maxStageCleared + 1;
}

export function getMaxStageCleared(gameId: GameId): number {
  return load().games[gameId].maxStageCleared;
}

export function getBestRecord<K extends GameId>(gameId: K, tier: DifficultyTier): RecordMap[K] | undefined {
  const store = load();
  return store.games[gameId].bestRecords[tier] as RecordMap[K] | undefined;
}

export interface ClearResult<K extends GameId> {
  /** ヒント未使用でこのステージのベストを更新したか */
  isNewBest: boolean;
  /** 更新後(または既存)のベスト記録。記録対象外かつ過去記録も無い場合はundefined */
  best: RecordMap[K] | undefined;
}

export function clearStage<K extends GameId>(
  gameId: K,
  stage: number,
  record: RecordMap[K],
  isBetter: (a: RecordMap[K], b: RecordMap[K]) => boolean,
  countsForRecord: boolean
): ClearResult<K> {
  const store = load();
  const progress = store.games[gameId];
  if (stage > progress.maxStageCleared) {
    progress.maxStageCleared = stage;
  }
  const tier = getDifficultyTier(stage);
  const existing = progress.bestRecords[tier] as RecordMap[K] | undefined;
  let isNewBest = false;
  if (countsForRecord && (!existing || isBetter(record, existing))) {
    progress.bestRecords[tier] = record;
    isNewBest = true;
  }
  save(store);
  return { isNewBest, best: (progress.bestRecords[tier] as RecordMap[K] | undefined) ?? existing };
}

export function getSetting<K extends keyof StoreShape["settings"]>(key: K): StoreShape["settings"][K] {
  return load().settings[key];
}

export function setSetting<K extends keyof StoreShape["settings"]>(key: K, value: StoreShape["settings"][K]): void {
  const store = load();
  store.settings[key] = value;
  save(store);
}

export function resetAllProgress(): void {
  save(defaultStore());
  localStorage.removeItem(SESSION_KEY);
}

/* --- プレイ中セッションの保存(離脱しても続きから遊べるようにする) --- */

const SESSION_KEY = "minigame-collection:sessions:v1";

export interface GameSession {
  /** どのステージのセッションか(現在到達ステージと一致する時のみ復元する) */
  stage: number;
  /** ゲーム固有の盤面スナップショット(各ゲームが自由な形で格納) */
  snapshot: unknown;
  /** タイム計測ゲーム用の経過ミリ秒(復元時にタイマーを継続させる) */
  elapsedMs: number;
}

type SessionMap = Partial<Record<GameId, GameSession>>;

function loadSessions(): SessionMap {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as SessionMap) : {};
  } catch {
    return {};
  }
}

export function saveSession(gameId: GameId, session: GameSession): void {
  const sessions = loadSessions();
  sessions[gameId] = session;
  localStorage.setItem(SESSION_KEY, JSON.stringify(sessions));
}

export function loadSession(gameId: GameId): GameSession | undefined {
  return loadSessions()[gameId];
}

export function clearSession(gameId: GameId): void {
  const sessions = loadSessions();
  if (sessions[gameId]) {
    delete sessions[gameId];
    localStorage.setItem(SESSION_KEY, JSON.stringify(sessions));
  }
}
