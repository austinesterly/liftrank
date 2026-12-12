// Builds the Liftrank 3D muscle body from BodyParts3D meshes.
// usage: node build_body.mjs <atlas models dir> <stl dir> <out dir>
import fs from 'fs';
import path from 'path';
import { MeshoptSimplifier as S, MeshoptEncoder as E } from 'meshoptimizer';
await S.ready; await E.ready;
const [, , MODELS, STLDIR, OUT] = process.argv;
const atlas = JSON.parse(fs.readFileSync(path.join(MODELS, 'atlas.json'), 'utf8'));
const chunks = atlas.chunks.map(c => fs.readFileSync(path.join(MODELS, path.basename(c.url))));

const GROUPS = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'calves', 'core', 'forearms', 'adductors', 'hipflexors', 'neck', 'shins', 'other', 'tendon', 'bone', 'fill', 'skin'];
const EXCLUDE = /of (left|right) (foot|hand)|hallucis brevis|digitorum brevis|(abductor|flexor) pollicis brevis|opponens|lumbrical|inteross|flexor accessorius|abductor hallucis|adductor hallucis|adductor pollicis|abductor digiti|flexor digiti|papillary|arytenoid|cricothyroid|vocalis|aryepiglott|veli palatini|uvular|palpebrae|genioglossus|hyoglossus|geniohyoid|sphincter|perineal|coccygeus|puborectalis|diaphragm|innermost intercostal|internal intercostal|transversus thoracis|rotator|interspinal|intertransvers|levatores costarum|longus colli|longus capitis|rectus capitis|obliquus capitis|(superior|inferior|medial|lateral) rectus$|(superior|inferior) oblique$|obturator|gemellus|piriformis|quadratus femoris|platysma|serratus posterior|semispinalis thoracis|semispinalis cervicis|iliocostalis cervicis|longissimus c|splenius cervicis|pectoralis minor|check ligament|membrane|retinaculum|intermediate tendon|tendon of|plantar ligament/;
const RULES = [
  ['chest', /pectoralis major|subclavius/, 1800],
  ['shoulders', /deltoid/, 1500],
  ['back', /trapezius|latissimus|rhomboid|teres major|teres minor|infraspinatus|supraspinatus|subscapularis|iliocostalis lumborum|iliocostalis thoracis|longissimus thoracis|spinalis thoracis|^spinalis$/, 1500],
  ['hamstrings', /biceps femoris|semitendinosus|semimembranosus/, 1200],
  ['biceps', /biceps brachii|brachialis|coracobrachialis/, 1200],
  ['triceps', /triceps brachii|anconeus/, 1200],
  ['core', /rectus abdominis|external oblique/, 3200],
  ['core', /serratus anterior/, 1600],
  ['core', /external intercostal/, 1500],
  ['quads', /rectus femoris|vastus/, 1400],
  ['hipflexors', /sartorius|tensor fasciae latae|iliacus|psoas major/, 1000],
  ['glutes', /gluteus/, 1400],
  ['calves', /gastrocnemius|soleus|plantaris/, 1200],
  ['calves', /tibialis posterior|flexor digitorum longus|flexor hallucis longus|popliteus/, 520],
  ['tendon', /calcaneal tendon|iliotibial tract|linea alba/, 500],
  ['shins', /tibialis anterior|fibularis|extensor hallucis longus|extensor digitorum longus/, 700],
  ['forearms', /brachioradialis|extensor carpi|flexor carpi|extensor digitorum$|extensor digiti minimi|extensor indicis|extensor pollicis|abductor pollicis longus|flexor digitorum superficialis|flexor digitorum profundus|flexor pollicis longus|palmaris longus|pronator teres|pronator quadratus|supinator/, 520],
  ['adductors', /adductor longus|adductor brevis|adductor magnus|adductor minimus|gracilis|pectineus/, 800],
  ['fill', /thyrohyoid ligament|stylohyoid ligament/, 200],
  ['neck', /sternocleidomastoid|splenius capitis|semispinalis capitis|levator scapulae|scalenus|omohyoid|sternohyoid|sternothyroid|thyrohyoid|digastric|mylohyoid|stylohyoid/, 520],
  ['fill', /^trachea$|thyroid cartilage|cricoid cartilage|inferior pharyngeal constrictor|^hyoid bone$/, 500],
  ['bone', /\brib$|costal cartilage/, 200],
  ['bone', /vertebra$|^atlas$|^axis$/, 120],
  ['bone', /sacrum|coccyx|hip bone|body of sternum|manubrium|xiphoid|clavicle|scapula$|humerus|radius$|ulna$|femur|tibia$|fibula$|patella/, 500],
];
// Fibre directions for broad muscles (right side, x<0; mirrored for the left). Others use their long axis.
const FIBER = [
  [/clavicular part of .*pectoralis major/, [-1, -0.5, 0]], [/sternocostal part of .*pectoralis major/, [-1, 0.12, 0]], [/abdominal part of .*pectoralis major/, [-1, 0.7, 0]],
  [/latissimus/, [-1, 0.85, 0.15]], [/descending part of .*trapezius/, [-1, -0.6, 0]], [/transverse part of .*trapezius/, [-1, 0, 0]], [/ascending part of .*trapezius/, [-1, 0.9, 0]],
  [/rhomboid/, [-1, -0.6, 0]], [/external oblique/, [1, -1, 0.2]], [/serratus anterior/, [0.3, -0.35, 1]], [/gluteus maximus/, [-1, -0.8, 0]],
  [/infraspinatus|supraspinatus|teres/, [-1, 0.25, 0]], [/rectus abdominis/, [0, 1, 0]],
];

