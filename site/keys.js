// Turns an account number and its secret key into a code people can copy, scan or write down, and back.
// 17 groups of 4. No I, L, O or U, so it survives handwriting, and the last group catches typing mistakes.
const ABC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const bytes = h => Uint8Array.from(h.match(/../g), x => parseInt(x, 16));
const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
const check = async b => { const h = new Uint8Array(await crypto.subtle.digest('SHA-256', b)); return [0, 1, 2, 3].map(i => ABC[h[i] & 31]).join('') };

export async function pack(id, secret) {
  const b = bytes(id.slice(1) + secret); let bits = 0, n = 0, out = '';
  for (const x of b) { n = n << 8 | x; bits += 8; while (bits >= 5) { bits -= 5; out += ABC[n >> bits & 31]; n &= (1 << bits) - 1 } }
  return (out + await check(b)).match(/.{4}/g).join('-');
}

// Takes the code, or a whole link with the code in it
export async function unpack(text) {
  const s = String(text).split('key=').pop().toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1').replace(/[\s-]/g, '');
  if (s.length !== 68 || [...s].some(c => !ABC.includes(c))) throw new Error('That is not a whole code. It has 17 groups of 4 letters and numbers.');
  const b = new Uint8Array(40); let bits = 0, n = 0, i = 0;
  for (const c of s.slice(0, 64)) { n = n << 5 | ABC.indexOf(c); bits += 5; if (bits >= 8) { bits -= 8; b[i++] = n >> bits; n &= (1 << bits) - 1 } }
  if (await check(b) !== s.slice(64)) throw new Error('Something in that code is mistyped. Check it and try again.');
  return { id: 'a' + hex(b.slice(0, 8)), secret: hex(b.slice(8)) };
}

// The picture a phone camera reads. Drawn here, so the key is never sent anywhere to be drawn
export async function picture(link) {
  const q = (await import('./qr.js')).default(0, 'M'); q.addData(link); q.make();
  const n = q.getModuleCount(); let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  return `<svg viewBox="-4 -4 ${n + 8} ${n + 8}" role="img" aria-label="A code for your phone's camera" shape-rendering="crispEdges"><path fill="#fff" d="M-4-4h${n + 8}v${n + 8}h-${n + 8}z"/><path d="${d}"/></svg>`;
}
