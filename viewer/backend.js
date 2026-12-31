// The local viewer's server, redone inside the page. There is no server on the public site, so this
// file answers the page's own requests: it runs the viewer's real queries.js and gamedata.js (wrapped,
// not rewritten) against a SQLite database that sql.js holds in memory.
//
// build_viewer.mjs fills in the two marked places and writes the result to viewer/backend.js.
(() => {
  'use strict';

  const CONFIG = {"sqljs":{"js":"https://cdn.jsdelivr.net/npm/sql.js@1.17.0/dist/sql-wasm.js","jsIntegrity":"sha384-o9sSRwR4Uvda2Zu4YdRBgsSybZmTPOsq8vagmU5DPs+UOjuqhOnaUwUfH0sTimHM","wasm":"https://cdn.jsdelivr.net/npm/sql.js@1.17.0/dist/sql-wasm.wasm","wasmIntegrity":"sha384-b2P1OTthx4V8B5/OadI7Wk+QdOLiRywJNk5VedSNeaBpiJXpD9iYRLyagv3EKH8i"},"nights":"data/nights.json","gamedata":"data/gamedata.json","icons":[132089,132090,132091,132092,132094,132102,132109,132110,132111,132114,132115,132117,132120,132121,132122,132123,132127,132131,132132,132136,132138,132140,132141,132142,132147,132149,132150,132151,132152,132153,132154,132155,132156,132158,132159,132161,132163,132164,132175,132178,132179,132183,132185,132190,132198,132203,132204,132205,132207,132208,132212,132215,132217,132218,132219,132221,132222,132223,132242,132252,132266,132267,132269,132270,132271,132273,132274,132275,132276,132277,132278,132282,132289,132290,132291,132292,132293,132294,132296,132297,132298,132302,132306,132307,132309,132310,132312,132314,132315,132316,132317,132318,132320,132323,132325,132326,132327,132328,132329,132330,132331,132333,132334,132336,132337,132338,132340,132341,132342,132343,132345,132347,132349,132350,132353,132354,132355,132356,132357,132359,132362,132363,132366,132368,132369,132371,132384,132387,132394,132398,132400,132492,132496,132497,132498,132499,132500,132501,132502,132504,132505,132507,132512,132513,132515,132517,132520,132522,132523,132535,132539,132542,132547,132551,132560,132562,132563,132569,132584,132588,132590,132592,132601,132606,132608,132611,132612,132613,132615,132616,132617,132625,132629,132633,132639,132649,132653,132667,132679,132690,132715,132721,132722,132723,132738,132741,132744,132767,132781,132805,132845,132851,132852,132864,132939,132943,132944,132945,132948,132950,132951,132953,132958,132960,132963,132966,133039,133041,133043,133069,133070,133076,133119,133120,133131,133132,133136,133138,133143,133148,133153,133154,133157,133159,133164,133255,133276,133279,133280,133282,133288,133292,133293,133296,133297,133302,133309,133343,133345,133346,133347,133351,133352,133353,133356,133358,133359,133360,133361,133364,133365,133366,133367,133372,133374,133377,133383,133434,133439,133440,133441,133443,133477,133482,133488,133604,133662,133684,133694,133718,133721,133724,133730,133732,133736,133738,133743,133749,133757,133758,133762,133763,133765,133766,133768,133769,133770,133771,133772,133802,133884,133938,133941,134060,134084,134120,134128,134132,134135,134139,134153,134154,134196,134206,134294,134296,134297,134335,134355,134366,134414,134417,134420,134457,134564,134567,134582,134583,134584,134586,134588,134591,134593,134667,134706,134721,134729,134731,134750,134752,134776,134777,134788,134791,134792,134796,134801,134810,134812,134820,134821,134823,134824,134825,134828,134837,134838,134839,134842,134846,134857,134860,134872,134873,134874,134877,134891,134912,134914,134918,134919,134920,134943,134950,134951,134952,134959,134965,134966,135009,135011,135016,135022,135026,135029,135032,135033,135036,135037,135038,135040,135041,135042,135047,135054,135056,135059,135060,135061,135124,135127,135138,135144,135166,135167,135230,135271,135275,135277,135278,135302,135315,135317,135328,135341,135342,135343,135345,135350,135353,135358,135455,135456,135463,135464,135465,135467,135496,135500,135533,135536,135539,135580,135599,135615,135642,135648,135651,135654,135726,135727,135730,135733,135735,135736,135740,135753,135758,135767,135789,135791,135805,135806,135807,135808,135809,135810,135812,135813,135814,135815,135817,135818,135819,135820,135821,135823,135824,135825,135826,135827,135830,135831,135834,135836,135840,135841,135842,135843,135844,135846,135848,135849,135850,135852,135853,135855,135856,135857,135859,135860,135861,135863,135864,135865,135866,135869,135871,135873,135877,135878,135879,135880,135881,135882,135883,135892,135893,135894,135895,135896,135898,135900,135902,135903,135904,135906,135907,135908,135909,135911,135912,135913,135915,135916,135917,135918,135920,135922,135923,135924,135925,135926,135928,135932,135933,135934,135937,135938,135939,135940,135941,135942,135943,135944,135945,135946,135948,135949,135950,135952,135953,135955,135957,135959,135960,135962,135963,135964,135967,135968,135969,135970,135971,135972,135973,135976,135977,135978,135983,135984,135985,135987,135988,135989,135990,135991,135992,135993,135994,135995,136006,136009,136011,136012,136014,136015,136016,136018,136019,136023,136024,136026,136027,136031,136032,136033,136036,136037,136039,136041,136042,136043,136044,136045,136046,136047,136048,136050,136051,136052,136053,136055,136056,136057,136061,136062,136063,136065,136067,136068,136070,136071,136074,136075,136076,136077,136078,136080,136081,136082,136083,136085,136087,136090,136094,136095,136096,136097,136098,136099,136100,136101,136102,136104,136105,136106,136107,136108,136109,136111,136112,136114,136115,136116,136118,136121,136122,136123,136124,136126,136127,136129,136130,136132,136133,136135,136136,136138,136139,136141,136143,136145,136146,136147,136149,136150,136153,136157,136158,136159,136160,136162,136163,136164,136165,136168,136169,136170,136172,136175,136183,136184,136185,136186,136187,136188,136189,136191,136192,136195,136197,136200,136203,136205,136206,136207,136208,136210,136213,136217,136218,136220,136221,136222,136223,136224,136227,136230,136231,136232,136235,136243,236151,236153,236164,236168,236201,236205,236217,236221,236222,236227,236251,236254,236255,236256,236258,236261,236264,236270,236273,236309,236312,236919,237430,237539,237542,237545,237551,237564,237581,237584,252995,252996,252997,254300,304501,310730,310733,321487,458718,458731,458797,459027,460687,460695,463284,463535,463859,463898,463900,463902,465877,523893,538514,538574,571585,574575,610471,611650,615099,625999,626000,626001,626003,626004,626005,626006,626007,626008,656575,841219,841383,893778,967529,985088,1029585,1029587,1033484,1033906,1085608,1373909,1373912,1379209,1385912,1387356,1387709,1391776,1394892,1412205,1850550,2027944,2057578,3459797,3610508,4226151,4352493,4638533,4667427,5764924,5771177,5852174,5852175,5927650,5927652,5976940,6035311,7813752,7813757]};
  // The viewer's CommonJS modules, each wrapped as function (module, exports, require, __dirname).
  const SOURCES = {
    "gamedata": function (module, exports, require, __dirname) {
'use strict';
// Names and icons for classes, specs, spells, items and talents. The data file is made by tools/update-gamedata.js;
// without it (or without the icon files) the viewer still works, just plainer.

const fs = require('node:fs');
const path = require('node:path');

const ICONS = path.join(__dirname, '..', 'public', 'icons');
let data = { build: null, classes: {}, bySpecId: {}, maps: {}, talentTree: {}, talents: {}, spellClass: {}, spellIcon: {}, items: {}, sets: {}, suffixes: {}, enchants: {}, enchantable: [] };
try {
  data = { ...data, ...JSON.parse(fs.readFileSync(path.join(__dirname, 'gamedata.json'), 'utf8')) };
} catch (e) {
  console.error('No class, spec or icon data (run "npm run gamedata"): ' + e.message);
}

let saved = new Set();
let scanned = 0;
// Looks in the folder again now and then while something is missing, so icons fetched later just show up.
function icon(fileId) {
  if (!fileId) return null;
  if (!saved.has(fileId) && Date.now() - scanned > 10000) {
    scanned = Date.now();
    try {
      saved = new Set(fs.readdirSync(ICONS).map((f) => parseInt(f, 10)));
    } catch {
      /* no icons folder yet */
    }
  }
  return saved.has(fileId) ? fileId : null;
}

const spellIcon = (id) => icon(data.spellIcon[id]);

function classInfo(classId) {
  const c = data.classes[classId];
  return c ? { cls: c.slug, className: c.name, classIcon: icon(c.icon), spec: null, specIcon: null, split: null } : null;
}

// On Forever the log's spec id only names the class. The spec is the talent tree holding the most points.
// talents: "[(node,entry,rank),...]" exactly as the log writes it.
function identify(specId, talents) {
  const classId = data.bySpecId[specId];
  const out = classInfo(classId);
  if (!out) return null;
  const split = [0, 0, 0];
  for (const m of String(talents).matchAll(/\((\d+),\d+,(\d+)\)/g)) {
    const tree = data.talentTree[m[1]];
    if (tree !== undefined) split[tree] += Number(m[2]);
  }
  const most = Math.max(...split);
  if (most > 0) {
    const s = data.classes[classId].specs[split.indexOf(most)];
    out.spec = s.name;
    out.specIcon = icon(s.icon);
    out.split = split.join('/');
  }
  return out;
}

const spellClass = (spellId) => data.spellClass[spellId] || 0;

// A place by its map id: the game's own name, and whether it is a dungeon, a raid, pvp or the open world.
function place(mapId) {
  const m = data.maps && data.maps[mapId];
  return m ? { name: m[0], kind: m[1] } : null;
}

// The order the game writes gear in, and WoWSims' number for the kind of enchant each slot takes.
const SLOTS = [
  ['head', 'Head', 1],
  ['neck', 'Neck', 2],
  ['shoulder', 'Shoulders', 3],
  ['shirt', 'Shirt'],
  ['chest', 'Chest', 5],
  ['waist', 'Waist', 8],
  ['legs', 'Legs', 9],
  ['feet', 'Feet', 10],
  ['wrist', 'Wrists', 6],
  ['hands', 'Hands', 7],
  ['ring1', 'Ring', 11],
  ['ring2', 'Ring', 11],
  ['trinket1', 'Trinket', 12],
  ['trinket2', 'Trinket', 12],
  ['back', 'Back', 4],
  ['main', 'Main hand', 13],
  ['off', 'Off hand', 13],
  ['ranged', 'Ranged', 14],
  ['tabard', 'Tabard'],
];

// Whether an enchant exists today for this item in this slot.
function takesEnchant(slot, kind, inv) {
  let k = String(kind);
  if (slot === 'ranged' && inv !== 15) return false; // wands, thrown weapons and relics take no scope
  if (slot === 'off') k = inv === 14 ? '13.2' : inv === 23 ? '13.5' : '13';
  return data.enchantable.includes(k);
}

// gear: "[(item,level,(enchant,temporary,..),(bonus ids),(gems)),...]" exactly as the log writes it, one per slot.
function gear(text) {
  const out = [];
  let i = 0;
  for (const m of String(text).matchAll(/\((\d+),(\d+),\(([\d,]*)\),\(([\d,]*)\),\([\d,]*\)\)/g)) {
    const [slot, label, kind] = SLOTS[i++] || [];
    if (!slot) break;
    const id = Number(m[1]);
    if (!id) {
      out.push({ slot, label, id: 0 });
      continue;
    }
    const it = data.items[id];
    const [perm, temp] = m[3].split(',').map(Number);
    const suffix = m[4].split(',').map((b) => data.suffixes[b]).find(Boolean);
    const enchant = (e) => (e ? data.enchants[e] || `Enchant ${e}` : null);
    out.push({
      slot,
      label,
      id,
      level: Number(m[2]),
      name: (it ? it[0] : `Item ${id}`) + (suffix ? ' ' + suffix : ''),
      quality: it ? it[1] : 1,
      icon: it ? icon(it[2]) : null,
      enchant: enchant(perm),
      temp: enchant(temp),
      missing: !perm && !!it && takesEnchant(slot, kind, it[3]),
      set: (it && it[4]) || 0,
    });
  }
  return out;
}

// Sets with at least two pieces on.
function setsWorn(items) {
  const n = new Map();
  for (const it of items) if (it.set) n.set(it.set, new Set([...(n.get(it.set) || []), it.id]));
  return [...n]
    .filter(([id, worn]) => worn.size > 1 && data.sets[id])
    .map(([id, worn]) => ({ name: data.sets[id][0], worn: worn.size, of: data.sets[id][1], bonuses: data.sets[id][2].filter((b) => b <= worn.size).length }));
}

// The three talent trees of a class with the points spent, laid out as in the game.
function talentTrees(specId, text) {
  const ranks = new Map();
  for (const m of String(text).matchAll(/\((\d+),\d+,(\d+)\)/g)) ranks.set(Number(m[1]), Number(m[2]));
  const tree = Object.values(data.talents).find((list) => list.some((t) => ranks.has(t[0])));
  const cls = data.classes[data.bySpecId[specId]];
  if (!tree || !cls) return null;
  return cls.specs.map((s, tab) => {
    const talents = tree
      .filter((t) => t[1] === tab)
      .map(([node, , col, row, max, name, ic]) => ({ name, col, row, max, rank: ranks.get(node) || 0, icon: icon(ic) }));
    return { name: s.name, icon: icon(s.icon), points: talents.reduce((n, t) => n + t.rank, 0), talents };
  });
}

module.exports = { ICONS, gear, setsWorn, talentTrees, place, identify, classInfo, spellClass, spellIcon };

},
"queries": function (module, exports, require, __dirname) {
'use strict';
// Every view in the viewer is one of these queries against the ingested database.

const G = require('./gamedata');

const MODES = new Set(['damage', 'healing', 'taken']);
const MISS_TYPES = ['MISS', 'DODGE', 'PARRY', 'BLOCK', 'RESIST', 'ABSORB', 'IMMUNE', 'EVADE', 'DEFLECT', 'REFLECT'];

function fightClause(ids) {
  if (ids === null) return 'e.fight IS NOT NULL';
  const clean = ids.map(Number).filter(Number.isInteger);
  return clean.length ? `e.fight IN (${clean.join(',')})` : '0';
}

function meta(db) {
  const out = {};
  for (const r of db.prepare('SELECT k, v FROM meta').all()) out[r.k] = r.v;
  return out;
}

function fights(db) {
  const rows = db
    .prepare(
      `SELECT f.id, f.kind, f.name, f.zone_id AS zoneId, f.zone, f.start, f."end" AS end, f.success, f.enemies,
              f.instance, f.size, f.foes,
              COALESCE(t.total, 0) AS damage
       FROM fights f
       LEFT JOIN (
         SELECT e.fight, SUM(e.amount) AS total
         FROM ev e JOIN units u ON u.id = e.src JOIN units a ON a.id = COALESCE(u.owner, u.id)
         WHERE e.kind = 'dmg' AND e.fight IS NOT NULL AND a.kind = 'Player'
         GROUP BY e.fight
       ) t ON t.fight = f.id
       ORDER BY f.start`
    )
    .all();
  for (const r of rows) {
    r.duration = Math.max(1000, r.end - r.start);
    Object.assign(r, where(r));
  }
  return rows;
}

// Where a fight was. Dungeons and raids go by the game's map list; outdoors by the zone the log last named.
function where(f) {
  const p = G.place(f.zoneId);
  if (p && p.kind !== 'world') return { place: p.name, placeKind: p.kind };
  if (p || f.zoneId === 0 || f.zoneId === 1) return { place: f.zone || 'Outdoors', placeKind: 'world' };
  return { place: f.zone || 'Unknown place', placeKind: f.size > 5 ? 'raid' : 'dungeon' };
}

// Fights grouped into visits: one run of a dungeon, one raid night, or one stretch outdoors.
// fights: rows as fights() returns them, oldest first.
function runs(fights) {
  const out = [];
  const byKey = new Map();
  let prev = null;
  let last = null;
  for (const f of fights) {
    const world = f.placeKind === 'world';
    let r;
    if (f.instance && !world) r = byKey.get(f.instance);
    else if (prev && prev.placeKind === f.placeKind && (world || prev.zoneId === f.zoneId)) r = last;
    if (!r) {
      r = { id: out.length + 1, place: f.place, kind: f.placeKind, start: f.start, end: f.end, fights: [], kills: 0, wipes: 0 };
      out.push(r);
      if (f.instance && !world) byKey.set(f.instance, r);
    }
    r.fights.push(f.id);
    r.end = Math.max(r.end, f.end);
    if (f.kind === 'boss') r[f.success ? 'kills' : 'wipes']++;
    prev = f;
    last = r;
  }
  const count = new Map();
  for (const r of out) count.set(r.place, (count.get(r.place) || 0) + 1);
  const nth = new Map();
  for (const r of out) {
    nth.set(r.place, (nth.get(r.place) || 0) + 1);
    r.no = nth.get(r.place);
    r.of = count.get(r.place);
  }
  return out;
}

// What a log holds, for the log menu. Reads only small tables.
function summary(db) {
  const rows = db
    .prepare('SELECT id, kind, name, zone_id AS zoneId, zone, start, "end" AS end, success, instance, size FROM fights ORDER BY start')
    .all();
  if (!rows.length) return { empty: true };
  for (const r of rows) Object.assign(r, where(r));
  const places = new Map();
  for (const r of runs(rows)) {
    const p = places.get(r.place) || { name: r.place, kind: r.kind, runs: 0, kills: 0, wipes: 0 };
    p.runs++;
    p.kills += r.kills;
    p.wipes += r.wipes;
    places.set(r.place, p);
  }
  const bosses = new Map();
  for (const f of rows) {
    if (f.kind !== 'boss') continue;
    const b = bosses.get(f.name) || { name: f.name, kills: 0, wipes: 0 };
    b[f.success ? 'kills' : 'wipes']++;
    bosses.set(f.name, b);
  }
  const mine = db
    .prepare(
      `SELECT c.spec, c.talents, COUNT(*) AS n FROM combatants c
       WHERE c.unit = (SELECT CAST(v AS INTEGER) FROM meta WHERE k = 'me') GROUP BY c.spec, c.talents ORDER BY n DESC`
    )
    .all();
  const specs = [...new Set(mine.map((r) => G.identify(r.spec, r.talents)).filter(Boolean).map((w) => [w.spec, w.className].filter(Boolean).join(' ')))];
  const sum = (k) => [...places.values()].reduce((s, p) => s + p[k], 0);
  return {
    start: rows[0].start,
    end: Math.max(...rows.map((f) => f.end)),
    places: [...places.values()],
    bosses: [...bosses.values()],
    kills: sum('kills'),
    wipes: sum('wipes'),
    specs,
  };
}

function combatSeconds(db, ids) {
  const where = ids === null ? '1' : fightClause(ids).replace(/e\.fight/g, 'id');
  const r = db.prepare(`SELECT COALESCE(SUM(MAX(1000, "end" - start)), 0) AS ms FROM fights WHERE ${where}`).get();
  return r.ms / 1000;
}

// Work that depends on the whole log, redone only when the log has grown.
const memo = new WeakMap();
function wholeLog(db) {
  const top = (t) => db.prepare(`SELECT COALESCE(MAX(id), 0) AS n FROM ${t}`).get().n;
  const key = ['ev', 'casts', 'fights', 'combatants'].map(top).join('|');
  const had = memo.get(db);
  if (had && had.key === key) return had;

  // unit id -> the fights they took part in: they (or their pet) did something, or something was done to them
  const present = new Map();
  for (const r of db
    .prepare(
      `SELECT x.fight, x.unit FROM (
         SELECT e.fight, COALESCE(u.owner, u.id) AS unit FROM ev e JOIN units u ON u.id = e.src WHERE e.fight IS NOT NULL
         UNION SELECT e.fight, e.dst FROM ev e WHERE e.fight IS NOT NULL
         UNION SELECT e.fight, COALESCE(u.owner, u.id) FROM casts e JOIN units u ON u.id = e.src WHERE e.fight IS NOT NULL
       ) x JOIN units a ON a.id = x.unit WHERE a.kind = 'Player'`
    )
    .all()) {
    if (!present.has(r.unit)) present.set(r.unit, new Set());
    present.get(r.unit).add(r.fight);
  }

  const records = new Map(); // unit id -> what the game said about them, oldest first
  for (const r of db.prepare('SELECT ts, fight, unit, spec, talents FROM combatants ORDER BY ts, id').all()) {
    const who = G.identify(r.spec, r.talents);
    if (!who) continue;
    if (!records.has(r.unit)) records.set(r.unit, []);
    records.get(r.unit).push({ ts: r.ts, fight: r.fight, who });
  }

  // Before the first boss pull there is no such record, but class spells give the class away.
  const votes = new Map();
  for (const r of db.prepare(`SELECT DISTINCT e.src, e.spell FROM casts e JOIN units u ON u.id = e.src WHERE u.kind = 'Player'`).all()) {
    const c = records.has(r.src) ? 0 : G.spellClass(r.spell);
    if (!c) continue;
    if (!votes.has(r.src)) votes.set(r.src, new Map());
    votes.get(r.src).set(c, (votes.get(r.src).get(c) || 0) + 1);
  }
  const guessed = new Map();
  for (const [unit, v] of votes) guessed.set(unit, G.classInfo([...v].sort((a, b) => b[1] - a[1])[0][0]));

  const out = { key, present, records, guessed };
  memo.set(db, out);
  return out;
}

// Combat time of the chosen fights a player took part in.
function timePresent(db, ids, unit) {
  const inFights = wholeLog(db).present.get(unit) || new Set();
  const mine = [...inFights].filter((f) => ids === null || ids.includes(f));
  return { seconds: mine.length ? combatSeconds(db, mine) : 0, fights: mine.length };
}

// Class and spec for the chosen fights. Someone who respecced between them gets the spec they pulled with
// most often, with the others listed in `also`.
function identity(db, ids, unit) {
  const { records, guessed } = wholeLog(db);
  const all = records.get(unit);
  if (!all) return guessed.get(unit) || null;
  const chosen = all.filter((r) => ids === null || ids.includes(r.fight));
  if (!chosen.length) {
    // only trash chosen: the last record before it ended, else the first one after
    const end = db.prepare(`SELECT MAX("end") AS t FROM fights WHERE ${fightClause(ids).replace(/e\.fight/g, 'id')}`).get().t;
    return all.filter((r) => r.ts <= end).pop()?.who || all[0].who;
  }
  const builds = new Map();
  for (const { who } of chosen) {
    const b = builds.get(who.split) || { who, n: 0 };
    b.n++;
    builds.set(who.split, b);
  }
  const [main, ...rest] = [...builds.values()].sort((a, b) => b.n - a.n);
  return { ...main.who, also: rest.map((b) => `${b.who.spec} ${b.who.split}`) };
}

// What a player wore and how they were specced at the boss pulls of the chosen fights: one entry per different
// setup, oldest first. `pick` is the one to show: the latest with their main spec. The game writes this
// down only at boss pulls, so for trash it is the pull before (or the first one after), marked `borrowed`.
function character(db, ids, unit) {
  const all = db
    .prepare(
      `SELECT c.ts, c.fight, c.spec, c.talents, c.gear, f.name AS boss FROM combatants c LEFT JOIN fights f ON f.id = c.fight
       WHERE c.unit = ? ORDER BY c.ts, c.id`
    )
    .all(unit);
  if (!all.length) return { setups: [], pick: -1, borrowed: false };
  let rows = all.filter((r) => ids === null || ids.includes(r.fight));
  const borrowed = !rows.length;
  if (borrowed) {
    const end = db.prepare(`SELECT MAX("end") AS t FROM fights WHERE ${fightClause(ids).replace(/e\.fight/g, 'id')}`).get().t;
    rows = [all.filter((r) => r.ts <= end).pop() || all[0]];
  }
  const setups = new Map();
  for (const r of rows) {
    const gear = G.gear(r.gear);
    const key = r.talents + '|' + gear.map((g) => `${g.id}:${g.enchant}`).join();
    const s = setups.get(key) || { pulls: 0, from: r.ts };
    // the latest pull wins, so oils and sharpening stones are the last ones used
    setups.set(key, Object.assign(s, { ts: r.ts, boss: r.boss, pulls: s.pulls + 1, spec: r.spec, talents: r.talents, gear }));
  }
  const out = [...setups.values()].map((s) => {
    const counted = s.gear.filter((g) => g.id && g.slot !== 'shirt' && g.slot !== 'tabard');
    return {
      from: s.from,
      ts: s.ts,
      boss: s.boss,
      pulls: s.pulls,
      who: G.identify(s.spec, s.talents),
      gear: s.gear,
      level: counted.length ? counted.reduce((n, g) => n + g.level, 0) / counted.length : 0,
      enchanted: counted.filter((g) => g.enchant).length,
      missing: counted.filter((g) => g.missing).length,
      sets: G.setsWorn(s.gear),
      trees: G.talentTrees(s.spec, s.talents),
    };
  });
  const main = identity(db, ids, unit);
  const latest = out.map((s, i) => i).sort((a, b) => out[b].ts - out[a].ts);
  return { setups: out, pick: latest.find((i) => main && out[i].who && out[i].who.split === main.split) ?? latest[0], borrowed };
}

// One row per player for the chosen fights. A player's rate is measured over the fights they were in,
// so someone who joined one run of five is not marked down for the other four.
function players(db, mode, ids) {
  const fc = fightClause(ids);
  let rows;
  if (mode === 'damage') {
    rows = db
      .prepare(
        `SELECT a.id, a.name, SUM(e.amount) AS total, COUNT(*) AS lands, SUM(e.crit) AS crits, MAX(e.amount) AS top
         FROM ev e JOIN units u ON u.id = e.src JOIN units a ON a.id = COALESCE(u.owner, u.id)
         WHERE e.kind = 'dmg' AND ${fc} AND a.kind = 'Player'
         GROUP BY a.id ORDER BY total DESC`
      )
      .all();
  } else if (mode === 'healing') {
    rows = db
      .prepare(
        `SELECT a.id, a.name, SUM(e.amount - e.over) AS total, SUM(e.over) AS over, COUNT(*) AS lands,
                SUM(e.crit) AS crits, MAX(e.amount) AS top
         FROM ev e JOIN units u ON u.id = e.src JOIN units a ON a.id = COALESCE(u.owner, u.id)
         WHERE e.kind IN ('heal','absorb') AND ${fc} AND a.kind = 'Player'
         GROUP BY a.id ORDER BY total DESC`
      )
      .all();
  } else {
    rows = db
      .prepare(
        `SELECT a.id, a.name, SUM(e.amount) AS total, COUNT(*) AS lands, SUM(e.crit) AS crits, MAX(e.amount) AS top,
                (SELECT COUNT(*) FROM deaths e WHERE e.unit = a.id AND ${fc}) AS deaths
         FROM ev e JOIN units a ON a.id = e.dst
         WHERE e.kind = 'dmg' AND ${fc} AND a.kind = 'Player'
         GROUP BY a.id ORDER BY total DESC`
      )
      .all();
  }
  for (const r of rows) Object.assign(r, timePresent(db, ids, r.id), { who: identity(db, ids, r.id) });
  return { seconds: combatSeconds(db, ids), rows };
}

// Shared pieces of the per-spell breakdown.
// "Clean" = not partially blocked, resisted or absorbed, so hit sizes are comparable.
function spellSql(mode, fc) {
  const D = mode === 'healing' ? "e.kind IN ('heal','absorb')" : "e.kind = 'dmg'";
  const clean = mode === 'healing' ? '1' : 'e.blocked = 0 AND e.absorbed = 0 AND e.resisted <= 0';
  const cls = {
    hit: `${D} AND e.crit = 0 AND e.glance = 0 AND e.crush = 0`,
    crit: `${D} AND e.crit = 1`,
    glance: `${D} AND e.glance = 1 AND e.crit = 0`,
    crush: `${D} AND e.crush = 1 AND e.crit = 0`,
  };
  const cols = [];
  for (const [k, cond] of Object.entries(cls)) {
    cols.push(
      `SUM(${cond}) AS ${k}_n`,
      `SUM(CASE WHEN ${cond} THEN e.amount ELSE 0 END) AS ${k}_sum`,
      `SUM(${cond} AND ${clean}) AS ${k}_cn`,
      `SUM(CASE WHEN ${cond} AND ${clean} THEN e.amount ELSE 0 END) AS ${k}_csum`,
      `MIN(CASE WHEN ${cond} AND ${clean} THEN e.amount END) AS ${k}_min`,
      `MAX(CASE WHEN ${cond} AND ${clean} THEN e.amount END) AS ${k}_max`
    );
  }
  cols.push(
    `SUM(${D}) AS lands`,
    `SUM(CASE WHEN ${D} THEN e.amount ELSE 0 END) AS raw`,
    `SUM(CASE WHEN ${D} THEN e.over ELSE 0 END) AS over`,
    `SUM(${D} AND e.blocked > 0) AS pblock_n`,
    `SUM(CASE WHEN ${D} THEN e.blocked ELSE 0 END) AS pblock_amt`,
    `SUM(${D} AND e.resisted > 0) AS presist_n`,
    `SUM(CASE WHEN ${D} AND e.resisted > 0 THEN e.resisted ELSE 0 END) AS presist_amt`,
    `SUM(${D} AND e.absorbed > 0) AS pabsorb_n`,
    `SUM(CASE WHEN ${D} THEN e.absorbed ELSE 0 END) AS pabsorb_amt`,
    `SUM(e.kind = 'miss') AS misses`
  );
  for (const t of MISS_TYPES) cols.push(`SUM(e.kind = 'miss' AND e.miss = '${t}') AS miss_${t}`);
  const kinds = mode === 'healing' ? "e.kind IN ('heal','absorb')" : "e.kind IN ('dmg','miss')";
  return { cols: cols.join(',\n'), kinds, fc };
}

function shapeSpellRow(r, mode) {
  const part = (k) => ({
    n: r[k + '_n'] || 0,
    sum: r[k + '_sum'] || 0,
    cleanN: r[k + '_cn'] || 0,
    avg: r[k + '_cn'] ? r[k + '_csum'] / r[k + '_cn'] : null,
    min: r[k + '_min'],
    max: r[k + '_max'],
  });
  const miss = {};
  for (const t of MISS_TYPES) if (r['miss_' + t]) miss[t] = r['miss_' + t];
  const total = mode === 'healing' ? r.raw - r.over : r.raw;
  return {
    key: [r.spellId, r.dot ? 1 : 0, r.shield ? 1 : 0, r.who || ''].join('|'),
    who: r.who || null,
    spell: r.spell || 'Unknown',
    spellId: r.spellId,
    icon: G.spellIcon(r.spellId),
    school: r.school,
    dot: !!r.dot,
    shield: !!r.shield,
    swing: r.sub === 'swing' || r.sub === 'range',
    casts: null,
    lands: r.lands || 0,
    attempts: (r.lands || 0) + (r.misses || 0),
    hit: part('hit'),
    crit: part('crit'),
    glance: part('glance'),
    crush: part('crush'),
    partial: {
      blocked: { n: r.pblock_n || 0, amount: r.pblock_amt || 0 },
      resisted: { n: r.presist_n || 0, amount: r.presist_amt || 0 },
      absorbed: { n: r.pabsorb_n || 0, amount: r.pabsorb_amt || 0 },
    },
    miss,
    misses: r.misses || 0,
    raw: r.raw || 0,
    over: r.over || 0,
    total: total || 0,
  };
}

// Per-spell rows for one player, with the combat time of the chosen fights they were in.
//   damage / healing: grouped by (pet or guardian name, spell name, periodic)
//   taken:            grouped by (attacker name, spell name, periodic)
function spells(db, mode, ids, playerId) {
  const { cols, kinds, fc } = spellSql(mode, fightClause(ids));
  const pid = Number(playerId);
  let sql;
  if (mode === 'taken') {
    sql = `SELECT u.name AS who, s.name AS spell, (e.sub = 'periodic') AS dot, 0 AS shield, MIN(e.spell) AS spellId,
                  MAX(s.school) AS school, MIN(e.sub) AS sub, ${cols}
           FROM ev e JOIN units u ON u.id = e.src LEFT JOIN spells s ON s.id = e.spell
           WHERE ${kinds} AND ${fc} AND e.dst = ?
           GROUP BY who, e.spell, dot`;
  } else {
    sql = `SELECT CASE WHEN u.id <> ?1 THEN u.name END AS who, s.name AS spell, (e.sub = 'periodic') AS dot,
                  (e.kind = 'absorb') AS shield, MIN(e.spell) AS spellId, MAX(s.school) AS school, MIN(e.sub) AS sub, ${cols}
           FROM ev e JOIN units u ON u.id = e.src LEFT JOIN spells s ON s.id = e.spell
           WHERE ${kinds} AND ${fc} AND COALESCE(u.owner, u.id) = ?1
           GROUP BY who, e.spell, dot, shield`;
  }
  const rows = db.prepare(sql).all(pid).map((r) => shapeSpellRow(r, mode));

  if (mode !== 'taken') {
    const casts = db
      .prepare(
        `SELECT CASE WHEN u.id <> ?1 THEN u.name END AS who, s.name AS spell, COUNT(*) AS n
         FROM casts e JOIN units u ON u.id = e.src LEFT JOIN spells s ON s.id = e.spell
         WHERE ${fc} AND COALESCE(u.owner, u.id) = ?1
         GROUP BY who, s.name`
      )
      .all(pid);
    const byKey = new Map(casts.map((c) => [(c.who || '') + '|' + c.spell, c.n]));
    for (const r of rows) {
      if (r.dot || r.shield) continue;
      const n = byKey.get((r.who || '') + '|' + r.spell);
      if (n) r.casts = n;
    }
  }
  rows.sort((a, b) => b.total - a.total || b.attempts - a.attempts);
  return { seconds: timePresent(db, ids, pid).seconds, rows: rows.filter((r) => r.lands || r.misses) };
}

// Every landed amount for one spell row, for the distribution chart.
function hits(db, mode, ids, playerId, key) {
  const parts = String(key).split('|');
  const spellId = Number(parts[0]);
  const dot = parts[1] === '1';
  const shield = parts[2] === '1';
  const who = parts.slice(3).join('|');
  const fc = fightClause(ids);
  const pid = Number(playerId);
  const D = mode === 'healing' ? (shield ? "e.kind = 'absorb'" : "e.kind = 'heal'") : "e.kind = 'dmg'";
  const per = dot ? "e.sub = 'periodic'" : "e.sub <> 'periodic'";
  const actor =
    mode === 'taken'
      ? "e.dst = ?1 AND IFNULL(u.name,'') = ?2"
      : "COALESCE(u.owner, u.id) = ?1 AND (CASE WHEN u.id <> ?1 THEN u.name ELSE '' END) = ?2";
  const rows = db
    .prepare(
      `SELECT e.amount, e.crit, e.glance, e.crush, (e.blocked > 0 OR e.absorbed > 0 OR e.resisted > 0) AS partial
       FROM ev e JOIN units u ON u.id = e.src
       WHERE ${D} AND ${per} AND ${fc} AND ${actor} AND e.spell = ?3
       LIMIT 100000`
    )
    .all(pid, who, spellId);
  // compact: amount plus a class code (0 hit, 1 crit, 2 glancing, 3 crushing)
  return {
    amounts: rows.map((r) => r.amount),
    classes: rows.map((r) => (r.crit ? 1 : r.glance ? 2 : r.crush ? 3 : 0)),
    partial: rows.map((r) => (r.partial ? 1 : 0)),
  };
}

const STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1200];

// Amount per second over the chosen fights, laid end to end on a combat-time axis.
// Every death of a group member in the chosen fights, in order, with the blow that did it.
function deaths(db, ids) {
  const rows = db
    .prepare(
      `SELECT e.id, e.ts, e.fight, e.ts - f.start AS into_, e.unit, a.name, e.src, s.name AS killer, s.kind AS killerKind,
              e.spell AS spellId, p.name AS spell, p.school, e.amount, e.over, e.late
       FROM deaths e JOIN units a ON a.id = e.unit LEFT JOIN fights f ON f.id = e.fight
            LEFT JOIN units s ON s.id = e.src LEFT JOIN spells p ON p.id = e.spell
       WHERE ${ids === null ? '1' : fightClause(ids)} ORDER BY e.ts, e.id`
    )
    .all();
  const who = new Map();
  for (const r of rows) {
    const key = r.unit + '|' + r.fight;
    if (!who.has(key)) who.set(key, identity(db, r.fight === null ? null : [r.fight], r.unit));
    r.who = who.get(key);
    r.icon = r.spellId === null ? null : G.spellIcon(r.spellId);
  }
  return { rows };
}

const RECAP_MS = 30000;

// Everything that moved one player's health before a death, oldest first. `at` is seconds before the death,
// `hp` the health left after the event. Starts after their previous death, so two lives never mix.
function recap(db, id) {
  const d = db.prepare('SELECT * FROM deaths WHERE id = ?').get(id);
  if (!d) return { events: [] };
  const before = db.prepare('SELECT MAX(ts) AS t FROM deaths WHERE unit = ? AND ts < ?').get(d.unit, d.ts).t || 0;
  const events = db
    .prepare(
      `SELECT e.id, e.ts, e.kind, e.sub, e.spell AS spellId, p.name AS spell, p.school, s.name AS source, s.kind AS sourceKind,
              e.amount, e.over, e.absorbed, e.blocked, e.resisted, e.crit, e.hp, e.maxhp
       FROM ev e JOIN spells p ON p.id = e.spell JOIN units s ON s.id = e.src
       WHERE e.dst = ? AND e.ts > ? AND e.ts <= ? AND e.kind IN ('dmg','heal','absorb') ORDER BY e.ts, e.id`
    )
    .all(d.unit, Math.max(before, d.ts - RECAP_MS), d.ts);
  // nothing after the killing blow belongs to this life
  const end = events.findLastIndex((e) => e.kind === 'dmg' && e.hp === 0);
  if (end >= 0) events.length = end + 1;
  for (const e of events) {
    e.at = (d.ts - e.ts) / 1000;
    e.icon = G.spellIcon(e.spellId);
    e.over = Math.max(0, e.over);
    // health just before it landed
    e.from = e.hp === null ? null : e.kind === 'dmg' ? e.hp + e.amount - e.over : e.hp - (e.amount - e.over);
  }
  return { id, events };
}

function timeline(db, mode, ids, playerId) {
  const all = fights(db);
  const chosen = ids === null ? all : all.filter((f) => ids.includes(f.id));
  if (!chosen.length) return { step: 1, values: [], group: [], marks: [] };
  const totalSec = chosen.reduce((s, f) => s + f.duration / 1000, 0);
  const step = STEPS.find((s) => totalSec / s <= 160) || STEPS[STEPS.length - 1];
  const stepMs = step * 1000;
  const offset = new Map();
  const marks = [];
  let at = 0;
  for (const f of chosen) {
    offset.set(f.id, at);
    marks.push({ at, name: f.name, kind: f.kind });
    at += Math.max(1, Math.ceil(f.duration / stepMs));
  }
  const fc = fightClause(chosen.map((f) => f.id));
  const value = mode === 'healing' ? 'e.amount - e.over' : 'e.amount';
  const kinds = mode === 'healing' ? "e.kind IN ('heal','absorb')" : "e.kind = 'dmg'";
  const actor = mode === 'taken' ? 'e.dst' : 'COALESCE(u.owner, u.id)';
  const pid = playerId ? Number(playerId) : 0;
  const rows = db
    .prepare(
      `SELECT e.fight, (e.ts - f.start) / ${stepMs} AS b,
              SUM(${value}) AS grp, SUM(CASE WHEN ${actor} = ? THEN ${value} ELSE 0 END) AS mine
       FROM ev e JOIN fights f ON f.id = e.fight JOIN units u ON u.id = e.src
            JOIN units a ON a.id = ${actor}
       WHERE ${kinds} AND ${fc} AND a.kind = 'Player'
       GROUP BY e.fight, b`
    )
    .all(pid);
  const values = new Array(at).fill(0);
  const group = new Array(at).fill(0);
  for (const r of rows) {
    const i = offset.get(r.fight) + r.b;
    if (i >= 0 && i < at) {
      group[i] += r.grp / step;
      values[i] += r.mine / step;
    }
  }
  return { step, values: pid ? values : group, group, marks };
}

module.exports = { MODES, MISS_TYPES, meta, fights, runs, summary, character, players, spells, hits, deaths, recap, timeline };

},
  };

  const BASE = new URL('./', document.currentScript.src).href;
  const API = BASE + 'api/';
  const at = (rel) => new URL(rel, BASE).href;
  const realFetch = window.fetch.bind(window);
  const RealEventSource = window.EventSource;

  // ---- require, fs and path for the wrapped modules -------------------------------------------

  const files = new Map(); // the few files the modules read, by path
  function normalize(p) {
    const out = [];
    for (const part of String(p).replace(/\\/g, '/').split('/')) {
      if (part === '' || part === '.') continue;
      if (part === '..') out.pop();
      else out.push(part);
    }
    return '/' + out.join('/');
  }
  const missing = (p) => Object.assign(new Error('ENOENT: no such file or directory, ' + p), { code: 'ENOENT' });
  const fsShim = {
    readFileSync(p) {
      const k = normalize(p);
      if (!files.has(k)) throw missing(k);
      return files.get(k);
    },
    // gamedata.js asks which icons exist by listing the icons folder: the answer is what was shipped
    readdirSync(p) {
      if (normalize(p) !== '/public/icons') throw missing(normalize(p));
      return CONFIG.icons.map((id) => id + '.png');
    },
  };
  const pathShim = { join: (...parts) => normalize(parts.join('/')) };

  const loaded = {};
  function requireShim(name) {
    const bare = String(name).replace(/^node:/, '');
    if (bare === 'fs') return fsShim;
    if (bare === 'path') return pathShim;
    const key = bare.replace(/^\.\//, '').replace(/\.js$/, '');
    if (!Object.hasOwn(SOURCES, key)) throw new Error('This build has no module ' + name);
    if (!loaded[key]) {
      const module = (loaded[key] = { exports: {} });
      SOURCES[key].call(module.exports, module, module.exports, requireShim, '/src');
    }
    return loaded[key].exports;
  }

  // ---- sql.js made to look like node:sqlite's DatabaseSync --------------------------------------
  // queries.js uses db.prepare(sql).all(...params) and .get(...params) with positional values only.

  function adapt(sqlDb) {
    const run = (sql, params, first) => {
      const st = sqlDb.prepare(sql);
      try {
        if (params.length) st.bind(params);
        if (first) return st.step() ? st.getAsObject() : undefined;
        const rows = [];
        while (st.step()) rows.push(st.getAsObject());
        return rows;
      } finally {
        st.free();
      }
    };
    return {
      prepare: (sql) => ({ all: (...params) => run(sql, params, false), get: (...params) => run(sql, params, true) }),
      close: () => sqlDb.close(),
    };
  }

  function loadScript(src, integrity) {
    return new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = src;
      s.integrity = integrity;
      s.crossOrigin = 'anonymous';
      s.onload = ok;
      s.onerror = () => no(new Error('the database engine did not load from ' + new URL(src).host));
      document.head.append(s);
    });
  }

  async function loadSql() {
    const wasm = realFetch(CONFIG.sqljs.wasm, { integrity: CONFIG.sqljs.wasmIntegrity }).then((r) => {
      if (!r.ok) throw new Error('the database engine did not load from ' + new URL(CONFIG.sqljs.wasm).host);
      return r.arrayBuffer();
    });
    const [wasmBinary] = await Promise.all([wasm, loadScript(CONFIG.sqljs.js, CONFIG.sqljs.jsIntegrity)]);
    return window.initSqlJs({ wasmBinary });
  }

  // ---- the raid nights ------------------------------------------------------------------------

  let Q = null; // the viewer's queries.js
  let nights = []; // newest first: { name, size, mtime, summary, file, gz, bytes }
  let session = null; // { night, status: 'loading' | 'ready', db, got, rev }
  let loadError = null;
  let opening = 0;
  let stop = null;
  const opened = new Map(); // night name -> database, kept so going back to a night is instant
  const answers = new Map(); // night name + request -> JSON text: a finished night never changes
  const streams = new Set();

  function broadcast(type) {
    const data = JSON.stringify({ type, rev: session ? session.rev : 0 });
    for (const s of streams) s.emit(data);
  }

  const megabytes = (n) => (n / 1e6).toFixed(1) + ' MB';
  const dayOf = (night) =>
    new Date(night.summary.start).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' });

  async function download(night, onProgress, signal) {
    const chunks = [];
    let status = 0;
    try {
      const r = await realFetch(at(night.file), { signal });
      status = r.ok ? 0 : r.status;
      if (r.ok) {
        const reader = r.body.getReader();
        let got = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
          got += value.length;
          onProgress(got);
        }
      }
    } catch (e) {
      throw new Error('the download did not finish');
    }
    if (status) throw new Error('the download answered ' + status);
    let blob = new Blob(chunks);
    // Some hosts unpack a .gz file on the way; only unpack what still starts as gzip.
    const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
    if (head[0] === 0x1f && head[1] === 0x8b) {
      if (typeof DecompressionStream !== 'function') throw new Error('this browser is too old to unpack it');
      blob = await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).blob();
    }
    return new Uint8Array(await blob.arrayBuffer());
  }

  async function openNight(name) {
    const night = nights.find((n) => n.name === name);
    const mine = ++opening;
    if (stop) stop.abort();
    stop = new AbortController();
    loadError = null;
    const s = (session = { night, status: 'loading', db: null, got: 0, rev: 0 });
    broadcast('loading');
    try {
      let db = opened.get(name);
      if (!db) {
        let last = 0;
        const progress = (got) => {
          s.got = got;
          s.rev++;
          if (mine === opening && Date.now() - last > 400) {
            // a little slower than the page's own wait before it redraws, so every step is drawn
            last = Date.now();
            broadcast('progress');
          }
        };
        const [SQL, bytes] = await Promise.all([sql, download(night, progress, stop.signal)]);
        if (mine !== opening) return;
        db = adapt(new SQL.Database(bytes));
        opened.set(name, db);
      }
      s.db = db;
      s.status = 'ready';
      s.rev++;
    } catch (e) {
      if (mine !== opening) return; // another night was chosen meanwhile
      loadError = `We could not load the raid night of ${dayOf(night)}: ${e.message}. Please reload the page to try again.`;
    }
    broadcast('update');
  }

  // ---- the answers the local server gives -------------------------------------------------------

  function parseFights(v) {
    if (!v || v === 'all') return null;
    return v.split(',').map(Number).filter(Number.isInteger);
  }

  // Same shape as the local server's state, for a visitor: nobody is "you", nothing follows a live
  // log, and no folder of the machine that logged it is named.
  function stateBody() {
    const body = {
      logs: nights.map((n) => ({ name: n.name, size: n.size, mtime: n.mtime, summary: n.summary })),
      follow: false,
      error: loadError,
      log: null,
      fights: [],
      runs: [],
      me: null,
      header: null,
      diagnostics: null,
    };
    const s = session;
    if (!s) return body;
    if (s.status === 'loading') {
      if (loadError) return body;
      body.log = { name: s.night.name, size: s.night.gz, offset: Math.min(s.got, s.night.gz), status: 'loading', fromCache: false, lastGrowth: 0, rev: s.rev };
      body.notice = `We are loading the raid night of ${dayOf(s.night)}. It is a ${megabytes(s.night.gz)} download, so it should only take a moment.`;
      return body;
    }
    body.log = { name: s.night.name, size: s.night.size, offset: s.night.size, status: 'ready', fromCache: true, lastGrowth: 0, rev: s.rev };
    try {
      const m = Q.meta(s.db);
      body.header = m.header ? JSON.parse(m.header) : null;
      body.diagnostics = m.diagnostics ? JSON.parse(m.diagnostics) : null;
      body.fights = Q.fights(s.db);
      body.runs = Q.runs(body.fights);
    } catch (e) {
      body.error = body.error || e.message;
    }
    return body;
  }

  function query(p, q) {
    const s = session;
    if (!s || !s.db) return { rows: [], seconds: 0, empty: true };
    const mode = Q.MODES.has(q.get('mode')) ? q.get('mode') : 'damage';
    const ids = parseFights(q.get('fights'));
    const player = Number(q.get('player')) || 0;
    if (p === 'players') return Q.players(s.db, mode, ids);
    if (p === 'spells') return Q.spells(s.db, mode, ids, player);
    if (p === 'hits') return Q.hits(s.db, mode, ids, player, q.get('key') || '');
    if (p === 'deaths') return Q.deaths(s.db, ids);
    if (p === 'recap') return Q.recap(s.db, Number(q.get('id')) || 0);
    if (p === 'character') return Q.character(s.db, ids, player);
    if (p === 'timeline') return Q.timeline(s.db, mode, ids, player);
    return undefined;
  }

  // Returns [status, JSON text].
  async function answer(method, url, init) {
    const p = url.pathname.slice(new URL(API).pathname.length);
    const q = url.searchParams;
    await ready.catch(() => {});
    if (method === 'GET' && p === 'state') return [200, JSON.stringify(stateBody())];
    if (method === 'POST' && p === 'open') {
      const { name } = JSON.parse((init && init.body) || '{}');
      if (typeof name !== 'string' || !nights.some((n) => n.name === name)) return [404, JSON.stringify({ error: 'no such log' })];
      openNight(name);
      return [200, JSON.stringify({ ok: true })];
    }
    if (method === 'POST' && p === 'follow') return [200, JSON.stringify({ follow: false })];
    if (method === 'GET') {
      await new Promise((r) => setTimeout(r)); // let the page draw before a long query
      const s = session;
      const key = s && s.db ? s.night.name + ' ' + p + '?' + q : null;
      if (key && answers.has(key)) return [200, answers.get(key)];
      const body = query(p, q);
      if (body !== undefined) {
        const text = JSON.stringify(body);
        if (key) {
          if (answers.size > 400) answers.clear();
          answers.set(key, text);
        }
        return [200, text];
      }
    }
    return [404, JSON.stringify({ error: 'not found' })];
  }

  // ---- stand-ins for the two ways the page talks to its server ---------------------------------

  window.fetch = function (input, init) {
    const href = new URL(typeof input === 'string' || input instanceof URL ? input : input.url, document.baseURI).href;
    if (!href.startsWith(API)) return realFetch(input, init);
    const method = ((init && init.method) || (typeof input === 'object' && !(input instanceof URL) && input.method) || 'GET').toUpperCase();
    return answer(method, new URL(href), init)
      .catch((e) => [500, JSON.stringify({ error: e.message })])
      .then(([status, text]) => new Response(text, { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } }));
  };

  class LocalStream extends EventTarget {
    constructor(url) {
      super();
      this.url = url;
      this.readyState = 1;
      this.onmessage = null;
      this.onerror = null;
      this.onopen = null;
      streams.add(this);
    }
    emit(data) {
      setTimeout(() => {
        if (this.readyState !== 1) return;
        const e = new MessageEvent('message', { data });
        if (typeof this.onmessage === 'function') this.onmessage(e);
        this.dispatchEvent(e);
      });
    }
    close() {
      this.readyState = 2;
      streams.delete(this);
    }
  }
  window.EventSource = function (url, init) {
    const href = new URL(url, document.baseURI).href;
    return href === API + 'stream' ? new LocalStream(href) : new RealEventSource(url, init);
  };

  // ---- start ------------------------------------------------------------------------------------

  const text = async (rel) => {
    const r = await realFetch(at(rel));
    if (!r.ok) throw new Error(`${rel} answered ${r.status}`);
    return r.text();
  };
  const sql = loadSql();
  sql.catch(() => {}); // reported when a night is opened
  const ready = (async () => {
    const [list, gamedata] = await Promise.all([text(CONFIG.nights), text(CONFIG.gamedata)]);
    files.set('/src/gamedata.json', gamedata);
    nights = JSON.parse(list).nights;
    Q = requireShim('./queries');
  })();
  ready.then(
    () => openNight(nights[0].name), // the newest night
    (e) => {
      loadError = `We could not load the list of raid nights: ${e.message}. Please reload the page to try again.`;
      broadcast('update');
    }
  );
})();
