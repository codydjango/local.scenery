// Stand-in storage for copies of the site with no server: everything stays in this browser.
// It has the same shape as the storage the hosted prototype uses.
const KEY = 'scenery-local', listeners = {};
const read = k => { try { return JSON.parse(localStorage.getItem(k) || '{}') } catch { return {} } };
const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const snap = c => ({ metadata: { fromCache: false }, docs: Object.entries(read(KEY)[c] || {}).map(([id, d]) => ({ id, data: () => d })) });
const fire = c => (listeners[c] || []).forEach(f => f(snap(c)));
// Another tab changed something
addEventListener('storage', e => { if (e.key === KEY) Object.keys(listeners).forEach(fire) });

const change = async (path, fn) => { const [c, id] = path.split('/'), all = read(KEY); fn(all[c] ||= {}, id); write(KEY, all); setTimeout(() => fire(c)) };
const db = {
  doc: path => ({ set: d => change(path, (c, id) => { c[id] = d }), delete: () => change(path, (c, id) => { delete c[id] }) }),
  collection: c => ({ onSnapshot: f => { (listeners[c] ||= []).push(f); setTimeout(() => f(snap(c))) } }),
};

const PICS = KEY + '-pictures', urls = {};
const files = {
  async upload(blob) {
    const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob) });
    const id = 'p' + crypto.randomUUID().replace(/-/g, ''), all = read(PICS);
    all[id] = data;
    try { write(PICS, all) } catch { throw new Error('This browser has no room left for pictures.') }
    return { id };
  },
  async delete(id) { const all = read(PICS); delete all[id]; write(PICS, all) },
  url: id => urls[id] ||= read(PICS)[id] || '',
};

// A test copy should not turn up in search results
document.head.append(Object.assign(document.createElement('meta'), { name: 'robots', content: 'noindex' }));
export default { local: true, use: async what => what === 'db' ? db : files };
