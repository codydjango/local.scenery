// What the site allows. The browser checks most of this too, to say so sooner, but this copy decides.
export class Refused extends Error {}
const refuse = m => { throw new Refused(m) };

const CITIES = ['vancouver', 'montreal']; // the cities that ship with the site, always open and never added
const CODE = 5, TAGMAX = 8, RENAMES = [1, 2, 99];
const REASONS = ['me', 'private', 'cruel', 'wrong', 'fake', 'spam', 'dupe'], URGENT = ['me', 'private', 'cruel'];
const BUILTIN = ['human', 'all ages', 'house show', 'first show', 'last show', 'one show wonder', 'cassette only', 'bring earplugs', 'matching outfits',
  'Punk and hardcore', 'Indie rock and pop', 'Dance-punk and noise', 'Psych and roots', 'Metal', 'Post-rock and chamber'];

// These three match site/index.html
export const key = n => String(n).toLowerCase().replace(/^the /, '').replace(/[^\p{L}\p{N}]/gu, '');
export const tid = n => key(n).replace(/[^a-z0-9]/g, c => 'u' + c.codePointAt(0).toString(16)).slice(0, 60);
export const cityId = n => tid(String(n).normalize('NFD').replace(/\p{M}/gu, ''));
const builtin = new Set(BUILTIN.map(tid));

const words = s => (s.match(/\S+/g) || []).length;
const text = (v, max, what, most) => {
  const s = typeof v === 'string' ? v.trim() : '';
  if (s.length > max) refuse(`${what} is too long.`);
  if (most && words(s) > most) refuse(`Keep it to ${most} words. You have ${words(s)}.`);
  return s;
};
const year = v => Number.isInteger(v) && v >= 1950 && v <= 2100 ? v : refuse('Use four-digit years.');
const list = (v, max) => Array.isArray(v) ? v.slice(0, max).map(x => text(x, 80, 'A band name')).filter(key) : [];
const human = (v, s) => v === true && s ? { human: true } : {};
const split = x => { const i = x.indexOf('-'); return [x.slice(0, i), x.slice(i + 1)] };
const HOLDS = { post: 'posts', poster: 'posters', acct: 'accounts', disp: 'disputes', tag: 'tags', city: 'cities' };

// Everything worked out from what is stored: who is out, what is covered, who is trusted, what is vouched for
export function derive(all) {
  const owner = x => { const [k, id] = split(x); return k === 'acct' ? (all('accounts').has(id) ? id : '') : (HOLDS[k] && all(HOLDS[k]).get(id)?.by) || '' };
  const broke = new Map();
  for (const r of all('reviews').values()) if (r.result === 'down' && r.breach) broke.set(r.owner, [...(broke.get(r.owner) || []), r.breach]);
  const strikes = id => { const l = broke.get(id) || []; return l.includes('out') ? 3 : l.length }, out = id => strikes(id) > 2;
  const covered = new Set();
  for (const f of all('flags').values()) if (URGENT.includes(f.reason) && !all('reviews').has(f.target)) covered.add(f.target);
  const state = x => all('reviews').get(x)?.result === 'down' ? 'down' : covered.has(x) ? 'covered' : 'ok';

  const on = new Map(); for (const v of all('vouches').values()) on.set(v.target, [...(on.get(v.target) || []), v.by]);
  const lv = {}, okd = new Set(), posts = [...all('posts')], level = id => lv[id] || 0;
  for (const [i, a] of all('accounts')) lv[i] = a.curator && strikes(i) < 2 ? 2 : 0;
  const backed = (x, by) => { const l = (on.get(x) || []).filter(v => v !== by).map(level); return l.includes(2) || l.filter(n => n === 1).length > 1 };
  for (let go = true; go;) {
    go = false;
    for (const [id, p] of posts) if (!okd.has(id) && (level(p.by) > 0 || backed('post-' + id, p.by))) { okd.add(id); go = true }
    for (const i of all('accounts').keys()) if (!lv[i] && strikes(i) < 2 && (backed('acct-' + i, i) || posts.filter(([id, p]) => p.by === i && backed('post-' + id, i)).length > 2)) { lv[i] = 1; go = true }
  }
  const signed = id => (all('accounts').get(id)?.agreed || 0) >= CODE;
  return { owner, strikes, out, state, level, okd, signed };
}

