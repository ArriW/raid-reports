import { histogram, timeline, CLASSES, clock } from './charts.js';

// ---- tiny helpers --------------------------------------------------------------

const $ = (id) => document.getElementById(id);

function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
  }
  for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) e.append(kid);
  return e;
}

const int = (v) => (v === null || v === undefined ? '' : Math.round(v).toLocaleString('en-US'));
const dec1 = (v) => (Number.isFinite(v) ? v.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '');
const pct = (n, d) => (d > 0 ? ((100 * n) / d).toFixed(1) + '%' : '');
const ratio = (n, d) => (d > 0 ? n / d : -1);
// Forever names arrive as First-Surname-RealmType-Region; other versions as Name-Realm.
function short(name) {
  if (!name) return 'Unknown';
  const p = name.split('-');
  return p.length >= 4 ? p[0] + ' ' + p[1] : p[0];
}
const mb = (bytes) => (bytes / 1e6).toFixed(1) + ' MB';

async function api(path, params) {
  const qs = params ? '?' + new URLSearchParams(params) : '';
  const r = await fetch(path + qs, { cache: 'no-store' });
  return r.json();
}
async function post(path, body) {
  const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return r.json();
}

// ---- state -----------------------------------------------------------------------

const MODES = {
  damage: { tab: 'Damage done', amount: 'Damage', rate: 'DPS', landed: 'Hits', unit: 'damage per second', one: 'hit' },
  healing: { tab: 'Healing', amount: 'Healing', rate: 'HPS', landed: 'Heals', unit: 'healing per second', one: 'heal' },
  taken: { tab: 'Damage taken', amount: 'Taken', rate: 'DTPS', landed: 'Hits', unit: 'damage taken per second', one: 'hit' },
};
const DEATHS = 'deaths'; // the fourth tab: not a meter, so it has its own view
const MISS_LABEL = {
  MISS: 'Missed',
  DODGE: 'Dodged',
  PARRY: 'Parried',
  BLOCK: 'Blocked in full',
  RESIST: 'Resisted in full',
  ABSORB: 'Absorbed in full',
  IMMUNE: 'Immune',
  EVADE: 'Evaded',
  DEFLECT: 'Deflected',
  REFLECT: 'Reflected',
};

const S = {
  mode: 'damage',
  deaths: null,
  death: null, // the death whose last seconds are shown
  deathsOf: 'all', // all, me, or the killing blow to look for
  recap: null,
  recapLong: false,
  filter: { kind: 'all', place: '', text: '' }, // what the fight list shows
  fights: 'all', // 'all' that is shown, or a Set of fight ids picked from it
  run: null, // the run whose header was clicked
  open: new Set(), // runs with their trash unfolded
  listed: [], // fight ids in the order on screen
  logText: '',
  logKind: 'all',
  anchor: null,
  player: null,
  spellKey: null,
  view: 'spells', // what the player card shows: spells, gear or talents
  setup: null, // the gear and talent setup picked by hand, by its time
  follow: false,
  sort: { deaths: { key: 'ts', dir: 1 }, players: { key: 'total', dir: -1 }, spells: { key: 'total', dir: -1 } },
  srv: null,
  players: null,
  spells: null,
  char: null,
  tl: null,
  hits: null,
  showAll: false,
  showAllPlayers: false,
  token: 0,
};

const chosenFights = () => (S.fights === 'all' ? shownFights() : S.srv.fights.filter((f) => S.fights.has(f.id)));
const fightsParam = () => (S.fights === 'all' && !filtered() ? 'all' : chosenFights().map((f) => f.id).join(',') || 'none');

// ---- generic sortable table ------------------------------------------------------

// cols: [{ key, label, title, val(row), cell(row), cls }]
function table(host, cols, rows, opt) {
  const sort = opt.sort;
  const col = cols.find((c) => c.key === sort.key) || cols[0];
  const sorted = rows.slice().sort((a, b) => {
    const x = col.val(a);
    const y = col.val(b);
    if (typeof x === 'string' || typeof y === 'string') return sort.dir * String(x).localeCompare(String(y));
    return sort.dir * ((x ?? -1) - (y ?? -1));
  });
  const head = h(
    'tr',
    null,
    cols.map((c) =>
      h('th', {
        class: (c.key === sort.key ? 'sorted' + (sort.dir > 0 ? ' asc' : '') : '') || null,
        title: c.title,
        text: c.label,
        onclick: () => {
          if (sort.key === c.key) sort.dir = -sort.dir;
          else {
            sort.key = c.key;
            sort.dir = c.text ? 1 : -1;
          }
          opt.rerender();
        },
      })
    )
  );
  const hidden = opt.limit && sorted.length > opt.limit + 5 ? sorted.length - opt.limit : 0;
  const body = (hidden ? sorted.slice(0, opt.limit) : sorted).map((r) => {
    const key = opt.rowKey ? opt.rowKey(r) : null;
    return h(
      'tr',
      {
        class: [opt.onRow ? 'click' : '', key !== null && key === opt.selected ? 'on' : ''].join(' ').trim() || null,
        onclick: opt.onRow ? () => opt.onRow(r) : null,
      },
      cols.map((c) => {
        const v = c.cell(r);
        const td = h('td', { class: c.cls || null });
        if (v instanceof Node) td.append(v);
        else td.textContent = v === null || v === undefined || v === '' ? '' : v;
        if (td.textContent === '') td.append(h('span', { class: 'dim', text: '-' }));
        return td;
      })
    );
  });
  const t = h('table', null, h('thead', null, head), h('tbody', null, body));
  if (opt.foot) t.append(h('tfoot', null, h('tr', null, opt.foot.map((v) => h('td', { text: v ?? '' })))));
  host.replaceChildren(t);
  if (hidden) host.append(h('button', { type: 'button', class: 'more', text: `Show ${hidden} more rows`, onclick: opt.onShowAll }));
}

// Share of the total, a bar against the biggest row, and the amount.
function barCell(value, total, max, color) {
  return h(
    'span',
    { class: 'meter' },
    h('span', { class: 'pct', text: pct(value, total) }),
    h('span', { class: 'track' }, h('span', { class: 'fill', style: `width:${max > 0 ? (100 * value) / max : 0}%;background:${color}` })),
    h('span', { class: 'amt', text: int(value) })
  );
}

// ---- classes, specs and icons ----------------------------------------------------

// A game icon by its file id; a plain tile when there is none.
function icon(id, opt = {}) {
  const cls = 'icon' + (opt.big ? ' big' : '');
  const style = opt.edge ? `border-color:${opt.edge}` : null;
  return id
    ? h('img', { class: cls, style, src: `icons/${id}.png`, alt: '', title: opt.title, loading: 'lazy' })
    : h('span', { class: cls + ' none', style, title: opt.title });
}
const classColor = (who) => (who ? `var(--class-${who.cls})` : 'var(--class-none)');
const nameColor = (who) => (who ? `var(--name-${who.cls})` : 'var(--text)');
const specText = (who) => (who ? [who.spec, who.className].filter(Boolean).join(' ') : 'Class not known');
function specTitle(who) {
  if (!who) return 'The log has no boss pull or class spell that shows this class';
  if (!who.spec) return `${who.className}. Talents show up at the first boss pull.`;
  return `${specText(who)} ${who.split}` + (who.also && who.also.length ? `. Also pulled as ${who.also.join(', ')}` : '');
}
const whoIcon = (who, opt) => icon(who && (who.specIcon || who.classIcon), { title: specTitle(who), ...opt });

// Spell school as the log writes it: a bit mask, so mixed schools take their highest named part.
const SCHOOLS = [
  [64, 'arcane'],
  [32, 'shadow'],
  [16, 'frost'],
  [8, 'nature'],
  [4, 'fire'],
  [2, 'holy'],
  [1, 'physical'],
];
function schoolColor(mask) {
  const s = SCHOOLS.find(([bit]) => mask & bit);
  return `var(--school-${s ? s[1] : 'physical'})`;
}
const playerRow = () => (S.players && S.players.rows ? S.players.rows.find((r) => r.id === S.player) : null);

// ---- header ----------------------------------------------------------------------