function classify(name) {
  const n = name.toLowerCase().replace(/\b(left|right)\b/g, '').replace(/\s+/g, ' ').trim();
  if (EXCLUDE.test(name.toLowerCase())) return null;
  for (const [g, re, cap] of RULES) if (re.test(n)) return { g, cap };
  return null;
}
function partMesh(p) {
  const b = chunks[p.chunk];
  const pos = new Float32Array(b.buffer.slice(b.byteOffset + p.positions, b.byteOffset + p.positions + p.vertexCount * 12));
  const idx = new Uint32Array(b.buffer.slice(b.byteOffset + p.indices, b.byteOffset + p.indices + p.indexCount * 4));
  return weld(pos, idx);
}
function weld(pos, idx) { // source meshes split vertices along normals; merge by position so simplification can collapse edges
  const map = new Map(); const np = []; const ni = []; const remap = new Uint32Array(pos.length / 3);
  for (let i = 0; i < pos.length / 3; i++) {
    const key = Math.round(pos[i * 3] * 2e4) + ',' + Math.round(pos[i * 3 + 1] * 2e4) + ',' + Math.round(pos[i * 3 + 2] * 2e4);
    let v = map.get(key); if (v === undefined) { v = np.length / 3; map.set(key, v); np.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); } remap[i] = v;
  }
  for (let i = 0; i < idx.length; i += 3) { const a = remap[idx[i]], b = remap[idx[i + 1]], c = remap[idx[i + 2]]; if (a !== b && b !== c && a !== c) ni.push(a, b, c); }
  return compact(new Float32Array(np), new Uint32Array(ni));
}
function readStl(file) { // binary STL (mm, z-up, facing -y) -> welded mesh in atlas space (m, y-up, facing +z)
  const d = fs.readFileSync(file); const n = d.readUInt32LE(80);
  const map = new Map(); const pos = []; const idx = new Uint32Array(n * 3);
  let off = 84;
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) {
      const o = off + 12 + k * 12; const key = d.toString('latin1', o, o + 12);
      let v = map.get(key);
      if (v === undefined) { v = pos.length / 3; map.set(key, v); const x = d.readFloatLE(o), y = d.readFloatLE(o + 4), z = d.readFloatLE(o + 8); pos.push(x / 1000, z / 1000 + 0.062, -y / 1000 - 0.1005); }
      idx[i * 3 + k] = v;
    }
    off += 50;
  }
  return { pos: new Float32Array(pos), idx };
}
function compact(pos, idx) {
  const remap = new Int32Array(pos.length / 3).fill(-1); const np = []; const ni = new Uint32Array(idx.length);
  for (let i = 0; i < idx.length; i++) { let r = remap[idx[i]]; if (r < 0) { r = np.length / 3; remap[idx[i]] = r; np.push(pos[idx[i] * 3], pos[idx[i] * 3 + 1], pos[idx[i] * 3 + 2]); } ni[i] = r; }
  return { pos: new Float32Array(np), idx: ni };
}
function simplify(m, capTris, flags) {
  if (m.idx.length / 3 <= capTris) return compact(m.pos, m.idx);
  const [ni] = S.simplify(m.idx, m.pos, 3, capTris * 3, 0.05, flags || []);
  return compact(m.pos, ni);
}
function normals(m) {
  const n = new Float32Array(m.pos.length); const p = m.pos, ix = m.idx;
  for (let i = 0; i < ix.length; i += 3) {
    const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const q of [a, b, c]) { n[q] += nx; n[q + 1] += ny; n[q + 2] += nz; }
  }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
  return n;
}
function pcaAxis(pos) { // dominant axis by power iteration on the covariance matrix
  const n = pos.length / 3; let cx = 0, cy = 0, cz = 0;
  for (let i = 0; i < pos.length; i += 3) { cx += pos[i]; cy += pos[i + 1]; cz += pos[i + 2]; } cx /= n; cy /= n; cz /= n;
  const C = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < pos.length; i += 3) { const x = pos[i] - cx, y = pos[i + 1] - cy, z = pos[i + 2] - cz; C[0] += x * x; C[1] += x * y; C[2] += x * z; C[3] += y * y; C[4] += y * z; C[5] += z * z; }
  let v = [0.3, 1, 0.2];
  for (let k = 0; k < 40; k++) { const w = [C[0] * v[0] + C[1] * v[1] + C[2] * v[2], C[1] * v[0] + C[3] * v[1] + C[4] * v[2], C[2] * v[0] + C[4] * v[1] + C[5] * v[2]]; const l = Math.hypot(...w) || 1; v = w.map(x => x / l); }
  return { axis: v, c: [cx, cy, cz] };
}

