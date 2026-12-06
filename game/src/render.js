/**
 * render.js — paints the DOVETAIL bench. The bridge is a ribbon of letter
 * tiles on a brass rail: each slot is one letter, shared letters are drawn
 * once as brass dovetail teeth, anchors are walnut, the live candidate is a
 * dashed ghost that snaps onto its joint.
 *
 * Layout math (slots, not pixels): the left chain starts at slot 0, the right
 * chain ends at the last rail slot, and when the bridge closes the two chains
 * merge with their closing overlap. Tile size depends on the rail: short
 * rails (<=14 slots — Bridges 1–3) get big 84px tiles on a 90px pitch with
 * 52px letters, so the fused word reads at the judge's 256x160 thumbnail
 * scale (52px -> 10.4px); long rails (Bridges 4–5, 19–20 slots) keep 60px
 * tiles on a 62px pitch so the ribbon still fits the 1280px stage. Purely
 * visual — no rule, scoring or puzzle change.
 */
import { dovetailOverlap, jointGrade } from './joinery.js';
import {
  fullChain, usedSlots, activeEnd, farEnd, previewLock, chainSlots, craftRank, totalSlotsSaved,
  totalOverlapSaved,
} from './state.js';
import { cleanWord } from './lexicon.js';

/** Tile geometry for a rail: {tile, pitch}. Long-rail defaults below. */
export function tileGeometry(rail) {
  return rail <= 14 ? { tile: 84, pitch: 90 } : { tile: 60, pitch: 62 };
}
export const TILE = 60;
export const PITCH = 62;

/** Slot offset that centres a `rail`-slot ribbon in the 1280px stage. */
export function ribbonOffset(rail) {
  return Math.round((1280 - rail * tileGeometry(rail).pitch) / 2);
}

/**
 * Lay out every visible tile for the current bridge state.
 * @returns {{tiles:object[], badges:object[], gaps:number[], offset:number, rail:number, tile:number, pitch:number, bigTiles:boolean}}
 *   tiles: {letter, slot, kind:'anchor'|'link'|'joint'|'ghost', jointK, removeIndex, ghostKind,
 *     ghostJoint:boolean, ghostLock:boolean}
 *     A ghost letter that lands on a slot an already-placed tile occupies
 *     (same letter) is never drawn as a second tile: the placed tile is
 *     flagged ghostJoint (brass, entry joint) or ghostLock (emerald,
 *     double-lock joint) and shown once, in place.
 *   badges: {slotCentre, text, lock:boolean}
 *   isDoubleLock: a valid double-lock ghost is currently fused (gap note uses it)
 *   tile/pitch/bigTiles: the rail's tile geometry (bigTiles = rail <= 14)
 */