function renderHeader() {
  const srv = S.srv;
  renderLogButton();
  if (!$('logPanel').hidden) renderLogPanel();
  S.follow = srv.follow;
  $('followBtn').setAttribute('aria-pressed', String(S.follow));

  let status = '';
  if (srv.log) {
    if (srv.log.status === 'loading') status = `Reading ${Math.round((100 * srv.log.offset) / Math.max(1, srv.log.size))}%`;
    else if (srv.log.lastGrowth && Date.now() - srv.log.lastGrowth < 20000 && !srv.log.fromCache && srv.log.rev > 1 && S.follow) status = 'New lines just arrived';
    else if (S.follow) status = 'Waiting for the game to write';
  }
  $('logStatus').textContent = status;

  const tabs = $('modeTabs');
  tabs.replaceChildren(
    ...[...Object.entries(MODES).map(([k, m]) => [k, m.tab]), [DEATHS, 'Deaths']].map(([k, text]) =>
      h('button', {
        type: 'button',
        'aria-selected': String(S.mode === k),
        text,
        onclick: () => {
          if (k === DEATHS || S.mode === DEATHS) S.players = null;
          S.mode = k;
          S.spellKey = null;
          renderHeader();
          refreshViews();
        },
      })
    )
  );

  const d = srv.diagnostics;
  const diag = $('diag');
  if (!d) {
    $('diagSummary').textContent = 'Log check';
    $('diagBody').replaceChildren(h('p', { text: 'No log loaded.' }));
    return;
  }
  const bad = d.errorCount > 0 || d.warnings.length > 0;
  diag.classList.toggle('warn', bad);
  $('diagSummary').textContent = `Log check: ${int(d.lines)} lines, ${int(d.errorCount)} not understood`;
  const hd = srv.header || {};
  const ignored = Object.entries(d.ignored).sort((a, b) => b[1] - a[1]);
  $('diagBody').replaceChildren(
    h(
      'dl',
      null,
      h('dt', { text: 'Game build' }),
      h('dd', { text: `${hd.build || 'unknown'} (log version ${hd.version ?? '?'})` }),
      h('dt', { text: 'Advanced logging' }),
      h('dd', { text: hd.advanced ? 'On' : 'Off' }),
      h('dt', { text: 'Lines read' }),
      h('dd', { text: int(d.lines) }),
      h('dt', { text: 'Hits, heals and misses kept' }),
      h('dd', { text: int(d.stored) }),
      h('dt', { text: 'Lines not understood' }),
      h('dd', { text: int(d.errorCount) })
    ),
    d.warnings.map((w) => h('p', { text: w })),
    d.errors.map((e) => h('p', null, h('b', { text: e.why + ': ' }), h('code', { text: e.line }))),
    h('p', { text: 'Event types read but not used by any view: ' + (ignored.map(([k, v]) => `${k} ${int(v)}`).join(', ') || 'none') })
  );
}

// ---- log picker ------------------------------------------------------------------

const day0 = (ts) => Math.floor(ts / 864e5);
// Log times are the PC's own clock stored as if UTC, so "now" is shifted the same way.
const today = () => day0(Date.now() - new Date().getTimezoneOffset() * 6e4);
const dateText = (ts, opt) => new Date(ts).toLocaleDateString('en-US', { timeZone: 'UTC', ...opt });
function dayName(ts, long) {
  const ago = today() - day0(ts);
  const date = dateText(ts, long ? { weekday: 'long', month: 'long', day: 'numeric' } : { weekday: 'short', month: 'short', day: 'numeric' });
  return ago === 0 ? (long ? `Today, ${date}` : 'Today') : ago === 1 ? (long ? `Yesterday, ${date}` : 'Yesterday') : date;
}
const clock12 = (ts) => new Date(ts).toLocaleTimeString('en-US', { timeZone: 'UTC', hour: 'numeric', minute: '2-digit' });
const count = (n, one, many) => `${int(n)} ${n === 1 ? one : many || one + 's'}`;

// Until a log has been read, its file name at least says when it started.
function startOf(l) {
  if (l.summary && l.summary.start) return l.summary.start;
  const m = /(\d\d)(\d\d)(\d\d)_(\d\d)(\d\d)(\d\d)/.exec(l.name);
  return m ? Date.UTC(2000 + +m[3], m[1] - 1, +m[2], +m[4], +m[5], +m[6]) : l.mtime - new Date().getTimezoneOffset() * 6e4;
}
function placesText(sum) {
  const inside = sum.places.filter((p) => p.kind !== 'world');
  return (inside.length ? inside : sum.places).map((p) => p.name + (p.runs > 1 && p.kind !== 'world' ? ` ×${p.runs}` : '')).join(', ');
}
const logTitle = (l) => (!l.summary ? 'Not read yet' : l.summary.empty ? 'No fights' : l.summary.error ? 'Could not be read' : placesText(l.summary));

function scoreTags(kills, wipes) {
  return h(
    'span',
    { class: 'score' },
    kills ? h('span', { class: 'tag kill', text: count(kills, 'kill') }) : null,
    wipes ? h('span', { class: 'tag wipe', text: count(wipes, 'wipe') }) : null
  );
}

function renderLogButton() {
  const cur = S.srv.log && S.srv.logs.find((l) => l.name === S.srv.log.name);
  $('logBtn').replaceChildren(
    ...(cur
      ? [h('span', { class: 'when', text: `${dayName(startOf(cur))} ${clock12(startOf(cur))}` }), h('span', { class: 'where', text: cur.summary ? logTitle(cur) : 'Reading' })]
      : [h('span', { class: 'where', text: S.srv.logs.length ? 'Choose a log' : 'No logs found' })])
  );
  $('logBtn').title = cur ? `${logTitle(cur)}\n${cur.name}, ${mb(cur.size)}` : '';
}

function matchingLogs() {
  const words = S.logText.toLowerCase().split(/\s+/).filter(Boolean);
  return S.srv.logs
    .filter((l) => !(l.summary && l.summary.empty))
    .map((l) => {
      const sum = l.summary && l.summary.places ? l.summary : { places: [], bosses: [], specs: [] };
      const start = startOf(l);
      const about = [dayName(start, true), dayName(start), dateText(start, { month: 'numeric', day: 'numeric' }), ...sum.places.map((p) => p.name), ...sum.specs]
        .join(' ')
        .toLowerCase();
      const parts = about.split(/[\s,]+/);
      const says = (w) => (/^[\d/]+$/.test(w) ? parts.includes(w) : about.includes(w)); // "3" is the 3rd, not the 13th
      const bosses = words.length ? sum.bosses.filter((b) => words.some((w) => b.name.toLowerCase().includes(w))) : [];
      const hit = words.every((w) => says(w) || bosses.some((b) => b.name.toLowerCase().includes(w)));
      const kindOk = S.logKind === 'all' || sum.places.some((p) => p.kind === S.logKind);
      return hit && kindOk ? { log: l, start, sum, bosses } : null;
    })
    .filter(Boolean)
    .sort((a, b) => b.start - a.start);
}

function renderLogPanel() {
  $('logKinds').replaceChildren(
    ...[
      ['all', 'All'],
      ['raid', 'Raids'],
      ['dungeon', 'Dungeons'],
    ].map(([k, text]) =>
      h('button', {
        type: 'button',
        'aria-pressed': String(S.logKind === k),
        text,
        onclick: () => {
          S.logKind = k;
          renderLogPanel();
        },
      })
    )
  );
  const found = matchingLogs();
  const nodes = [];
  let day = null;
  for (const { log, start, sum, bosses } of found) {
    if (day0(start) !== day) {
      day = day0(start);
      nodes.push(h('div', { class: 'day', text: dayName(start, true) }));
    }
    const cur = S.srv.log && S.srv.log.name === log.name;
    const times = sum.end ? `${clock12(start)} to ${clock12(sum.end)}` : clock12(start);
    nodes.push(
      h(
        'button',
        { type: 'button', class: 'log' + (cur ? ' on' : ''), title: `${log.name}, ${mb(log.size)}`, onclick: () => chooseLog(log.name) },
        h('span', { class: 'ttl', text: logTitle(log) }),
        scoreTags(sum.kills, sum.wipes),
        h('span', { class: 'sub', text: [times, sum.specs.join(', ')].filter(Boolean).join(' · ') }),
        bosses.length
          ? h(
              'span',
              { class: 'bosses' },
              bosses.map((b) => h('span', null, b.name, scoreTags(b.kills, b.wipes)))
            )
          : null
      )
    );
  }
  if (!found.length) nodes.push(h('div', { class: 'empty', text: 'No log matches that.' }));
  const empty = S.srv.logs.filter((l) => l.summary && l.summary.empty).length;
  const unread = S.srv.logs.filter((l) => !l.summary).length;
  const notes = [unread ? `Still reading ${count(unread, 'log')}.` : '', empty ? `${count(empty, 'log')} with no fights left out.` : ''].filter(Boolean);
  if (notes.length) nodes.push(h('div', { class: 'foot', text: notes.join(' ') }));
  const list = $('logList');
  const keep = list.scrollTop;
  list.replaceChildren(...nodes);
  list.scrollTop = keep;
}

