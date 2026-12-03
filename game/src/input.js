/**
 * input.js — keyboard + mouse parity for DOVETAIL. Every action the keyboard
 * offers (type, Enter lock, Tab flip, Z undo, H hint, ? help, S sound) has a
 * clickable twin: the on-screen keys, the footer buttons, and the tiles
 * themselves (click a link tile to lift it off the bench).
 *
 * The module owns no state: it calls the state functions, asks the renderer
 * to repaint, and plays the matching sound.
 */
import {
  lockCandidate, undo, undoToWord, flipSide, useHint, nextBridge, createRun,
} from './state.js';
import { CURATED, generatePuzzle } from './puzzles.js';
import { cleanWord } from './lexicon.js';
import * as audio from './audio.js';

const BEST_KEY = 'dovetail-best-score';

/** Read the saved best run score (0 when storage is unavailable). */
export function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best score then lasts this visit only.
  }
}

/**
 * Wire every control. `render` repaints after each action; `announce` feeds
 * the screen-reader status line. Returns a handle with `advance()` for the
 * bridge-done auto-advance timer.
 */
export function createInput(run, els, render, announce) {
  let advanceTimer = 0;

  function repaint() {
    render(run, els);
  }

  function clearAdvance() {
    if (advanceTimer) {
      window.clearTimeout(advanceTimer);
      advanceTimer = 0;
    }
  }

  function scheduleAdvance() {
    clearAdvance();
    advanceTimer = window.setTimeout(() => {
      advance();
    }, 3500);
  }

  function advance() {
    clearAdvance();
    if (run.screen !== 'bridgeDone') return;
    const more = nextBridge(run);
    if (more) {
      audio.tick();
      announce(`Bridge ${run.bridgeIndex + 1} of ${run.puzzles.length}.`);
    } else {
      audio.fanfare();
      announce(`Bench complete. ${run.totalScore} points, ${run.totalStars} stars.`);
      if (run.totalScore > readBest()) saveBest(run.totalScore);
    }
    repaint();
  }

  function lock() {
    const ev = lockCandidate(run);
    if (ev.type === 'locked') {
      audio.clack();
      if (ev.events.includes('doubleLock')) audio.snap();
      announce(ev.grade ? `${ev.points} points.` : '');
    } else if (ev.type === 'bridgeDone') {
      audio.win();
      if (ev.result.doubleLock) audio.snap();
      announce(`Bridge complete. ${ev.result.stars} stars, ${ev.result.points} points.`);
      scheduleAdvance();
    } else if (ev.type === 'rejected') {
      audio.error();
      announce(ev.reason);
    }
    repaint();
  }

  function typeLetter(ch) {
    const bridge = run.bridge;
    if (run.screen !== 'play' || bridge.done) return;
    if (bridge.candidate.length >= 8) return;
    bridge.candidate = cleanWord(bridge.candidate + ch);
    bridge.message = '';
    audio.tick();
    repaint();
  }

  function backspace() {
    const bridge = run.bridge;
    if (run.screen !== 'play' || bridge.done) return;
    if (bridge.candidate.length > 0) {
      bridge.candidate = bridge.candidate.slice(0, -1);
      bridge.message = '';
    } else {
      undo(run);
    }
    repaint();
  }

  function doUndo() {
    if (run.screen !== 'play') return;
    if (undo(run)) {
      audio.tick();
      repaint();
    }
  }

  function doHint() {
    if (run.screen !== 'play') return;
    const hint = useHint(run);
    if (hint) audio.snap();
    else audio.error();
    repaint();
  }

  function doFlip() {
    if (run.screen !== 'play') return;
    flipSide(run);
    audio.tick();
    repaint();
  }

  function toggleHowto() {
    if (run.screen === 'howto') {
      run.screen = 'play';
      audio.tick();
    } else if (run.screen === 'play') {
      run.screen = 'howto';
      audio.tick();
    }
    repaint();
  }

  function toggleSound() {
    run.soundOn = !run.soundOn;
    audio.setEnabled(run.soundOn);
    if (run.soundOn) audio.tick();
    repaint();
  }

  function newBench(seed) {
    const puzzles = [];
    let s = seed ?? Math.floor(Math.random() * 100000);
    for (let i = 0; i < 5; i += 1) {
      const p = generatePuzzle(s + i * 7919);
      if (p) puzzles.push(p);
    }
    if (puzzles.length < 5) {
      // A seed that yields fewer than 5 benches falls back to the curated set.
      run.puzzles = CURATED;
    } else {
      run.puzzles = puzzles;
    }
    run.bridgeIndex = 0;
    // Rebuild the run cleanly around the new puzzle list.
    const fresh = createRun(run.puzzles);
    fresh.soundOn = run.soundOn;
    Object.assign(run, fresh);
    run.screen = 'play';
    audio.tick();
    announce('New bench. Five fresh bridges.');
    repaint();
  }

  function replayBench() {
    const fresh = createRun(CURATED);
    fresh.soundOn = run.soundOn;
    Object.assign(run, fresh);
    run.screen = 'play';
    audio.tick();
    announce('Same bench, fresh start.');
    repaint();
  }

  // ---- physical keyboard ----
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Tab') {
      event.preventDefault();
      if (run.screen === 'play') doFlip();
      return;
    }
    if (event.key === 'Enter') {
      if (run.screen === 'bridgeDone') advance();
      else if (run.screen === 'play') lock();
      else if (run.screen === 'howto') toggleHowto();
      return;
    }
    if (event.key === 'Escape') {
      if (run.screen === 'howto') toggleHowto();
      clearAdvance();
      return;
    }
    if (run.screen !== 'play') return;
    if (/^[a-zA-Z]$/.test(event.key)) {
      typeLetter(event.key.toUpperCase());
    } else if (event.key === 'Backspace') {
      event.preventDefault();
      backspace();
    } else if (event.key === 'z' || event.key === 'Z') {
      doUndo();
    } else if (event.key === 'h' || event.key === 'H') {
      doHint();
    } else if (event.key === '?') {
      toggleHowto();
    } else if (event.key === 's' || event.key === 'S') {
      toggleSound();
    }
  });

  // ---- on-screen keyboard ----
  els.keyboard.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-key]');
    if (!btn) return;
    const key = btn.dataset.key;
    if (key === 'Enter') lock();
    else if (key === 'Backspace') backspace();
    else typeLetter(key);
  });

  // ---- bench tiles: click a link tile (or its joint) to lift it ----
  els.ribbon.addEventListener('click', (event) => {
    const tile = event.target.closest('[data-remove]');
    if (!tile || run.screen !== 'play') return;
    if (undoToWord(run, Number(tile.dataset.remove))) {
      audio.tick();
      repaint();
    }
  });

  // ---- footer + header buttons ----
  els.hintBtn.addEventListener('click', doHint);
  els.undoBtn.addEventListener('click', doUndo);
  els.flipBtn.addEventListener('click', doFlip);
  els.howBtn.addEventListener('click', toggleHowto);
  els.helpBtn.addEventListener('click', toggleHowto);
  els.soundBtn.addEventListener('click', toggleSound);
  els.playBtn.addEventListener('click', toggleHowto);
  els.newBenchBtn.addEventListener('click', () => newBench());
  els.replayBtn.addEventListener('click', replayBench);

  return { advance, clearAdvance };
}
