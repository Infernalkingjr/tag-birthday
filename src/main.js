import * as T from 'three';

/* ---------- easy things to tweak ---------- */
const CLICKS_TO_OPEN = 35;
const PUSH_PER_KEY = 0.022;     // how much each key press helps
const FIGHT_BACK = 0.08;        // how fast the flames recover, per second

const $ = s => document.querySelector(s);
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const pick = a => a[Math.random() * a.length | 0];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const easeOut = t => 1 - (1 - t) ** 3;
const bounce = t => { const c = 1.9; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };

/* ---------- sound ---------- */
const music = new Audio('audio/aria-math.mp3');
music.loop = true; music.volume = 0.45;
const sfx = {};
for (const n of ['levelup', 'orb', 'click', 'fizz', 'pop', 'hit1', 'hit2', 'hit3', 'break', 'blast', 'twinkle', 'page', 'toast']) {
  sfx[n] = Array.from({ length: n.startsWith('hit') || n === 'pop' ? 4 : 1 }, () => { const a = new Audio(`audio/${n}.mp3`); a.preload = 'auto'; return a; });
}
const turn = {};
function play(n, vol = 0.6, rate = 1) {
  const a = sfx[n][turn[n] = ((turn[n] ?? -1) + 1) % sfx[n].length];
  a.currentTime = 0; a.volume = vol; a.preservesPitch = false; a.playbackRate = rate;
  a.play().catch(() => {});
}
$('#mute').onclick = e => {
  music.muted = !music.muted;
  e.target.textContent = 'Music: ' + (music.muted ? 'off' : 'on');
  e.target.setAttribute('aria-pressed', music.muted);
  e.target.blur();
};

/* ---------- pixel textures, all drawn here ---------- */
function tex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw((x, y, col, ww = 1, hh = 1) => { g.fillStyle = col; g.fillRect(x, y, ww, hh); }, g);
  const t = new T.CanvasTexture(c);
  t.magFilter = T.NearestFilter; t.minFilter = T.NearestMipmapLinearFilter; t.colorSpace = T.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
const noise = (w, h, cols) => p => { for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) p(x, y, pick(cols)); };
const REDS = ['#c81f28', '#bd1a24', '#d0262f', '#b81822'], GOLDS = ['#e2b23a', '#d9a62f', '#ecc04b'];
const GRASS = ['#5fae38', '#57a233', '#68b83f', '#4f962e', '#62b03a'], DIRT = ['#866043', '#79553a', '#8f684a', '#6c4a31'];

const mat = (map, o = {}) => new T.MeshLambertMaterial({ map, ...o });
const flat = (color, o = {}) => new T.MeshLambertMaterial({ color, ...o });

const grassTop = tex(64, 64, noise(64, 64, GRASS), [20, 20]);
const grassSide = tex(16, 16, p => { noise(16, 16, DIRT)(p); for (let x = 0; x < 16; x++) p(x, 0, pick(GRASS), 1, 3 + rnd(3) | 0); });
const water = tex(32, 32, noise(32, 32, ['#2b63cf', '#2a5fc6', '#3069d6', '#2a5dc2']), [14, 8]);
const wrap = tex(32, 32, p => { noise(32, 32, REDS)(p); for (let y = 0; y < 32; y++) for (let x = 13; x < 19; x++) p(x, y, pick(GOLDS)); });
const wrapTop = tex(32, 32, p => { noise(32, 32, REDS)(p); for (let y = 0; y < 32; y++) for (let x = 13; x < 19; x++) { p(x, y, pick(GOLDS)); p(y, x, pick(GOLDS)); } });
const gold = tex(8, 8, noise(8, 8, GOLDS));
const inside = tex(16, 16, noise(16, 16, ['#8c1219', '#83101a', '#95151d']));
const logT = tex(16, 16, p => { for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) p(x, y, pick(x % 4 < 2 ? ['#6b4f2c', '#644927'] : ['#54391d', '#5b4022'])); });
const leafT = tex(16, 16, (p, g) => { noise(16, 16, ['#3f8a2c', '#357a25', '#4a9934', '#2f6d20'])(p); for (let i = 0; i < 38; i++) g.clearRect(rnd(16) | 0, rnd(16) | 0, 1, 1); });
const cakeSide = tex(32, 32, p => {
  noise(32, 32, ['#cf8a3c', '#c47e32', '#d89645', '#ba742c'])(p);
  for (let x = 0; x < 32; x++) { p(x, 17, pick(['#d92f3c', '#e03844']), 1, 4); if (rnd() < .12) p(x, 18, '#f08a92', 1, 2); }
  for (let x = 0; x < 32; x += 2) p(x, 0, '#fff3cd', 2, 6 + pick([0, 0, 0, 2, 4]));
});
const cakeTop = tex(32, 32, noise(32, 32, ['#fff6d8', '#fff3cd', '#fffae6']));
const stripe = (a, b) => tex(4, 16, p => { for (let x = 0; x < 4; x++) for (let y = 0; y < 16; y++) p(x, y, (x + y) % 6 < 3 ? a : b); });
const planksURL = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d');
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    g.fillStyle = y % 4 === 3 || x === ((y >> 2) % 2 ? 4 : 12) ? '#5f4826' : pick(['#8d6e40', '#86683b', '#947546']);
    g.fillRect(x, y, 1, 1);
  }
  return c.toDataURL();
})();
document.documentElement.style.setProperty('--planks', `url(${planksURL})`);