function openPicker(on) {
  $('logPanel').hidden = !on;
  $('logBtn').setAttribute('aria-expanded', String(on));
  if (!on) return;
  S.logText = $('logSearch').value = '';
  renderLogPanel();
  $('logSearch').focus();
}

async function chooseLog(name) {
  openPicker(false);
  if (!S.srv.log || S.srv.log.name !== name) await post('api/open', { name });
}

// ---- fight list ------------------------------------------------------------------

const KINDS = [
  ['all', 'All', 'fight', () => true],
  ['boss', 'Bosses', 'boss pull', (f) => f.kind === 'boss'],
  ['kill', 'Kills', 'kill', (f) => f.kind === 'boss' && !!f.success],
  ['wipe', 'Wipes', 'wipe', (f) => f.kind === 'boss' && !f.success],
  ['trash', 'Trash', 'trash pull', (f) => f.kind !== 'boss'],
];
const kindRow = () => KINDS.find((k) => k[0] === S.filter.kind);
const filtered = () => S.filter.kind !== 'all' || S.filter.place !== '' || S.filter.text.trim() !== '';

// Everything the place and search filters let through, before the kind of fight is applied.
function inPlace() {
  const text = S.filter.text.trim().toLowerCase();
  return S.srv.fights.filter(
    (f) => (!S.filter.place || f.place === S.filter.place) && (!text || f.name.toLowerCase().includes(text) || (f.foes || '').toLowerCase().includes(text))
  );
}
const shownFights = () => inPlace().filter(kindRow()[3]);

// The filters are the selection: the numbers on the right always match the list.
function setFilter(change) {
  Object.assign(S.filter, change);
  setFights('all');
}

function clearFilter() {
  $('fightSearch').value = '';
  setFilter({ kind: 'all', place: '', text: '' });
}

function setFights(sel, anchor, run) {
  S.fights = sel;
  S.anchor = anchor ?? null;
  S.run = run ?? null;
  S.setup = null;
  S.spellKey = null;
  if (S.follow) setFollow(false);
  renderSidebar();
  refreshViews();
}

const runName = (r) => r.place + (r.of > 1 && r.kind !== 'world' ? `, run ${r.no}` : '');

function renderFilters() {
  const places = new Map();
  for (const r of S.srv.runs) places.set(r.place, (places.get(r.place) || 0) + 1);
  const sel = $('placeSelect');
  sel.hidden = places.size < 2;
  if (document.activeElement !== sel)
    sel.replaceChildren(
      h('option', { value: '', text: 'Everywhere', selected: !S.filter.place }),
      ...[...places].map(([p, n]) => h('option', { value: p, selected: S.filter.place === p, text: p + (n > 1 ? ` (${n} runs)` : '') }))
    );
  const pool = inPlace();
  $('kindChips').replaceChildren(
    ...KINDS.map(([k, label, , test]) => {
      const n = pool.filter(test).length;
      return h(
        'button',
        { type: 'button', 'aria-pressed': String(S.filter.kind === k), disabled: !n && S.filter.kind !== k, onclick: () => setFilter({ kind: k }) },
        label + ' ',
        h('small', { text: int(n) })
      );
    })
  );
  const f = $('found');
  f.hidden = !filtered();
  if (!f.hidden)
    f.replaceChildren(h('span', { text: `Showing ${int(shownFights().length)} of ${int(S.srv.fights.length)}` }), h('button', { type: 'button', text: 'Clear', onclick: clearFilter }));
}

function fightRow(f) {
  const on = S.fights !== 'all' && S.fights.has(f.id);
  S.listed.push(f.id);
  return h(
    'div',
    {
      class: ['fight', f.kind === 'boss' ? 'boss' : '', on ? 'on' : ''].join(' ').trim(),
      role: 'button',
      tabindex: 0,
      onclick: (e) => clickFight(f.id, e),
      onkeydown: (e) => {
        if (e.key === 'Enter') clickFight(f.id, e);
      },
    },
    h('span', { class: 't', title: clock12(f.start), text: clock12(f.start).replace(/\s[AP]M/, '') }),
    h('span', { class: 'n', title: f.name, text: f.name }),
    f.kind === 'boss' ? h('span', { class: 'tag ' + (f.success ? 'kill' : 'wipe'), text: f.success ? 'Kill' : 'Wipe' }) : h('span'),
    h('span', { class: 'd', text: clock(f.duration / 1000) })
  );
}

function renderSidebar() {
  renderFilters();
  const list = $('fightList');
  const keepScroll = list.scrollTop;
  S.listed = [];
  if (!S.srv.fights.length) {
    list.replaceChildren(h('div', { class: 'empty', text: 'No fights in this log yet.' }));
    return;
  }
  const shown = new Map(shownFights().map((f) => [f.id, f]));
  if (!shown.size) {
    list.replaceChildren(h('div', { class: 'empty', text: 'No fight matches these filters.' }));
    return;
  }
  const nodes = [];
  for (const r of S.srv.runs) {
    const fights = r.fights.filter((i) => shown.has(i)).map((i) => shown.get(i));
    if (!fights.length) continue;
    const pick = () => setFights(new Set(fights.map((f) => f.id)), null, r.id);
    nodes.push(
      h(
        'div',
        {
          class: 'run' + (S.run === r.id ? ' on' : ''),
          role: 'button',
          tabindex: 0,
          title: filtered() ? 'Show the matching fights of this run' : 'Show the whole run',
          onclick: pick,
          onkeydown: (e) => {
            if (e.key === 'Enter') pick();
          },
        },
        h('span', { class: 'ttl', text: runName(r) }),
        scoreTags(r.kills, r.wipes),
        h('span', { class: 'sub', text: `${clock12(r.start)} · ${count(Math.max(1, Math.round((r.end - r.start) / 6e4)), 'minute')}` })
      )
    );
    // Bosses are what you look for, so trash stays folded unless it is what you asked for.
    const trash = fights.filter((f) => f.kind !== 'boss');
    const fold = trash.length > 0 && S.filter.kind === 'all' && !S.filter.text.trim();
    const open = !fold || S.open.has(r.id) || (S.fights !== 'all' && S.run === null && trash.some((f) => S.fights.has(f.id)));
    for (const f of fights) if (open || f.kind === 'boss') nodes.push(fightRow(f));
    if (fold)
      nodes.push(
        h('button', {
          type: 'button',
          class: 'fold',
          text: open ? 'Hide trash' : `Show ${count(trash.length, 'trash pull')}`,
          onclick: () => {
            if (open) S.open.delete(r.id);
            else S.open.add(r.id);
            renderSidebar();
          },
        })
      );
  }
  list.replaceChildren(...nodes);
  list.scrollTop = keepScroll;
}

function clickFight(id, e) {
  const order = S.listed;
  if (e.shiftKey && S.anchor !== null && order.includes(S.anchor)) {
    const a = order.indexOf(S.anchor);
    const b = order.indexOf(id);
    return setFights(new Set(order.slice(Math.min(a, b), Math.max(a, b) + 1)), S.anchor);
  }
  if (e.ctrlKey || e.metaKey) {
    const next = new Set(S.fights === 'all' ? [] : S.fights);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return setFights(next.size ? next : 'all', id);
  }
  setFights(new Set([id]), id);
}

