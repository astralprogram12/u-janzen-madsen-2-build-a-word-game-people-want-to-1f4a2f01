/**
 * state.js — DOVETAIL run state: one bench of 5 bridges, two chains growing
 * toward each other inside the rail, and the score.
 *
 * A bridge keeps two chains: `leftChain` grows rightward from the Left Anchor,
 * `rightChain` grows leftward from the Right Anchor (rightChain[0] is the
 * anchor). The full bridge, in display order, is leftChain + reverse(rightChain).
 * The bridge closes when a just-locked word dovetails into the far end — a
 * DOUBLE-LOCK when that word joins both neighbours at once — or when the
 * player types the far anchor itself.
 */
import { CURATED, generatePuzzle, starsFor } from './puzzles.js';
import {
  dovetailOverlap, jointGrade, lockScore,
  DOUBLE_LOCK_BONUS, railLength, MIN_JOINT,
} from './joinery.js';
import { isWord, cleanWord } from './lexicon.js';
import { solveShortestBridge, hintNext } from './solver.js';

export const STAR_BONUS = [0, 50, 100, 150];
export const HINT_COST = 50;

/** Rank a run earns from its total stars (max 15). */
export function craftRank(stars) {
  if (stars >= 14) return 'MASTER JOINER';
  if (stars >= 11) return 'JOURNEYMAN';
  if (stars >= 7) return 'APPRENTICE';
  return 'NOVICE CUTTER';
}

/** Fresh bridge state for one puzzle. */
export function createBridge(puzzle) {
  return {
    puzzle,
    leftChain: [puzzle.left],
    rightChain: [puzzle.right],
    side: 'left', // which end the player is building from
    candidate: '',
    message: '',
    messageKind: '', // '' | 'good' | 'bad'
    feedback: '',
    hintUsed: false,
    done: false,
    doubleLock: false,
    points: 0, // lock points banked on this bridge so far
    result: null, // {slots, stars, points, chain}
  };
}

/** A run: 5 puzzles (curated, or seeded for replay benches). */
export function createRun(puzzles = CURATED) {
  return {
    puzzles,
    bridgeIndex: 0,
    bridge: createBridge(puzzles[0]),
    totalScore: 0,
    totalStars: 0,
    results: [], // one per finished bridge
    screen: 'howto', // 'howto' | 'play' | 'bridgeDone' | 'ledger'
    soundOn: true,
  };
}

/** Words of the full bridge in display order (left anchor first). */
export function fullChain(bridge) {
  return [...bridge.leftChain, ...[...bridge.rightChain].reverse()];
}

/** Overlaps between consecutive words of the full chain. */
export function fullOverlaps(bridge) {
  const chain = fullChain(bridge);
  const out = [];
  for (let i = 1; i < chain.length; i += 1) out.push(dovetailOverlap(chain[i - 1], chain[i]));
  return out;
}

/** Rail slots one chain spends, in display order. */
export function chainSlots(chain) {
  const overlaps = [];
  for (let i = 1; i < chain.length; i += 1) overlaps.push(dovetailOverlap(chain[i - 1], chain[i]));
  return railLength(chain, overlaps);
}

/** Rail slots the two chains currently occupy (disjoint until the bridge closes). */
export function usedSlots(bridge) {
  if (bridge.done && bridge.result) return bridge.result.slots;
  return chainSlots(bridge.leftChain) + chainSlots([...bridge.rightChain].reverse());
}

/** The word at the end the player is currently building from. */
export function activeEnd(bridge) {
  return bridge.side === 'left'
    ? bridge.leftChain[bridge.leftChain.length - 1]
    : bridge.rightChain[bridge.rightChain.length - 1];
}

/** The word at the far end (the one the player is building toward). */
export function farEnd(bridge) {
  return bridge.side === 'left'
    ? bridge.rightChain[bridge.rightChain.length - 1]
    : bridge.leftChain[bridge.leftChain.length - 1];
}

/** All words already in the bridge (anchors + links). */
export function usedWords(bridge) {
  return new Set([...bridge.leftChain, ...bridge.rightChain]);
}

