#!/usr/bin/env node
// Builds the public, browser-only copy of the Forever Log Viewer into ../viewer.
//
//   node tools/build_viewer.mjs [--work <temp folder>] [--viewer <logviewer folder>]
//
// It reads the viewer from ../../logviewer and the raid nights from ../_logs/*.zip, and writes
// nothing anywhere else than --work (default: the system temp folder) and ../viewer.
//
// What it does, in order:
//   1. unzips each night's combat log into the work folder,
//   2. reads it into a SQLite database with the viewer's own LogSession, as the local viewer would,
//   3. takes the log's local path out of the database and VACUUMs it,
//   4. copies the viewer's pages with a handful of asserted text changes for a public audience,
//   5. wraps the viewer's own queries.js and gamedata.js so they run in the browser on sql.js,
//   6. copies only the icons these nights can show,
//   7. scans every file that ships for anything of this machine, and only then replaces ../viewer.
//
// No npm packages. Node 22.13 or newer (node:sqlite).

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

// node:sqlite still announces itself as experimental on every run; that one line is noise here.
const emitWarning = process.emitWarning;
process.emitWarning = function (warning, ...rest) {
  const type = rest[0] && typeof rest[0] === 'object' ? rest[0].type : rest[0];
  if (type === 'ExperimentalWarning' && /SQLite/i.test(String(warning))) return;
  return emitWarning.call(process, warning, ...rest);
};

const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const SITE = path.resolve(HERE, '..');

// ---- settings --------------------------------------------------------------------------

const args = process.argv.slice(2);
const arg = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const VIEWER = path.resolve(arg('--viewer', path.join(SITE, '..', 'logviewer')));
const WORK = path.resolve(arg('--work', path.join(os.tmpdir(), 'raid-viewer-build')));
const LOGS = path.join(SITE, '_logs');
const OUT = path.join(SITE, 'viewer');

// sql.js, loaded by the page at run time from a public CDN. Pinned by version and by hash:
// the browser refuses the files if they ever differ from these.
const SQLJS = {
  version: '1.17.0',
  js: 'https://cdn.jsdelivr.net/npm/sql.js@1.17.0/dist/sql-wasm.js',
  jsIntegrity: 'sha384-o9sSRwR4Uvda2Zu4YdRBgsSybZmTPOsq8vagmU5DPs+UOjuqhOnaUwUfH0sTimHM',
  wasm: 'https://cdn.jsdelivr.net/npm/sql.js@1.17.0/dist/sql-wasm.wasm',
  wasmIntegrity: 'sha384-b2P1OTthx4V8B5/OadI7Wk+QdOLiRywJNk5VedSNeaBpiJXpD9iYRLyagv3EKH8i',
};

// The one line about what this is. It names a count, so the build says so when the count changes.
const NIGHTS_IN_NOTE = 4;
const NOTE =
  'These are our four Barrow Deeps raid nights of December 2026, logged from one raider\u2019s seat. The game icons belong to Blizzard Entertainment.';

// Nothing of the machine that built the site may ship. Checked against the bytes of every page, script,
// data file and database (before compression). The words that would name the person or the workspace
// are taken from the machine at build time, so this script, which is public too, does not spell them out:
// the account name, the home folder, the name of the folder this repository sits in, and the folders
// the build works in.
const PRIVATE = ['Users', 'AppData', 'C:\\', 'C:/', 'E:/', os.userInfo().username, os.homedir(), path.basename(path.dirname(SITE)), WORK, VIEWER, SITE];

// Lines of the viewer's pages that say "you" and are fine for a visitor. Empty today: see sayNobodyIsYou().
const YOU_ALLOWED = [];

// ---- small helpers ---------------------------------------------------------------------

const log = (s) => console.log(s);
const mb = (n) => (n / 1e6).toFixed(2) + ' MB';
function fail(msg) {
  console.error('\nBUILD FAILED: ' + msg + '\n');
  process.exit(1);
}
// Text comes in with whatever line ends the checkout has and goes out with plain ones.
const read = (...p) => fs.readFileSync(path.join(...p), 'utf8').replace(/\r\n/g, '\n');

// Replace text that must be there. `times` is how often it is expected; anything else stops the build,
// because it means the viewer changed under this script.
function patch(text, file, from, to, times = 1) {
  const found = text.split(from).length - 1;
  if (found !== times) fail(`${file}: expected ${times} of ${JSON.stringify(from)} and found ${found}. The viewer's source changed; update the patches in build_viewer.mjs.`);
  return text.split(from).join(to);
}