// What the numbers on the right are about, in words.
function selectionTitle(fights) {
  if (fights.length === 1) return fights[0].name + (fights[0].kind === 'boss' ? (fights[0].success ? ' (kill)' : ' (wipe)') : '');
  const run = S.run !== null && S.srv.runs.find((r) => r.id === S.run);
  if (run) return runName(run) + (filtered() ? ` (${count(fights.length, 'fight')})` : '');
  if (S.fights === 'all' && !filtered()) return 'All fights';
  if (fights.length && fights[0].kind === 'boss' && fights.every((f) => f.name === fights[0].name)) return `${fights[0].name}, ${count(fights.length, S.fights === 'all' && /kill|wipe/.test(S.filter.kind) ? S.filter.kind : 'pull')}`;
  if (S.fights !== 'all') return count(fights.length, 'fight');
  const text = S.filter.text.trim();
  return count(fights.length, kindRow()[2]) + (S.filter.place ? ` in ${S.filter.place}` : '') + (text ? ` with “${text}”` : '');
}

// ---- main views ------------------------------------------------------------------

function renderBanner() {
  const b = $('banner');
  const srv = S.srv;
  let text = '';
  let info = true;
  if (srv.error) {
    text = srv.error;
    info = false;
  } else if (!srv.log) {
    text = `No WoWCombatLog file found in ${srv.logsDir || 'the Logs folder (set logsDir in config.json)'}. In game, turn on Advanced Combat Logging (System, Network), type /combatlog before the pull, and the log appears here.`;
  } else if (srv.notice) {
    text = srv.notice;
  } else if (!srv.fights.length && srv.log.status === 'ready') {
    text = 'This log has no fights yet. Outside raids the game writes in batches, so the first pull can take a while to show up.';
  }
  b.hidden = !text;
  b.textContent = text;
  b.classList.toggle('info', info);
}

function renderSummary() {
  const host = $('summary');
  const fights = chosenFights();
  const m = MODES[S.mode];
  const p = S.players;
  const stats = [];
  if (S.mode === DEATHS) {
    const rows = (S.deaths && S.deaths.rows) || [];
    if (fights.length > 1) stats.push(['Fights', String(fights.length)]);
    stats.push(['Deaths', int(rows.length)]);
  } else  if (p && p.rows) {
    const total = p.rows.reduce((s, r) => s + r.total, 0);
    stats.push(['Combat time', clock(p.seconds)]);
    if (fights.length > 1) stats.push(['Fights', String(fights.length)]);
    stats.push([`Group ${m.rate}`, dec1(p.seconds ? total / p.seconds : 0)]);
    const me = p.rows.find((r) => r.id === S.srv.me);
  }
  host.replaceChildren(
    h('span', { class: 'sel', text: selectionTitle(fights) }),
    ...stats.map(([k, v]) => h('span', { class: 'stat' }, k + ' ', h('b', { text: v })))
  );
}

function renderPlayers() {
  const m = MODES[S.mode];
  const p = S.players;
  const host = $('players');
  $('playersTitle').textContent = `Players · ${m.tab.toLowerCase()}`;
  if (!p || !p.rows || !p.rows.length) {
    host.replaceChildren(h('div', { class: 'empty', text: `No ${m.tab.toLowerCase()} in the chosen fights.` }));
    return;
  }
  const total = p.rows.reduce((s, r) => s + r.total, 0);
  const max = Math.max(...p.rows.map((r) => r.total));
  const lands = p.rows.reduce((s, r) => s + r.lands, 0);
  const crits = p.rows.reduce((s, r) => s + r.crits, 0);
  const nFights = chosenFights().length;
  const cols = [
    {
      key: 'name',
      label: 'Player',
      text: true,
      cls: 'name',
      val: (r) => short(r.name),
      cell: (r) =>
        h(
          'span',
          { class: 'who' },
          whoIcon(r.who),
          h('span', { class: 'pname', style: `color:${nameColor(r.who)}`, title: r.name, text: short(r.name) }),
          null
        ),
    },
    { key: 'total', label: m.amount, cls: 'wide', val: (r) => r.total, cell: (r) => barCell(r.total, total, max, classColor(r.who)) },
    {
      key: 'rate',
      label: m.rate,
      title: `${m.amount} divided by the combat time of the fights that player was in`,
      val: (r) => r.total / r.seconds,
      cell: (r) => h('b', { title: `Over ${clock(r.seconds)} of combat`, text: dec1(r.total / r.seconds) }),
    },
  ];
  if (nFights > 1)
    cols.push({ key: 'fights', label: 'Fights', title: `How many of the ${nFights} chosen fights they were in`, val: (r) => r.fights, cell: (r) => int(r.fights) });
  if (S.mode === 'healing')
    cols.push({
      key: 'over',
      label: 'Overheal',
      title: 'Share of healing that landed on full health',
      val: (r) => ratio(r.over, r.total + r.over),
      cell: (r) => pct(r.over, r.total + r.over),
    });
  cols.push(
    { key: 'lands', label: m.landed, val: (r) => r.lands, cell: (r) => int(r.lands) },
    { key: 'crit', label: 'Crit %', val: (r) => ratio(r.crits, r.lands), cell: (r) => pct(r.crits, r.lands) },
    { key: 'top', label: 'Biggest', title: `Largest single ${m.one}`, val: (r) => r.top, cell: (r) => int(r.top) }
  );
  if (S.mode === 'taken') cols.push({ key: 'deaths', label: 'Deaths', val: (r) => r.deaths, cell: (r) => (r.deaths ? int(r.deaths) : '') });
  const foot = ['Group', int(total), dec1(total / p.seconds)];
  if (nFights > 1) foot.push(int(nFights));
  if (S.mode === 'healing') foot.push(pct(p.rows.reduce((s, r) => s + r.over, 0), total + p.rows.reduce((s, r) => s + r.over, 0)));
  foot.push(int(lands), pct(crits, lands), int(max ? Math.max(...p.rows.map((r) => r.top)) : 0));
  if (S.mode === 'taken') foot.push(int(p.rows.reduce((s, r) => s + (r.deaths || 0), 0)));
  table(host, cols, p.rows, {
    limit: S.showAllPlayers ? 0 : 20,
    onShowAll: () => {
      S.showAllPlayers = true;
      renderPlayers();
    },
    sort: S.sort.players,
    rerender: renderPlayers,
    rowKey: (r) => r.id,
    selected: S.player,
    onRow: (r) => {
      S.player = r.id;
      S.setup = null;
      S.spellKey = null;
      renderPlayers();
      refreshViews(true);
    },
    foot,
  });
}

function spellLabel(r) {
  let s = (r.who ? short(r.who) + ' · ' : '') + r.spell;
  if (r.dot) s += S.mode === 'healing' ? ' (over time)' : ' (periodic)';
  if (r.shield) s += ' (absorb)';
  return s;
}

const spellHead = (r, what) => h('span', { class: 'who' }, icon(r.icon, { edge: schoolColor(r.school) }), h('span', { text: `${spellLabel(r)} · ${what}` }));

// What "avoided" is measured against. Abilities that deal no damage (Sunder Armor, Taunt)
// only show up in the log when they fail, so their casts are the attempts.
function tries(r) {
  return r.lands === 0 && r.casts >= r.misses ? r.casts : r.attempts;
}

const VIEWS = { spells: 'Spells', gear: 'Gear', talents: 'Talents' };
function viewTabs() {
  return h(
    'span',
    { class: 'tabs', role: 'tablist' },
    Object.entries(VIEWS).map(([k, text]) =>
      h('button', {
        type: 'button',
        role: 'tab',
        'aria-selected': String(S.view === k),
        text,
        onclick: async () => {
          S.view = k;
          if (k !== 'spells') await loadChar();
          renderSpells();
          if (k === 'spells' && S.hits) renderHist(); // it has no width while hidden
        },
      })
    )
  );
}

// ---- gear and talents -------------------------------------------------------------

const LEFT = ['head', 'neck', 'shoulder', 'back', 'chest', 'shirt', 'tabard', 'wrist'];
const RIGHT = ['hands', 'waist', 'legs', 'feet', 'ring1', 'ring2', 'trinket1', 'trinket2'];
const ARMS = ['main', 'off', 'ranged'];