/**
 * Preview what locking `candidate` (already cleaned) would do on the active
 * side. Returns {ok, reason, k, points, doubleLock, closes, slotsAfter} or
 * {ok:false, reason}.
 */
export function previewLock(bridge, candidate) {
  const end = activeEnd(bridge);
  const far = farEnd(bridge);
  const used = usedWords(bridge);
  if (candidate.length < 3) return { ok: false, reason: 'Type at least 3 letters.' };
  if (!isWord(candidate)) return { ok: false, reason: `${candidate} is not in the word list.` };
  if (candidate === end) return { ok: false, reason: `${candidate} is already the chain end.` };
  const base = usedSlots(bridge);
  // Typing the far anchor itself closes the bridge with no new link word —
  // but only when the far side has no links yet (otherwise it is already used).
  const farAnchor = bridge.side === 'left' ? bridge.puzzle.right : bridge.puzzle.left;
  if (candidate === farAnchor && candidate === far) {
    const k = bridge.side === 'left' ? dovetailOverlap(end, candidate) : dovetailOverlap(candidate, end);
    if (k < MIN_JOINT) {
      return { ok: false, reason: `${candidate} doesn't dovetail onto ${end} — it needs 2+ shared letters.` };
    }
    // v1.4 (Audit #4): the close pays the advertised joint points. The
    // how-to example promises CROWN + OWNER = "3-LETTER MASTER JOINT ·
    // saves 3 rail slots · ×3 points", but the anchor close used to bank
    // 0 joint points (only the star bonus) — B1 scored +150 instead of
    // +125 joint + 150 star. A middle-word close always paid lockScore,
    // so the anchor close must too: same joint, same points.
    return { ok: true, k, points: lockScore(candidate, k), doubleLock: false, closes: true, slotsAfter: base - k, overRail: false };
  }
  if (used.has(candidate)) return { ok: false, reason: `${candidate} is already in the chain.` };
  if (bridge.side === 'left') {
    const k = dovetailOverlap(end, candidate);
    if (k < MIN_JOINT) {
      return { ok: false, reason: `${candidate} must start with the last 2+ letters of ${end} — try ${end.slice(-2)}…` };
    }
    const closes = dovetailOverlap(candidate, far) >= MIN_JOINT;
    const doubleLock = closes;
    // A middle word closes by overlapping the far end as well.
    const slotsAfter = base + candidate.length - k - (closes ? dovetailOverlap(candidate, far) : 0);
    return {
      ok: true, k, points: lockScore(candidate, k), doubleLock, closes,
      slotsAfter, overRail: slotsAfter > bridge.puzzle.rail,
    };
  }
  // Right side: the candidate must END with the start of the right end's head.
  const k = dovetailOverlap(candidate, end);
  if (k < MIN_JOINT) {
    return { ok: false, reason: `${candidate} must end with the first 2+ letters of ${end} — try …${end.slice(0, 2)}` };
  }
  const closes = dovetailOverlap(far, candidate) >= MIN_JOINT;
  const doubleLock = closes;
  const slotsAfter = base + candidate.length - k - (closes ? dovetailOverlap(far, candidate) : 0);
  return {
    ok: true, k, points: lockScore(candidate, k), doubleLock, closes,
    slotsAfter, overRail: slotsAfter > bridge.puzzle.rail,
  };
}

/**
 * Lock the current candidate. Returns an event object the renderer/audio can
 * react to: {type:'locked'|'rejected'|'bridgeDone', ...}.
 */