// The external oblique mesh includes the flat tendon sheet that covers the abs. Cut it away in front so the rectus abdominis shows.
function cutAponeurosis(m) {
  const pos = m.pos.slice(); const nvv = pos.length / 3; const inside = new Uint8Array(nvv);
  const half = y => 0.062 + 0.012 * Math.min(1, Math.max(0, (y - 0.9) / 0.25));
  for (let i = 0; i < nvv; i++) if (pos[i * 3 + 2] > 0 && Math.abs(pos[i * 3]) < half(pos[i * 3 + 1])) inside[i] = 1;
  const keep = [];
  for (let i = 0; i < m.idx.length; i += 3) { const a = m.idx[i], b = m.idx[i + 1], c = m.idx[i + 2]; if (!(inside[a] && inside[b] && inside[c])) keep.push(a, b, c); }
  // snap the remaining inside vertices onto the cut line so the edge is clean instead of saw-toothed
  for (let i = 0; i < nvv; i++) if (inside[i]) pos[i * 3] = Math.sign(pos[i * 3] || 1) * half(pos[i * 3 + 1]);
  return weld(pos, new Uint32Array(keep));
}
// Tendinous intersections: press three shallow grooves across each rectus abdominis so the abs read as segments.
const ABS_Y = [1.081, 1.148, 1.212];
const absGroove = y => ABS_Y.reduce((s, g) => s + Math.exp(-(((y - g) / 0.0055) ** 2)), 0);
function sculptAbs(m) {
  const n = normals(m); const pos = m.pos.slice();
  for (let i = 0; i < pos.length; i += 3) if (n[i + 2] > 0.15) { const d = 0.0045 * Math.min(1, absGroove(pos[i + 1])) * Math.min(1, (n[i + 2] - 0.15) * 3); pos[i] -= n[i] * d; pos[i + 1] -= n[i + 1] * d; pos[i + 2] -= n[i + 2] * d; }
  return { pos, idx: m.idx };
}
// Faceless mannequin head. Measures how far the skin reaches from the head centre in every direction (on an icosphere),
// drops narrow bumps (ears, nose, lips), fills the gaps (eye openings, neck hole) and blurs what is left into one closed shape.
function icosphere(level) {
  const t = (1 + Math.sqrt(5)) / 2;
  let v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(p => { const l = Math.hypot(...p); return p.map(x => x / l); });
  let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let s = 0; s < level; s++) {
    const mid = new Map(); const nf = [];
    const m = (a, b) => { const k = a < b ? a + ',' + b : b + ',' + a; let i = mid.get(k); if (i === undefined) { const p = [v[a][0] + v[b][0], v[a][1] + v[b][1], v[a][2] + v[b][2]]; const l = Math.hypot(...p); i = v.length; v.push(p.map(x => x / l)); mid.set(k, i); } return i; };
    for (const [a, b, c] of f) { const ab = m(a, b), bc = m(b, c), ca = m(c, a); nf.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); }
    f = nf;
  }
  return { v, f };
}
function mannequinHead(m) {
  const OPEN = 10, CLOSE = 14, BLUR = 70, LO_OPEN = 4, LO_BLUR = 12, M0 = -0.8, M1 = -0.5; // ring counts on the level-5 sphere (about 3.5 mm per ring) and the blend band (direction y)
  const P = m.pos; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[i + k]); hi[k] = Math.max(hi[k], P[i + k]); }
  const c = [0, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
  const { v, f } = icosphere(5); const n = v.length; // measure on a fine sphere, output the coarser one (its vertices come first)
  const tris = [];
  for (let i = 0; i < m.idx.length; i += 3) {
    const a = m.idx[i] * 3, b = m.idx[i + 1] * 3, d = m.idx[i + 2] * 3;
    tris.push([P[a] - c[0], P[a + 1] - c[1], P[a + 2] - c[2], P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2], P[d] - P[a], P[d + 1] - P[a + 1], P[d + 2] - P[a + 2]]);
  }
  const r0 = new Float64Array(n).fill(NaN);
  for (let i = 0; i < n; i++) { // Moller-Trumbore from the centre, keep the outermost hit
    const [dx, dy, dz] = v[i]; let best = 0;
    for (const T of tris) {
      const px = dy * T[8] - dz * T[7], py = dz * T[6] - dx * T[8], pz = dx * T[7] - dy * T[6];
      const det = T[3] * px + T[4] * py + T[5] * pz; if (Math.abs(det) < 1e-12) continue;
      const inv = 1 / det; const u = -(T[0] * px + T[1] * py + T[2] * pz) * inv; if (u < 0 || u > 1) continue;
      const qx = -T[1] * T[5] + T[2] * T[4], qy = -T[2] * T[3] + T[0] * T[5], qz = -T[0] * T[4] + T[1] * T[3];
      const w = (dx * qx + dy * qy + dz * qz) * inv; if (w < 0 || u + w > 1) continue;
      const tt = (T[6] * qx + T[7] * qy + T[8] * qz) * inv; if (tt > best) best = tt;
    }
    if (best > 0) r0[i] = best;
  }
  const nb = Array.from({ length: n }, () => new Set());
  for (const [a, b, d] of f) { nb[a].add(b); nb[a].add(d); nb[b].add(a); nb[b].add(d); nb[d].add(a); nb[d].add(b); }
  const N = nb.map(s => [...s]);
  const miss = []; for (let i = 0; i < n; i++) if (isNaN(r0[i])) miss.push(i);
  for (let todo = miss.slice(); todo.length;) { // grow known values into the gaps ring by ring, then relax them
    const got = [];
    for (const i of todo) { let s = 0, k = 0; for (const u of N[i]) if (!isNaN(r0[u])) { s += r0[u]; k++; } if (k) got.push([i, s / k]); }
    if (!got.length) break; for (const [i, x] of got) r0[i] = x; const done = new Set(got.map(g => g[0])); todo = todo.filter(i => !done.has(i));
  }
  for (let it = 0; it < 300; it++) for (const i of miss) { let s = 0; for (const u of N[i]) s += r0[u]; r0[i] = s / N[i].length; }
  const morph = (r, fn, k) => { for (let j = 0; j < k; j++) { const q = r.slice(); for (let i = 0; i < n; i++) { let x = r[i]; for (const u of N[i]) x = fn(x, r[u]); q[i] = x; } r = q; } return r; };
  const blur = (r, k) => { for (let j = 0; j < k; j++) { const q = r.slice(); for (let i = 0; i < n; i++) { let s = 0; for (const u of N[i]) s += r[u]; q[i] = 0.5 * r[i] + 0.5 * s / N[i].length; } r = q; } return r; };
  const open = (r, k) => morph(morph(r, Math.min, k), Math.max, k), close = (r, k) => morph(morph(r, Math.max, k), Math.min, k);
  const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  // upper head: drop ears and nose, bridge the eye hollows, blur hard. Jaw and neck stump: stay close to the real skin so nothing underneath pokes out.
  const o = open(r0, OPEN); const cl = close(o, CLOSE);
  const up = blur(o.map((x, i) => x + (cl[i] - x) * ss(-0.5, -0.1, v[i][1])), BLUR);
  const low = blur(open(r0, LO_OPEN), LO_BLUR);
  const r = blur(up.map((x, i) => low[i] + (x - low[i]) * ss(M0, M1, v[i][1])), 6);
  const out = icosphere(4); const nn = out.v.length;
  const pos = new Float32Array(nn * 3); for (let i = 0; i < nn; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = c[k] + v[i][k] * r[i];
  console.log('head: centre', c.map(x => x.toFixed(3)), 'src tris', tris.length, 'filled', miss.length, 'of', n);
  return { pos, idx: new Uint32Array(out.f.flat()) };
}
const parts = [];
function add(name, g, m, cap, flags) {
  m = simplify(m, cap, flags);
  const { axis, c } = pcaAxis(m.pos);
  let f = axis; const low = name.toLowerCase();
  for (const [re, d] of FIBER) if (re.test(low)) { f = [d[0] * (c[0] > 0 ? -1 : 1), d[1], d[2]]; break; }
  const l = Math.hypot(...f); f = f.map(x => x / l);
  parts.push({ name, g, m, f, c });
}
let srcTris = 0;
for (const p of atlas.parts) {
  if (p.system === 'integumentary') continue;
  const c = classify(p.name); if (!c) continue;
  srcTris += p.indexCount / 3;
  let m = partMesh(p), flags;
  if (/external oblique/i.test(p.name)) { m = cutAponeurosis(m); flags = ['LockBorder']; }
  add(p.name, c.g, m, c.cap, flags);
}
for (const [file, name, g, cap] of [['FMA13358', 'Right latissimus dorsi', 'back', 2600], ['FMA13359', 'Left latissimus dorsi', 'back', 2600], ['FMA13377', 'Right rectus abdominis', 'core', 3000], ['FMA13378', 'Left rectus abdominis', 'core', 3000]]) {
  let m = readStl(path.join(STLDIR, file + '.stl'));
  if (g === 'core') m = sculptAbs(m);
  add(name, g, m, cap);
}
// Skin: keep only head, hands and feet so the figure reads as a body rather than a skeleton there.
{
  const sk = partMesh(atlas.parts.find(p => p.name === 'Skin'));
  const regions = { head: (x, y) => y > 1.492, hands: (x, y) => y < 0.9 && Math.abs(x) > 0.205, feet: (x, y) => y < 0.1 };
  const caps = { head: 5200, hands: 5200, feet: 2600 };
  for (const r in regions) {
    const keep = [];
    for (let i = 0; i < sk.idx.length; i += 3) {
      const a = sk.idx[i] * 3, b = sk.idx[i + 1] * 3, c = sk.idx[i + 2] * 3;
      const x = (sk.pos[a] + sk.pos[b] + sk.pos[c]) / 3, y = (sk.pos[a + 1] + sk.pos[b + 1] + sk.pos[c + 1]) / 3;
      if (regions[r](x, y)) keep.push(sk.idx[i], sk.idx[i + 1], sk.idx[i + 2]);
    }
    let m = compact(sk.pos, new Uint32Array(keep));
    // A realistic face on a muscle figure looks unsettling, so rebuild the head as a smooth, faceless mannequin head.
    if (r === 'head') m = mannequinHead(m);
    add('Skin of ' + r, 'skin', m, caps[r], ['LockBorder']);
  }
}