/* block-breaking cracks: each stage keeps growing the same lines */
const crackStages = (() => {
  const seeds = Array.from({ length: 11 }, () => ({ x: 16, y: 16, a: rnd(Math.PI * 2) }));
  const pts = [];
  for (let s = 0; s < 9; s++) {
    const add = [];
    for (const k of seeds) for (let i = 0; i < 3; i++) { k.a += rnd(-.7, .7); k.x += Math.cos(k.a); k.y += Math.sin(k.a); add.push([k.x | 0, k.y | 0]); }
    pts.push(add);
  }
  return pts.map((_, s) => tex(32, 32, (p) => pts.slice(0, s + 1).flat().forEach(([x, y]) => { p(x, y, '#1a0204'); p(x + 1, y, 'rgba(255,190,170,.35)'); })));
})();

/* ---------- world ---------- */
let gl = null;
try { gl = new T.WebGLRenderer({ canvas: $('#world'), antialias: true }); } catch { /* handled in start */ }
const scene = new T.Scene();
const cam = new T.PerspectiveCamera(45, 1, .1, 120);
const NIGHT = new T.Color('#1d2757'), DAY = new T.Color('#5c8be0');
scene.background = NIGHT.clone();
scene.fog = new T.Fog(NIGHT.clone(), 16, 52);
const hemi = new T.HemisphereLight('#cfe0ff', '#5b7a45', .9); scene.add(hemi);
const sun = new T.DirectionalLight('#fff1d0', .8);
sun.position.set(5, 9, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, far: 30 }); sun.shadow.bias = -.0008; sun.shadow.normalBias = .03;
scene.add(sun);
const glow = new T.PointLight('#ffae45', 14, 12, 1.6); glow.position.set(0, 4, 2.5); scene.add(glow);

