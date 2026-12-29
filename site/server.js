// Shared storage: what people add goes to the server in server/ and everyone sees it.
// It has the same shape as local.js, plus the key that proves an account belongs to this browser.
const EVERY = 20000, KEYS = 'scenery-keys', COLS = ['cities', 'accounts', 'posts', 'posters', 'vouches', 'reviews', 'flags', 'tags', 'tagged', 'disputes', 'follows', 'rulings', 'merges'];

export default (base, { me, status }) => {
  let rev = 0, least = 0, asked = null, docs = null, keys = {};
  const listeners = {}, fired = {};
  try { keys = JSON.parse(localStorage.getItem(KEYS) || '{}') } catch {}
  const newKey = id => {
    keys[id] = [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, '0')).join('');
    try { localStorage.setItem(KEYS, JSON.stringify(keys)) } catch {}
  };
  const auth = () => keys[me()] ? { authorization: `Bearer ${me()}.${keys[me()]}` } : {};

  async function call(method, path, body, type) {
    let r, x;
    try { r = await fetch(base + path, { method, body, headers: { ...auth(), ...(type ? { 'content-type': type } : {}) } }); x = await r.json() }
    catch { throw new Error('The server could not be reached. Check your connection and try again.') }
    if (!r.ok) throw new Error(x.error || 'It did not save. Try again.');
    return x;
  }
  const snap = c => ({ metadata: { fromCache: false }, docs: docs[c].map(([id, d]) => ({ id, data: () => d })) });
  function fire(c) { const now = JSON.stringify(docs[c] ||= []); if (fired[c] === now) return; fired[c] = now; (listeners[c] || []).forEach(f => f(snap(c))) }
  async function refresh() {
    const id = me(), who = keys[id] ? id : '';
    try {
      const x = await call('GET', '/data?since=' + (who === asked ? rev : 0));
      status(true);
      // An answer that left before our last change, or before we became somebody else, is out of date
      if (!x.docs || x.rev < least || x.rev < rev || (me() !== id)) return;
      rev = x.rev; asked = who; docs = x.docs; COLS.forEach(fire);
    } catch (e) { console.warn(e); status(false) }
  }
  // After a change, take the server's version of it, since that is the one everybody else sees
  async function change(method, c, id, d) {
    if (c === 'accounts' && id === me() && !keys[id]) newKey(id);
    const x = await call(method, `/docs/${c}/${encodeURIComponent(id)}`, d && JSON.stringify(d), d && 'application/json');
    least = Math.max(least, x.rev); rev = 0; fired[c] = null; setTimeout(refresh);
  }
  const at = p => { const i = p.indexOf('/'); return [p.slice(0, i), p.slice(i + 1)] };
  const db = {
    doc: p => ({ set: d => change('PUT', ...at(p), d), delete: () => change('DELETE', ...at(p)) }),
    collection: c => ({ onSnapshot: f => { (listeners[c] ||= []).push(f); if (docs) setTimeout(() => f(snap(c))) } }),
    refresh,
  };
  const files = {
    upload: blob => call('POST', '/pictures', blob, 'image/jpeg'),
    async delete() {}, // the server clears a picture away with its poster
    url: id => base + '/pictures/' + id,
  };
  setTimeout(refresh);
  setInterval(() => { if (!document.hidden) refresh() }, EVERY);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh() });
  return { use: async what => what === 'db' ? db : files, holds: id => !!keys[id] };
};
