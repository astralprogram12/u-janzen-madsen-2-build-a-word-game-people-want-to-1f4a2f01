/**
 * lexicon.js — the DOVETAIL word list: lookup, prefix/suffix indexes, and the
 * "core" everyday-word subset the puzzle generator draws anchors from.
 *
 * The raw list lives in ../vendor/wordlist.min.js (a single-line data export,
 * excluded from the dossier text budget). This module is the only place that
 * touches it, so the rest of the game works with plain word strings.
 */
import { WORDS } from '../vendor/wordlist.min.js';

/** Every playable word, uppercase, 3–8 letters, sorted. */
export const LEXICON = WORDS;

/** Fast membership test. */
const WORD_SET = new Set(WORDS);

/** Words a puzzle anchor or link may use: common, concrete, everyday words. */
export const CORE_WORDS = WORDS.filter((w) => w.length >= 4 && w.length <= 7);

/** Is `word` a playable DOVETAIL word? (Case-insensitive; trims whitespace.) */
export function isWord(word) {
  if (typeof word !== 'string') return false;
  const w = word.trim().toUpperCase();
  return w.length >= 3 && w.length <= 8 && WORD_SET.has(w);
}

/** Normalise raw player input to an uppercase word, or '' when unusable. */
export function cleanWord(word) {
  if (typeof word !== 'string') return '';
  return word.trim().toUpperCase().replace(/[^A-Z]/g, '');
}

/**
 * Index words by their first `k` letters, so the solver can find every word
 * that could dovetail onto a given ending in one lookup.
 * @returns {Map<string, string[]>} prefix -> words starting with it
 */
export function buildPrefixIndex(k) {
  const index = new Map();
  for (const w of WORDS) {
    if (w.length <= k) continue;
    const key = w.slice(0, k);
    let bucket = index.get(key);
    if (!bucket) {
      bucket = [];
      index.set(key, bucket);
    }
    bucket.push(w);
  }
  return index;
}

/**
 * Index words by their last `k` letters, so right-side building can find every
 * word that could dovetail into a given beginning.
 * @returns {Map<string, string[]>} suffix -> words ending with it
 */
export function buildSuffixIndex(k) {
  const index = new Map();
  for (const w of WORDS) {
    if (w.length <= k) continue;
    const key = w.slice(-k);
    let bucket = index.get(key);
    if (!bucket) {
      bucket = [];
      index.set(key, bucket);
    }
    bucket.push(w);
  }
  return index;
}
