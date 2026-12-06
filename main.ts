// DOVETAIL — overlapping word-bridge joinery (Node 22, standard library only).
//
// The game is this directory's game/ folder: plain static files a desktop
// browser loads offline (game/index.html and its ES modules, no library, no
// network request). The player slides words together so their letters overlap
// and fuse — STONE + NERVE + VERSE + SEAL — bridging a Left Anchor to a Right
// Anchor inside a tight brass rail. Five curated bridges per bench, an offline
// BFS solver proving every Par, progressive hints, keyboard + mouse play,
// procedural Web Audio sounds, and a Workshop Ledger at the end of the run.
//
// This program hands the game in: it copies game/ and screenshots/ from
// beside this file to /output and writes /output/dossier.json, the summary the
// judge reads, with the vendored make.fun library. It first wipes /output so
// a rebuild can never carry stale files, and it pre-flights the DOVETAIL
// package (index.html, the word list, exactly the three named screenshots)
// before the dossier is built, so a broken package fails here, loudly,
// instead of silently shipping.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { closeSync, lstatSync, openSync, readdirSync, readSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";
import { DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from "./vendor/makefun-game.ts";

const base = fileURLToPath(new URL(".", import.meta.url));
const dest = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

// The three real Chrome captures that carry the game to the judge.
const EXPECTED_SHOTS = [
  "01-gameplay-cover.png",
  "02-rules-twist.png",
  "03-bench-complete.png",
];

// Files the DOVETAIL package must contain before it may be handed in.
const REQUIRED_GAME_FILES = [
  "index.html",
  "style.css",
  "src/main.js",
  "src/state.js",
  "src/render.js",
  "src/input.js",
  "src/audio.js",
  "src/shots.js",
  "src/lexicon.js",
  "src/joinery.js",
  "src/solver.js",
  "src/puzzles.js",
  "vendor/wordlist.min.js",
];

// Fail fast, with a named missing file, when the package is incomplete.
function checkPackage(): void {
  const missing: string[] = [];
  let i = 0;
  while (i < REQUIRED_GAME_FILES.length) {
    const rel = REQUIRED_GAME_FILES[i];
    if (!existsSync(join(base, "game", rel))) {
      missing.push("game/" + rel);
    }
    i += 1;
  }
  let j = 0;
  while (j < EXPECTED_SHOTS.length) {
    const name = EXPECTED_SHOTS[j];
    if (!existsSync(join(base, "screenshots", name))) {
      missing.push("screenshots/" + name);
    }
    j += 1;
  }
  if (missing.length > 0) {
    console.error("main.ts: DOVETAIL package is incomplete — missing: " + missing.join(", "));
    process.exitCode = 1;
    process.exit(1);
  }
}

// Count the files and bytes under a directory (plain files only).
function measureTree(dir: string): { files: number; bytes: number } {
  let files = 0;
  let bytes = 0;
  const stack = [dir];
  while (stack.length > 0) {
    const current = stack.pop()!;
    const entries = readdirSync(current, { withFileTypes: true });
    for (const entry of entries) {
      const path = join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(path);
      } else if (entry.isFile()) {
        files += 1;
        bytes += statSync(path).size;
      }
    }
  }
  return { files: files, bytes: bytes };
}

checkPackage();

// Clear /output's contents first: a rebuild must never carry a stale
// screenshot or a deleted module into the dossier the judge reads. The
// directory itself is never removed — in the grader /output is a root-owned
// mount the program (uid 65534) cannot rmdir.
if (existsSync(dest)) {
  const leftovers = readdirSync(dest);
  for (const e of leftovers) {
    rmSync(join(dest, e), { recursive: true, force: true });
  }
}
mkdirSync(dest, { recursive: true });
cpSync(join(base, "game"), join(dest, "game"), { recursive: true });
mkdirSync(join(dest, "screenshots"), { recursive: true });
if (existsSync(join(base, "screenshots"))) {
  cpSync(join(base, "screenshots"), join(dest, "screenshots"), { recursive: true });
}

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the bytes; the others refuse an entry the
// scorer would refuse (more than 4 screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB of game
// files, in all, or a path under game/ over 1000 bytes: game/ counts beside /output's own 1000-entry cap, its
// screenshots/ and dossier.json).
const limits: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
try {
  const dossier = buildDossier(dest, limits);
  writeFileSync(join(dest, "dossier.json"), dossier);
} catch (err) {
  if (!(err instanceof DossierError)) {
    throw err;
  }
  // buildDossier stops at its first refusal; print every one, each path with the cap it is over, and exit 1. The
  // grader keeps a run's output from you, so a local run (above) is where you read this before you submit.
  console.error(refusalText(dest, "game", limits, err));
  process.exitCode = 1;
  process.exit(1);
}