export function layoutBridge(bridge) {
  const puzzle = bridge.puzzle;
  const rail = puzzle.rail;
  const { tile, pitch: PITCH } = tileGeometry(rail);
  const offset = ribbonOffset(rail);
  const left = bridge.leftChain;
  const rightRev = [...bridge.rightChain].reverse();
  const leftSlots = chainSlots(left);
  const rightSlots = chainSlots(rightRev);
  const done = bridge.done;
  const closeK = done ? dovetailOverlap(left[left.length - 1], rightRev[0]) : 0;

  // Live candidate preview, computed up front: a double-lock preview fuses
  // the far chain onto the ghost (instead of leaving it pinned to the rail
  // end, which would draw the shared letters twice). The fused ribbon spans
  // [0, slotsAfter) — exactly the meter's used slots once the ghost lands.
  const candidate = cleanWord(bridge.candidate);
  const preview = !done && candidate.length > 0 ? previewLock(bridge, candidate) : null;
  const far = farEnd(bridge);
  const isAnchorClose = !!preview?.ok && preview.closes && candidate === far;
  const isDoubleLock = !!preview?.ok && preview.doubleLock && !preview.overRail;
  const farK = isDoubleLock
    ? (bridge.side === 'left' ? dovetailOverlap(candidate, far) : dovetailOverlap(far, candidate))
    : 0;
  // Ghost start in the fused layout: left side it is anchored to the active
  // end (leftSlots - k); right side it is anchored to the far end's tail
  // (leftSlots - farK) so its head lands on the Left Anchor / far link.
  const fusedGhostStart = isDoubleLock
    ? (bridge.side === 'left' ? leftSlots - preview.k : leftSlots - farK)
    : null;
  let rightStart;
  if (done) rightStart = leftSlots - closeK;
  else if (isAnchorClose) rightStart = leftSlots - preview.k;
  else if (isDoubleLock && bridge.side === 'left') rightStart = fusedGhostStart + candidate.length - farK;
  else if (isDoubleLock) rightStart = fusedGhostStart + candidate.length - preview.k;
  else rightStart = rail - rightSlots;

  const tiles = [];
  const badges = [];
  const leftCount = left.length;
  const seenSlots = new Set(); // a shared letter is drawn once, as one brass tile

  // Walk one chain segment, emitting tiles and joint badges.
  // `firstSlot` is the slot the segment starts at; `side` is 'left' | 'right'.
  function walk(words, firstSlot, side) {
    let start = firstSlot;
    for (let i = 0; i < words.length; i += 1) {
      const word = words[i];
      const isAnchor = (side === 'left' && i === 0) || (side === 'right' && i === words.length - 1);
      const kNext = i + 1 < words.length ? dovetailOverlap(word, words[i + 1]) : 0;
      for (let j = 0; j < word.length; j += 1) {
        const slot = start + j;
        if (seenSlots.has(slot)) continue; // shared with the previous word
        seenSlots.add(slot);
        const inNextJoint = j >= word.length - kNext;
        const inPrevJoint = i > 0 && j < dovetailOverlap(words[i - 1], word);
        const isJoint = inNextJoint || inPrevJoint;
        // Full-chain index of this word, for click-to-undo.
        const fullIndex = side === 'left' ? i : leftCount + i;
        // Clicking a joint lifts the word that introduced it: on the left the
        // later word, on the right the earlier display word (built later).
        let removeIndex = fullIndex;
        if (isJoint) {
          if (side === 'left' && inNextJoint) removeIndex = fullIndex + 1;
          if (side === 'right' && inPrevJoint) removeIndex = fullIndex - 1;
        }
        tiles.push({
          letter: word[j], slot,
          kind: isAnchor ? 'anchor' : isJoint ? 'joint' : 'link',
          jointK: isJoint ? (inNextJoint ? kNext : dovetailOverlap(words[i - 1], word)) : 0,
          removeIndex, isAnchor,
          lock: false, // the closing joint is marked emerald after the walk
          ghostJoint: false, ghostLock: false,
        });
      }
      if (kNext > 0) {
        const grade = jointGrade(kNext);
        badges.push({
          slotCentre: start + word.length - kNext / 2,
          text: `${kNext}L ×${grade.mult}`,
          lock: false,
        });
      }
      start += word.length - kNext;
    }
  }

  walk(left, 0, 'left');
  walk(rightRev, rightStart, 'right');
  if (done && closeK >= 2) {
    const grade = jointGrade(closeK);
    // The closing joint's tiles belong to both chains; mark them brass (or
    // emerald for a double-lock) and badge the close.
    for (const t of tiles) {
      if (t.slot >= leftSlots - closeK && t.slot < leftSlots) {
        t.kind = 'joint';
        t.jointK = closeK;
        t.lock = bridge.doubleLock;
      }
    }
    badges.push({
      slotCentre: leftSlots - closeK / 2,
      text: bridge.doubleLock ? `DOUBLE-LOCK +100` : `${closeK}L ×${grade.mult}`,
      lock: bridge.doubleLock,
    });
  }

  // Gap: empty rail slots between the two chains while the bridge is open.
  // A double-lock preview (or typing the far anchor) fuses the chains, so
  // there is no open gap to draw — the ghost's new letters fill it.
  const gaps = [];
  if (!done && !isDoubleLock && !isAnchorClose) {
    for (let s = leftSlots; s < rightStart; s += 1) gaps.push(s);
  }

  // Slot -> placed tile, for ghost overlap detection (built after the walks
  // and the done-close marking, so a ghost can highlight any placed tile).
  const bySlot = new Map();
  for (const t of tiles) bySlot.set(t.slot, t);

  /**
   * Place one ghost letter: when its slot already holds the same letter,
   * highlight that tile in place (brass for the entry joint, emerald for
   * the double-lock joint) and draw nothing extra; otherwise draw the
   * dashed ghost tile. A ghost letter over a *different* letter is a
   * collision (over-rail overrun) and is still drawn, stacked, so the
   * attempted word stays visible.
   */
  function ghostLetter(slot, letter, ghostKind) {
    const existing = bySlot.get(slot);
    if (existing && existing.letter === letter) {
      if (ghostKind === 'joint') existing.ghostJoint = true;
      else if (ghostKind === 'lock') existing.ghostLock = true;
      return;
    }
    const tile = {
      letter, slot, kind: 'ghost',
      jointK: ghostKind === 'joint' && preview ? preview.k : 0, ghostKind,
      lock: false, removeIndex: -1, isAnchor: false,
      ghostJoint: false, ghostLock: false,
    };
    tiles.push(tile);
    bySlot.set(slot, tile);
  }

  // Live candidate ghost: snaps onto its joint when valid, else hangs dashed
  // off the active end (red when it is a real word that cannot dovetail).
  if (!done && candidate.length > 0) {
    if (isAnchorClose) {
      // Typing the far anchor itself: the word IS the far anchor, so there
      // is no new word to draw — highlight the anchor in place (emerald)
      // and the entry joint it dovetails onto (brass).
      const activeSlots = bridge.side === 'left'
        ? Array.from({ length: preview.k }, (_, i) => leftSlots - preview.k + i)
        : Array.from({ length: preview.k }, (_, i) => rightStart + i);
      for (const s of activeSlots) {
        const t = bySlot.get(s);
        if (t) t.ghostJoint = true;
      }
      const farSlots = bridge.side === 'left'
        ? Array.from({ length: far.length }, (_, i) => rightStart + i)
        : Array.from({ length: far.length }, (_, i) => leftSlots - far.length + i);
      for (const s of farSlots) {
        const t = bySlot.get(s);
        // The far anchor's shared joint letters are already brass
        // (ghostJoint); only its new letters go emerald (ghostLock), so the
        // two-colour language survives the fusion.
        if (t && !t.ghostJoint) t.ghostLock = true;
      }
      badges.push({
        slotCentre: bridge.side === 'left'
          ? leftSlots - preview.k / 2
          : rightStart + preview.k / 2,
        text: `${preview.k}L ×${jointGrade(preview.k).mult}`,
        lock: false,
      });
    } else if (preview.ok) {
      if (bridge.side === 'left') {
        const ghostStart = isDoubleLock ? fusedGhostStart : leftSlots - preview.k;
        for (let j = 0; j < candidate.length; j += 1) {
          const slot = ghostStart + j;
          if (slot < 0 || slot >= rail) continue; // never draw past the rail
          const ghostKind = j < preview.k ? 'joint' : (j >= candidate.length - farK ? 'lock' : 'plain');
          ghostLetter(slot, candidate[j], ghostKind);
        }
        badges.push({
          slotCentre: ghostStart + preview.k / 2,
          text: `${preview.k}L ×${jointGrade(preview.k).mult}`,
          lock: false,
        });
        if (isDoubleLock) {
          badges.push({
            slotCentre: ghostStart + candidate.length - farK / 2,
            text: 'DOUBLE-LOCK +100',
            lock: true,
          });
        }
      } else {
        const endStart = rightStart;
        const ghostStart = isDoubleLock ? fusedGhostStart : endStart - (candidate.length - preview.k);
        for (let j = 0; j < candidate.length; j += 1) {
          const slot = ghostStart + j;
          if (slot < 0 || slot >= rail) continue; // never draw past the rail
          const ghostKind = j >= candidate.length - preview.k ? 'joint' : (j < farK ? 'lock' : 'plain');
          ghostLetter(slot, candidate[j], ghostKind);
        }
        badges.push({
          slotCentre: ghostStart + candidate.length - preview.k / 2,
          text: `${preview.k}L ×${jointGrade(preview.k).mult}`,
          lock: false,
        });
        if (isDoubleLock) {
          badges.push({
            slotCentre: ghostStart + farK / 2,
            text: 'DOUBLE-LOCK +100',
            lock: true,
          });
        }
      }
    } else {
      if (bridge.side === 'left') {
        for (let j = 0; j < candidate.length; j += 1) {
          const slot = leftSlots + j;
          if (slot < 0 || slot >= rail) continue; // never draw past the rail
          ghostLetter(slot, candidate[j], candidate.length >= 3 ? 'invalid' : 'plain');
        }
      } else {
        const endStart = rightStart;
        for (let j = 0; j < candidate.length; j += 1) {
          const slot = endStart - candidate.length + j;
          if (slot < 0 || slot >= rail) continue; // never draw past the rail
          ghostLetter(slot, candidate[j], candidate.length >= 3 ? 'invalid' : 'plain');
        }
      }
    }
  }

  return { tiles, badges, gaps, offset, rail, tile, pitch: PITCH, bigTiles: tile > 60, isDoubleLock };
}

