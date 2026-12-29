// The shared copy of what people add. One object holds everything and handles one change at a time,
// so every trust rule is checked here, against the same facts, whatever a browser claims.
import { DurableObject } from 'cloudflare:workers';
import { check, mayDelete, view, derive, Refused } from './rules.js';

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, PUT, POST, DELETE', 'access-control-allow-headers': 'authorization, content-type', 'access-control-max-age': '86400' };
const json = (x, status = 200) => Response.json(x, { status, headers: { ...CORS, 'cache-control': 'no-store' } });
const no = (error, status = 400) => json({ error }, status);
const BUSY = 'Too fast. Wait a minute and try again.';

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (req.method !== 'GET') {
      const ip = req.headers.get('cf-connecting-ip') || 'local', ok = async l => !l || (await l.limit({ key: ip })).success;
      if (!await ok(env.WRITES)) return no(BUSY, 429);
    }
    try { return await env.SCENE.get(env.SCENE.idFromName('main')).fetch(req) }
    catch (e) { console.error(e); return no('The server had a problem. Try again in a moment.', 503) }
  },
};

const MAXDOC = 20000, MAXPIC = 1.9e6, MAXALL = 9e8, HOUR = 36e5;
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const sha = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));

export class Scene extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS docs (col TEXT, id TEXT, data TEXT NOT NULL, PRIMARY KEY (col, id)) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS keys (id TEXT PRIMARY KEY, hash TEXT NOT NULL) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS pictures (id TEXT PRIMARY KEY, by TEXT NOT NULL, at INTEGER NOT NULL, data BLOB NOT NULL);
      CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v INTEGER NOT NULL) WITHOUT ROWID;`);
    this.all = {};
    for (const r of this.sql.exec('SELECT col, id, data FROM docs')) this.col(r.col).set(r.id, JSON.parse(r.data));
    this.keys = new Map([...this.sql.exec('SELECT id, hash FROM keys')].map(r => [r.id, r.hash]));
    this.rev = [...this.sql.exec("SELECT v FROM meta WHERE k = 'rev'")][0]?.v || 1;
  }
  col(c) { return this.all[c] ||= new Map() }
  facts() { return this.known?.rev === this.rev ? this.known : this.known = { rev: this.rev, ...derive(c => this.col(c)) } }

  // Who is asking. Each account has a secret that only its own browser knows; only a hash of it is kept here
  async who(req) {
    const m = /^Bearer (a[0-9a-f]{16})\.([0-9a-f]{64})$/.exec(req.headers.get('authorization') || '');
    if (!m) return {};
    const hash = await sha(m[2]), known = this.keys.get(m[1]);
    return { id: m[1], hash, ok: known === hash, fresh: !known };
  }
  save(fn) {
    this.ctx.storage.transactionSync(() => { fn(); this.sql.exec("INSERT OR REPLACE INTO meta VALUES ('rev', ?)", this.rev + 1) });
    this.rev++;
  }

  async fetch(req) {
    const url = new URL(req.url), [, top, a, b] = url.pathname.split('/');
    try {
      const me = await this.who(req);
      if (req.method === 'GET' && top === 'data') {
        const id = me.ok ? me.id : '';
        return +url.searchParams.get('since') === this.rev ? json({ rev: this.rev }) : json({ rev: this.rev, docs: view(c => this.col(c), this.facts(), id) });
      }
      if (req.method === 'GET' && top === 'pictures') return this.picture(a);
      if (req.method === 'POST' && top === 'pictures') return await this.upload(req, me);
      if (top === 'docs' && a && b) {
        const id = decodeURIComponent(b);
        if (id.length > 250) return no('That name is too long.');
        if (req.method === 'PUT') return await this.put(req, me, a, id);
        if (req.method === 'DELETE') return this.drop(me, a, id);
      }
      return no('Nothing here.', 404);
    } catch (e) {
      if (e instanceof Refused) return no(e.message, 403);
      if (e instanceof URIError || e instanceof SyntaxError) return no('That could not be read.');
      if (String(e.message).includes('SQLITE_FULL')) return no('The site is out of room for now.', 507);
      throw e;
    }
  }

  async put(req, me, col, id) {
    const text = await req.text();
    if (text.length > MAXDOC) return no('That is too long.', 413);
    const sent = JSON.parse(text);
    if (!sent || typeof sent !== 'object' || Array.isArray(sent)) return no('That could not be read.');
    const join = col === 'accounts' && id === me.id && me.fresh;
    if (join && this.env.JOINS && !(await this.env.JOINS.limit({ key: req.headers.get('cf-connecting-ip') || 'local' })).success) return no(BUSY, 429);
    // Nothing below waits for anything, so no other change can slip in between the check and the save.
    // The key is looked up again because another request may have finished while this one waited
    if (join ? this.keys.has(id) : !me.ok) throw new Refused('This browser does not hold the key to that account.');
    const old = this.col(col).get(id);
    const doc = check({ all: c => this.col(c), facts: this.facts(), me: me.id, now: Date.now(), hasPicture: p => this.owns(p, me.id) }, col, id, sent, old);
    this.save(() => {
      if (join) this.sql.exec('INSERT INTO keys VALUES (?, ?)', id, me.hash);
      this.sql.exec('INSERT OR REPLACE INTO docs VALUES (?, ?, ?)', col, id, JSON.stringify(doc));
      if (col === 'posters' && old && old.img !== doc.img) this.sql.exec('DELETE FROM pictures WHERE id = ?', old.img);
    });
    if (join) this.keys.set(id, me.hash);
    this.col(col).set(id, doc);
    return json({ rev: this.rev });
  }
  drop(me, col, id) {
    if (!me.ok) throw new Refused('This browser does not hold the key to that account.');
    const old = this.col(col).get(id);
    if (!old) return json({ rev: this.rev });
    mayDelete({ all: c => this.col(c), facts: this.facts(), me: me.id }, col, id, old);
    this.save(() => {
      this.sql.exec('DELETE FROM docs WHERE col = ? AND id = ?', col, id);
      if (col === 'posters') this.sql.exec('DELETE FROM pictures WHERE id = ?', old.img);
    });
    this.col(col).delete(id);
    return json({ rev: this.rev });
  }

  owns(p, by) { return [...this.sql.exec('SELECT 1 FROM pictures WHERE id = ? AND by = ?', p, by)].length > 0 }
  async upload(req, me) {
    if (+req.headers.get('content-length') > MAXPIC) return no('That picture is too big.', 413);
    const data = await req.arrayBuffer(), h = new Uint8Array(data, 0, Math.min(3, data.byteLength));
    if (data.byteLength > MAXPIC) return no('That picture is too big.', 413);
    if (!(h[0] === 0xff && h[1] === 0xd8 && h[2] === 0xff)) return no('That picture could not be read.');
    if (!me.ok) throw new Refused('This browser does not hold the key to that account.');
    if (!this.facts().signed(me.id)) throw new Refused('Please sign the community code first.');
    if (this.facts().out(me.id)) throw new Refused('This account is out.');
    if (this.sql.databaseSize > MAXALL) return no('The site is out of room for pictures for now.', 507);
    // Clear out pictures this account sent but never put on a poster
    const used = new Set([...this.col('posters').values()].map(p => p.img));
    for (const r of [...this.sql.exec('SELECT id FROM pictures WHERE by = ? AND at < ?', me.id, Date.now() - HOUR)]) if (!used.has(r.id)) this.sql.exec('DELETE FROM pictures WHERE id = ?', r.id);
    const id = 'p' + crypto.randomUUID().replace(/-/g, '');
    this.sql.exec('INSERT INTO pictures VALUES (?, ?, ?, ?)', id, me.id, Date.now(), data);
    return json({ id });
  }
  picture(id) {
    const r = [...this.sql.exec('SELECT data FROM pictures WHERE id = ?', id || '')][0];
    if (!r) return no('Nothing here.', 404);
    return new Response(r.data, { headers: { ...CORS, 'content-type': 'image/jpeg', 'x-content-type-options': 'nosniff', 'cache-control': 'public, max-age=86400' } });
  }
}