function renderSheet(who) {
  const c = S.char;
  const host = $('sheet');
  if (!c || !c.setups) {
    $('spellsNote').textContent = '';
    return host.replaceChildren(h('div', { class: 'empty', text: 'Loading.' }));
  }
  if (!c.setups.length) {
    $('spellsNote').textContent = '';
    return host.replaceChildren(
      h('div', { class: 'empty', text: `The game writes down gear and talents only when a boss is pulled, and ${short(who.name)} was not in the group for one in this log.` })
    );
  }
  const s = c.setups.find((x) => x.ts === S.setup) || c.setups[c.pick];
  $('spellsNote').textContent = c.borrowed
    ? `No boss pull in the chosen fights. This is from the pull of ${s.boss || 'a boss'} at ${clock12(s.ts)}.`
    : `Worn at the pull of ${s.boss || 'a boss'} at ${clock12(s.ts)}.`;
  const choose =
    c.setups.length > 1
      ? h(
          'label',
          { class: 'setup' },
          h('span', { text: 'Setup' }),
          h(
            'select',
            {
              onchange: (e) => {
                S.setup = Number(e.target.value);
                renderSpells();
              },
            },
            c.setups.map((x) =>
              h('option', { value: x.ts, selected: x === s, text: `${clock12(x.from)} · ${x.who ? `${x.who.spec} ${x.who.split}` : 'Talents not known'} · ${count(x.pulls, 'pull')}` })
            )
          )
        )
      : null;
  host.replaceChildren(...(S.view === 'gear' ? gearView(s, choose) : talentView(s, choose)));
}

function gearView(s, choose) {
  const by = Object.fromEntries(s.gear.map((g) => [g.slot, g]));
  const stat = (k, ...v) => h('span', { class: 'stat' }, k + ' ', ...v);
  const strip = h(
    'div',
    { class: 'strip' },
    stat('Average item level', h('b', { text: dec1(s.level) })),
    stat('Enchants', h('b', { text: `${s.enchanted} of ${s.enchanted + s.missing}` })),
    s.sets.map((x) =>
      h('span', { class: 'stat', title: x.bonuses ? `${count(x.bonuses, 'set bonus', 'set bonuses')} active` : 'No set bonus yet' }, x.name + ' ', h('b', { class: x.bonuses ? 'gold' : null, text: `${x.worn} of ${x.of}` }))
    ),
    choose
  );
  const col = (slots, cls) => h('div', { class: cls }, slots.map((k) => by[k] && itemRow(by[k])));
  return [strip, h('div', { class: 'doll' }, col(LEFT, 'side'), col(RIGHT, 'side')), col(ARMS, 'arms')];
}

function itemRow(g) {
  if (!g.id) return h('div', { class: 'item' }, icon(null, { big: true }), h('span', { class: 'lines' }, h('span', { class: 'dim', text: g.label }), h('span', { class: 'sub', text: 'Empty' })));
  return h(
    'a',
    { class: 'item', href: `https://www.wowhead.com/forever/item=${g.id}`, target: '_blank', rel: 'noreferrer', title: `${g.name}\n${g.label}, item level ${g.level}\nOpens on Wowhead` },
    icon(g.icon, { big: true, edge: `var(--q${g.quality})` }),
    h(
      'span',
      { class: 'lines' },
      h('span', { class: 'pname', style: `color:var(--q${g.quality})`, text: g.name }),
      g.enchant ? h('span', { class: 'sub ench', text: g.enchant }) : g.missing ? h('span', { class: 'sub lack', text: g.slot === 'ranged' ? 'No scope' : 'No enchant' }) : h('span', { class: 'sub', text: g.label }),
      g.temp ? h('span', { class: 'sub ench', text: `${g.temp} (temporary)` }) : null
    ),
    h('span', { class: 'ilvl', text: g.level })
  );
}

function talentView(s, choose) {
  if (!s.trees) return [h('div', { class: 'empty', text: 'These talents are not in the saved game data. Run “npm run gamedata” to refresh it.' })];
  const strip = choose ? [h('div', { class: 'strip' }, choose)] : [];
  return [
    ...strip,
    h(
      'div',
      { class: 'trees' },
      s.trees.map((t) =>
        h(
          'div',
          { class: 'tree' },
          h('div', { class: 'tree-top' }, icon(t.icon), h('b', { text: t.name }), h('span', { class: 'gold', text: t.points })),
          h(
            'div',
            { class: 'grid' },
            t.talents.map((x) =>
              h(
                'span',
                {
                  class: 'talent' + (x.rank ? (x.rank >= x.max ? ' full' : ' some') : ''),
                  style: `grid-column:${x.col + 1};grid-row:${x.row + 1}`,
                  title: `${x.name}, ${x.rank} of ${x.max}`,
                },
                icon(x.icon, { big: true }),
                x.rank ? h('span', { class: 'rank', text: `${x.rank}/${x.max}` }) : null
              )
            )
          )
        )
      )
    ),
  ];
}

async function loadChar() {
  const player = S.player;
  const token = S.token;
  const data = player ? await api('api/character', { fights: fightsParam(), player }) : null;
  if (token === S.token && player === S.player) S.char = data;
}

function renderSpells() {
  const m = MODES[S.mode];
  const sp = S.spells;
  const host = $('spells');
  const who = playerRow();
  $('spellsTitle').replaceChildren(
    ...(who
      ? [
          h(
            'span',
            { class: 'hero' },
            icon(who.who && who.who.classIcon, { big: true, title: who.who ? who.who.className : null }),
            who.who && who.who.specIcon ? whoIcon(who.who, { big: true }) : null,
            h(
              'span',
              { class: 'lines' },
              h('span', { class: 'pname', style: `color:${nameColor(who.who)}`, text: short(who.name) }),
              h('span', { class: 'sub', title: specTitle(who.who), text: who.who ? specText(who.who) + (who.who.split ? ` · ${who.who.split}` : '') : specText(null) })
            )
          ),
          viewTabs(),
        ]
      : ['Spells'])
  );
  const spellsOn = S.view === 'spells' || !who;
  $('spells').hidden = $('spellDetail').hidden = !spellsOn;
  $('sheet').hidden = spellsOn;
  if (!spellsOn) return renderSheet(who);
  $('spellsNote').textContent =
    S.mode === 'healing'
      ? 'Avg, min and max are the size of each heal before overhealing.'
      : 'Avg, min and max leave out hits that were partly blocked, resisted or absorbed, so they show true hit size.';
  if (!sp || !sp.rows || !sp.rows.length) {
    host.replaceChildren(h('div', { class: 'empty', text: who ? `Nothing for ${short(who.name)} in the chosen fights.` : 'Pick a player.' }));
    return;
  }
  const rows = sp.rows;
  const total = rows.reduce((s, r) => s + r.total, 0);
  const max = Math.max(...rows.map((r) => r.total));
  const seen = new Map();
  for (const r of rows) seen.set(spellLabel(r), (seen.get(spellLabel(r)) || 0) + 1);

  const cols = [
    {
      key: 'name',
      label: S.mode === 'taken' ? 'Attacker · attack' : 'Spell',
      text: true,
      cls: 'name',
      val: (r) => spellLabel(r),
      cell: (r) => {
        const label = spellLabel(r);
        return h(
          'span',
          { class: 'who', title: `${label} (spell id ${r.spellId})` },
          icon(r.icon, { edge: schoolColor(r.school) }),
          h('span', { class: 'pname' }, label, seen.get(label) > 1 ? h('span', { class: 'dim', text: ' #' + r.spellId }) : null)
        );
      },
    },
    { key: 'total', label: m.amount, cls: 'wide', val: (r) => r.total, cell: (r) => barCell(r.total, total, max, schoolColor(r.school)) },
    {
      key: 'rate',
      label: m.rate,
      title: 'Divided by the combat time of the fights this player was in',
      val: (r) => r.total,
      cell: (r) => h('b', { text: dec1(r.total / sp.seconds) }),
    },
  ];
  if (S.mode !== 'taken')
    cols.push({
      key: 'casts',
      label: 'Casts',
      title: 'Casts. For auto attacks this is the number of swings.',
      val: (r) => (r.swing ? r.attempts : r.casts),
      cell: (r) => int(r.swing ? r.attempts : r.casts),
    });
  cols.push(
    { key: 'lands', label: m.landed, title: 'Times it landed, crits included', val: (r) => r.lands, cell: (r) => int(r.lands) },
    { key: 'critp', label: 'Crit %', title: 'Crits out of everything that landed', val: (r) => ratio(r.crit.n, r.lands), cell: (r) => pct(r.crit.n, r.lands) },
    { key: 'havg', label: S.mode === 'healing' ? 'Avg heal' : 'Avg hit', title: 'Non-crit', val: (r) => r.hit.avg, cell: (r) => int(r.hit.avg) },
    { key: 'hmin', label: 'Min', title: 'Smallest non-crit', val: (r) => r.hit.min, cell: (r) => int(r.hit.min) },
    { key: 'hmax', label: 'Max', title: 'Largest non-crit', val: (r) => r.hit.max, cell: (r) => int(r.hit.max) },
    { key: 'cavg', label: 'Avg crit', val: (r) => r.crit.avg, cell: (r) => int(r.crit.avg) },
    { key: 'cmax', label: 'Max crit', val: (r) => r.crit.max, cell: (r) => int(r.crit.max) }
  );
  if (S.mode === 'healing')
    cols.push({ key: 'over', label: 'Overheal', val: (r) => ratio(r.over, r.raw), cell: (r) => pct(r.over, r.raw) });
  else
    cols.push({
      key: 'avoid',
      label: 'Avoided',
      title: 'Share of attempts that missed, or were dodged, parried, or fully blocked, resisted, absorbed or immune',
      val: (r) => ratio(r.misses, tries(r)),
      cell: (r) => (r.misses && (r.lands || r.casts) ? pct(r.misses, tries(r)) : ''),
    });
  const lands = rows.reduce((s, r) => s + r.lands, 0);
  const crits = rows.reduce((s, r) => s + r.crit.n, 0);
  const foot = cols.map((c) => {
    switch (c.key) {
      case 'name':
        return 'Total';
      case 'lands':
        return int(lands);
      case 'critp':
        return pct(crits, lands);
      case 'over':
        return pct(rows.reduce((s, r) => s + r.over, 0), rows.reduce((s, r) => s + r.raw, 0));
      case 'avoid':
        return pct(rows.reduce((s, r) => s + r.misses, 0), rows.reduce((s, r) => s + tries(r), 0));
      case 'total':
        return int(total);
      case 'rate':
        return dec1(total / sp.seconds);
      default:
        return '';
    }
  });
  table(host, cols, rows, {
    limit: S.showAll ? 0 : 30,
    onShowAll: () => {
      S.showAll = true;
      renderSpells();
    },
    sort: S.sort.spells,
    rerender: renderSpells,
    rowKey: (r) => r.key,
    selected: S.spellKey,
    onRow: (r) => {
      S.spellKey = r.key;
      renderSpells();
      renderOutcomes();
      loadHits();
    },
    foot,
  });
}

