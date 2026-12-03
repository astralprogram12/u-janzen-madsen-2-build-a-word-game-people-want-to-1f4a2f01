/**
 * shots.js — the three deterministic screenshot scenes behind ?shot=gameplay|
 * rules|complete. Each one plays the real rules forward from a fresh run
 * (the same state functions the player uses), so the frame is what a real
 * game looks like and the same seed always gives the same frame.
 */
import { createRun, lockCandidate, nextBridge } from './state.js';
import { CURATED } from './puzzles.js';

/** Lock `word` on the current bridge via the real state API. */
function playWord(run, word) {
  run.bridge.candidate = word;
  return lockCandidate(run);
}

/**
 * Stage the named scene on `run` and return the screen it shows.
 * - gameplay: Bridge 2 of 5 mid-play — STONE + NEVER locked, VERSE
 *   ghost-snapping onto a 3-letter Master Joint (VER) and a 2-letter
 *   Double-Lock (SE) into SEAL: 12 fused tiles, no triple-shared letter.
 * - rules: the How-To-Play panel over Bridge 1.
 * - complete: the Workshop Ledger after all 5 bridges — 15/15 stars
 *   (every bridge finished at Par).
 */
export function stageShot(name, run) {
  if (name === 'rules') {
    const fresh = createRun(CURATED);
    Object.assign(run, fresh);
    run.screen = 'howto';
    return { screen: 'howto' };
  }
  if (name === 'complete') {
    const fresh = createRun(CURATED);
    Object.assign(run, fresh);
    run.screen = 'play';
    // Bridge 1: CROWN → OWNER (direct close, 3★).
    playWord(run, 'OWNER');
    nextBridge(run);
    // Bridge 2: STONE → NEVER → VERSE → SEAL (double-lock, 3★).
    playWord(run, 'NEVER');
    playWord(run, 'VERSE');
    nextBridge(run);
    // Bridge 3: ROSE → SEA → EACH → CHOSEN (double-lock, 3★).
    playWord(run, 'SEA');
    playWord(run, 'EACH');
    nextBridge(run);
    // Bridge 4: ALBUM → BUMPER → PERCENT → CENTRE → REBELS (3★).
    playWord(run, 'BUMPER');
    playWord(run, 'PERCENT');
    playWord(run, 'CENTRE');
    nextBridge(run);
    // Bridge 5: ABOUT → OUTCOME → MEANT → ANTI → TIPPED (3★).
    playWord(run, 'OUTCOME');
    playWord(run, 'MEANT');
    playWord(run, 'ANTI');
    nextBridge(run); // last bridge: opens the ledger
    return { screen: 'ledger' };
  }
  // Default: gameplay.
  const fresh = createRun(CURATED);
  Object.assign(run, fresh);
  run.screen = 'play';
  // Bridge 1 finished optimally, so the score and stars are real.
  playWord(run, 'OWNER');
  nextBridge(run);
  // Bridge 2: STONE + NEVER locked, VERSE typed and ghost-snapping with a
  // 3-letter Master Joint (VER, slots 5-7) and a 2-letter Double-Lock
  // (SE, slots 8-9) into SEAL — 12 fused tiles, no triple-shared letter.
  playWord(run, 'NEVER');
  run.bridge.candidate = 'VERSE';
  return { screen: 'play' };
}