// ---- merge by group ----
parts.sort((a, b) => GROUPS.indexOf(a.g) - GROUPS.indexOf(b.g));
let nv = 0, ni = 0; for (const p of parts) { nv += p.m.pos.length / 3; ni += p.m.idx.length; }
const AOM = new Float32Array(nv).fill(1); const AOFIX = new Float32Array(nv).fill(-1);
const POS = new Float32Array(nv * 3), NRM = new Float32Array(nv * 3), FIB = new Float32Array(nv * 3), IDX = new Uint32Array(ni), VG = new Uint8Array(nv);
const groups = []; let vo = 0, io = 0;
for (const g of GROUPS) {
  const start = io; let cx = 0, cy = 0, cz = 0, cn = 0; const names = [];
  for (const p of parts.filter(p => p.g === g)) {
    const n = normals(p.m);
    POS.set(p.m.pos, vo * 3); NRM.set(n, vo * 3);
    if (p.name === 'Skin of head') for (let i = 0; i < p.m.pos.length / 3; i++) { const t = Math.min(1, Math.max(0, (n[i * 3 + 1] + 0.95) / 1.1)); AOFIX[vo + i] = 0.58 + 0.38 * t * t * (3 - 2 * t); } // a smooth shape wants smooth shading, voxel AO is too noisy for it
    if (/rectus abdominis/i.test(p.name)) for (let i = 0; i < p.m.pos.length / 3; i++) if (n[i * 3 + 2] > 0.15) AOM[vo + i] = 1 - 0.5 * Math.min(1, absGroove(p.m.pos[i * 3 + 1]));
    for (let i = 0; i < p.m.pos.length / 3; i++) { FIB.set(p.f, (vo + i) * 3); VG[vo + i] = GROUPS.indexOf(g); cx += p.m.pos[i * 3]; cy += p.m.pos[i * 3 + 1]; cz += p.m.pos[i * 3 + 2]; cn++; }
    for (let i = 0; i < p.m.idx.length; i++) IDX[io + i] = p.m.idx[i] + vo;
    vo += p.m.pos.length / 3; io += p.m.idx.length; names.push(p.name);
  }
  if (io === start) continue;
  groups.push({ id: g, start, count: io - start, center: [cx / cn, cy / cn, cz / cn].map(x => +x.toFixed(4)), parts: names.length });
  console.log(g.padEnd(11), String((io - start) / 3).padStart(7), 'tris', names.length, 'parts');
}
console.log('total', nv, 'verts', ni / 3, 'tris from', srcTris, 'source tris');