function renderOutcomes() {
  const host = $('outcomes');
  const r = S.spells && S.spells.rows ? S.spells.rows.find((x) => x.key === S.spellKey) : null;
  if (!r) {
    $('outTitle').textContent = 'Outcomes';
    $('outNote').textContent = '';
    host.replaceChildren(h('div', { class: 'empty', text: 'Pick a row above to see every outcome and the hit sizes.' }));
    return;
  }
  const healing = S.mode === 'healing';
  $('outTitle').replaceChildren(spellHead(r, 'outcomes'));
  const names = healing ? ['Heal', 'Crit', 'Glancing', 'Crushing'] : ['Hit', 'Crit', 'Glancing', 'Crushing'];
  const rows = [];
  ['hit', 'crit', 'glance', 'crush'].forEach((k, i) => {
    const p = r[k];
    if (p.n) rows.push({ label: names[i], color: CLASSES[i].color, n: p.n, avg: p.avg, min: p.min, max: p.max, sum: p.sum });
  });
  for (const [k, n] of Object.entries(r.miss)) rows.push({ label: MISS_LABEL[k] || k, n });
  const denom = S.mode === 'healing' ? r.attempts : tries(r);
  const head = h(
    'tr',
    null,
    ['Outcome', 'Count', healing ? 'Of heals' : 'Of attempts', 'Avg', 'Min', 'Max', 'Total'].map((t) => h('th', { class: 'nosort', text: t }))
  );
  const body = rows.map((o) =>
    h(
      'tr',
      null,
      h('td', null, o.color ? h('span', { class: 'swatch', style: `background:${o.color}` }) : null, o.label),
      h('td', { text: int(o.n) }),
      h('td', { text: pct(o.n, denom) }),
      ...[o.avg, o.min, o.max, o.sum].map((v) => (v === undefined || v === null ? h('td', { class: 'dim', text: '-' }) : h('td', { text: int(v) })))
    )
  );
  const foot = h('tr', null, ['All', int(denom), '100.0%', '', '', '', int(r.raw)].map((v) => h('td', { text: v })));
  host.replaceChildren(h('table', null, h('thead', null, head), h('tbody', null, body), h('tfoot', null, foot)));

  const notes = [];
  const pa = r.partial;
  if (healing) {
    if (r.over) notes.push(`Overheal ${int(r.over)} (${pct(r.over, r.raw)}) of the ${int(r.raw)} total.`);
  } else {
    const bits = [];
    if (pa.blocked.n) bits.push(`${int(pa.blocked.n)} partly blocked (${int(pa.blocked.amount)} lost)`);
    if (pa.resisted.n) bits.push(`${int(pa.resisted.n)} partly resisted (${int(pa.resisted.amount)} lost)`);
    if (pa.absorbed.n) bits.push(`${int(pa.absorbed.n)} partly absorbed (${int(pa.absorbed.amount)} lost)`);
    if (bits.length) notes.push(`Of the hits that landed: ${bits.join(', ')}. Those are left out of Avg, Min and Max.`);
  }
  $('outNote').textContent = notes.join(' ');
}

function renderHist() {
  const r = S.spells && S.spells.rows ? S.spells.rows.find((x) => x.key === S.spellKey) : null;
  const legend = $('histLegend');
  if (!r || !S.hits) {
    $('histTitle').textContent = S.mode === 'healing' ? 'Heal sizes' : 'Hit sizes';
    legend.replaceChildren();
    $('hist').replaceChildren(h('div', { class: 'empty', text: r ? 'Loading.' : '' }));
    return;
  }
  const healing = S.mode === 'healing';
  const names = healing ? ['Heal', 'Crit', 'Glancing', 'Crushing'] : ['Hit', 'Crit', 'Glancing', 'Crushing'];
  const totals = histogram($('hist'), S.hits, names);
  const present = CLASSES.filter((c) => totals[c.id] > 0);
  $('histTitle').replaceChildren(spellHead(r, `${healing ? 'heal' : 'hit'} sizes, ${int(S.hits.amounts.length)} landed`));
  legend.replaceChildren(
    ...(present.length > 1
      ? present.map((c) => h('span', null, h('span', { class: 'swatch', style: `background:${c.color}` }), names[c.id] + ' ', h('b', { text: int(totals[c.id]) })))
      : [])
  );
}

function renderTimeline() {
  const m = MODES[S.mode];
  const who = playerRow();
  $('tlTitle').replaceChildren(h('span', { class: 'who' }, who ? whoIcon(who.who) : null, h('span', { text: `${who ? short(who.name) : 'Group'} · ${m.unit}` })));
  const n = chosenFights().length;
  $('tlNote').textContent = n > 1 ? 'Combat time only: the chosen fights are laid end to end.' : '';
  timeline($('timeline'), S.tl && S.tl.values ? S.tl : { step: 1, values: [], marks: [] }, { unit: m.unit, color: who ? classColor(who.who) : undefined });
}

// ---- deaths ----------------------------------------------------------------------

const blowKey = (r) => (r.spell === null ? null : `${r.spell}|${r.killer}`);
const killerName = (r) => (r.killerKind === 'Environment' ? null : r.killerKind === 'Player' ? short(r.killer) : r.killer);
const DEATH_FILTERS = {
  all: () => true,
  me: (r) => r.unit === S.srv.me,
};
const shownDeaths = () => S.deaths.rows.filter(DEATH_FILTERS[S.deathsOf] || ((r) => blowKey(r) === S.deathsOf));

