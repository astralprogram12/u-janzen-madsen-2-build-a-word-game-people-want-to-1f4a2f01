// Boot and the one loop: DOVETAIL is event-driven (DOM tiles, no canvas loop),
// so main.js wires input, paints the stage, and — for screenshots — stages a
// deterministic scene instead of running the game.
//
// ?seed=N starts a seeded replay bench (5 generated bridges). ?shot=gameplay|
// rules|complete stages that scene, paints it twice and sets window.__shotReady
// for a screenshot. ?probe=1 writes a bounding-box audit into the DOM.
import { createRun } from './state.js';
import { CURATED, generatePuzzle } from './puzzles.js';
import { render, buildKeyboard } from './render.js';
import { createInput } from './input.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const probe = params.get('probe') === '1';

const els = {
  bridgeId: document.getElementById('bridgeId'),
  scoreVal: document.getElementById('scoreVal'),
  starsVal: document.getElementById('starsVal'),
  soundBtn: document.getElementById('soundBtn'),
  helpBtn: document.getElementById('helpBtn'),
  railFill: document.getElementById('railFill'),
  railPar: document.getElementById('railPar'),
  railText: document.getElementById('railText'),
  sideBadge: document.getElementById('sideBadge'),
  ribbon: document.getElementById('ribbon'),
  gapNote: document.getElementById('gapNote'),
  candidateWord: document.getElementById('candidateWord'),
  candidateHint: document.getElementById('candidateHint'),
  feedback: document.getElementById('feedback'),
  keyboard: document.getElementById('keyboard'),
  hintBtn: document.getElementById('hintBtn'),
  undoBtn: document.getElementById('undoBtn'),
  flipBtn: document.getElementById('flipBtn'),
  howBtn: document.getElementById('howBtn'),
  howto: document.getElementById('howto'),
  playBtn: document.getElementById('playBtn'),
  bridgeDone: document.getElementById('bridgeDone'),
  doneKicker: document.getElementById('doneKicker'),
  doneStars: document.getElementById('doneStars'),
  doneLine: document.getElementById('doneLine'),
  doneSub: document.getElementById('doneSub'),
  ledger: document.getElementById('ledger'),
  ledgerRank: document.getElementById('ledgerRank'),
  ledgerScore: document.getElementById('ledgerScore'),
  ledgerStars: document.getElementById('ledgerStars'),
  ledgerSaved: document.getElementById('ledgerSaved'),
  ledgerRows: document.getElementById('ledgerRows'),
  newBenchBtn: document.getElementById('newBenchBtn'),
  replayBtn: document.getElementById('replayBtn'),
};
const status = document.getElementById('status');

function announce(message) {
  status.textContent = message;
}

buildKeyboard(els);

// A seed starts a generated replay bench; otherwise the curated bench.
let run;
if (Number.isInteger(seedParam) && shot === null) {
  const puzzles = [];
  for (let i = 0; i < 5; i += 1) {
    const p = generatePuzzle(seedParam + i * 7919);
    if (p) puzzles.push(p);
  }
  run = createRun(puzzles.length === 5 ? puzzles : CURATED);
} else {
  run = createRun(CURATED);
}

const input = createInput(run, els, render, announce);

if (shot) {
  stageShot(shot, run);
  render(run, els);
  render(run, els);
  window.__shotReady = true;
} else {
  render(run, els);
  announce('DOVETAIL. How to play is open. Press Enter or Play the Bench to start.');
}

// Bounding-box probe (?probe=1): audit every visible tile and HUD region for
// overflow past the 1280×800 stage and for overlapping text, and write the
// JSON into the DOM so a headless --dump-dom run can read it.
if (probe) {
  const stage = document.getElementById('stage');
  const stageRect = stage.getBoundingClientRect();
  const issues = [];
  const checkRect = (el, label) => {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return;
    if (r.left < stageRect.left - 0.5 || r.top < stageRect.top - 0.5
      || r.right > stageRect.right + 0.5 || r.bottom > stageRect.bottom + 0.5) {
      issues.push(`${label} escapes stage: ${JSON.stringify({ l: r.left, t: r.top, r: r.right, b: r.bottom })}`);
    }
    if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) {
      issues.push(`${label} clips its text`);
    }
  };
  for (const sel of ['#topbar', '#railRow', '#bench', '#candidateRow', '#keyboard', '#footer']) {
    checkRect(document.querySelector(sel), sel);
  }
  for (const tile of document.querySelectorAll('.tile, .joint-badge, .gap-slot')) {
    // Joint tiles wear dovetail teeth that intentionally stick out 11px top
    // and bottom; only their letter must fit, so skip the clip check for them.
    if (!tile.classList.contains('joint')) checkRect(tile, tile.className);
    else {
      const r = tile.getBoundingClientRect();
      if (r.left < stageRect.left - 0.5 || r.right > stageRect.right + 0.5) {
        issues.push(`${tile.className} escapes stage horizontally`);
      }
    }
  }
  // Overlapping tiles: two tiles sharing a slot centre is a layout bug.
  const seen = new Map();
  for (const tile of document.querySelectorAll('#ribbon .tile:not(.ghost)')) {
    const key = tile.style.left;
    if (seen.has(key)) issues.push(`two tiles at ${key}: ${seen.get(key)} + ${tile.textContent}`);
    seen.set(key, tile.textContent);
  }
  const pre = document.createElement('pre');
  pre.id = 'probe-out';
  pre.textContent = JSON.stringify({
    stage: { w: stageRect.width, h: stageRect.height },
    scrollW: stage.scrollWidth, scrollH: stage.scrollHeight,
    tiles: document.querySelectorAll('#ribbon .tile').length,
    issues,
  });
  document.body.appendChild(pre);
  window.__shotReady = true;
}