const box = (w, h, d, m, x = 0, y = 0, z = 0, parent = scene) => {
  const b = new T.Mesh(new T.BoxGeometry(w, h, d), m); b.position.set(x, y, z);
  b.castShadow = b.receiveShadow = true; parent.add(b); return b;
};
{
  const gm = mat(grassTop);
  const g = new T.Mesh(new T.PlaneGeometry(80, 22), gm); g.rotation.x = -Math.PI / 2; g.position.z = 2; g.receiveShadow = true; scene.add(g);
  const sand = new T.Mesh(new T.PlaneGeometry(80, 30), mat(water)); sand.rotation.x = -Math.PI / 2; sand.position.set(0, -.3, -22); scene.add(sand);
  const bankT = grassSide.clone(); bankT.wrapS = T.RepeatWrapping; bankT.repeat.set(80, 1);
  // far shore, stepped like real terrain
  const top = grassTop.clone(); top.repeat.set(20, 1); top.needsUpdate = true;
  for (let i = 0; i < 5; i++) {
    const m = box(80, 1, 4, [mat(grassSide), mat(grassSide), mat(top), mat(top), mat(bankT), mat(bankT)], i * 3 - 6, i - .2, -27 - i * 3); m.castShadow = false;
  }
}
function tree(x, z, h, y = 0) {
  box(1, h, 1, mat(logT), x, y + h / 2, z);
  const lm = mat(leafT, { alphaTest: .5, side: T.DoubleSide }), spots = [];
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (let k = 0; k < 4; k++) {
    const r = k < 2 ? 2 : 1;
    if (Math.abs(a) > r || Math.abs(b) > r || (Math.abs(a) === r && Math.abs(b) === r && rnd() < .6)) continue;
    spots.push([x + a, y + h - 1.5 + k, z + b]);
  }
  const im = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), lm, spots.length), m = new T.Matrix4();
  spots.forEach((s, i) => im.setMatrixAt(i, m.makeTranslation(...s))); im.castShadow = true; scene.add(im);
}
tree(-7.5, -4, 5); tree(7.8, -3.5, 5); tree(-13, -6.5, 6); tree(14, -6, 5);
tree(-10, -30, 4, 1); tree(3, -33, 4, 2); tree(15, -31, 4, 2); tree(-20, -34, 5, 2);
const clouds = new T.Group(); scene.add(clouds);
for (let i = 0; i < 12; i++) {
  const c = box(rnd(4, 9) | 0, 1, rnd(3, 6) | 0, new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .75, fog: false }), rnd(-36, 36), rnd(13, 18), rnd(-42, -32), clouds);
  c.castShadow = c.receiveShadow = false;
}

/* party decorations: hidden until the gift bursts */
const party = new T.Group(); scene.add(party); party.visible = false;
const COL = ['#d92f3c', '#e8b02c', '#2f78c0', '#4aa84a', '#e8659d', '#e57a1f'];
const bunting = new T.Group(); party.add(bunting);
{
  box(13.2, .06, .06, flat('#d9c39a'), 0, 0, 0, bunting);
  const flags = COL.map(c => new T.MeshLambertMaterial({ transparent: true, side: T.DoubleSide, alphaTest: .5, map: tex(8, 8, p => [[0, 8], [1, 6], [1, 6], [2, 4], [2, 4], [3, 2], [3, 2]].forEach(([x, w], y) => { p(x, y, c, w, 1); p(x + w - 1, y, '#0002', 1, 1); })) }));
  for (let i = 0; i < 22; i++) { const f = new T.Mesh(new T.PlaneGeometry(.52, .62), flags[i % 6]); f.position.set(-6.2 + i * .59, -.33, 0); bunting.add(f); }
  bunting.position.z = -2.6;
}
const balloons = [];
function balloon(x, y, z, c) {
  const g = new T.Group(), m = flat(c), r = 4, s = .13, pos = [];
  for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let d = -r; d <= r; d++) { const l = Math.hypot(a, b, d); if (l <= r + .2 && l > r - 1.2) pos.push([a * s, b * s, d * s]); }
  const im = new T.InstancedMesh(new T.BoxGeometry(s, s, s), m, pos.length), mm = new T.Matrix4();
  pos.forEach((p, i) => im.setMatrixAt(i, mm.makeTranslation(...p))); im.castShadow = true; g.add(im);
  const shine = new T.MeshBasicMaterial({ color: '#fff' });
  box(s, s * 2, .02, shine, -.2, .18, .5, g).castShadow = false; box(s, s, .02, shine, -.07, .31, .5, g).castShadow = false;
  box(.03, y, .03, flat('#eee0c4'), 0, -y / 2 - .5, 0, g);
  g.position.set(x, -4, z); g.userData = { y, t: rnd(6) }; party.add(g); balloons.push(g);
}
balloon(-4.2, 2.9, -1.2, COL[0]); balloon(-3.5, 3.5, -1.7, COL[1]); balloon(-4.8, 3.7, -1.8, COL[2]);
balloon(4.2, 2.9, -1.2, COL[4]); balloon(3.5, 3.5, -1.7, COL[3]); balloon(4.8, 3.7, -1.8, COL[1]);