// Your own latest death if there is one, else the first of the list: on a wipe that is the one that started it.
function pickDeath() {
  const rows = shownDeaths();
  if (rows.some((r) => r.id === S.death)) return;
  const mine = rows.filter(DEATH_FILTERS.me);
  S.death = mine.length ? mine[mine.length - 1].id : rows.length ? rows[0].id : null;
}

function renderDeaths() {
  const rows = S.deaths.rows;
  $('deathsTitle').textContent = 'Deaths';
  const blows = new Map();
  for (const r of rows) {
    const k = blowKey(r);
    if (!k) continue;
    if (!blows.has(k)) blows.set(k, { r, n: 0 });
    blows.get(k).n++;
  }
  const top = [...blows].filter(([, b]) => b.n > 1).sort((a, b) => b[1].n - a[1].n);
  const chips = [
    ['all', ['All '], rows.length, null],
    ...top.filter(([k], i) => i < 5 || k === S.deathsOf).map(([k, b]) => [k, [icon(b.r.icon), `${b.r.spell === 'Melee' && killerName(b.r) ? killerName(b.r) + ', melee' : b.r.spell} `], b.n, killerName(b.r)]),
  ];
  $('deathChips').replaceChildren(
    ...(rows.length
      ? chips.map(([k, label, n, title]) =>
          h(
            'button',
            {
              type: 'button',
              title,
              'aria-pressed': String(S.deathsOf === k),
              disabled: !n && S.deathsOf !== k,
              onclick: () => {
                S.deathsOf = k;
                pickDeath();
                renderDeaths();
                loadRecap();
              },
            },
            ...label,
            h('small', { text: int(n) })
          )
        )
      : [])
  );
  const list = shownDeaths();
  if (!list.length) {
    $('deathList').replaceChildren(h('div', { class: 'empty', text: rows.length ? 'No death matches that.' : 'Nobody died in the chosen fights.' }));
    return;
  }
  const fights = new Map(S.srv.fights.map((f) => [f.id, f]));
  const many = new Set(rows.map((r) => (fights.get(r.fight) || {}).name)).size > 1;
  const cols = [
    { key: 'ts', label: 'Time', text: true, title: 'When the killing blow landed', val: (r) => r.ts, cell: (r) => clock12(r.ts) },
    {
      key: 'name',
      label: 'Player',
      text: true,
      cls: 'left',
      val: (r) => short(r.name),
      cell: (r) =>
        h(
          'span',
          { class: 'who' },
          whoIcon(r.who),
          h('span', { class: 'pname', style: `color:${nameColor(r.who)}`, title: short(r.name), text: short(r.name) })
        ),
    },
    {
      key: 'by',
      label: 'Killed by',
      text: true,
      cls: 'left',
      val: (r) => r.spell || '',
      cell: (r) =>
        r.spell === null
          ? h('span', { class: 'dim', text: 'Not in the log' })
          : h(
              'span',
              { class: 'who' },
              icon(r.icon, { edge: schoolColor(r.school) }),
              h('span', { class: 'lines' }, h('span', { class: 'pname', text: r.spell }), h('span', { class: 'sub', title: killerName(r), text: killerName(r) || '' }))
            ),
    },
  ];
  const into = (r) => (r.into_ === null ? '' : clock(r.into_ / 1000));
  if (many)
    cols.push({
      key: 'fight',
      label: 'Fight',
      text: true,
      cls: 'left',
      val: (r) => (fights.get(r.fight) || { name: '' }).name,
      cell: (r) => {
        const name = (fights.get(r.fight) || { name: 'Between fights' }).name;
        return h('span', { class: 'lines' }, h('span', { class: 'pname', title: name, text: name }), h('span', { class: 'sub', text: into(r) && into(r) + ' in' }));
      },
    });
  else cols.push({ key: 'into', label: 'Into fight', title: 'How long the fight had been going', val: (r) => r.into_, cell: into });
  $('deathList').classList.toggle('many', many);
  table($('deathList'), cols, list, {
    limit: S.showAllPlayers ? 0 : 40,
    onShowAll: () => {
      S.showAllPlayers = true;
      renderDeaths();
    },
    sort: S.sort.deaths,
    rerender: renderDeaths,
    rowKey: (r) => r.id,
    selected: S.death,
    onRow: (r) => {
      S.death = r.id;
      renderDeaths();
      loadRecap();
    },
  });
}

const secs = (v) => `${v.toFixed(1)} s`;

// The story in a sentence or two: how fast it went, and whether anyone was healing.
function recapText(events) {
  const seen = events.filter((e) => e.hp !== null);
  const last = seen[seen.length - 1];
  if (!last) return 'The log shows nothing hitting or healing them in the 30 seconds before.';
  if (!(last.kind === 'dmg' && last.hp === 0)) return 'The killing blow is not in the log. These are the last things that were.';
  const share = (e) => Math.min(100, Math.round((100 * e.from) / e.maxhp));
  const high = seen.filter((e) => e.from >= 0.8 * e.maxhp).pop();
  if (high === last) return `One hit took them from ${share(last)}% health to dead.`;
  const span = high ? events.slice(events.indexOf(high)) : events;
  const hits = span.filter((e) => e.kind === 'dmg');
  const healed = span.reduce((s, e) => s + (e.kind === 'dmg' ? 0 : e.amount - e.over), 0);
  const from = high || seen[0];
  return (
    `From ${share(from)}% health to dead in ${secs(from.at)}: ${count(hits.length, 'hit')} for ${int(hits.reduce((s, e) => s + e.amount - e.over, 0))}. ` +
    (healed > 0 ? `Healed for ${int(healed)} in that time.` : 'No healing landed in that time.')
  );
}

function renderRecap() {
  const r = S.deaths.rows.find((x) => x.id === S.death);
  const host = $('recap');
  if (!r) {
    $('recapTitle').textContent = 'Last seconds';
    $('recapSay').textContent = '';
    return host.replaceChildren();
  }
  $('recapTitle').replaceChildren(
    h(
      'span',
      { class: 'hero' },
      whoIcon(r.who, { big: true }),
      h(
        'span',
        { class: 'lines' },
        h('span', { class: 'pname', style: `color:${nameColor(r.who)}`, text: short(r.name) }),
        h('span', { class: 'sub', text: [`Died at ${clock12(r.ts)}`, specText(r.who), r.late > 2000 ? 'then healed on as a spirit' : ''].filter(Boolean).join(' · ') })
      )
    )
  );
  if (!S.recap || S.recap.id !== r.id) {
    $('recapSay').textContent = '';
    return host.replaceChildren(h('div', { class: 'empty', text: 'Loading.' }));
  }
  const all = S.recap.events;
  $('recapSay').textContent = recapText(all);
  const events = S.recapLong ? all : all.filter((e) => e.at <= 10);
  const row = (e, i) => {
    const bad = e.kind === 'dmg';
    const dead = bad && e.hp === 0 && i === events.length - 1;
    const share = e.hp === null ? null : (100 * e.hp) / e.maxhp;
    const extra = [
      e.crit ? 'crit' : '',
      dead && e.over ? `${int(e.over)} more than needed` : '',
      !bad && e.over ? `${int(e.over)} too much` : '',
      bad && e.absorbed ? `${int(e.absorbed)} absorbed` : '',
      bad && e.blocked ? `${int(e.blocked)} blocked` : '',
      bad && e.resisted > 0 ? `${int(e.resisted)} resisted` : '',
    ].filter(Boolean);
    const from = e.sourceKind === 'Environment' ? '' : e.sourceKind === 'Player' ? short(e.source) : e.source;
    return h(
      'tr',
      { class: dead ? 'blow' : null },
      h('td', { class: 'at', text: e.at < 0.05 ? 'Death' : '−' + secs(e.at) }),
      h(
        'td',
        { class: 'left' },
        h('span', { class: 'who' }, icon(e.icon, { edge: schoolColor(e.school) }), h('span', { class: 'lines' }, h('span', { class: 'pname', title: e.spell, text: e.spell }), h('span', { class: 'sub', title: from, text: from })))
      ),
      h('td', null, h('b', { class: bad ? 'lose' : 'gain', text: (bad ? '−' : '+') + int(bad ? e.amount : e.amount - e.over) }), extra.length ? h('span', { class: 'sub', text: extra.join(', ') }) : null),
      h(
        'td',
        { class: 'wide' },
        share === null
          ? h('span', { class: 'dim', text: 'Soaked by a shield' })
          : h(
              'span',
              { class: 'meter' },
              h('span', { class: 'track' }, h('span', { class: `fill ${share < 20 ? 'low' : share < 50 ? 'mid' : 'ok'}`, style: `width:${share}%` })),
              h('span', { class: 'amt', title: `${int(e.hp)} of ${int(e.maxhp)}`, text: `${int(e.hp)} (${Math.round(share)}%)` })
            )
      )
    );
  };
  // Last Stand and the like raise maximum health and take it back when they end. Without a row for that,
  // health would seem to vanish between two hits.
  const rowsOf = events.flatMap((e, i) => {
    const prev = events.slice(0, i).findLast((x) => x.hp !== null);
    const moved = prev && e.hp !== null && Math.abs(e.maxhp - prev.maxhp) > 0.05 * prev.maxhp;
    const line = row(e, i);
    if (!moved) return [line];
    return [
      h('tr', { class: 'note-row' }, h('td'), h('td', { colspan: 3, class: 'left', text: `Maximum health ${e.maxhp < prev.maxhp ? 'dropped' : 'rose'} from ${int(prev.maxhp)} to ${int(e.maxhp)}` })),
      line,
    ];
  });
  const head = h('tr', null, ['Before', 'What', 'Amount', 'Health after'].map((t, i) => h('th', { class: 'nosort' + (i === 1 ? ' left' : ''), text: t })));
  host.replaceChildren(
    ...(events.length ? [h('table', { class: 'recap' }, h('thead', null, head), h('tbody', null, rowsOf))] : []),
    ...(all.length > events.length || S.recapLong
      ? [
          h('button', {
            type: 'button',
            class: 'more',
            text: S.recapLong ? 'Show the last 10 seconds' : 'Show the last 30 seconds',
            onclick: () => {
              S.recapLong = !S.recapLong;
              renderRecap();
            },
          }),
        ]
      : [])
  );
}