export function lockCandidate(run) {
  const bridge = run.bridge;
  if (bridge.done) return { type: 'ignored' };
  const candidate = cleanWord(bridge.candidate);
  const preview = previewLock(bridge, candidate);
  if (!preview.ok) {
    bridge.message = preview.reason;
    bridge.messageKind = 'bad';
    return { type: 'rejected', reason: preview.reason };
  }
  if (preview.overRail) {
    bridge.message = `${candidate} fits the joint but the bridge would run ${preview.slotsAfter - bridge.puzzle.rail} slot(s) past the rail — find a deeper overlap.`;
    bridge.messageKind = 'bad';
    return { type: 'rejected', reason: 'over-rail' };
  }
  const grade = jointGrade(preview.k);
  let points = preview.points;
  const events = [];
  const prevEnd = activeEnd(bridge);
  if (candidate === farEnd(bridge)) {
    // Typed the far anchor itself: the bridge closes with no new link word.
    bridge.done = true;
    bridge.doubleLock = false;
  } else if (bridge.side === 'left') {
    bridge.leftChain.push(candidate);
    if (preview.doubleLock) {
      points += DOUBLE_LOCK_BONUS;
      bridge.doubleLock = true;
      events.push('doubleLock');
    }
    if (preview.closes) bridge.done = true;
  } else {
    bridge.rightChain.push(candidate);
    if (preview.doubleLock) {
      points += DOUBLE_LOCK_BONUS;
      bridge.doubleLock = true;
      events.push('doubleLock');
    }
    if (preview.closes) bridge.done = true;
  }
  bridge.candidate = '';
  if (bridge.done) {
    const chain = fullChain(bridge);
    const overlaps = fullOverlaps(bridge);
    const slots = railLength(chain, overlaps);
    const stars = starsFor(bridge.puzzle, slots);
    // Banked lock points + this lock's points (incl. double-lock) + star bonus.
    points = bridge.points + points + STAR_BONUS[stars];
    const result = { slots, stars, points, chain, overlaps, doubleLock: bridge.doubleLock, hintUsed: bridge.hintUsed };
    bridge.result = result;
    run.totalScore += points;
    run.totalStars += stars;
    run.results.push(result);
    bridge.feedback = `${grade.name} ×${grade.mult} — ${chain.join(' → ')}`;
    bridge.message = bridge.doubleLock
      ? `DOUBLE-LOCK! ${candidate} joins both ends at once. +${DOUBLE_LOCK_BONUS}`
      : `Bridge closed in ${slots} slots — Par ${bridge.puzzle.par}.`;
    bridge.messageKind = 'good';
    run.screen = 'bridgeDone';
    return { type: 'bridgeDone', result, events };
  }
  bridge.feedback = `${candidate} locked — ${grade.name} ×${grade.mult}, +${points} pts.`;
  bridge.message = `${candidate} dovetails ${preview.k} letters onto ${prevEnd} — ${grade.blurb}.`;
  bridge.messageKind = 'good';
  bridge.points += points;
  return { type: 'locked', points, grade, events };
}

/** Recompute banked lock points from the chains (after an undo). */
function recomputePoints(bridge) {
  let pts = 0;
  const left = bridge.leftChain;
  for (let i = 1; i < left.length; i += 1) {
    pts += lockScore(left[i], dovetailOverlap(left[i - 1], left[i]));
  }
  const right = [...bridge.rightChain].reverse();
  for (let i = 1; i < right.length; i += 1) {
    pts += lockScore(right[i - 1], dovetailOverlap(right[i - 1], right[i]));
  }
  bridge.points = pts;
}

/** Undo the last link word on either side (anchors never undo). */
export function undo(run) {
  const bridge = run.bridge;
  if (bridge.done) return false;
  if (bridge.candidate) {
    bridge.candidate = bridge.candidate.slice(0, -1);
    bridge.message = '';
    return true;
  }
  if (bridge.leftChain.length + bridge.rightChain.length <= 2) return false;
  // Undo from the side with the most recent link: prefer the active side.
  const leftLinks = bridge.leftChain.length - 1;
  const rightLinks = bridge.rightChain.length - 1;
  let removed;
  if (bridge.side === 'left' && leftLinks > 0) removed = bridge.leftChain.pop();
  else if (bridge.side === 'right' && rightLinks > 0) removed = bridge.rightChain.pop();
  else if (leftLinks > 0) removed = bridge.leftChain.pop();
  else removed = bridge.rightChain.pop();
  recomputePoints(bridge);
  bridge.message = `${removed} lifted off the bench.`;
  bridge.messageKind = '';
  bridge.feedback = '';
  return true;
}

/**
 * Undo back to a word: lift the word at `wordIndex` in the full chain (and
 * anything built on top of it) off the bench. Anchors never lift. Clicking a
 * brass joint lifts the word that introduced that joint.
 */
