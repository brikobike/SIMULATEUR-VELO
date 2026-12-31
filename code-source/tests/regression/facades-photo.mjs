// Vraies façades photographiées : lecture de la section « facades » du pack (facadesphoto.js), entière, absente ou abîmée.
globalThis.location ??= { search: '' }; globalThis.localStorage ??= { getItem: () => null, setItem() {} };
const { lireFacades } = await import('../../src/facadesphoto.js'), { parsePack } = await import('../../src/pack.js');
const ok = (c, m) => { if (!c) { console.error('ÉCHEC', m); process.exitCode = 1; } else console.log('ok', m); };
const J = new TextEncoder().encode(JSON.stringify([[43.1, 5.9, 43.2, 5.8, 43.15, 5.85, '#aabbcc', 3], [1, 2, 3, 4, 5, 6, '#112233', 2]]));
const u = new Uint8Array(4 + J.length + 5 + 7); const s = u.subarray(7); new DataView(u.buffer, 7).setUint32(0, J.length, true); s.set(J, 4); s.set([1, 2, 3, 4, 5], 4 + J.length);
const L = lireFacades(s), b = new Uint8Array(await L[1].i.arrayBuffer());
ok(L.length === 2 && L[0].c === '#aabbcc' && L[0].i.size === 3 && b[0] === 4 && b[1] === 5 && L[0].m[1] === 5.85, 'deux murs et leurs images');
ok(lireFacades(null) === null && lireFacades(s.subarray(0, 20)) === null, 'section absente ou abîmée : rien, sans erreur');
const h = new TextEncoder().encode(JSON.stringify({ route: { pts: [[0, 0, 0]] }, sections: { terrain: { offset: 0, length: 1 } } })), p = new Uint8Array(12 + h.length);
p.set(new TextEncoder().encode('SIMVELO1')); new DataView(p.buffer).setUint32(8, h.length, true); p.set(h, 12);
ok(parsePack(p.buffer).facades === null, 'ancien pack sans façades : ouvert comme avant');