// Returns the document to store, built from known fields only, or throws Refused with words for the person
export function check(c, col, id, d, old) {
  const { all, facts: f, me, now } = c, rule = Object.hasOwn(RULES, col) ? RULES[col] : refuse('That cannot be saved here.');
  if (col !== 'accounts' || old) { if (!all('accounts').has(me)) refuse('This account is not known here.'); if (f.out(me)) refuse('This account is out.') }
  return rule({ ...c, id, d, old, level: f.level(me), cityOpen: city => CITIES.includes(city) || (all('cities').has(city) && (f.state('city-' + city) === 'ok' || (f.state('city-' + city) === 'covered' && all('cities').get(city).by === me))) || refuse('That city is not on the map.'),
    sign: () => f.signed(me) || refuse('Please sign the community code first.'), curator: () => f.level(me) > 1 || refuse('Only a trusted curator can do that.'),
    once: () => old && refuse('That is already saved.'), named: want => id === want || refuse('That cannot be saved here.'),
    exists: x => { const [k, i] = split(x); return HOLDS[k] ? all(HOLDS[k]).has(i) : /^(base|mem|band|room)-[a-z0-9-]{1,130}$/.test(x) } });
}

const mine = (all, col, me) => [...all(col).values()].filter(x => x.by === me);
const topic = on => /^(band-[a-z0-9]{1,80}|room-[a-z0-9-]{1,130})$/.test(on) ? on : refuse('That is not on the map.');
const thing = x => /^[a-z]+-[a-z0-9-]{1,130}$/.test(x) ? x : refuse('That is not on the map.');