export function undoToWord(run, wordIndex) {
  const bridge = run.bridge;
  if (bridge.done) return false;
  const chain = fullChain(bridge);
  if (wordIndex < 0 || wordIndex >= chain.length) return false;
  const word = chain[wordIndex];
  if (word === bridge.puzzle.left || word === bridge.puzzle.right) return false;
  const leftCount = bridge.leftChain.length;
  if (wordIndex < leftCount) {
    bridge.leftChain = bridge.leftChain.slice(0, wordIndex);
  } else {
    const rightIndex = chain.length - 1 - wordIndex;
    bridge.rightChain = bridge.rightChain.slice(0, rightIndex);
  }
  bridge.candidate = '';
  recomputePoints(bridge);
  bridge.message = `${word} lifted off the bench.`;
  bridge.messageKind = '';
  bridge.feedback = '';
  return true;
}

/** Flip which end the player builds from. */
export function flipSide(run) {
  const bridge = run.bridge;
  if (bridge.done) return;
  bridge.side = bridge.side === 'left' ? 'right' : 'left';
  bridge.candidate = '';
  bridge.message = bridge.side === 'left'
    ? 'Building from the Left Anchor.'
    : 'Building from the Right Anchor — new words must END with its first letters.';
  bridge.messageKind = '';
}

/** Spend 50 points for the next word on the cheapest bridge from the active end. */
export function useHint(run) {
  const bridge = run.bridge;
  if (bridge.done) return null;
  const from = activeEnd(bridge);
  const far = farEnd(bridge);
  // Slots the far side already spends, so the hint's bridge must fit the rest.
  const farSeg = bridge.side === 'left'
    ? chainSlots([...bridge.rightChain].reverse())
    : chainSlots(bridge.leftChain);
  const budget = bridge.puzzle.rail - farSeg + far.length;
  let hint = null;
  if (bridge.side === 'left') {
    hint = hintNext(from, far, budget);
  } else {
    const sol = solveShortestBridge(bridge.puzzle.left, from, budget);
    if (sol && sol.words.length >= 2) {
      const w = sol.words[sol.words.length - 2];
      hint = { word: w, k: dovetailOverlap(w, from), slots: sol.slots };
    }
  }
  if (!hint) {
    bridge.message = 'No hint — this end is stuck. Try the other side (Tab).';
    bridge.messageKind = 'bad';
    return null;
  }
  run.totalScore = Math.max(0, run.totalScore - HINT_COST);
  bridge.hintUsed = true;
  bridge.message = `Hint (−${HINT_COST} pts): try ${hint.word} — ${hint.k}-letter joint.`;
  bridge.messageKind = 'good';
  return hint;
}

/** Advance to the next bridge, or open the ledger when the run is done. */
export function nextBridge(run) {
  if (run.bridgeIndex + 1 >= run.puzzles.length) {
    run.screen = 'ledger';
    return false;
  }
  run.bridgeIndex += 1;
  run.bridge = createBridge(run.puzzles[run.bridgeIndex]);
  run.screen = 'play';
  return true;
}

/** Slots the run saved against the rails in total (ledger stat).
 * This is the UNUSED rail slack: rail - slots left over after Par
 * (3+2+2+2+2 = 11 on an optimal bench). It is NOT the dovetail saving
 * the how-to example defines — see totalOverlapSaved. */
export function totalSlotsSaved(run) {
  let saved = 0;
  for (let i = 0; i < run.results.length; i += 1) {
    saved += run.puzzles[i].rail - run.results[i].slots;
  }
  return saved;
}

/**
 * Fused overlap letters the run saved by dovetailing (ledger stat).
 * This is the number the how-to example defines: CROWN + OWNER shares
 * 3 letters, so it "saves 3 rail slots" (3+7+6+12+10 = 38 on an optimal
 * bench). v1.4 (Audit #4): the ledger used to print totalSlotsSaved
 * (11, the rail slack) under the label "SLOTS SAVED", contradicting the
 * how-to's definition of a saved slot. Both numbers are now shown.
 */
export function totalOverlapSaved(run) {
  let saved = 0;
  for (let i = 0; i < run.results.length; i += 1) {
    saved += run.results[i].overlaps.reduce((s, k) => s + k, 0);
  }
  return saved;
}
