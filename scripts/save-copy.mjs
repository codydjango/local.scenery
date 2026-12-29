// Saves a copy of what people added, exactly as any visitor sees it. It asks the server without an account,
// so secrets and anything covered or taken down are never sent to it in the first place.
// Run: node scripts/save-copy.mjs <server> <new folder> [folder with the last copy] [--anyway]
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';

// Only these are copied. A new kind of thing, or a new detail on an account, stays out until it is added here
const KINDS = ['cities', 'accounts', 'posts', 'posters', 'vouches', 'reviews', 'tags', 'tagged', 'disputes', 'follows', 'rulings', 'merges'];
const ACCOUNT = ['name', 'renames', 'blurb', 'human', 'top', 'css', 'made', 'curator', 'agreed', 'agreedAt'];

const anyway = process.argv.includes('--anyway'), [server, to, last] = process.argv.slice(2).filter(x => x !== '--anyway');
const get = async path => {
  const r = await fetch(server + path, { signal: AbortSignal.timeout(60000) });
  if (!r.ok && r.status !== 404) throw new Error(`The server answered ${r.status} for ${path}`);
  return r;
};
const say = x => console.log(x);
const old = last ? JSON.parse(await readFile(last + '/about.json', 'utf8').catch(() => 'null')) : null;

const { rev, docs } = await (await get('/data')).json();
if (!Number.isInteger(rev) || !docs || KINDS.some(k => !Array.isArray(docs[k]))) throw new Error('The server sent something that is not the data.');
const skipped = Object.keys(docs).filter(k => k !== 'flags' && !KINDS.includes(k));
if (skipped.length) say(`::warning::Not copied, because scripts/save-copy.mjs does not know them: ${skipped.join(', ')}`);

const data = Object.fromEntries(KINDS.map(k => [k, docs[k]]));
data.accounts = data.accounts.map(([id, a]) => [id, Object.fromEntries(Object.entries(a).filter(([f]) => ACCOUNT.includes(f)))]);
const things = KINDS.reduce((n, k) => n + data[k].length, 0);

// A server that lost its data must not replace a good copy
if (old && !anyway) {
  if (rev === old.rev) { say('same'); process.exit() }
  if (rev < old.rev || things < old.things / 2 && old.things - things > 20)
    throw new Error(`The server has ${things} things at change ${rev}, but the last copy has ${old.things} at change ${old.rev}. Kept the last copy.`);
}
if (!things && !old) { say('empty'); process.exit() }

await mkdir(to + '/pictures', { recursive: true });
let pictures = 0;
for (const [, p] of data.posters) {
  if (!/^p[0-9a-f]{32}$/.test(p.img)) continue;
  const file = `/pictures/${p.img}.jpg`;
  if (last && await copyFile(last + file, to + file).then(() => true, () => false)) { pictures++; continue }
  const r = await get('/pictures/' + p.img);
  if (r.status === 404) { say('::warning::A picture was gone by the time it was asked for.'); continue }
  await writeFile(to + file, Buffer.from(await r.arrayBuffer())); pictures++;
}
for (const k of KINDS) await writeFile(`${to}/${k}.json`, JSON.stringify(Object.fromEntries(data[k]), null, 1) + '\n');
await writeFile(to + '/about.json', JSON.stringify({ rev, things, pictures, saved: new Date().toISOString(), from: server,
  licence: 'What people added is CC BY-SA 4.0. Show posters belong to the artists who made them.' }, null, 1) + '\n');
say('new');