/* gift */
const gift = new T.Group(); scene.add(gift);
const S = 2, crackMat = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
const cracks = [], walls = [];
for (let i = 0; i < 4; i++) {
  const turnG = new T.Group(); turnG.rotation.y = i * Math.PI / 2; gift.add(turnG);
  const hinge = new T.Group(); hinge.position.set(0, .04, S / 2); turnG.add(hinge);
  const wm = mat(wrap), im = mat(inside);
  box(S, S, .08, [wm, wm, wm, wm, wm, im], 0, S / 2, -.04, hinge);
  const c = new T.Mesh(new T.PlaneGeometry(S, S), crackMat); c.position.set(0, S / 2, .012); c.visible = false; hinge.add(c); cracks.push(c);
  walls.push(hinge);
}
box(S, .08, S, mat(inside), 0, .04, 0, gift);
const lid = new T.Group(); lid.position.y = S + .04; gift.add(lid);
{
  const side = tex(32, 8, p => { noise(32, 8, REDS)(p); for (let y = 0; y < 8; y++) for (let x = 13; x < 19; x++) p(x, y, pick(GOLDS)); });
  const sm = mat(side), tm = mat(wrapTop);
  box(S + .2, .42, S + .2, [sm, sm, tm, tm, sm, sm], 0, .2, 0, lid);
  const c = new T.Mesh(new T.PlaneGeometry(S, S), crackMat); c.rotation.x = -Math.PI / 2; c.position.y = .425; c.visible = false; lid.add(c); cracks.push(c);
  const gm = mat(gold);
  for (const d of [-1, 1]) {
    box(.22, .2, .34, gm, d * .25, .52, 0, lid); box(.2, .5, .34, gm, d * .66, .72, 0, lid);
    box(.5, .18, .34, gm, d * .42, .95, 0, lid); box(.32, .12, .3, gm, d * .34, .46, .38, lid);
  }
  box(.3, .34, .42, gm, 0, .6, 0, lid);
}

/* cake */
const cake = new T.Group(); scene.add(cake); cake.visible = false;
{ const s = mat(cakeSide), t = mat(cakeTop); box(1.5, 1.5, 1.5, [s, s, t, t, s, s], 0, .75, 0, cake); box(1.8, .1, 1.8, flat('#f4ecd8'), 0, .02, 0, cake); }
const candles = [['#fff6d8', '#ee6079'], ['#fff6d8', '#3fb4dd'], ['#fff6d8', '#f2bd2c']].map(([a, b], i) => {
  const g = new T.Group(); g.position.set((i - 1) * .46, 1.5, 0); cake.add(g);
  box(.16, .72, .16, mat(stripe(a, b)), 0, .36, 0, g); box(.05, .1, .05, flat('#2b2118'), 0, .77, 0, g);
  const f = new T.Group(); f.position.y = .8; g.add(f);
  for (const [w, h, y, c] of [[.2, .2, .1, '#ff8a1c'], [.14, .2, .24, '#ffc02e'], [.08, .14, .38, '#fff3b0']]) box(w, h, w, new T.MeshBasicMaterial({ color: c }), 0, y, 0, f).castShadow = false;
  const halo = new T.Sprite(new T.SpriteMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, map: (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,180,70,.55)'); gr.addColorStop(1, 'rgba(255,150,40,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); })() }));
  halo.scale.setScalar(1.1); halo.position.y = .2; f.add(halo);
  return { g, f, lit: true, x: (i - 1) * .46 };
});

/* 3D voxel bits: wrapping scraps and smoke */
const bits = [], bitGeo = new T.BoxGeometry(1, 1, 1);
const bitMats = Object.fromEntries([...COL, '#c81f28', '#e2b23a', '#d8d8dc'].map(c => [c, flat(c)]));
function bit(x, y, z, c, v, size, life, grav = 12) {
  if (bits.length > 260) return;
  const m = new T.Mesh(bitGeo, bitMats[c]); m.position.set(x, y, z); m.scale.setScalar(size); scene.add(m);
  bits.push({ m, v, life, max: life, size, grav });
}

