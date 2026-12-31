// The local viewer's server, redone inside the page. There is no server on the public site, so this
// file answers the page's own requests: it runs the viewer's real queries.js and gamedata.js (wrapped,
// not rewritten) against a SQLite database that sql.js holds in memory.
//
// build_viewer.mjs fills in the two marked places and writes the result to viewer/backend.js.
(() => {
  'use strict';

  const CONFIG = /*@CONFIG@*/ {};
  // The viewer's CommonJS modules, each wrapped as function (module, exports, require, __dirname).
  const SOURCES = {
    /*@SOURCES@*/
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