function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

// ---- 1. the logs -----------------------------------------------------------------------

// The single file of a zip, with no library: central directory, then inflate.
function readZipEntry(file) {
  const buf = fs.readFileSync(file);
  let end = buf.length - 22;
  while (end >= 0 && buf.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) fail(`${file} is not a zip file.`);
  const count = buf.readUInt16LE(end + 10);
  let p = buf.readUInt32LE(end + 16);
  const entries = [];
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) fail(`${file}: bad zip directory.`);
    const nameLen = buf.readUInt16LE(p + 28);
    const e = {
      method: buf.readUInt16LE(p + 10),
      time: buf.readUInt16LE(p + 12),
      date: buf.readUInt16LE(p + 14),
      crc: buf.readUInt32LE(p + 16),
      packed: buf.readUInt32LE(p + 20),
      size: buf.readUInt32LE(p + 24),
      at: buf.readUInt32LE(p + 42),
      name: buf.toString('utf8', p + 46, p + 46 + nameLen),
    };
    if (!e.name.endsWith('/')) entries.push(e);
    p += 46 + nameLen + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
  }
  if (entries.length !== 1) fail(`${file}: expected one combat log inside and found ${entries.length} files.`);
  const e = entries[0];
  if (e.packed === 0xffffffff || e.size === 0xffffffff) fail(`${file}: zip64 is not supported.`);
  if (buf.readUInt32LE(e.at) !== 0x04034b50) fail(`${file}: bad zip entry.`);
  const start = e.at + 30 + buf.readUInt16LE(e.at + 26) + buf.readUInt16LE(e.at + 28);
  const packed = buf.subarray(start, start + e.packed);
  const data = e.method === 0 ? packed : e.method === 8 ? zlib.inflateRawSync(packed) : fail(`${file}: zip method ${e.method} is not supported.`);
  if (data.length !== e.size || zlib.crc32(data) !== e.crc) fail(`${file}: the log inside is damaged.`);
  const when = new Date(((e.date >> 9) & 0x7f) + 1980, ((e.date >> 5) & 0xf) - 1, e.date & 0x1f, (e.time >> 11) & 0x1f, (e.time >> 5) & 0x3f, (e.time & 0x1f) * 2);
  return { name: e.name, data, when };
}

function unzipLogs(LOG_NAME_RE) {
  const zips = fs.existsSync(LOGS) ? fs.readdirSync(LOGS).filter((f) => f.toLowerCase().endsWith('.zip')).sort() : [];
  if (!zips.length) fail(`No raid nights found: ${LOGS} has no zip files.`);
  const dir = path.join(WORK, 'logs');
  fs.mkdirSync(dir, { recursive: true });
  return zips.map((zip) => {
    const e = readZipEntry(path.join(LOGS, zip));
    if (e.name !== path.basename(e.name) || !LOG_NAME_RE.test(e.name)) fail(`${zip}: ${e.name} is not a combat log name.`);
    const file = path.join(dir, e.name);
    fs.writeFileSync(file, e.data);
    // The viewer closes a pull left open at the end only for a log nobody writes any more: one older
    // than two minutes. These logs are finished, so the file never looks younger than that.
    const mtime = new Date(Math.min(e.when.getTime(), Date.now() - 10 * 60 * 1000));
    fs.utimesSync(file, mtime, mtime);
    return { night: zip.replace(/\.zip$/i, ''), name: e.name, file, size: e.data.length };
  });
}

// ---- 2 and 3. the databases --------------------------------------------------------------