const RULES = {
  accounts({ all, facts, me, now, id, d, old, level }) {
    if (id !== me) { // the one thing somebody else may change: a curator can make a vouched person a curator
      if (!old || level < 2) refuse('Only a trusted curator can do that.');
      if (d.curator !== true || facts.level(id) < 1) refuse('People have to vouch for them first.');
      return { ...old, curator: true };
    }
    const name = typeof d.name === 'string' ? d.name.trim() : '', a = old ? { ...old } : { name: '', renames: 0, blurb: '', top: {}, css: '', made: now };
    if (name !== a.name) {
      if (old && a.renames >= RENAMES[level]) refuse('You have used your name change.');
      if (!/^[\p{L}\p{N} _.-]{3,24}$/u.test(name)) refuse('Names are 3 to 24 letters, numbers or spaces.');
      if (/curator|admin|moderator|scenery/i.test(name) || [...all('accounts')].some(([i, x]) => i !== me && key(x.name) === key(name))) refuse('That name is taken.');
      a.name = name; if (old) a.renames++;
    }
    a.blurb = text(d.blurb, 240, 'Your description', 25);
    delete a.human; Object.assign(a, human(d.human, a.blurb));
    a.top = Object.fromEntries(Object.entries(d.top && typeof d.top === 'object' ? d.top : {}).filter(([y]) => /^(19[5-9]\d|20\d\d|2100)$/.test(y)).slice(0, 80).map(([y, l]) => [y, list(l, 8)]).filter(([, l]) => l.length));
    const css = typeof d.css === 'string' ? d.css.slice(0, 4000) : '';
    if (css !== a.css) { if (level < 1) refuse('People have to vouch for you before you can style your page.'); a.css = css }
    if (Number.isFinite(d.seen)) a.seen = Math.min(now, d.seen);
    if (d.seenIn && typeof d.seenIn === 'object') a.seenIn = Object.fromEntries(Object.entries(d.seenIn).filter(([k, v]) => (CITIES.includes(k) || all('cities').has(k)) && Number.isFinite(v)).map(([k, v]) => [k, Math.min(now, v)]));
    if (d.agreed === CODE && a.agreed !== CODE) { a.agreed = CODE; a.agreedAt = now }
    if (!old && !all('accounts').size) a.curator = true; // the first account looks after the place
    return a;
  },

  posts({ all, facts, me, now, id, d, level, sign, once, cityOpen }) {
    sign(); once(); if (!/^c[0-9a-f]{16}$/.test(id)) refuse('That cannot be saved here.');
    if (level < 1 && [...all('posts')].filter(([i, p]) => p.by === me && !facts.okd.has(i)).length >= 20) refuse('You have 20 things waiting for a vouch. Give people a chance to catch up.');
    cityOpen(d.city);
    if (d.type === 'band') {
      const band = text(d.band, 80, 'That name'), from = year(d.from), to = d.to == null ? null : year(d.to), note = text(d.note, 600, 'That', 50);
      if (!key(band)) refuse('What was the band called?');
      if (to != null && to < from) refuse('The last year is before the first one.');
      return { type: 'band', city: d.city, band, from, to, with: list(d.with, 12).filter(n => key(n) !== key(band)), note, ...human(d.human, note), at: now, by: me };
    }
    if (d.type === 'room') {
      const name = text(d.name, 80, 'That name'), from = year(d.from), open = d.open === true, to = open || d.to == null ? null : year(d.to), note = text(d.note, 600, 'That', 50);
      if (!key(name)) refuse('What was the room called?');
      if (to != null && to < from) refuse('The last year is before the first one.');
      return { type: 'room', about: 'room', city: d.city, name, kind: text(d.kind, 60, 'That'), hood: text(d.hood, 60, 'The neighbourhood'), from, to, ...(open ? { open: true } : {}), bands: list(d.bands, 20), note, ...human(d.human, note), at: now, by: me };
    }
    if (d.type !== 'memory') refuse('That cannot be saved here.');
    const name = text(d.name, 80, 'That name'), said = text(d.text, 1000, 'That', 50);
    if (!key(name)) refuse('Which band or room is it about?');
    if (!said) refuse('What do you remember?');
    return { type: 'memory', city: d.city, about: d.about === 'room' ? 'room' : 'band', name, year: year(d.year), text: said, ...human(d.human, said), at: now, by: me };
  },

  posters({ all, facts, me, now, id, d, old, level, sign, cityOpen, hasPicture }) {
    sign(); if (!/^p[a-z0-9]{6,24}$/.test(id)) refuse('That cannot be saved here.');
    if (old && old.by !== me && level < 2) refuse('Only the person who added it, or a curator, can change it.');
    if (old && facts.state('poster-' + id) === 'down') refuse('A curator took this down.');
    if (!old && level < 1 && mine(all, 'posters', me).length >= 20) refuse('You have added 20 posters. Once people vouch for you, you can add more.');
    const city = old ? old.city : d.city; if (!old) cityOpen(city);
    const bands = list(d.bands, 20), story = text(d.story, 1000, 'The story', 50);
    if (!bands.length) refuse('List at least one band.');
    if (!(old && d.img === old.img) && !hasPicture(String(d.img))) refuse('Choose a photo of the poster.');
    if ([...all('posters')].some(([i, p]) => i !== id && p.img === d.img)) refuse('That picture is already on another poster.');
    return { by: old ? old.by : me, city, bands, year: year(d.year), when: text(d.when, 80, 'The date'), room: text(d.room, 80, 'The room'), artist: text(d.artist, 80, 'The artist'), story, human: d.human === true && !!story, img: d.img, savedAt: now };
  },

  cities({ all, facts, me, now, id, d, sign, once }) {
    sign(); const name = text(d.name, 40, 'That name').replace(/\s+/g, ' ');
    if (!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} .,'’\-]{1,39}$/u.test(name)) refuse('What is the city called? Use letters, spaces and dashes.');
    if (CITIES.includes(id)) refuse(name + ' is already here.');
    if (id !== cityId(name)) refuse('That city cannot be added.');
    once();
    const used = new Set([...all('posts').values(), ...all('posters').values()].map(p => p.city));
    if ([...all('cities')].filter(([i, x]) => x.by === me && !used.has(i) && facts.state('city-' + i) === 'ok').length >= 5) refuse('You have five cities waiting for a first band. Fill one of those in first.');
    return { name, by: me, at: now };
  },

  vouches({ facts, me, now, id, d, named, exists }) {
    const x = thing(String(d.target)); named(x + '__' + me);
    const side = x.replace(/^orig-/, 'disp-'); if (!exists(side)) refuse('That is not on the map.');
    if (x === side && facts.owner(x) === me) refuse('Somebody else has to back yours.');
    return { target: x, by: me, at: now };
  },
  flags({ facts, me, now, d, named, exists }) {
    const x = thing(String(d.target)); named(x + '__' + me);
    if (!exists(x)) refuse('That is not on the map.');
    if (!REASONS.includes(d.reason)) refuse('Pick a reason to send it.');
    if (facts.owner(x) === me) refuse('That is your own.');
    return { target: x, by: me, reason: d.reason, note: text(d.note, 300, 'The note'), at: now };
  },
  reviews({ facts, me, now, id, d, curator, exists }) {
    curator(); if (!exists(thing(id))) refuse('That is not on the map.');
    const down = d.result === 'down', owner = facts.owner(id);
    return { result: down ? 'down' : 'kept', breach: down && owner ? (d.breach === 'out' ? 'out' : d.breach === true) : false, owner, by: me, at: now };
  },

  disputes({ all, me, now, id, d, sign, once, cityOpen }) {
    sign(); once(); if (!/^d[0-9a-f]{16}$/.test(id)) refuse('That cannot be saved here.');
    cityOpen(d.city);
    const done = i => ['changed', 'both', 'kept'].includes(all('rulings').get(i)?.result);
    if ([...all('disputes')].filter(([i, x]) => x.by === me && !done(i)).length >= 8) refuse('You have eight waiting already. Give people a chance to look.');
    const part = ['years', 'who', 'story'].includes(d.part) ? d.part : 'else', said = text(d.text, 600, 'That', 50), years = part === 'years';
    if (!said) refuse('How do you remember it?');
    const from = years ? year(d.from) : 0, to = years && d.to ? year(d.to) : 0; if (to && to < from) refuse('Check the last year.');
    return { city: d.city, on: topic(d.on), name: text(d.name, 80, 'That name'), part, text: said, ...(from ? { from } : {}), ...(to ? { to } : {}), ...human(d.human, said), by: me, at: now };
  },
  rulings({ all, me, now, id, d, old, curator }) {
    curator(); const x = all('disputes').get(id); if (!x) refuse('This is gone.');
    if (x.by === me) refuse('Somebody else has to settle yours.');
    if (old && old.result !== 'looking') refuse('That is already settled.');
    if (d.result === 'looking') return { result: 'looking', why: '', by: me, at: now };
    if (!['changed', 'both', 'kept'].includes(d.result)) refuse('That cannot be saved here.');
    const why = text(d.why, 600, 'That', 50); if (!why) refuse('Say why. They took the time to tell you.');
    return { result: d.result, why, ...(d.result === 'changed' && x.part === 'years' ? { was: text(d.was, 80, 'That') } : {}), by: me, at: now };
  },
  follows({ me, now, d, named }) { const on = topic(d.on); named(on + '__' + me); return { on, by: me, at: now } },
  merges({ me, now, d, curator, named }) {
    curator(); const from = text(d.from, 80, 'That name'), to = text(d.to, 80, 'That name');
    if (!key(from) || key(from) === key(to)) refuse('That is the same page. Pick the other one.');
    named(tid(from)); return { from, to, by: me, at: now };
  },

  tags({ all, me, now, id, d, level, sign, once }) {
    sign(); if (level < 1) refuse('People have to vouch for you before you can make tags.');
    const name = text(d.name, 28, 'That name').toLowerCase().replace(/\s+/g, ' '), about = text(d.about, 100, 'That', 12);
    if (!/^[\p{L}\p{N}][\p{L}\p{N} &'\-]{1,27}$/u.test(name) || name.split(' ').length > 3) refuse('Use one to three words, letters and numbers.');
    if (id !== tid(name) || builtin.has(id)) refuse('That tag already exists.');
    once(); if (mine(all, 'tags', me).length >= TAGMAX) refuse('You have made your eight.');
    if (!about) refuse('Say what it means, so others can use it.');
    return { name, about, by: me, at: now };
  },
  tagged({ all, me, now, d, sign, named, exists }) {
    sign(); const tag = String(d.tag), on = thing(String(d.on)); named([tag, on, me].join('__'));
    if (!builtin.has(tag) && !all('tags').has(tag)) refuse('This tag is gone.');
    if (!/^(band|room|post|poster)-/.test(on) || !exists(on)) refuse('That is not on the map.');
    const has = new Set([...all('tagged').values()].filter(x => x.on === on).map(x => x.tag));
    if (!has.has(tag) && has.size >= TAGMAX) refuse('Eight tags is the limit. Something has to go first.');
    return { tag, on, by: me, at: now };
  },
};

export function mayDelete({ all, facts, me }, col, id, old) {
  const own = old.by === me, curator = facts.level(me) > 1, used = () => ['posts', 'posters'].some(c => [...all(c).values()].some(p => p.city === id));
  const ok = { posts: () => own && facts.state('post-' + id) !== 'down', posters: () => (own || curator) && facts.state('poster-' + id) !== 'down', vouches: () => own, follows: () => own,
    tagged: () => own || curator, merges: () => curator, cities: () => own && !used() && facts.state('city-' + id) !== 'down' };
  if (!Object.hasOwn(ok, col) || !ok[col]()) refuse('That cannot be removed.');
}

// What one person gets to see. Covered or removed words never leave the server, except for their author and curators,
// and only curators see who flagged something and why
export function view(all, f, me) {
  const boss = f.level(me) > 1, docs = {};
  const put = (col, fn) => { docs[col] = []; for (const [id, d] of all(col)) { const x = fn(id, d); if (x) docs[col].push(x === d ? [id, d] : x) } };
  const hide = (kind, blank) => (id, d) => boss || d.by === me || f.state(kind + '-' + id) === 'ok' ? d : blank && [id, blank(d)];
  for (const col of ['vouches', 'reviews', 'rulings', 'follows', 'merges', 'tagged']) put(col, (id, d) => d);
  put('accounts', (id, d) => {
    if (id === me) return d;
    const { seen, seenIn, ...a } = d; // when somebody last looked is their own business
    return [id, boss || (f.state('acct-' + id) === 'ok' && !f.out(id)) ? a : { ...a, name: 'Covered', blurb: '', css: '', top: {} }];
  });
  put('posts', hide('post', d => d.type === 'band' ? { ...d, band: 'Covered', with: [], note: '' } : d.type === 'room' ? { ...d, name: 'Covered', kind: '', hood: '', bands: [], note: '' } : { ...d, text: 'Covered' }));
  put('posters', hide('poster'));
  put('disputes', hide('disp', d => ({ ...d, text: 'Covered' })));
  put('tags', hide('tag', d => ({ ...d, name: 'covered', about: '' })));
  put('cities', hide('city', d => ({ ...d, name: 'Covered' })));
  let n = 0;
  put('flags', (id, d) => boss || d.by === me ? d : f.state(d.target) === 'covered' && URGENT.includes(d.reason) ? ['hidden' + n++, { target: d.target, by: '', reason: 'covered', note: '', at: d.at }] : null);
  return docs;
}