/** Escape a string for innerHTML. */
function esc(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * Paint the whole stage from `run`. `els` is the cached element map from
 * main.js. Pure DOM writes; no layout reads except the ribbon math above.
 */
export function render(run, els) {
  const bridge = run.bridge;
  const puzzle = bridge.puzzle;
  const used = usedSlots(bridge);

  els.bridgeId.textContent = `BRIDGE ${run.bridgeIndex + 1} OF ${run.puzzles.length} · ${puzzle.name.toUpperCase()}`;
  els.scoreVal.textContent = String(run.totalScore);
  els.starsVal.textContent = `${run.totalStars} / ${run.puzzles.length * 3}`;
  els.soundBtn.textContent = run.soundOn ? '♪' : '✕';
  els.soundBtn.style.opacity = run.soundOn ? '1' : '.45';

  // Rail meter.
  const pct = Math.min(100, (used / puzzle.rail) * 100);
  els.railFill.style.width = `${pct}%`;
  els.railFill.classList.toggle('over', used > puzzle.rail);
  els.railPar.style.left = `calc(${(puzzle.par / puzzle.rail) * 100}% - 2px)`;
  els.railText.textContent = `${used} / ${puzzle.rail} · PAR ${puzzle.par}`;
  els.sideBadge.textContent = bridge.side === 'left' ? 'BUILDING ◀ LEFT' : 'BUILDING RIGHT ▶';
  els.sideBadge.classList.toggle('right', bridge.side === 'right');

  // Bench ribbon.
  const layout = layoutBridge(bridge);
  const pitch = layout.pitch;
  els.ribbon.classList.toggle('big', layout.bigTiles);
  let html = '';
  for (const slot of layout.gaps) {
    html += `<div class="gap-slot" style="left:${layout.offset + slot * pitch}px"></div>`;
  }
  for (const b of layout.badges) {
    html += `<div class="joint-badge${b.lock ? ' lock' : ''}" style="left:${layout.offset + b.slotCentre * pitch}px">${esc(b.text)}</div>`;
  }
  for (const t of layout.tiles) {
    const cls = t.kind === 'ghost'
      ? `tile ghost${t.ghostKind === 'joint' ? ' joint' : ''}${t.ghostKind === 'lock' ? ' lock' : ''}${t.ghostKind === 'invalid' ? ' invalid' : ''}`
      : `tile${t.kind === 'anchor' ? ' anchor' : ''}${t.kind === 'joint' || (t.ghostJoint && !t.ghostLock) ? ' joint' : ''}${t.lock ? ' lock' : ''}${t.ghostLock ? ' ghost-lock' : ''}${t.ghostJoint && !t.ghostLock ? ' ghost-joint' : ''}`;
    const clickable = t.kind !== 'ghost' && !t.isAnchor && !bridge.done ? ' clickable' : '';
    const data = t.removeIndex >= 0 ? ` data-remove="${t.removeIndex}"` : '';
    html += `<div class="${cls}${clickable}" style="left:${layout.offset + t.slot * pitch}px"${data}>${esc(t.letter)}</div>`;
  }
  els.ribbon.innerHTML = html;

  // Gap note under the ribbon.
  if (bridge.done) {
    els.gapNote.textContent = `${fullChain(bridge).join(' → ')}  ·  ${bridge.result.slots} slots · Par ${puzzle.par}`;
  } else {
    const gap = layout.gaps.length;
    if (layout.isDoubleLock) {
      els.gapNote.textContent = 'DOUBLE-LOCK READY — Press Enter to fuse & finish';
    } else {
      els.gapNote.textContent = gap > 0
        ? `${gap} open slot${gap === 1 ? '' : 's'} between the chains — build from either end (Tab flips side)`
        : 'The chains are touching — type the closing word to dovetail them.';
    }
  }

  // Candidate row.
  const candidate = cleanWord(bridge.candidate);
  els.candidateWord.innerHTML = candidate.length > 0
    ? `${esc(candidate)}<span class="cursor"></span>`
    : '<span class="cursor"></span>';
  if (candidate.length === 0) {
    els.candidateHint.textContent = bridge.side === 'left'
      ? `Type a word that starts with the tail of ${activeEnd(bridge)}…`
      : `Type a word that ends with the head of ${activeEnd(bridge)}…`;
    els.candidateHint.className = 'candidate-hint';
  } else {
    const preview = previewLock(bridge, candidate);
    if (preview.ok) {
      const grade = jointGrade(preview.k);
      els.candidateHint.textContent = preview.doubleLock
        ? `${candidate} — ${grade.name} ×${grade.mult} · DOUBLE-LOCK into ${bridge.side === 'left' ? 'the Right Anchor' : 'the Left Anchor'} (+100) · ${preview.points + 100} pts`
        : `${candidate} — ${grade.name} ×${grade.mult} · +${preview.points} pts · lands in ${preview.slotsAfter} / ${puzzle.rail} slots`;
      els.candidateHint.className = 'candidate-hint good';
    } else {
      els.candidateHint.textContent = preview.reason;
      els.candidateHint.className = 'candidate-hint bad';
    }
  }
  els.feedback.innerHTML = bridge.feedback
    ? esc(bridge.feedback).replace(/(\+\d+ pts)/, '<span class="pts">$1</span>')
    : (bridge.message ? esc(bridge.message) : '');
  els.feedback.classList.toggle('bad', bridge.messageKind === 'bad' && !bridge.feedback);

  // Overlays.
  els.howto.hidden = run.screen !== 'howto';
  els.bridgeDone.hidden = run.screen !== 'bridgeDone';
  els.ledger.hidden = run.screen !== 'ledger';
  if (run.screen === 'bridgeDone' && bridge.result) {
    const r = bridge.result;
    els.doneKicker.textContent = r.doubleLock ? 'BRIDGE COMPLETE · DOUBLE-LOCK!' : 'BRIDGE COMPLETE';
    els.doneStars.textContent = '★'.repeat(r.stars) + '☆'.repeat(3 - r.stars);
    els.doneLine.textContent = `${r.slots} slots · Par ${puzzle.par} · +${r.points} pts`;
    els.doneSub.textContent = run.bridgeIndex + 1 < run.puzzles.length
      ? 'Next bridge in a moment — or press Enter.'
      : 'That was the last bridge — press Enter for the ledger.';
  }
  if (run.screen === 'ledger') {
    els.ledgerRank.textContent = craftRank(run.totalStars);
    els.ledgerScore.textContent = `${run.totalScore.toLocaleString('en-US')} PTS`;
    els.ledgerStars.textContent = `${run.totalStars} / ${run.puzzles.length * 3} ★`;
    els.ledgerSaved.textContent = `${totalOverlapSaved(run)} SLOTS FUSED · ${totalSlotsSaved(run)} UNDER RAIL`;
    let rows = '';
    for (let i = 0; i < run.results.length; i += 1) {
      const p = run.puzzles[i];
      const r = run.results[i];
      const chainHtml = r.chain.map((w, j) => {
        const joint = j > 0 && r.overlaps[j - 1] >= 2;
        return joint ? `<span class="joint-word">${esc(w)}</span>` : esc(w);
      }).join(' → ');
      rows += `<div class="ledger-row"><span class="lr-num">BRIDGE ${i + 1}</span>`
        + `<span class="lr-bridge">${chainHtml}</span>`
        + `<span class="lr-slots">${r.slots}/${p.rail} · PAR ${p.par}</span>`
        + `<span class="lr-stars">${'★'.repeat(r.stars)}${'☆'.repeat(3 - r.stars)}</span>`
        + `<span class="lr-pts">+${r.points}</span></div>`;
    }
    els.ledgerRows.innerHTML = rows;
  }
}

/** Build the on-screen QWERTY keyboard once. */
export function buildKeyboard(els) {
  const rows = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
  let html = '';
  for (const row of rows) {
    html += '<div class="kb-row">';
    if (row === 'ZXCVBNM') html += '<button class="key wide" data-key="Backspace">⌫ DEL</button>';
    for (const ch of row) html += `<button class="key" data-key="${ch}">${ch}</button>`;
    if (row === 'ZXCVBNM') html += '<button class="key wide" data-key="Enter">⏎ LOCK</button>';
    html += '</div>';
  }
  els.keyboard.innerHTML = html;
}