/* ---------- 2D confetti over everything ---------- */
const fx = $('#fx'), fg = fx.getContext('2d'); let conf = [];
function confetti(n, x = .5, y = .5, pow = 1) {
  if (calm) n = n / 4 | 0;
  for (let i = 0; i < n; i++) { const a = rnd(Math.PI * 2), s = rnd(200, 1000) * pow; conf.push({ x: x * innerWidth, y: y * innerHeight, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 350 * pow, c: pick(COL), s: pick([6, 8, 10, 14]), p: rnd(6) }); }
}

/* ---------- game flow ---------- */
let stage = 'title', clicks = 0, shake = 0, openT = -1, push = 0, best = 0, t = 0, lastKey = -9, wait = [];
const later = (s, f) => wait.push({ at: t + s, f });
const go = s => {
  stage = s; document.body.dataset.stage = s;
  document.querySelectorAll('.screen').forEach(e => e.classList.toggle('on', e.dataset.for.split(' ').includes(s)));
};
const bar = (v, label) => { $('#xpfill').style.width = v * 100 + '%'; $('#xpnum').textContent = label; };
const task = s => { if ($('#task').textContent !== s) $('#task').textContent = s; };
let toastTimer;
function toast(s) { $('#toastText').textContent = s; $('#toast').classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('#toast').classList.remove('on'), 4500); }

function reset() {
  clicks = push = best = shake = 0; openT = -1; wait = []; conf = [];
  gift.visible = lid.visible = true; lid.position.set(0, S + .04, 0); lid.rotation.set(0, 0, 0);
  walls.forEach(w => w.rotation.x = 0); cracks.forEach(c => c.visible = false);
  cake.visible = party.visible = false; candles.forEach(c => { c.lit = true; c.f.visible = true; });
  bar(0, ''); task('Spam click the gift!'); go('gift');
}

function hit(x = .5, y = .6) {
  if (stage !== 'gift' || openT >= 0) return;
  clicks++; shake = Math.min(1, shake + .3);
  const k = clicks / CLICKS_TO_OPEN;
  play(pick(['hit1', 'hit2', 'hit3']), .7, .8 + k * .6);
  for (let i = 0; i < 4; i++) bit(rnd(-1, 1), rnd(.6, 2.4), 1.15, pick(['#c81f28', '#e2b23a']), [rnd(-3, 3), rnd(2, 5), rnd(1, 4)], rnd(.06, .15), .9);
  const s = clamp(Math.ceil(k * 9) - 1, 0, 8);
  crackMat.map = crackStages[s]; crackMat.needsUpdate = true; cracks.forEach(c => c.visible = true);
  bar(Math.min(1, k), clicks);
  task(k < .35 ? 'Spam click the gift!' : k < .7 ? 'Faster! It’s cracking!' : 'Almost there!');
  const e = $('#task'); e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump');
  if (clicks >= CLICKS_TO_OPEN) open();
}
function open() {
  openT = t; play('break', .9); play('blast', .8); confetti(200, .5, .55, 1.1); cracks.forEach(c => c.visible = false);
  for (let i = 0; i < 90; i++) bit(rnd(-1, 1), rnd(.3, 2.3), rnd(-1, 1), pick([...COL, '#c81f28', '#e2b23a']), [rnd(-7, 7), rnd(4, 11), rnd(-6, 6)], rnd(.08, .24), rnd(1.2, 2.4));
  cake.visible = party.visible = true; task('');
  bar(0, '');
  later(.5, () => play('twinkle', .5));
  later(2.1, () => { go('cake'); task('Mash your keyboard to blow out the candles!'); });
}
function blow() {
  if (stage !== 'cake') return;
  lastKey = t; push = Math.min(1, push + PUSH_PER_KEY); play('pop', .25, rnd(.7, 1.3));
  bit(rnd(-.7, .7), cake.position.y + rnd(2.1, 2.7), 1.6, '#d8d8dc', [rnd(-.5, .5), rnd(.2, .8), -5], .07, .35, 0);
}
function smoke(c) { for (let i = 0; i < 9; i++) bit(c.x + rnd(-.08, .08), cake.position.y + 2.4, 0, '#d8d8dc', [rnd(-.3, .3), rnd(.6, 1.6), rnd(-.3, .3)], rnd(.05, .13), rnd(.8, 1.6), 0); }
function win() {
  go('win'); play('levelup', .8); toast('Blow out the candles'); later(.4, () => play('toast', .6));
  confetti(220, .2, .6); confetti(220, .8, .6);
  later(.9, () => { confetti(160, .5, .35); play('blast', .4); });
}