// ---- bake ambient occlusion on a voxel grid ----
const VS = 0.004, MIN = [-0.36, -0.01, -0.17], DIM = [Math.ceil(0.72 / VS), Math.ceil(1.75 / VS), Math.ceil(0.34 / VS)];
const grid = new Uint8Array(DIM[0] * DIM[1] * DIM[2]);
const cell = (x, y, z) => { const i = Math.floor((x - MIN[0]) / VS), j = Math.floor((y - MIN[1]) / VS), k = Math.floor((z - MIN[2]) / VS); return (i < 0 || j < 0 || k < 0 || i >= DIM[0] || j >= DIM[1] || k >= DIM[2]) ? -1 : (k * DIM[1] + j) * DIM[0] + i; };
for (let t = 0; t < ni; t += 3) {
  const a = IDX[t] * 3, b = IDX[t + 1] * 3, c = IDX[t + 2] * 3;
  const e = Math.max(Math.hypot(POS[b] - POS[a], POS[b + 1] - POS[a + 1], POS[b + 2] - POS[a + 2]), Math.hypot(POS[c] - POS[a], POS[c + 1] - POS[a + 1], POS[c + 2] - POS[a + 2]), Math.hypot(POS[c] - POS[b], POS[c + 1] - POS[b + 1], POS[c + 2] - POS[b + 2]));
  const n = Math.max(1, Math.ceil(e / (VS * 0.5)));
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
    const u = i / n, v = j / n, w = 1 - u - v; const q = cell(POS[a] * w + POS[b] * u + POS[c] * v, POS[a + 1] * w + POS[b + 1] * u + POS[c + 1] * v, POS[a + 2] * w + POS[b + 2] * u + POS[c + 2] * v);
    if (q >= 0) grid[q] = 1;
  }
}
const ND = 40, dirs = [];
for (let i = 0; i < ND; i++) { const z = Math.sqrt((i + 0.5) / ND), r = Math.sqrt(1 - z * z), a = i * 2.399963; dirs.push([r * Math.cos(a), r * Math.sin(a), z]); }
const AO = new Uint8Array(nv); const STEPS = 16, START = 0.007;
for (let v = 0; v < nv; v++) {
  const nx = NRM[v * 3], ny = NRM[v * 3 + 1], nz = NRM[v * 3 + 2];
  let tx, ty, tz; if (Math.abs(nx) < 0.8) { tx = 0; ty = -nz; tz = ny; } else { tx = nz; ty = 0; tz = -nx; }
  let l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
  const bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx;
  const px = POS[v * 3] + nx * START, py = POS[v * 3 + 1] + ny * START, pz = POS[v * 3 + 2] + nz * START;
  let occ = 0;
  for (const d of dirs) {
    const dx = tx * d[0] + bx * d[1] + nx * d[2], dy = ty * d[0] + by * d[1] + ny * d[2], dz = tz * d[0] + bz * d[1] + nz * d[2];
    for (let s = 1; s <= STEPS; s++) { const q = cell(px + dx * s * VS, py + dy * s * VS, pz + dz * s * VS); if (q >= 0 && grid[q]) { occ += 1 - (s - 1) / STEPS; break; } }
  }
  AO[v] = Math.round(255 * (AOFIX[v] >= 0 ? AOFIX[v] : Math.max(0, 1 - 1.15 * occ / ND) * AOM[v]));
}
// smooth AO once across edges so voxel noise does not show
{
  const sum = new Float32Array(nv), cnt = new Float32Array(nv);
  for (let t = 0; t < ni; t += 3) for (let k = 0; k < 3; k++) { const a = IDX[t + k], b = IDX[t + (k + 1) % 3]; sum[a] += AO[b]; cnt[a]++; sum[b] += AO[a]; cnt[b]++; }
  for (let v = 0; v < nv; v++) if (cnt[v]) AO[v] = Math.round(0.5 * AO[v] + 0.5 * sum[v] / cnt[v]);
}

