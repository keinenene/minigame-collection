import { writeFileSync } from "node:fs";

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function neighbors4(size, cell) {
  const row = Math.floor(cell / size);
  const col = cell % size;
  const result = [];
  if (row > 0) result.push(cell - size);
  if (row < size - 1) result.push(cell + size);
  if (col > 0) result.push(cell - 1);
  if (col < size - 1) result.push(cell + 1);
  return result;
}

/** 一per行・一per列で、隣接する行の列同士が1以内に隣接しない(8方向非隣接)順列をランダムに探す */
function randomValidPermutation(size) {
  for (let attempt = 0; attempt < 3000; attempt++) {
    const cols = shuffle(Array.from({ length: size }, (_, i) => i));
    let ok = true;
    for (let r = 1; r < size; r++) {
      if (Math.abs(cols[r] - cols[r - 1]) <= 1) {
        ok = false;
        break;
      }
    }
    if (ok) return cols;
  }
  return null;
}

function voronoiRegions(size, cols) {
  const seeds = cols.map((c, r) => [r, c]);
  const regionOf = new Array(size * size);
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      let best = -1;
      let bestD = Infinity;
      seeds.forEach(([sr, sc], i) => {
        const d = Math.max(Math.abs(sr - r), Math.abs(sc - c));
        if (d < bestD || (d === bestD && Math.random() < 0.5)) {
          bestD = d;
          best = i;
        }
      });
      regionOf[r * size + c] = best;
    }
  }
  return regionOf;
}

function countSolutions(size, regionOf, limit) {
  let count = 0;
  function backtrack(row, usedCols, usedRegions, prevCol) {
    if (count >= limit) return;
    if (row === size) {
      count++;
      return;
    }
    for (let col = 0; col < size; col++) {
      if (usedCols & (1 << col)) continue;
      if (prevCol !== -1 && Math.abs(col - prevCol) <= 1) continue;
      const region = regionOf[row * size + col];
      if (usedRegions & (1 << region)) continue;
      backtrack(row + 1, usedCols | (1 << col), usedRegions | (1 << region), col);
      if (count >= limit) return;
    }
  }
  backtrack(0, 0, 0, -1);
  return count;
}

function regionConnectedAfterRemoval(size, regionOf, region, removedCell) {
  const cells = [];
  for (let i = 0; i < regionOf.length; i++) {
    if (regionOf[i] === region && i !== removedCell) cells.push(i);
  }
  if (cells.length === 0) return false;
  const visited = new Set([cells[0]]);
  const stack = [cells[0]];
  while (stack.length > 0) {
    const cur = stack.pop();
    for (const n of neighbors4(size, cur)) {
      if (regionOf[n] === region && n !== removedCell && !visited.has(n)) {
        visited.add(n);
        stack.push(n);
      }
    }
  }
  return visited.size === cells.length;
}

/**
 * Voronoi分割から出発し、境界セルをランダムに隣の領域へ付け替える局所探索で
 * 唯一解になるまで(さらに複雑度を上げたい場合は唯一解を保ったまま追加で)形を崩していく。
 */
function repairToUnique(size, seedCells, initialRegionOf, maxSwaps, extraSwapsAfterUnique) {
  const regionOf = [...initialRegionOf];
  const seedSet = new Set(seedCells);
  let reachedUniqueAt = -1;
  let extraDone = 0;

  for (let swap = 0; swap < maxSwaps; swap++) {
    const candidates = [];
    for (let cell = 0; cell < regionOf.length; cell++) {
      if (seedSet.has(cell)) continue;
      const reg = regionOf[cell];
      for (const n of neighbors4(size, cell)) {
        if (regionOf[n] !== reg) candidates.push({ cell, newRegion: regionOf[n] });
      }
    }
    if (candidates.length === 0) break;

    const { cell, newRegion } = candidates[Math.floor(Math.random() * candidates.length)];
    const oldRegion = regionOf[cell];
    if (!regionConnectedAfterRemoval(size, regionOf, oldRegion, cell)) continue;

    const backup = regionOf[cell];
    regionOf[cell] = newRegion;

    if (reachedUniqueAt === -1) {
      if (countSolutions(size, regionOf, 2) === 1) {
        reachedUniqueAt = swap;
        if (extraSwapsAfterUnique === 0) return regionOf;
      }
    } else {
      // 唯一解到達後: 唯一解を維持できる付け替えだけ採用してさらに形を複雑化する
      if (countSolutions(size, regionOf, 2) !== 1) {
        regionOf[cell] = backup;
        continue;
      }
      extraDone++;
      if (extraDone >= extraSwapsAfterUnique) return regionOf;
    }
  }

  return reachedUniqueAt !== -1 ? regionOf : null;
}

function generateOnePuzzle(size, extraSwapsAfterUnique, maxAttempts) {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const cols = randomValidPermutation(size);
    if (!cols) continue;
    const seedCells = cols.map((c, r) => r * size + c);
    const initial = voronoiRegions(size, cols);
    const regionOf = repairToUnique(size, seedCells, initial, 4000, extraSwapsAfterUnique);
    if (regionOf) return { regions: regionOf, solution: cols };
  }
  return null;
}

// プールサイズは帯ごとに「何ステージ通過するか」で配分を変える。
// intro/low/mid は通常進行で一度しか通らないため控えめ、
// high/max は無限にループする終盤帯なので反復が起きにくいよう厚めにする。
const TIERS = [
  { name: "intro", size: 6, extraSwaps: 0, poolSize: 24 },
  { name: "low", size: 7, extraSwaps: 0, poolSize: 30 },
  { name: "mid", size: 8, extraSwaps: 10, poolSize: 36 },
  { name: "high", size: 9, extraSwaps: 25, poolSize: 96 },
  { name: "max", size: 9, extraSwaps: 50, poolSize: 96 }
];

const pools = {};
for (const tier of TIERS) {
  const list = [];
  let tries = 0;
  const maxTries = tier.poolSize * 5;
  while (list.length < tier.poolSize && tries < maxTries) {
    tries++;
    const puzzle = generateOnePuzzle(tier.size, tier.extraSwaps, 5);
    if (puzzle) list.push(puzzle);
  }
  pools[tier.name] = list;
  console.log(`${tier.name} (size ${tier.size}): generated ${list.length}/${tier.poolSize} in ${tries} tries`);
}

writeFileSync(new URL("../src/games/queens/puzzles.generated.json", import.meta.url), JSON.stringify(pools));
console.log("wrote src/games/queens/puzzles.generated.json");