/* ---------- input ---------- */
$('#start').onclick = () => {
  play('click', .5); music.play().catch(() => {});
  if (gl) reset(); else go('letter');       // no 3D on this computer: skip to the letter
};
$('#toLetter').onclick = () => { play('click', .5); play('page', .8); conf = []; go('letter'); };
$('#toPhotos').onclick = () => { play('click', .5); go('photos'); [0, .45, .9].forEach(s => later(s + .1, () => play('hit2', .6, .8))); };
$('#toFinal').onclick = () => {
  play('click', .5); go('final'); play('levelup', .6); confetti(260, .12, .7, 1.1); confetti(260, .88, .7, 1.1);
};
$('#again').onclick = () => { play('click', .5); music.currentTime = 0; reset(); };
$('#world').addEventListener('pointerdown', () => { hit(); if (stage === 'cake' && matchMedia('(pointer:coarse)').matches) blow(); });
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || /^F\d+$/.test(e.key)) return;
  if (stage === 'cake' || (stage === 'gift' && openT >= 0)) { e.preventDefault(); if (!e.repeat) blow(); }
  else if (stage === 'gift' && !e.repeat && e.target === document.body && (e.key === ' ' || e.key === 'Enter')) hit();
});
const mouse = { x: 0, y: 0 };
addEventListener('pointermove', e => { mouse.x = e.clientX / innerWidth - .5; mouse.y = e.clientY / innerHeight - .5; });

function size() {
  fx.width = innerWidth; fx.height = innerHeight; if (!gl) return;
  gl.setPixelRatio(Math.min(devicePixelRatio, 2)); gl.setSize(innerWidth, innerHeight, false);
  cam.aspect = innerWidth / innerHeight; cam.fov = cam.aspect < 1 ? 68 : 45; cam.updateProjectionMatrix();
}
addEventListener('resize', size); size();
if (gl) { gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap; }