// ---- reorder each group for compression, quantize and encode ----
const bmin = [1e9, 1e9, 1e9], bmax = [-1e9, -1e9, -1e9];
for (let i = 0; i < nv * 3; i++) { const k = i % 3; if (POS[i] < bmin[k]) bmin[k] = POS[i]; if (POS[i] > bmax[k]) bmax[k] = POS[i]; }
const STRIDE = 12; const VB = new Uint8Array(nv * STRIDE); const dv = new DataView(VB.buffer); const OI = new Uint32Array(ni);
let base = 0;
for (const g of groups) {
  const sub = IDX.slice(g.start, g.start + g.count); let lo = 1e12; for (const x of sub) if (x < lo) lo = x;
  for (let i = 0; i < sub.length; i++) sub[i] -= lo;
  const [remap, unique] = E.reorderMesh(sub, true, true);
  for (let old = 0; old < remap.length; old++) {
    const nw = remap[old]; if (nw === 0xffffffff) continue; const s = old + lo, o = (base + nw) * STRIDE;
    for (let k = 0; k < 3; k++) dv.setUint16(o + k * 2, Math.round(65535 * (POS[s * 3 + k] - bmin[k]) / (bmax[k] - bmin[k])), true);
    VB[o + 6] = AO[s]; VB[o + 7] = VG[s];
    for (let k = 0; k < 3; k++) dv.setInt8(o + 8 + k, Math.round(127 * FIB[s * 3 + k]));
  }
  for (let i = 0; i < sub.length; i++) OI[g.start + i] = sub[i] + base;
  base += unique;
}
if (base !== nv) throw new Error('vertex count mismatch ' + base + ' ' + nv);
const venc = E.encodeVertexBuffer(VB, nv, STRIDE);
const ienc = E.encodeIndexBuffer(new Uint8Array(OI.buffer), ni, 4);
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'body.bin'), Buffer.concat([Buffer.from(venc), Buffer.from(ienc)]));
const meta = { v: 1, nv, ni, stride: STRIDE, vbytes: venc.length, ibytes: ienc.length, min: bmin.map(x => +x.toFixed(5)), max: bmax.map(x => +x.toFixed(5)), groups: groups.map(({ id, start, count, center }) => ({ id, start, count, center })),
  credit: 'Anatomy: BodyParts3D, (c) The Database Center for Life Science, licensed under CC Attribution 4.0 International. Simplified and regrouped for Liftrank.' };
fs.writeFileSync(path.join(OUT, 'body.json'), JSON.stringify(meta));
console.log('body.bin', venc.length + ienc.length, 'bytes (vertex', venc.length, 'index', ienc.length + ')');