async function buildNight(n, { LogSession, Q, DatabaseSync }) {
  const dbDir = path.join(WORK, 'db');
  const s = new LogSession(n.file, dbDir);
  fs.rmSync(s.dbPath, { force: true }); // never a database left by an earlier run
  await s.open();
  n.summary = Q.summary(s.db);
  n.fights = Q.fights(s.db).length;
  s.close();
  n.uncleaned = s.dbPath; // stays in the work folder
  if (!n.summary || n.summary.empty) fail(`${n.name} has no fights.`);

  // The copy that ships: the log's path on this machine becomes its bare file name.
  const shipDir = path.join(WORK, 'ship');
  fs.mkdirSync(shipDir, { recursive: true });
  n.db = path.join(shipDir, n.night + '.sqlite');
  fs.rmSync(n.db, { force: true });
  fs.copyFileSync(s.dbPath, n.db);
  const db = new DatabaseSync(n.db);
  const was = db.prepare("SELECT v FROM meta WHERE k = 'source'").get();
  if (!was) fail(`${n.name}: the database has no source entry; the viewer's schema changed.`);
  db.prepare("UPDATE meta SET v = ? WHERE k = 'source'").run(n.name);
  db.exec('VACUUM');
  db.close();
  n.bytes = fs.statSync(n.db).size;
}

// ---- 6. the icons these nights can show -----------------------------------------------------
// Icons reach the page four ways, all through gamedata.js: a spell's icon (spells the logs name), an
// item's icon (gear written at boss pulls), a talent's icon and a class or spec icon. Talents, classes
// and specs are few, so all of them ship.

function iconsFor(nights, { DatabaseSync }) {
  const data = JSON.parse(read(VIEWER, 'src', 'gamedata.json'));
  for (const k of ['classes', 'talents', 'spellIcon', 'items']) if (!data[k]) fail(`gamedata.json has no "${k}"; the icon list cannot be worked out.`);
  // This follows how gamedata.js finds icons. If that changes, the list here would quietly go short.
  const GEAR = /\((\d+),(\d+),\(([\d,]*)\),\(([\d,]*)\),\([\d,]*\)\)/g;
  const how = read(VIEWER, 'src', 'gamedata.js');
  for (const need of [GEAR.source, 'icon(it[2])', '.map(([node, , col, row, max, name, ic])', 'icon(data.spellIcon[id])', 'icon(c.icon)', 'icon(s.icon)'])
    if (!how.includes(need)) fail(`src/gamedata.js no longer has ${need}: it finds icons another way now. Bring iconsFor() in build_viewer.mjs in line with it.`);
  const uses = how.split('icon(').length - 1;
  if (uses !== 7) fail(`src/gamedata.js has icon( ${uses} times where this build knows 7. Check iconsFor() in build_viewer.mjs for a new kind of icon.`);
  const want = new Set();
  const add = (id) => id && want.add(Number(id));
  for (const c of Object.values(data.classes)) {
    add(c.icon);
    for (const s of c.specs || []) add(s.icon);
  }
  for (const list of Object.values(data.talents)) for (const t of list) add(t[6]);
  for (const n of nights) {
    const db = new DatabaseSync(n.db, { readOnly: true });
    const spells = new Set();
    for (const sql of ['SELECT id FROM spells', 'SELECT DISTINCT spell AS id FROM ev', 'SELECT DISTINCT spell AS id FROM casts', 'SELECT DISTINCT spell AS id FROM deaths'])
      for (const r of db.prepare(sql).all()) if (r.id !== null) spells.add(r.id);
    for (const id of spells) add(data.spellIcon[id]);
    for (const r of db.prepare('SELECT DISTINCT gear FROM combatants').all())
      for (const m of String(r.gear).matchAll(GEAR)) add((data.items[m[1]] || [])[2]);
    db.close();
  }
  const dir = path.join(VIEWER, 'public', 'icons');
  const have = new Set(fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /^\d+\.png$/.test(f)).map((f) => parseInt(f, 10)) : []);
  const ids = [...want].filter((id) => have.has(id)).sort((a, b) => a - b);
  return { dir, ids, wanted: want.size, onDisk: have.size };
}

// ---- 4. the viewer's pages, changed for a public audience ---------------------------------------

// A visitor is another raider, so no page may call anyone "you". The state the page gets has `me: null`,
// and the labels that would be left with a zero are taken out below; this check catches a new one.
function sayNobodyIsYou(text, file) {
  text.split('\n').forEach((line, i) => {
    const code = line.replace(/(^|\s)\/\/.*$/, '');
    if (/\b(you|your|yours|yourself)\b/i.test(code) && !YOU_ALLOWED.some((ok) => code.includes(ok)))
      fail(`${file} line ${i + 1} says "you": ${line.trim().slice(0, 160)}\nTake it out with a patch, or add it to YOU_ALLOWED if it speaks to any visitor.`);
  });
}

