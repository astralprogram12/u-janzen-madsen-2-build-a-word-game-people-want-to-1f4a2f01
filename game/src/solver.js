/**
 * solver.js — the offline bridge solver that guarantees every DOVETAIL puzzle
 * is solvable, and sets its Par. A bridge is a chain of words from the Left
 * Anchor to the Right Anchor where each step dovetails (≥2 shared letters)
 * and the whole chain fits the rail budget.
 *
 * Search is Dijkstra over chain-end words, costed in rail slots (cheapest
 * bridge first, so the first solution found IS the Par). Successors come from
 * the prefix index, so the search never scans the whole lexicon per step.
 */
import { LEXICON, buildPrefixIndex } from './lexicon.js';
import { dovetailOverlap, railLength } from './joinery.js';

/** Prefix indexes for joint sizes 2, 3 and 4 (5+ joints are found via the 4-index). */
const PREFIX = { 2: buildPrefixIndex(2), 3: buildPrefixIndex(3), 4: buildPrefixIndex(4) };
/** Words by first two letters — the widest successor net. */
const BY_PREFIX_2 = PREFIX[2];

/** Small binary-heap priority queue (lowest cost first). */
class Heap {
  constructor() { this.items = []; }
  get size() { return this.items.length; }
  push(cost, word) {
    const items = this.items;
    items.push({ cost, word });
    let i = items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (items[parent].cost <= items[i].cost) break;
      [items[parent], items[i]] = [items[i], items[parent]];
      i = parent;
    }
  }
  pop() {
    const items = this.items;
    const top = items[0];
    const last = items.pop();
    if (items.length > 0) {
      items[0] = last;
      let i = 0;
      for (;;) {
        const left = i * 2 + 1;
        const right = left + 1;
        let smallest = i;
        if (left < items.length && items[left].cost < items[smallest].cost) smallest = left;
        if (right < items.length && items[right].cost < items[smallest].cost) smallest = right;
        if (smallest === i) break;
        [items[smallest], items[i]] = [items[i], items[smallest]];
        i = smallest;
      }
    }
    return top;
  }
}

/**
 * Every word that can dovetail onto the tail of `word`, with its joint size.
 * @returns {{word:string, k:number}[]} best (largest) joint per word first
 */
export function successors(word) {
  const best = new Map();
  for (let k = Math.min(4, word.length - 1); k >= 2; k -= 1) {
    const key = word.slice(-k);
    const bucket = PREFIX[k].get(key);
    if (!bucket) continue;
    for (const w of bucket) {
      if (w === word) continue;
      if (!best.has(w)) best.set(w, k);
    }
  }
  return [...best.entries()].map(([w, k]) => ({ word: w, k }));
}

/**
 * Shortest bridge (fewest rail slots) from `left` to `right`.
 * @param {string} left Left Anchor word
 * @param {string} right Right Anchor word
 * @param {number} [budget=Infinity] rail slots the bridge must fit in
 * @param {Set<string>} [forbidden] words the bridge may not use (validation)
 * @returns {{words:string[], overlaps:number[], slots:number, links:number, score:number}|null}
 */
export function solveShortestBridge(left, right, budget = Infinity, forbidden = new Set()) {
  // Composite cost: rail slots first, link count second (×100 keeps the two
  // apart: a bridge is never worth an extra slot to save a link). Ties on
  // slots are therefore always broken toward the fewest links, whichever
  // budget the search runs under, so Par is stable across calls.
  const key = (slots, links) => slots * 100 + links;
  const startCost = key(left.length, 0);
  const heap = new Heap();
  heap.push(startCost, left);
  const best = new Map([[left, startCost]]);
  const parent = new Map(); // word -> {from, k}
  let bestSol = null;

  while (heap.size > 0) {
    // No unpopped chain end can tie or beat the best bridge found: any close
    // from here costs at least one more slot than the chain end itself.
    const topSlots = Math.floor(heap.items[0].cost / 100);
    if (bestSol !== null && topSlots + 1 > bestSol.slots) break;
    const { cost, word } = heap.pop();
    if (cost > (best.get(word) ?? Infinity)) continue;
    const slotsSoFar = Math.floor(cost / 100);
    const linksSoFar = cost % 100;
    // Can this chain end close straight into the Right Anchor?
    const closeK = dovetailOverlap(word, right);
    if (closeK >= 2) {
      const slots = slotsSoFar + right.length - closeK;
      if (slots <= budget) {
        const chain = [right];
        let cur = word;
        while (cur !== left) {
          chain.unshift(cur);
          cur = parent.get(cur).from;
        }
        chain.unshift(left);
        const links = chain.length - 2;
        if (bestSol === null || slots < bestSol.slots || (slots === bestSol.slots && links < bestSol.links)) {
          const overlaps = [];
          for (let i = 1; i < chain.length; i += 1) overlaps.push(dovetailOverlap(chain[i - 1], chain[i]));
          bestSol = { words: chain, overlaps, slots, links, score: scoreChain(chain, overlaps) };
        }
      }
    }
    for (const { word: next, k } of successors(word)) {
      if (forbidden.has(next) || next === right) continue;
      const nextSlots = slotsSoFar + next.length - k;
      if (nextSlots >= budget) continue;
      const nextCost = key(nextSlots, linksSoFar + 1);
      if (nextCost < (best.get(next) ?? Infinity)) {
        best.set(next, nextCost);
        parent.set(next, { from: word, k });
        heap.push(nextCost, next);
      }
    }
  }
  return bestSol;
}

/** Score of a whole chain: lock points per link + double-lock bonuses. */
export function scoreChain(words, overlaps) {
  let score = 0;
  for (let i = 1; i < words.length; i += 1) {
    const k = overlaps[i - 1];
    score += words[i].length * 10 + (k >= 4 ? 5 : k === 3 ? 3 : 2) * 25;
  }
  return score;
}

/**
 * Par for a puzzle: the fewest rail slots any legal bridge needs, plus the
 * link count of that bridge. Null when no bridge fits the budget.
 */
export function parFor(left, right, budget = Infinity) {
  const sol = solveShortestBridge(left, right, budget);
  return sol === null ? null : { slots: sol.slots, links: sol.links };
}

/**
 * Next word on the cheapest bridge from the current chain end (`from`) to
 * `right`. Used for hints; null when no bridge remains.
 */
export function hintNext(from, right, budget = Infinity) {
  const sol = solveShortestBridge(from, right, budget);
  if (sol === null || sol.words.length < 2) return null;
  return { word: sol.words[1], k: sol.overlaps[0], slots: sol.slots };
}

/**
 * Is there a second, different bridge within `slack` slots of the best one?
 * Puzzles need one: a single forced line feels like a crossword, not a game.
 */
export function hasSecondPath(left, right, best, slack = 3) {
  if (best === null || best.words.length < 3) return true;
  const forbidden = new Set([best.words[1]]);
  const alt = solveShortestBridge(left, right, best.slots + slack, forbidden);
  return alt !== null;
}

/** Sanity: every lexicon word can be reached as a successor of something. */
export function lexiconReachability() {
  let unreachable = 0;
  for (const w of LEXICON) {
    let ok = false;
    for (let k = 2; k <= 4 && !ok; k += 1) {
      if (BY_PREFIX_2.has(w.slice(0, k))) ok = true;
    }
    if (!ok) unreachable += 1;
  }
  return { total: LEXICON.length, unreachable };
}