/* ---------- loop ---------- */
let prev = performance.now(), day = 0, zoom = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (now - prev) / 1000); prev = now; t += dt;
  const due = wait.filter(w => w.at <= t); wait = wait.filter(w => w.at > t); due.forEach(w => w.f());

  if (stage === 'cake') {
    push = Math.max(0, push - FIGHT_BACK * dt);
    candles.forEach((c, i) => {
      const line = (i + 1) / 3 - .005;
      if (c.lit && push >= line) { c.lit = false; smoke(c); play('fizz', .5); play('orb', .4, 1 + i * .2); }
      else if (!c.lit && push < line - .12) { c.lit = true; play('hit1', .4, .6); }
    });
    const left = candles.filter(c => c.lit).length;
    bar(push, left ? `${left} left` : '');
    best = Math.max(best, push);
    task(!left ? '' : best > .1 && t - lastKey > .7 ? 'Don’t stop, they’re coming back!' : left === 1 ? 'Last one! Mash harder!' : 'Mash your keyboard to blow out the candles!');
    if (!left) win();
  }
  fg.clearRect(0, 0, fx.width, fx.height);
  conf = conf.filter(p => p.y < innerHeight + 30);
  for (const p of conf) {
    p.vx *= 1 - 1.6 * dt; p.vy = Math.min(p.vy + 900 * dt, 260); p.x += p.vx * dt; p.y += p.vy * dt; p.p += dt * 7;
    fg.fillStyle = p.c; fg.fillRect(p.x | 0, p.y | 0, p.s, Math.max(2, Math.abs(Math.sin(p.p)) * p.s));
  }
  if (!gl || stage === 'photos' || stage === 'final') return;

  // gift wobble
  shake = Math.max(0, shake - dt * 2.2);
  const w = calm ? 0 : shake;
  gift.rotation.z = Math.sin(t * 46) * .05 * w; gift.rotation.x = Math.cos(t * 39) * .035 * w;
  const idle = openT < 0 ? Math.max(0, Math.sin(t * 2.4)) ** 8 * .04 : 0;
  gift.scale.set(1 + shake * .05 - idle / 2, 1 - shake * .06 + idle, 1 + shake * .05 - idle / 2);
  gift.rotation.y = openT < 0 ? .5 + Math.sin(t * .5) * .12 : gift.rotation.y * (1 - Math.min(1, dt * 5));

  const o = openT >= 0 ? t - openT : -1;
  if (o >= 0) {
    lid.position.y = S + .04 + o * 15 - o * o * 7; lid.position.x = o * 3.5; lid.position.z = -o * 5; lid.rotation.set(o * 5, o * 2, -o * 4); lid.visible = o < 2;
    walls.forEach((h, i) => { const k = clamp((o - .08 * i) / .55); h.rotation.x = k * k * (Math.PI / 2 - .02); });
    const k = clamp((o - .35) / .9); cake.position.y = .12 + (1 - bounce(k)) * -1.2; cake.scale.setScalar(Math.max(.01, k ? bounce(k) : .01)); cake.rotation.y = (1 - easeOut(k)) * -5;
    bunting.position.y = 4.35 + (1 - easeOut(clamp((o - .5) / .9))) * 5;
    balloons.forEach((b, i) => { b.position.y = -4 + easeOut(clamp((o - .5 - i * .1) / 1.3)) * (b.userData.y + 4) + Math.sin(t * 1.3 + b.userData.t) * .07; b.rotation.z = Math.sin(t + b.userData.t) * .04; });
  }
  candles.forEach((c, i) => {
    c.f.visible = c.lit;
    const hurt = stage === 'cake' ? clamp((push - i / 3) * 3) : 0, gust = Math.max(0, 1 - (t - lastKey) * 4);
    c.f.scale.set(1 - hurt * .4, (1 - hurt * .55) * (1 + Math.sin(t * 17 + i * 2) * .1), 1 - hurt * .4);
    c.f.rotation.x = -gust * .7; c.f.rotation.z = Math.sin(t * 9 + i) * .08 + gust * Math.sin(t * 40) * .15;
  });

  // dusk turns to day when the gift opens
  day += ((o > .1 ? 1 : 0) - day) * Math.min(1, dt * 2.2);
  scene.background.lerpColors(NIGHT, DAY, day); scene.fog.color.copy(scene.background);
  hemi.intensity = .9 + day * 1.1; sun.intensity = .8 + day * 1.7;
  const lit = candles.filter(c => c.lit).length;
  glow.intensity = o < 0 ? 22 : lit * (2.2 + Math.sin(t * 13) * .4); glow.position.set(0, o < 0 ? 3.8 : 3.2, o < 0 ? 3 : 1);
  clouds.position.x = Math.sin(t * .02) * 10; clouds.children.forEach(c => c.material.opacity = .12 + day * .68);

  for (let i = bits.length; i--;) {
    const b = bits[i]; b.life -= dt; b.v[1] -= b.grav * dt;
    b.m.position.x += b.v[0] * dt; b.m.position.y += b.v[1] * dt; b.m.position.z += b.v[2] * dt;
    if (b.m.position.y < b.size / 2 && b.grav) { b.m.position.y = b.size / 2; b.v = b.v.map(v => v * .4); b.v[1] *= -.6; }
    b.m.rotation.x += dt * 4; b.m.scale.setScalar(b.size * clamp(b.life / b.max * 2));
    if (b.life <= 0) { scene.remove(b.m); bits.splice(i, 1); }
  }
  zoom += ((stage === 'title' ? 0 : 1) - zoom) * Math.min(1, dt * 2.5);
  const sway = calm ? 0 : 1, j = calm ? 0 : shake * .04;
  cam.position.set(mouse.x * 1.2 * sway + rnd(-j, j), 2.9 - mouse.y * .5 * sway + rnd(-j, j), 12.2 - zoom * 3.4);
  cam.lookAt(0, 2.55 - zoom * .45 + (1 - zoom) * 1.1, 0);
  gl.render(scene, cam);
}
go('title'); requestAnimationFrame(frame);