function buildIndex(siteNav) {
  const f = 'public/index.html';
  let t = read(VIEWER, 'public', 'index.html');
  t = patch(t, f, '<title>Forever Log Viewer</title>', '<title>Friend Zone log viewer</title>\n<link rel="icon" href="favicon.ico">');
  t = patch(t, f, '<link rel="stylesheet" href="/style.css">', '<link rel="stylesheet" href="style.css">\n<link rel="stylesheet" href="public.css">');
  t = patch(t, f, '<div class="brand">Forever Log Viewer</div>', '<div class="brand"><a href="../">Friend Zone</a> <span>Log viewer</span></div>');
  // nothing is live here; the page's script still looks the button up, so it stays in the page, hidden
  t = patch(t, f, '<button id="followBtn" class="toggle" type="button"', '<button id="followBtn" class="toggle" type="button" hidden');
  t = patch(t, f, '  </main>', `    <p class="public-note">${NOTE}</p>\n  </main>`);
  t = patch(t, f, '<script type="module" src="/app.js"></script>', '<script src="backend.js"></script>\n<script type="module" src="app.js"></script>');
  if (/(?:href|src|action)\s*=\s*["']\/(?!\/)/.test(t)) fail(`${f} still has a path that starts at the site root.`);
  sayNobodyIsYou(t, f);
  if (siteNav) t = patch(t, f, '<body>\n', '<body>\n' + siteNav + '\n\n'); // where build_site.py puts it
  return t;
}

function buildApp() {
  const f = 'public/app.js';
  let t = read(VIEWER, 'public', 'app.js');
  // every path relative: the page lives in a folder of the site, not at its root
  t = patch(t, f, "from '/charts.js'", "from './charts.js'");
  t = patch(t, f, "'/api/", "'api/", t.split("'/api/").length - 1 || 1);
  t = patch(t, f, 'src: `/icons/${id}.png`', 'src: `icons/${id}.png`');
  // nobody is "you": the count of the logger's deaths, their own rate, their tag and their deaths chip
  t = patch(t, f, ", ['Yours', int(rows.filter((r) => r.unit === S.srv.me).length)]", '');
  t = patch(t, f, '    if (me) stats.push([`Your ${m.rate}`, dec1(me.total / me.seconds)]);\n', '');
  t = patch(t, f, "r.id === S.srv.me ? h('span', { class: 'you', text: 'you' }) : null", 'null');
  t = patch(t, f, "    ['me', ['You '], rows.filter(DEATH_FILTERS.me).length, null],\n", '');
  // a line for the reader while a night downloads
  t = patch(
    t,
    f,
    "  } else if (!srv.fights.length && srv.log.status === 'ready') {",
    "  } else if (srv.notice) {\n    text = srv.notice;\n  } else if (!srv.fights.length && srv.log.status === 'ready') {"
  );
  for (const need of ["new EventSource('api/stream')", "api('api/state')", "post('api/open'"]) if (!t.includes(need)) fail(`${f}: expected ${need} after patching.`);
  if (/['"`]\/(?!\/)[A-Za-z]/.test(t)) fail(`${f} still has a path that starts at the site root: ${/.{0,40}['"`]\/(?!\/)[A-Za-z].{0,40}/.exec(t)[0]}`);
  sayNobodyIsYou(t, f);
  return t;
}

function copyAsIs(name, { words = true } = {}) {
  const t = read(VIEWER, 'public', name);
  if (/\bimport\b[^\n]*['"]\/|url\(\s*['"]?\/(?!\/)|\bfetch\(|['"`]\/(?!\/)[A-Za-z]/.test(t)) fail(`public/${name} now has a path that starts at the site root or loads something; it needs a patch.`);
  if (words) sayNobodyIsYou(t, 'public/' + name);
  return t;
}

const PUBLIC_CSS = `/* Additions of the public copy; the look itself is the viewer's own style.css. */
.brand a { color: inherit; text-decoration: none; border-bottom: 1px solid transparent; }
.brand a:hover, .brand a:focus-visible { border-bottom-color: currentColor; outline: none; }
.brand span { color: var(--text-2); font-weight: 400; margin-left: 4px; }
#followBtn { display: none !important; }
/* The site's navigation bar (build_site.py puts it at the top of the page) asks for a full row; this page
   is a column as tall as the window, so here the bar is as tall as its links. */
body > .fzn { flex: none; }
.public-note { margin: auto 0 0; padding-top: 6px; color: var(--muted); font-size: 12px; }
/* the line shown while a night downloads stays readable while the rest waits */
main.stale:has(> #banner.info:not([hidden])) { opacity: 1; }
`;

// ---- 5. the viewer's own modules, wrapped for the browser -----------------------------------------

function wrapModule(name) {
  const f = `src/${name}.js`;
  const src = read(VIEWER, 'src', name + '.js');
  const only = (re, allowed, what) => {
    for (const m of src.matchAll(re)) if (!allowed.includes(m[1])) fail(`${f} now uses ${what} ${m[1]}, which the browser build does not provide. Add it to viewer_runtime.js.`);
  };
  only(/\brequire\(\s*['"]([^'"]+)['"]\s*\)/g, ['node:fs', 'node:path', './gamedata'], 'require of');
  only(/\bfs\.(\w+)/g, ['readFileSync', 'readdirSync'], 'fs.');
  only(/\bpath\.(\w+)/g, ['join'], 'path.');
  only(/\bdb\.(\w+)/g, ['prepare'], 'db.'); // the sql.js adapter offers prepare().all() and .get() with positional values
  if (/\.(run|iterate)\(|\.(all|get)\(\s*\{|\bprocess\.|\bBuffer\b|__filename/.test(src)) fail(`${f} now uses something of Node the browser build does not provide. Extend viewer_runtime.js.`);
  return `${JSON.stringify(name)}: function (module, exports, require, __dirname) {\n${src}\n},\n`;
}

function buildBackend(nights, icons) {
  const f = 'tools/viewer_runtime.js';
  let t = read(HERE, 'viewer_runtime.js');
  const config = {
    sqljs: { js: SQLJS.js, jsIntegrity: SQLJS.jsIntegrity, wasm: SQLJS.wasm, wasmIntegrity: SQLJS.wasmIntegrity },
    nights: 'data/nights.json',
    gamedata: 'data/gamedata.json',
    icons: icons.ids,
  };
  t = patch(t, f, '/*@CONFIG@*/ {}', JSON.stringify(config));
  t = patch(t, f, '/*@SOURCES@*/\n', wrapModule('gamedata') + wrapModule('queries'));
  if (t.includes('logsDir')) fail('backend.js names logsDir; the public state must not carry it.');
  return t;
}

// ---- 7. nothing of this machine ships ---------------------------------------------------------------
// Pages, scripts and data files are searched byte by byte for every word. Pictures are searched for the
// longer words. A database is searched byte by byte for the longer words and for the general shape of
// a Windows path. The three-byte drive patterns ("C:/" and the like) cannot be judged in a database's
// raw bytes, because they turn up by chance inside its numbers; those are looked for in every value
// the database stores instead, which after VACUUM is all the text it holds (the build checks that no
// free page is left). Before any of that the scan is run on a database that still has the log's path
// in it, and the build stops if the scan misses it.

const PATH_SHAPE = /[A-Za-z]:[\\/][\w .()~-]{1,64}[\\/]/; // a drive, a folder name and a second separator

function privacyScan(texts, dbs, pictures, DatabaseSync) {
  const words = new Set();
  for (const p of PRIVATE) {
    if (!p || p.length < 3) fail(`The privacy scan has a word too short to look for: ${JSON.stringify(p)}.`);
    words.add(p);
    if (p.length > 3) words.add(p.replace(/\\/g, '/')); // a folder, written either way
  }
  const long = [...words].filter((w) => w.length > 3);
  const short = [...words].filter((w) => w.length <= 3);
  const hits = [];
  const inNumbers = [];
  const around = (buf, i, n) => buf.subarray(Math.max(0, i - 24), i + n + 24).toString('latin1').replace(/[^\x20-\x7e]/g, '.');
  const bytes = (p, buf, list, sink) => {
    for (const w of list)
      for (const [enc, needle] of [['UTF-8', Buffer.from(w, 'utf8')], ['UTF-16', Buffer.from(w, 'utf16le')]]) {
        const i = buf.indexOf(needle);
        if (i >= 0) sink.push(`${p}: ${JSON.stringify(w)} (${enc}) at byte ${i}: ...${around(buf, i, needle.length)}...`);
      }
  };
  const shape = (p, buf) => {
    const m = PATH_SHAPE.exec(buf.toString('latin1'));
    if (m) hits.push(`${p}: something shaped like a path at byte ${m.index}: ...${around(buf, m.index, m[0].length)}...`);
  };
  for (const p of texts) {
    const buf = fs.readFileSync(p);
    bytes(p, buf, [...words], hits);
    shape(p, buf);
  }
  // pictures are packed data like a database's numbers: the longer words only
  for (const p of pictures) bytes(p, fs.readFileSync(p), long, hits);
  let values = 0;
  for (const p of dbs) {
    const buf = fs.readFileSync(p);
    bytes(p, buf, long, hits);
    shape(p, buf);
    bytes(p, buf, short, inNumbers);
    const db = new DatabaseSync(p, { readOnly: true });
    if (db.prepare('PRAGMA freelist_count').get().freelist_count !== 0) hits.push(`${p}: free pages were left after VACUUM`);
    const seen = new Set();
    const check = (v, where) => {
      const s = typeof v === 'string' ? v : v instanceof Uint8Array ? Buffer.from(v).toString('latin1') : null;
      if (s === null || seen.has(s)) return;
      seen.add(s);
      values++;
      for (const w of words) if (s.includes(w)) hits.push(`${p}: ${JSON.stringify(w)} in ${where}: ${s.slice(0, 120)}`);
      if (PATH_SHAPE.test(s)) hits.push(`${p}: something shaped like a path in ${where}: ${s.slice(0, 120)}`);
    };
    const master = db.prepare('SELECT type, name, sql FROM sqlite_master').all();
    for (const m of master) for (const v of Object.values(m)) check(v, 'the schema');
    for (const m of master.filter((m) => m.type === 'table'))
      for (const row of db.prepare(`SELECT * FROM "${m.name}"`).iterate()) for (const k in row) check(row[k], `${m.name}.${k}`);
    db.close();
  }
  return { hits, inNumbers, words: [...words], files: texts.length + dbs.length, pictures: pictures.length, values };
}

// ---- the build --------------------------------------------------------------------------------------

async function main() {
  for (const p of ['src/logfile.js', 'src/queries.js', 'src/gamedata.js', 'src/gamedata.json', 'public/index.html', 'public/app.js', 'public/charts.js', 'public/style.css'])
    if (!fs.existsSync(path.join(VIEWER, p))) fail(`The viewer was not found: ${path.join(VIEWER, p)} is missing.`);
  const { LogSession, LOG_NAME_RE } = require(path.join(VIEWER, 'src', 'logfile.js'));
  const Q = require(path.join(VIEWER, 'src', 'queries.js'));
  const { DatabaseSync } = require('node:sqlite');
  const lib = { LogSession, Q, DatabaseSync };
  fs.mkdirSync(WORK, { recursive: true });

  log(`Viewer: ${VIEWER}\nWork folder: ${WORK}\n`);
  const nights = unzipLogs(LOG_NAME_RE);
  for (const n of nights) {
    await buildNight(n, lib);
    log(`${n.night}: ${n.name}, ${mb(n.size)} of log, ${n.fights} fights, database ${mb(n.bytes)}`);
  }
  nights.sort((a, b) => b.summary.start - a.summary.start); // newest first: the page opens the first
  if (nights.length !== NIGHTS_IN_NOTE) log(`\nNOTE: the line on the page speaks of ${NIGHTS_IN_NOTE} nights and this build has ${nights.length}. Change NOTE in build_viewer.mjs.\n`);

  // everything is put together in the work folder first, and checked there
  const stage = path.join(WORK, 'site');
  fs.rmSync(stage, { recursive: true, force: true });
  fs.mkdirSync(path.join(stage, 'data'), { recursive: true });
  fs.mkdirSync(path.join(stage, 'icons'), { recursive: true });

  for (const n of nights) {
    n.out = `data/${n.night}.sqlite.gz`;
    const gz = zlib.gzipSync(fs.readFileSync(n.db), { level: 9 });
    fs.writeFileSync(path.join(stage, n.out), gz);
    n.gz = gz.length;
  }
  // what the log menu needs, so it works before any database is downloaded
  const menu = { nights: nights.map((n) => ({ name: n.name, size: n.size, mtime: n.summary.end, summary: n.summary, file: n.out, gz: n.gz, bytes: n.bytes })) };
  fs.writeFileSync(path.join(stage, 'data', 'nights.json'), JSON.stringify(menu));
  fs.copyFileSync(path.join(VIEWER, 'src', 'gamedata.json'), path.join(stage, 'data', 'gamedata.json'));

  const icons = iconsFor(nights, lib);
  for (const id of icons.ids) fs.copyFileSync(path.join(icons.dir, id + '.png'), path.join(stage, 'icons', id + '.png'));

  // tools/build_site.py puts the site's navigation bar into the page after this build; a rebuild keeps the bar
  // the page already has, so the viewer never goes out without it. Run build_site.py again to refresh it.
  const before = path.join(OUT, 'index.html');
  const siteNav = fs.existsSync(before) ? /<!-- fznav:start -->[\s\S]*?<!-- fznav:end -->/.exec(fs.readFileSync(before, 'utf8')) : null;
  fs.writeFileSync(path.join(stage, 'index.html'), buildIndex(siteNav && siteNav[0]));
  fs.writeFileSync(path.join(stage, 'app.js'), buildApp());
  fs.writeFileSync(path.join(stage, 'charts.js'), copyAsIs('charts.js'));
  fs.writeFileSync(path.join(stage, 'style.css'), copyAsIs('style.css', { words: false })); // a style sheet puts no words on the page; it only names a .you class
  fs.writeFileSync(path.join(stage, 'public.css'), PUBLIC_CSS);
  fs.writeFileSync(path.join(stage, 'backend.js'), buildBackend(nights, icons));
  if (fs.existsSync(path.join(VIEWER, 'icon.ico'))) fs.copyFileSync(path.join(VIEWER, 'icon.ico'), path.join(stage, 'favicon.ico'));
  else fail('The viewer has no icon.ico for the page icon.');

  // the scan: every page, script and data file, and each database as it is before compression
  const shipped = walk(stage);
  const proof = privacyScan([], [nights[0].uncleaned], [], DatabaseSync);
  if (!proof.hits.some((h) => h.includes('meta.v'))) fail('The privacy scan did not find the log path in a database that still has it, so the scan cannot be trusted.');
  const picture = (p) => /\.(png|ico)$/i.test(p);
  const scan = privacyScan(shipped.filter((p) => !picture(p) && !/\.gz$/i.test(p)), nights.map((n) => n.db), shipped.filter(picture), DatabaseSync);
  if (scan.hits.length) fail(`The privacy scan found something of this machine. Nothing was written to ${OUT}.\n  ` + scan.hits.join('\n  '));
  const state = fs.readFileSync(path.join(stage, 'backend.js'), 'utf8');
  if (!state.includes('me: null') || state.includes('logsDir')) fail('backend.js must send me: null and no logsDir.');

  fs.rmSync(OUT, { recursive: true, force: true });
  fs.cpSync(stage, OUT, { recursive: true });

  const sizes = walk(OUT).map((p) => [path.relative(OUT, p).replace(/\\/g, '/'), fs.statSync(p).size]);
  const total = sizes.reduce((s, [, n]) => s + n, 0);
  const iconBytes = sizes.filter(([p]) => p.startsWith('icons/')).reduce((s, [, n]) => s + n, 0);
  log('');
  for (const [p, n] of sizes.filter(([p]) => !p.startsWith('icons/'))) log(`  ${p.padEnd(44)} ${mb(n).padStart(10)}`);
  log(`  ${`icons/ (${icons.ids.length} of the viewer's ${icons.onDisk}; ${icons.wanted - icons.ids.length} more wanted but not on disk)`.padEnd(44)} ${mb(iconBytes).padStart(10)}`);
  log(`\nPrivacy scan: ${scan.files} files, ${scan.values} different stored values and ${scan.pictures} pictures, ${scan.words.length} words (as UTF-8 and UTF-16) and the shape of a path: no hits.`);
  for (const h of scan.inNumbers) log(`  Three bytes inside a number, not text (every value that database stores is clean):\n    ${h}`);
  log(siteNav ? 'The site navigation bar the page had was kept.' : 'The page has no site navigation bar yet: run tools/build_site.py to add it.');
  log(`sql.js ${SQLJS.version} loads at run time from ${new URL(SQLJS.js).host}.`);
  log(`Wrote ${sizes.length} files, ${mb(total)}, to ${OUT}`);
}

main().catch((e) => fail(e.stack || e.message));