async function loadRecap() {
  renderRecap();
  const id = S.death;
  if (id === null) return;
  const token = S.token;
  const data = await api('api/recap', { id });
  if (token !== S.token || id !== S.death) return;
  S.recap = data;
  renderRecap();
}

// ---- data flow -------------------------------------------------------------------

async function loadHits() {
  const token = S.token;
  const key = S.spellKey;
  if (!key || !S.player) {
    S.hits = null;
    return renderHist();
  }
  const data = await api('api/hits', { mode: S.mode, fights: fightsParam(), player: S.player, key });
  if (token !== S.token || key !== S.spellKey) return;
  S.hits = data;
  renderHist();
}

async function refreshViews(keepPlayers) {
  if (!S.srv) return;
  const token = ++S.token;
  const main = document.querySelector('main');
  main.classList.add('stale');
  $('meters').hidden = S.mode === DEATHS;
  $('deathsView').hidden = S.mode !== DEATHS;
  try {
    if (S.mode === DEATHS) {
      const d = await api('api/deaths', { fights: fightsParam() });
      if (token !== S.token) return;
      S.deaths = { rows: d.rows || [] };
      if (!DEATH_FILTERS[S.deathsOf] && !S.deaths.rows.some((r) => blowKey(r) === S.deathsOf)) S.deathsOf = 'all';
      pickDeath();
      renderSummary();
      renderDeaths();
      return await loadRecap();
    }
    const params = { mode: S.mode, fights: fightsParam() };
    if (!keepPlayers || !S.players) {
      const p = await api('api/players', params);
      if (token !== S.token) return;
      S.players = p;
      const ids = (p.rows || []).map((r) => r.id);
      if (!ids.includes(S.player)) S.player = ids.includes(S.srv.me) ? S.srv.me : ids[0] ?? null;
    }
    const [sp, tl, ch] = await Promise.all([
      S.player ? api('api/spells', { ...params, player: S.player }) : Promise.resolve({ rows: [], seconds: 0 }),
      api('api/timeline', { ...params, player: S.player || 0 }),
      S.view !== 'spells' && S.player ? api('api/character', { fights: params.fights, player: S.player }) : null,
    ]);
    if (token !== S.token) return;
    S.spells = sp;
    S.tl = tl;
    S.char = ch;
    if (!sp.rows || !sp.rows.some((r) => r.key === S.spellKey)) S.spellKey = sp.rows && sp.rows[0] ? sp.rows[0].key : null;
    renderSummary();
    renderPlayers();
    renderTimeline();
    renderSpells();
    renderOutcomes();
    await loadHits();
  } finally {
    if (token === S.token) main.classList.remove('stale');
  }
}

function resetFilter() {
  S.filter = { kind: 'all', place: '', text: '' };
  S.run = null;
  $('fightSearch').value = '';
}

async function refreshState() {
  const srv = await api('api/state');
  const logChanged = !S.srv || (S.srv.log && S.srv.log.name) !== (srv.log && srv.log.name);
  S.srv = srv;
  if (logChanged) {
    S.fights = 'all';
    resetFilter();
    S.open.clear();
    S.player = null;
    S.spellKey = null;
    S.death = null;
    S.deathsOf = 'all';
    S.recap = null;
  }
  const ids = new Set(srv.fights.map((f) => f.id));
  if (S.fights !== 'all') {
    S.fights = new Set([...S.fights].filter((i) => ids.has(i)));
    if (!S.fights.size) S.fights = 'all';
  }
  if (srv.follow && srv.fights.length) {
    resetFilter();
    S.fights = new Set([srv.fights[srv.fights.length - 1].id]);
  }
  renderHeader();
  renderBanner();
  renderSidebar();
  if (srv.log && srv.log.status === 'loading') {
    // the numbers would change several times a second; wait for the whole file
    S.token++;
    document.querySelector('main').classList.add('stale');
    return;
  }
  await refreshViews();
}

async function setFollow(on) {
  S.follow = on;
  $('followBtn').setAttribute('aria-pressed', String(on));
  await post('api/follow', { on });
  if (on) await refreshState();
}

// ---- wiring ----------------------------------------------------------------------

$('followBtn').addEventListener('click', () => setFollow(!S.follow));
$('logBtn').addEventListener('click', () => openPicker($('logPanel').hidden));
$('logSearch').addEventListener('input', (e) => {
  S.logText = e.target.value;
  renderLogPanel();
});
$('logPanel').addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    openPicker(false);
    $('logBtn').focus();
  } else if (e.key === 'Enter' && e.target === $('logSearch')) {
    const first = matchingLogs()[0];
    if (first) chooseLog(first.log.name);
  }
});
let typing = null;
$('fightSearch').addEventListener('input', (e) => {
  clearTimeout(typing);
  typing = setTimeout(() => setFilter({ text: e.target.value }), 200);
});
$('placeSelect').addEventListener('change', (e) => {
  const place = e.target.value;
  e.target.blur();
  setFilter({ place });
});
document.addEventListener('click', (e) => {
  const d = $('diag');
  if (d.open && !d.contains(e.target)) d.open = false;
  // composedPath: the click may have redrawn the list it landed on
  if (!$('logPanel').hidden && !e.composedPath().includes($('picker'))) openPicker(false);
});

let pending = null;
function schedule() {
  clearTimeout(pending);
  pending = setTimeout(() => refreshState().catch(console.error), 250);
}
const stream = new EventSource('api/stream');
stream.onmessage = (e) => {
  if (JSON.parse(e.data).type !== 'logs') return schedule();
  // another log was summarized in the background: only the menu changes
  api('api/state').then((srv) => {
    if (!S.srv) return;
    S.srv.logs = srv.logs;
    renderLogButton();
    if (!$('logPanel').hidden) renderLogPanel();
  }, console.error);
};

let resizeTimer = null;
new ResizeObserver(() => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (!S.srv || S.mode === DEATHS) return;
    renderTimeline();
    if (S.hits) renderHist();
  }, 120);
}).observe(document.querySelector('main'));

refreshState().catch((e) => {
  const b = $('banner');
  b.hidden = false;
  b.textContent = 'The viewer could not reach its local server: ' + e.message;
});
