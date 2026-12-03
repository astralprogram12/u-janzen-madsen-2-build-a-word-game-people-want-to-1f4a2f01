/**
 * joinery.js — the heart of DOVETAIL: how two words dovetail together.
 *
 * Two words join when the tail of the first equals the head of the second for
 * at least 2 letters: STONE + NERVE share "NE", CROWN + OWNER share "OWN".
 * The shared letters are drawn once, as brass dovetail teeth, and the chain
 * only spends rail slots on the letters that stick out.
 *
 * Joint grading (the scoring twist): deeper overlaps compress the chain and
 * pay quadratically — a 2-letter Dovetail ×2, a 3-letter Master Joint ×3, a
 * 4+-letter Flush Joint ×5. A word that locks into BOTH neighbours at once is
 * a DOUBLE-LOCK and pays a flat +100.
 */

/** Smallest overlap that counts as a joint. */
export const MIN_JOINT = 2;
/** Largest overlap the grader names (4+ is a Flush Joint). */
export const MAX_NAMED_JOINT = 4;

/**
 * Longest dovetail overlap from `a` into `b`: the largest k >= 2 such that the
 * last k letters of `a` equal the first k letters of `b`. A word may never be
 * swallowed whole (k is always shorter than both words). Returns 0 when the
 * words do not dovetail.
 */
export function dovetailOverlap(a, b) {
  const max = Math.min(a.length, b.length) - 1;
  for (let k = max; k >= MIN_JOINT; k -= 1) {
    if (a.slice(-k) === b.slice(0, k)) return k;
  }
  return 0;
}

/** Does `b` dovetail onto the tail of `a` at all? */
export function canDovetail(a, b) {
  return dovetailOverlap(a, b) >= MIN_JOINT;
}

/**
 * Grade a joint of `k` shared letters.
 * @returns {{k:number, name:string, mult:number, blurb:string}}
 */
export function jointGrade(k) {
  if (k >= 4) return { k, name: 'FLUSH JOINT', mult: 5, blurb: '4+ letters flush — ×5' };
  if (k === 3) return { k, name: 'MASTER JOINT', mult: 3, blurb: '3 letters shared — ×3' };
  return { k, name: 'DOVETAIL', mult: 2, blurb: '2 letters shared — ×2' };
}

/** Points for locking `word` onto a chain with a `k`-letter joint. */
export function lockScore(word, k) {
  return word.length * 10 + jointGrade(k).mult * 25;
}

/** Flat bonus for a word that locks into both neighbours at once. */
export const DOUBLE_LOCK_BONUS = 100;

/**
 * Rail slots a chain of words spends: the first word in full, then each next
 * word minus its overlap with the word before it.
 * @param {string[]} words chain in order
 * @param {number[]} overlaps overlap between words[i-1] and words[i]
 */
export function railLength(words, overlaps) {
  let slots = 0;
  for (let i = 0; i < words.length; i += 1) {
    slots += words[i].length - (i === 0 ? 0 : overlaps[i - 1]);
  }
  return slots;
}

/** Overlaps for a whole chain, in order. */
export function chainOverlaps(words) {
  const out = [];
  for (let i = 1; i < words.length; i += 1) out.push(dovetailOverlap(words[i - 1], words[i]));
  return out;
}

/**
 * Is `mid` a double-lock between `left` and `right` — dovetailing into both?
 * @returns {{intoLeft:number, intoRight:number}|null} the two joint sizes, or null
 */
export function doubleLock(left, mid, right) {
  const intoLeft = dovetailOverlap(left, mid);
  if (intoLeft < MIN_JOINT) return null;
  const intoRight = dovetailOverlap(mid, right);
  if (intoRight < MIN_JOINT) return null;
  return { intoLeft, intoRight };
}

/**
 * Why a candidate word is rejected, for the on-screen callout. Returns null
 * when the word is a legal lock onto `tail`.
 */
export function rejectReason(candidate, tail, used) {
  if (candidate.length < 3) return 'Too short — words are 3–8 letters.';
  if (candidate.length > 8) return 'Too long — words are 3–8 letters.';
  if (used.has(candidate)) return `${candidate} is already in the chain.`;
  const k = dovetailOverlap(tail, candidate);
  if (k < MIN_JOINT) {
    return `${candidate} must start with the last 2+ letters of ${tail} — try ${tail.slice(-2)}…`;
  }
  return null;
}