// One line of proof on stdout: what was handed in, and how big it is.
const packed = measureTree(join(dest, "game"));
const shotNotes = EXPECTED_SHOTS.map((name) => {
  const bytes = statSync(join(dest, "screenshots", name)).size;
  return "screenshots/" + name + " (" + bytes.toLocaleString("en-US") + " B)";
});
console.log(
  "DOVETAIL handed in: game/ " + packed.files + " files, " + packed.bytes.toLocaleString("en-US") + " B; " + shotNotes.join(", ") + "; dossier.json written.",
);

// ---- dossier refusals: this block is the same in every make.fun game and app kit's main.ts ----

// Every refusal buildDossier would make of `dir` under `caps`, one line each,
// where buildDossier itself stops at the first: a cap (`dossier cap:`) with
// the path over it and what was measured, a count or bytes, or another rule a
// file breaks (`dossier:`). `root` is the directory the kit hands in, game or
// app. It reads only directory listings and each screenshot's first 8 bytes.
function listRefusals(dir: string, root: "game" | "app", caps: DossierCaps): string[] {
  const found: string[] = [];
  const fmt = (v: number): string => v.toLocaleString("en-US");
  const cap = (k: "max_files" | "max_bytes" | "path_max_bytes"): number | undefined => {
    const key = root + "_" + k;
    return (caps as unknown as Record<string, number | undefined>)[key];
  };
  const isDirectory = (path: string): boolean => {
    try {
      return lstatSync(path).isDirectory();
    } catch {
      return false;
    }
  };
  const listing = (path: string, shown: string) => {
    try {
      return readdirSync(path, { withFileTypes: true });
    } catch {
      found.push("dossier: " + shown + " cannot be read");
      return [];
    }
  };

  // The tree, walked as buildDossier walks it: every file, directory and link is an entry, and the files' sizes are summed.
  const treeDir = join(dir, root);
  const maxEntries = cap("max_files") ?? Infinity;
  const maxTreeBytes = cap("max_bytes") ?? Infinity;
  const maxPathBytes = cap("path_max_bytes") ?? GAME_PATH_MAX_BYTES;
  if (!isDirectory(treeDir)) {
    found.push("dossier: " + root + "/ is missing or not a directory (it is a directory of static files, its index.html at its root)");
  } else {
    const files: { path: string; bytes: number }[] = [];
    const directories: string[] = [];
    const longPaths: string[] = [];
    // The entries in each directory at the tree's root, at any depth: where a count over the cap comes from.
    const under = new Map<string, number>();
    let entries = 0;
    const stack = [""];
    while (stack.length > 0) {
      const rel = stack.pop()!;
      let shown: string;
      if (rel === "") {
        shown = root + "/";
      } else {
        shown = root + "/" + rel + "/";
      }
      let listedDir: string;
      if (rel === "") {
        listedDir = treeDir;
      } else {
        listedDir = join(treeDir, rel);
      }
      for (const e of listing(listedDir, shown)) {
        let path: string;
        if (rel === "") {
          path = e.name;
        } else {
          path = rel + "/" + e.name;
        }
        const pathBytes = Buffer.byteLength(path);
        if (pathBytes > maxPathBytes) {
          longPaths.push("dossier cap: " + root + "/" + path + " is a path of " + fmt(pathBytes) + " bytes (max " + fmt(maxPathBytes) + ")");
        }
        entries += 1;
        const top = path.split("/")[0]!;
        const st = lstatSync(join(treeDir, path));
        if (st.isDirectory()) {
          directories.push(path);
          stack.push(path);
        } else if (st.isFile()) {
          files.push({ path: path, bytes: st.size });
        } else {
          found.push("dossier: " + root + "/" + path + " is a symbolic link or special file (" + root + "/ holds plain files and directories only)");
        }
        if (rel !== "") {
          under.set(top, (under.get(top) ?? 0) + 1);
        }
      }
    }
    for (const line of longPaths.slice(0, 5)) {
      found.push(line);
    }
    if (longPaths.length > 5) {
      found.push("dossier cap: ... and " + fmt(longPaths.length - 5) + " more paths under " + root + "/ over " + fmt(maxPathBytes) + " bytes");
    }
    if (entries > maxEntries) {
      const ranked = [...under].sort((a, b) => b[1] - a[1]).slice(0, 3);
      const most = ranked.map(([top, count]) => root + "/" + top + "/ (" + fmt(count) + ")");
      let tail = "";
      if (most.length > 0) {
        tail = "; the most in " + most.join(", ");
      }
      found.push("dossier cap: " + root + "/ has " + fmt(entries) + " files and directories (max " + fmt(maxEntries) + ")" + tail);
    }
    let total = 0;
    for (const f of files) {
      total += f.bytes;
    }
    if (total > maxTreeBytes) {
      const sorted = [...files].sort((a, b) => b.bytes - a.bytes).slice(0, 3);
      const largest = sorted.map((f) => root + "/" + f.path + " (" + fmt(f.bytes) + " bytes)");
      found.push("dossier cap: " + root + "/'s files come to " + fmt(total) + " bytes (max " + fmt(maxTreeBytes) + "); the largest: " + largest.join(", "));
    }
    const index = files.find((f) => f.path === "index.html");
    if (directories.includes("index.html")) {
      found.push("dossier: " + root + "/index.html is a directory, not the page");
    } else if (index === undefined) {
      found.push("dossier: " + root + "/index.html is missing (the page a browser opens, at " + root + "/'s root)");
    } else if (index.bytes > INDEX_HTML_MAX_BYTES) {
      found.push("dossier cap: " + root + "/index.html is " + fmt(index.bytes) + " bytes (max " + fmt(INDEX_HTML_MAX_BYTES) + ")");
    }
  }

  // screenshots/: its plain files whose names do not start with '.', in name order, as buildDossier reads them.
  const shotsDir = join(dir, "screenshots");
  let maxShots = caps.screenshots?.max ?? DOSSIER_MAX_IMAGES;
  maxShots = Math.min(maxShots, DOSSIER_MAX_IMAGES);
  let maxShotBytes = caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES;
  maxShotBytes = Math.min(maxShotBytes, DOSSIER_MAX_BYTES);
  if (!isDirectory(shotsDir)) {
    found.push("dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)");
  } else {
    const listed = listing(shotsDir, "screenshots/");
    const shots = listed
      .filter((e) => e.isFile() && !e.name.startsWith("."))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) {
      found.push("dossier: screenshots/ holds no image (the first by name is the cover)");
    }
    if (shots.length > maxShots) {
      found.push("dossier cap: screenshots/ has " + fmt(shots.length) + " files (max " + fmt(maxShots) + "): " + shots.join(", "));
    }
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      const path = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        found.push("dossier: screenshots/" + name + ": a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -");
      }
      const bytes = lstatSync(path).size;
      if (bytes > maxShotBytes) {
        found.push("dossier cap: screenshots/" + name + " is " + fmt(bytes) + " bytes (max " + fmt(maxShotBytes) + ")");
      }
      const head = Buffer.alloc(8);
      const fd = openSync(path, "r");
      try {
        readSync(fd, head, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      const isPng = head.equals(png);
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!isPng && !isJpeg) {
        found.push("dossier: screenshots/" + name + " is neither a PNG nor a JPEG (screenshots/ holds only the images: keep a file such as shots.json beside it)");
      }
    }
  }
  return found;
}

// What main.ts prints on stderr when buildDossier refuses: every refusal listRefusals finds, then buildDossier's own words.
function refusalText(dir: string, root: "game" | "app", caps: DossierCaps, err: Error): string {
  let found: string[] = [];
  try {
    found = listRefusals(dir, root, caps);
  } catch {
    // A file that went away mid-walk: buildDossier's own words below still name what it refused.
  }
  if (found.length === 0) {
    return "main.ts: no dossier.json written: " + err.message;
  }
  let count: string;
  if (found.length === 1) {
    count = "1 reason";
  } else {
    count = found.length + " reasons";
  }
  const lines = [
    "main.ts: no dossier.json written: buildDossier refuses this entry (" + count + "):",
  ];
  for (const line of found) {
    lines.push("  " + line);
  }
  lines.push("(buildDossier stopped at the first it met: " + err.message + ")");
  return lines.join("\n");
}
