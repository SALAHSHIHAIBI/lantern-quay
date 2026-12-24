// The solid table: everything Board3D shows flat happens here in depth, one thing at a time. Dice leave a hand and roll over felt,
// pieces walk, banknotes and deeds travel between the players' places, and the camera leans in without losing the board.
import {
  Color, Euler, Fog, Group, InstancedMesh, MathUtils, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, NeutralToneMapping, Object3D, PCFShadowMap, Path, PerspectiveCamera, PlaneGeometry,
  PMREMGenerator, Quaternion, Raycaster, Scene, Shape, ShapeGeometry, Vector2, Vector3, WebGLRenderer, type BufferGeometry, type Material, type Texture,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { BOARD, HOTEL, N } from '../../engine/board.ts';
import { next } from '../../engine/rng.ts';
import type { Side, State, Throw } from '../../engine/types.ts';
import type { Box, Place, SolidLook } from '../contract.ts';
import { Upheaval, type Thing } from './apart.ts';
import { canvas } from './parts.ts';
import { Held, wayOf } from './held.ts';
import type { Motion, Play, Stage, Who } from './stage.ts';
import { physics, toss } from './toss.ts';
import { glide, time, walk } from './walk.ts';

export const NOTES = [500, 100, 50, 20, 10, 5, 1];

const ease = (t: number) => t * t * (3 - 2 * t), out = (t: number) => 1 - (1 - t) ** 3, UP = new Vector3(0, 1, 0), mix = MathUtils.lerp, deeds = BOARD.flatMap((b, i) => ('price' in b ? [i] : []));
/** A handful of real notes for an amount, biggest first. */
export function split(n: number): number[] { return NOTES.map(v => { const c = Math.floor(n / v); n -= c * v; return c; }); }
/** What someone would hold: some small change, the rest in big notes. */
const purse = (n: number) => { if (n < 200) return split(n); const a = split(n - 100); [0, 0, 1, 1, 2, 1, 5].forEach((c, i) => { a[i] += c; }); return a; };

/** Where the camera wants to be: a point to look at, how far, and from which way. */
type View = [x: number, z: number, far: number, around: number, up: number];

export class Table3D implements Stage {
  readonly scene = new Scene(); speed = 1; readonly look: SolidLook; private snd: Play; private el: HTMLCanvasElement; private tags: HTMLElement;
  private camera = new PerspectiveCamera(30, 1, 1, 160); private gl: WebGLRenderer; private rect: Box | { x: number; y: number; w: number; h: number } = { x: 0, y: 0, w: 1, h: 1 };
  private jobs = new Set<(dt: number) => boolean>(); private last = 0; private gone = false; private dirty = 2; private slow = 0; private scale = 1; private times: number[] = [];
  private who: Who[] = []; private pieces: Object3D[] = []; private at: { space: number; jail: boolean; out: boolean }[] = []; private plaques: Mesh[] = [];
  private dice: Object3D[] = []; private houses!: InstancedMesh; private hotels!: InstancedMesh; private markers!: InstancedMesh; private shades!: InstancedMesh; private glow!: Mesh; private here!: Mesh; private there!: Mesh; private veil!: InstancedMesh; private frames: [BufferGeometry, BufferGeometry] = [frame(1, 1), frame(1, 1)];
  private notes: InstancedMesh[] = []; private cash: number[] = []; private cards = new Map<number, Mesh>(); private owner: Record<number, number> = {};
  private base: { z: number; far: number } = { z: 0, far: 30 }; private cur: View = [0, 0, 34, 0, 0.8]; private vel: View = [0, 0, 0, 0, 0]; private goal: View = [0, 0, 30, 0, 0.8]; private turn = { around: 0, up: 0, far: 1, x: 0, z: 0 };
  /** On a phone the whole board is too small to read, so the camera goes along with the game from close by. 1 is the whole board. */ private zoom = 1; private unit = 1; private watch = -1; phone = false; close = false;
  private home: { z: number; far: number; up: number } = { z: 0, far: 24, up: 0.9 }; private floats: { el: HTMLElement; p: Vector3; o: Object3D | null }[] = []; private down: { x: number; y: number; moved: boolean } | null = null; private fingers = new Map<number, { x: number; y: number }>();
  /** Jump over whatever is still to be shown, until somebody takes this away again. */ private jumping = false;

  constructor(el: HTMLCanvasElement, tags: HTMLElement, look: SolidLook, snd: Play) {
    this.look = look; this.snd = snd; this.el = el; this.tags = tags;
    this.gl = new WebGLRenderer({ canvas: el, antialias: true, powerPreference: 'high-performance' }); const { gl, scene } = this;
    gl.toneMapping = NeutralToneMapping; gl.toneMappingExposure = 1.08; gl.shadowMap.enabled = true; gl.shadowMap.type = PCFShadowMap; gl.shadowMap.autoUpdate = false;
    const pm = new PMREMGenerator(gl); scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture; scene.environmentIntensity = 0.42; pm.dispose(); scene.background = new Color('#0d0b0a'); scene.fog = new Fog('#0d0b0a', 34, 70);
    el.addEventListener('pointerdown', e => { this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.down = { x: e.clientX, y: e.clientY, moved: false }; el.setPointerCapture(e.pointerId); });
    el.addEventListener('pointermove', e => { const d = this.down, f = this.fingers.get(e.pointerId); if (!d || !f) return;
      if (this.fingers.size > 1) { const other = [...this.fingers].find(([id]) => id !== e.pointerId)![1], was = Math.hypot(f.x - other.x, f.y - other.y); f.x = e.clientX; f.y = e.clientY; const is = Math.hypot(f.x - other.x, f.y - other.y); d.moved = true; if (was > 10 && is > 10) this.turn.far = MathUtils.clamp((this.turn.far * was) / is, 0.4, this.phone ? 2.2 : 1.25); this.touch(); return; }
      f.x = e.clientX; f.y = e.clientY; const x = e.clientX - d.x, y = e.clientY - d.y; if (!d.moved && Math.hypot(x, y) < 6) return; d.moved = true; d.x = e.clientX; d.y = e.clientY;
      if (this.phone) { const k = (this.zoom * this.turn.far) / this.unit; this.turn.x = MathUtils.clamp(this.cur[0] + this.turn.x - x * k, -6.5, 6.5) - this.cur[0]; this.turn.z = MathUtils.clamp(this.cur[1] + this.turn.z - y * k, -6.5, 6.5) - this.cur[1]; this.touch(); return; }
      this.turn.around = MathUtils.clamp(this.turn.around - x * 0.005, -Math.PI, Math.PI); this.turn.up = MathUtils.clamp(this.turn.up + y * 0.004, -0.42, 0.7); this.touch(); });
    el.addEventListener('pointerup', e => { this.fingers.delete(e.pointerId); if (this.down && !this.down.moved) this.onpick(this.pick(e.clientX, e.clientY)); const [left] = this.fingers.values(); this.down = left ? { ...left, moved: true } : null; });
    el.addEventListener('pointercancel', e => { this.fingers.delete(e.pointerId); this.down = null; });
    el.addEventListener('dblclick', () => this.reset()); el.addEventListener('wheel', e => { e.preventDefault(); this.turn.far = MathUtils.clamp(this.turn.far * (1 + Math.sign(e.deltaY) * 0.06), 0.4, 1.25); this.touch(); }, { passive: false });
    document.addEventListener('visibilitychange', this.hidden);
  }
  motion: Motion = 'full'; private lost = false;
  /** Somebody turned the table by hand, or put it back. */
  onturn: (turned: boolean) => void = () => {};
  onpick: (space: number | null) => void = () => {};
  /** Nothing is drawn while the page is in the background, so whatever is moving goes straight to its end. */
  private hidden = () => { if (document.hidden) this.finish(); };
  reset() { this.turn = { around: 0, up: 0, far: 1, x: 0, z: 0 }; this.touch(); }
  /** Close to whoever is moving, or the whole board. */
  nearer(on: boolean) { this.close = on; this.setZoom(); this.reset(); this.rest(); }
  private setZoom() { this.zoom = this.close ? Math.min(1, this.unit / 54) : 1; }
  stop() {
    this.lost = true; document.removeEventListener('visibilitychange', this.hidden); this.finish(); this.gone = true; for (const f of this.floats) f.el.remove(); this.floats = []; this.scene.environment?.dispose();
    this.scene.traverse(o => { const m = o as Mesh; m.geometry?.dispose(); for (const x of [m.material].flat()) { (x as { map?: { dispose(): void } })?.map?.dispose(); x?.dispose(); } }); this.gl.dispose();
  }
  async start() {
    const { look, scene } = this, many = (g: BufferGeometry, m: Material, n: number, shadow = true) => { const x = new InstancedMesh(g, m, n); x.count = 0; x.castShadow = x.receiveShadow = shadow; x.frustumCulled = false; scene.add(x); return x; };
    await look.build(scene, this.gl.capabilities.maxTextureSize >= 8192);
    this.houses = many(look.house.geometry, look.house.material, 40); this.hotels = many(look.hotel.geometry, look.hotel.material, 28); this.markers = many(look.marker.geometry, look.marker.material, 28);
    this.notes = NOTES.map(v => many(look.note.geometry, look.note.material(v), 400));
    const flat = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), soft = (color: string, opacity: number, map?: Texture) => new MeshBasicMaterial({ color, ...(map && { map }), transparent: true, opacity, depthWrite: false, toneMapped: false });
    this.shades = many(flat, soft('#20262b', 0.32), 28, false); this.glow = new Mesh(flat, soft('#ffd24a', 0.4)); this.glow.visible = false;
    // Highlights lie on the spaces, never on a player: a frame where somebody is, a paler one where they are going, and shade over the rest.
    this.veil = many(flat, soft('#0b1712', 0), N, false); this.frames = [1, 0].map(i => { const a = look.area(i); return frame(a.w, a.d); }) as [BufferGeometry, BufferGeometry]; this.here = new Mesh(this.frames[0], soft('#ff9a1f', 1)); this.there = new Mesh(this.frames[0], soft('#ff9a1f', 0)); this.here.visible = this.there.visible = false;
    scene.add(this.glow, this.here, this.there);
    this.dice = [0, 1].map(i => { const d = look.dice.make(), f = look.felt; d.position.set(f.x + (i ? 0.6 : -0.6), f.y + look.dice.size / 2, f.z); d.rotation.y = i ? 0.5 : -0.3; scene.add(d); return d; });
    void physics().catch(() => {}); this.rest(true); this.gl.compile(scene, this.camera); requestAnimationFrame(this.tick);
  }
  touch() { this.dirty = 2; const t = this.turn, turned = Math.abs(t.around) + Math.abs(t.up) + Math.abs(t.far - 1) + Math.abs(t.x) + Math.abs(t.z) > 0.02; if (turned !== this.turned) { this.turned = turned; this.onturn(turned); } }
  private turned = false; private still = 0;
  info() { const t = [...this.times].sort((a, b) => a - b); return { calls: this.gl.info.render.calls, triangles: this.gl.info.render.triangles, scale: this.scale, mid: t[t.length >> 1], p95: t[Math.floor(t.length * 0.95)] }; }
  /** Straight to the end of everything that is moving, and of what follows, until `jump(false)`. */
  jump(on: boolean) { this.jumping = on; if (on) this.finish(); }
  private finish() { for (const j of [...this.jobs]) { this.jobs.delete(j); j(1e6); } this.touch(); }

  // ---- Drawing ----
  resize(w: number, h: number, free: { x: number; y: number; w: number; h: number }) {
    this.rect = free; this.gl.setPixelRatio(Math.min(devicePixelRatio, Math.sqrt(3.2e6 / (w * h)), 2) * this.scale); this.gl.setSize(w, h, false); const c = this.camera; c.aspect = w / h;
    // Two views: the board as large as it goes, and the whole table for when things go from one place to another.
    c.clearViewOffset(); this.base = this.frame(this.look.corners, this.up, w, h); this.home = this.closest(w, h); this.aim(c, 0, this.home.z, this.home.far, 0, this.home.up); this.unit = (new Vector3(0.5, 0, 0).project(c).x - new Vector3(-0.5, 0, 0).project(c).x) * w * 0.5; this.setZoom(); const hi = this.base.far; const fog = this.scene.fog as Fog, wide = Math.max(1, hi / 24); fog.near = 34 * wide; fog.far = 70 * wide; c.setViewOffset(w, h, w / 2 - (free.x + free.w / 2), h / 2 - (free.y + free.h / 2), w, h); this.rest(); this.touch();
  }
  /** How far the camera must be, from height `up`, to show all of `points` in the free part of the window. */
  private frame(points: [number, number, number][], up: number, w: number, h: number) {
    const c = this.camera, free = this.rect, v = new Vector3(); let lo = 6, hi = 110, at = 0;
    for (let k = 0; k < 26; k++) {
      const far = (lo + hi) / 2; let wide = 0, t = 0, b = 0; at = 0;
      for (let i = 0; i < 6; i++) { this.aim(c, 0, at, far, 0, up); wide = 0; t = -9; b = 9; for (const p of points) { v.set(...p).project(c); wide = Math.max(wide, Math.abs(v.x)); t = Math.max(t, v.y); b = Math.min(b, v.y); } at -= ((t + b) / 2) * far * 0.36; }
      if (wide <= free.w / w && (t - b) / 2 <= free.h / h) hi = far; else lo = far;
    }
    return { z: at, far: hi };
  }
  /** The height from which the smallest space on the board is largest, so that everything printed on it can be read. */
  private closest(w: number, h: number) {
    const v = new Vector3(), px = (x: number, z: number) => { v.set(x, 0, z).project(this.camera); return [v.x * w, v.y * h]; }; let best = { z: 0, far: 0, up: 0 }, most = 0;
    for (let up = 0.72; up <= 1.24; up += 0.04) {
      const f = this.frame(this.look.frame ?? this.look.corners, up, w, h); this.aim(this.camera, 0, f.z, f.far, 0, up);
      const size = Math.min(...[2, 5, 8, 12, 15, 18, 22, 25, 28].map(i => { const { x, z } = this.look.area(i), l = px(x - 0.5, z), r = px(x + 0.5, z), t = px(x, z - 0.5), b = px(x, z + 0.5); return Math.sqrt(Math.abs((r[0] - l[0]) * (t[1] - b[1]))); })); if (size > most) { most = size; best = { ...f, up }; }
    } return best;
  }
  private aim(c: PerspectiveCamera, x: number, z: number, far: number, around: number, up: number) { c.position.set(x + Math.sin(around) * Math.cos(up) * far, Math.sin(up) * far, z + Math.cos(around) * Math.cos(up) * far); c.lookAt(x, 0, z); c.updateMatrixWorld(); c.updateProjectionMatrix(); }
  private get up() { const [, y, z] = this.look.angle; return Math.atan2(y, z); }
  /** Lean towards a point: `lean` 0 keeps the board in the middle and 1 puts the point there. `near` 1 is the whole table. */
  private shot(x: number, z: number, lean: number, near: number, around = 0, tilt = 0) { if (this.zoom < 1) return; if (this.motion !== 'full' || this.camera.aspect < 1) { this.stay(); return; } this.goal = [x * lean, mix(this.base.z, z, lean), this.base.far * near, around, this.up + tilt]; }
  /** The everyday view, which shows the board as large as it goes, or a little closer to a point on it. */
  private stay(x = 0, z = 0, lean = 0, near = 1) {
    if (this.zoom < 1) {
      const { rect, home, zoom } = this, o = this.pieces[this.watch], px = this.unit / zoom, most = (free: number) => Math.max(0, 6.7 - free / 2 / px); if (!lean) { x = o ? o.position.x : 0; z = o ? o.position.z : 0; }
      const X = most(rect.w), Z = most(rect.h / Math.sin(home.up)); this.goal = [MathUtils.clamp(x, -X, X), MathUtils.clamp(z, -Z, Z), home.far * zoom, 0, home.up]; if (this.motion !== 'full') { this.cur = [...this.goal]; this.vel = [0, 0, 0, 0, 0]; } return;
    }
    if (this.motion !== 'full' || this.camera.aspect < 1) { lean = 0; near = 1; } const { home } = this; this.goal = [x * lean, mix(home.z, z, lean), home.far * near, 0, home.up]; if (this.motion !== 'full') { this.cur = [...this.goal]; this.vel = [0, 0, 0, 0, 0]; } }
  rest(now = false) { this.stay(); if (now) { this.cur = [...this.goal]; this.vel = [0, 0, 0, 0, 0]; } this.touch(); }
  private tick = (now: number) => {
    if (this.gone) return; requestAnimationFrame(this.tick);
    const gap = now - this.last, dt = Math.min(0.1, gap / 1000); this.last = now;
    for (const j of [...this.jobs]) if (!j(dt)) this.jobs.delete(j);
    if (this.jobs.size) this.touch();
    // The camera is on a spring, so a new shot never starts with a jerk.
    const w = (this.phone ? 4 : 2.6) * Math.max(1, Math.min(2, this.speed)); let off = 0;
    for (let i = 0; i < 5; i++) { for (let k = 0; k < 4; k++) { this.vel[i] += ((this.goal[i] - this.cur[i]) * w * w - this.vel[i] * 2 * w) * (dt / 4); this.cur[i] += this.vel[i] * (dt / 4); } off += Math.abs(this.goal[i] - this.cur[i]) + Math.abs(this.vel[i]); }
    if (off > 0.004) this.touch();
    // A living middle is drawn about 30 times a second, and its shadows stay as they are, which keeps it cheap. It rests while the board is put away on a phone.
    this.still += gap; const lives = !!this.look.alive && this.motion === 'full' && this.still > 30 && !document.hidden && this.el.clientWidth > 0; if (lives) { this.look.alive!(Math.min(0.1, this.still / 1000)); this.still = 0; }
    const moved = this.dirty > 0; if (!moved && !lives) return; if (moved) this.dirty--;
    if (gap < 400) { this.times.push(gap); if (this.times.length > 240) this.times.shift(); }
    const [x, z, far, around, up] = this.cur; this.aim(this.camera, x + this.turn.x, z + this.turn.z, far * this.turn.far, around + this.turn.around, MathUtils.clamp(up + this.turn.up, 0.25, 1.5));
    this.gl.shadowMap.needsUpdate = moved; this.gl.render(this.scene, this.camera); this.place();
    // Too slow for this computer: draw fewer pixels, but never lose the shadows. A remote desktop shows about 30 pictures a second, which is not slow.
    this.slow = this.slow * 0.97 + (gap > 45 && gap < 400 ? 0.03 : 0); if (this.slow > 0.6 && this.scale > 0.6) { this.slow = 0; this.scale -= 0.13; const r = this.el.getBoundingClientRect(); this.gl.setPixelRatio(Math.min(devicePixelRatio, Math.sqrt(3.2e6 / (r.width * r.height)), 2) * this.scale); this.gl.setSize(r.width, r.height, false); }
  };
  private place() {
    const { width: W, height: H } = this.el.getBoundingClientRect(), v = new Vector3();
    for (const f of this.floats) { v.copy(f.o ? f.o.position : f.p); if (f.o) v.y += 0.9; v.project(this.camera); f.el.style.transform = `translate(${MathUtils.clamp(((v.x + 1) / 2) * W, 70, W - 70)}px,${MathUtils.clamp(((1 - v.y) / 2) * H, 80, H - 12)}px) translate(-50%,-100%)`; }
  }
  /** Progress from 0 to 1 over `ms`, on the table's own clock, so that pace and skipping reach everything. */
  run(ms: number, fn: (t: number) => void = () => {}): Promise<void> {
    if (this.jumping || this.lost || document.hidden || ms <= 0) { fn(1); this.touch(); return Promise.resolve(); }
    if (this.motion === 'off') { fn(1); fn = () => {}; ms *= 0.6; }
    return new Promise(ok => { let t = 0; this.jobs.add(dt => { t = Math.min(1, t + (dt * 1000 * this.speed) / ms); fn(t); if (t >= 1) ok(); return t < 1; }); });
  }
  /** A label that floats over a point or follows an object. */
  async tag(text: string, cls: string, p: Vector3, ms = 1500, o: Object3D | null = null) {
    if (this.jumping) return; const el = document.createElement('div'), f = { el, p, o }; el.innerHTML = '<b></b>'; el.firstElementChild!.textContent = text; el.firstElementChild!.className = cls; this.tags.append(el); this.floats.push(f); this.place();
    await this.run(ms); el.remove(); this.floats = this.floats.filter(x => x !== f);
  }

  // ---- People ----
  players(who: Who[]) {
    for (const p of [...this.pieces, ...this.plaques, ...this.cards.values()]) this.scene.remove(p); this.cards.clear(); this.owner = {}; this.who = who;
    this.pieces = who.map(w => { const o = this.look.token(w.token); this.scene.add(o); return o; }); this.at = who.map(() => ({ space: 0, jail: false, out: false }));
    this.plaques = who.map((w, i) => { const m = this.look.plaque(w.name, w.color, w.ink, this.seat(i).z < 0), s = this.seat(i); m.position.set(s.x, s.y, s.z + this.look.standAt(s.z)); m.scale.setScalar(s.w / 2.9); this.scene.add(m); return m; }); this.touch();
  }
  private seat(i: number) { return this.look.seat(i, Math.max(4, this.who.length)); }
  /** How far to the right someone's place is. */
  sideOf(i: number) { return this.seat(i).x + this.seat(i).z * 0.01; }
  /** Whose turn it is: the space they are on, and their name. */
  async focus(p: number) {
    if (p !== this.watch) { this.watch = p; if (this.phone) { this.cur[0] += this.turn.x; this.cur[1] += this.turn.z; this.reset(); } }
    const o = this.pieces[p]; if (!o) { this.here.visible = false; this.rest(); return; } this.mark(this.here, this.at[p].space); this.plaques.forEach((m, i) => { const g = (m.children[0] as Mesh).material as MeshStandardMaterial; g.emissiveIntensity = i === p ? 0.55 : 0.04; });
    this.rest();
  }

  /** Something a player says, over their name. It holds nothing up. */
  speak(p: number, text: string) { const s = this.seat(p); void this.tag(text, 'speech', new Vector3(s.x, 0.7, s.z + this.look.standAt(s.z)), 3200); }

  // ---- Dice ----
  private held: Held | null = null;
  hold(n: number, x = 0, y = 0) { if (this.motion === 'off' || this.jumping || this.lost) return; const { felt, dice } = this.look; (this.held ??= new Held(this.dice, this.jobs, this.snd)).hold(n, x, y, new Vector3(felt.x, felt.y + 2, felt.z + felt.d * 0.42), { x: felt.w * 0.42, z: felt.d * 0.45 }, dice.size); this.touch(); }
  onDice(x: number, y: number) {
    const { left, top, width, height } = this.el.getBoundingClientRect(), at = (v: Vector3) => { v.project(this.camera); return { x: left + ((v.x + 1) / 2) * width, y: top + ((1 - v.y) / 2) * height }; };
    return this.dice.some(d => { const a = at(d.position.clone()), b = at(d.position.clone().setY(d.position.y + this.look.dice.size)); return Math.hypot(x - a.x, y - a.y) < Math.max(26, Math.hypot(a.x - b.x, a.y - b.y) * 0.95); });
  }
  async roll(p: number, want: [number, number], seed = Math.random() * 2 ** 31, how?: Throw) {
    // Every screen at the table throws from the same seed, so friends in different places see the same throw.
    const luck = { rng: seed >>> 0 }, chance = () => { const r = next(luck.rng); luck.rng = r.rng; return r.value; };
    const { dice, look } = this, s = this.seat(p), side = how ? 1 : Math.sign(s.z) || 1, size = look.dice.size, way = wayOf(how?.turn ?? 0), hot = !!this.held?.take(), far = how ? 0.78 + how.speed / 450 : 1, hand = how ? new Vector3(look.felt.x - way.x * 6.2 * far, 2.6, look.felt.z - way.z * 5.6 * far) : new Vector3(s.x * 0.62, 2.5, side * 6.3), rnd = () => new Quaternion().setFromEuler(new Euler(chance() * 6.28, chance() * 6.28, chance() * 6.28));
    const lie = dice.map(d => ({ p: d.position.clone(), q: d.quaternion.clone() })), held = dice.map((_, i) => ({ p: hand.clone().add(new Vector3((i - 0.5) * size * 1.25, i * 0.25, 0)), q: rnd() }));
    const t = this.jumping || this.motion === 'off' ? null : await toss({ size, faces: look.dice.faces, felt: look.felt, solids: look.solids, from: held, want, gravity: 25, rnd: chance, how: how && { ...way, power: how.speed / 100, spin: how.spin / 100 } }).catch(e => { console.error('The dice could not be thrown', e); return null; });
    if (!t) { dice.forEach((d, i) => { (d.children[0] as Mesh).quaternion.setFromUnitVectors(look.dice.faces[want[i] - 1], UP); d.position.copy(lie[i].p).setY(look.felt.y + size / 2); d.rotation.set(0, i ? 0.5 : -0.3, 0); }); this.touch(); await this.run(1200); return; }
    this.watch = p; if (this.zoom < 1) this.stay(look.felt.x, look.felt.z, 1); else if (how) this.shot(look.felt.x, look.felt.z, 0.5, 0.8); else this.shot(s.x * 0.4, side * 3, 0.4, 0.84, s.x * 0.03, -0.04);
    // Into the hand. The numbers inside the dice are set on the way, while they tumble.
    const inner = dice.map(d => d.children[0].quaternion.clone());
    await this.run(hot ? 240 : how ? 380 : 620, x => dice.forEach((d, i) => { const e = ease(x); d.position.lerpVectors(lie[i].p, held[i].p, e); d.position.y += Math.sin(e * Math.PI) * 1.1; d.quaternion.slerpQuaternions(lie[i].q, held[i].q, e); d.children[0].quaternion.slerpQuaternions(inner[i], t.fix[i], e); }));
    let rattle = 0; if (!hot) await this.run(how ? 360 : 720, x => { if (x * 6 > rattle) { rattle++; this.snd('shake'); } dice.forEach((d, i) => { const a = x * 21 + i * 2.1, k = Math.sin(x * Math.PI); d.position.copy(held[i].p); d.position.x += Math.sin(a) * 0.2 * k; d.position.y += Math.cos(a * 1.3) * 0.17 * k; d.position.z += side * Math.sin(x * Math.PI) * 0.7; d.quaternion.copy(held[i].q).multiply(new Quaternion().setFromAxisAngle(new Vector3(0.6, 0.3 + i * 0.4, 0.7).normalize(), Math.sin(a) * 1.1 * k)); }); });
    this.shot(look.felt.x, look.felt.z, 0.8, 0.68, how ? 0 : s.x * 0.03, -0.07);
    const len = t.frames[0].length, hits = [...t.hits];
    await this.run((len - 20) * t.step * 1000, x => {
      const f = x * (len - 1), n = Math.min(len - 1, Math.floor(f)), m = Math.min(len - 1, n + 1); while (hits.length && hits[0].t <= f * t.step) { const h = hits.shift()!; if (!this.jumping) this.snd('hit', h.force); }
      dice.forEach((d, i) => { const A = t.frames[i][n], B = t.frames[i][m]; d.position.lerpVectors(A.p, B.p, f - n); d.quaternion.slerpQuaternions(A.q, B.q, f - n); });
    });
    const mid = dice[0].position.clone().add(dice[1].position).multiplyScalar(0.5); mid.y += 0.9; void this.tag(String(want[0] + want[1]), want[0] === want[1] ? 'total double' : 'total', mid, 1250); await this.run(1050);
  }

  // ---- Walking ----
  private spots(space: number, jail: boolean) {
    const who = this.at.flatMap((a, i) => (!a.out && a.space === space && a.jail === jail ? [i] : [])), s = this.look.stand(space, jail), n = who.length, cols = Math.max(1, Math.min(n, Math.round(Math.sqrt((n * s.w) / s.d)))), rows = Math.ceil(n / cols), res = new Map<number, { p: Vector3; turn: number }>();
    who.forEach((i, k) => { const row = Math.floor(k / cols), inRow = Math.min(cols, n - row * cols), x = ((k % cols) + 0.5 - inRow / 2) * (s.w / cols), z = (row + 0.5 - rows / 2) * (s.d / rows), c = Math.cos(s.turn), q = Math.sin(s.turn); res.set(i, { p: new Vector3(s.x + x * c + z * q, s.y, s.z - x * q + z * c), turn: s.turn }); }); return res;
  }
  private settle(space: number, jail: boolean, ms: number, except = -1) { for (const [i, to] of this.spots(space, jail)) if (i !== except) { const o = this.pieces[i], a = o.position.clone(), r = o.rotation.y, d = turnTo(r, to.turn); if (a.distanceTo(to.p) > 0.01) void this.run(ms, t => { o.position.lerpVectors(a, to.p, ease(t)); o.rotation.y = r + d * ease(t); }); } }
  private mark(m: Mesh, space: number) { const a = this.look.area(space); m.geometry = this.frames[a.w > 1.01 ? 1 : 0]; m.visible = true; m.position.set(a.x, a.y + 0.02, a.z); m.rotation.y = a.turn; this.touch(); }
  private pulse(t: number) { (this.there.material as MeshBasicMaterial).opacity = this.motion === 'full' ? 0.45 + 0.4 * Math.sin(t * Math.PI) : 0.7; }
  /** Shades every space that is not on somebody's way. The way itself stays bright. */
  private shade(way: number[]) {
    const m = new Matrix4(), q = new Quaternion(), on = new Set(way), v = this.veil; v.count = 0; for (let i = 0; i < N; i++) if (!on.has(i)) { const a = this.look.area(i); m.compose(new Vector3(a.x, a.y + 0.017, a.z), q.setFromAxisAngle(UP, a.turn), new Vector3(a.w, 1, a.d)); v.setMatrixAt(v.count++, m); } v.instanceMatrix.needsUpdate = true;
    return (k: number) => { (v.material as MeshBasicMaterial).opacity = 0.5 * k; v.visible = k > 0.01; };
  }
  /** One unbroken journey. The space it is over lights up, and each one ticks, so that everybody can count along. */
  private async travel(p: number, trip: number[], back: boolean) {
    const o = this.pieces[p], me = this.at[p], start = me.space, was = me.jail, to = trip[trip.length - 1], n = trip.length; me.space = to; me.jail = false; const end = this.spots(to, false).get(p)!;
    const line = [o.position.clone(), ...trip.map((x, k) => { const s = this.look.stand(x, false); return k === n - 1 ? end.p : new Vector3(s.x, s.y, s.z); })], place = walk(o, line, [o.rotation.y, end.turn], back, (this.motion === 'full' && this.look.gait?.(this.who[p].token)) || glide, this.motion !== 'full');
    const follow = () => { const { x, z } = o.position; this.stay(x, z, 0.2, 0.9); }; follow(); this.mark(this.here, start); this.mark(this.there, to); const shade = this.shade([start, ...trip]); await this.run(450, t => { shade(ease(t)); this.pulse(t); }); if (start !== to || was) this.settle(start, was, 400); let seen = 0, room = false;
    const beats = Math.max(1, Math.round(time(n) / 700)); await this.run(time(n), t => { const k = place(t); follow(); this.pulse((t * beats) % 1); if (k >= n - 1 && !room) { room = true; this.settle(to, false, 300, p); } if (k > seen) { seen = k; this.mark(this.here, trip[k - 1]); if (!this.jumping) this.snd('step'); } });
    o.position.copy(this.spots(to, false).get(p)!.p); o.rotation.set(0, end.turn, 0); o.scale.setScalar(1); this.there.visible = false;
    if (this.motion === 'full') await this.run(260, t => { const q = -0.13 * Math.sin(t * PI2) * (1 - t); o.scale.set(1 - q * 0.5, 1 + q, 1 - q * 0.5); }); o.scale.setScalar(1);
    await this.run(500, t => shade(1 - ease(t)));
  }
  async move(p: number, to: number, how: 'walk' | 'back' | 'jail') {
    const o = this.pieces[p], me = this.at[p]; if (!o) return; const { space: start, jail: was } = me, jail = how === 'jail';
    if (!jail) return this.travel(p, this.motion === 'off' ? [to] : how === 'back' ? Array.from({ length: (start - to + N) % N }, (_, k) => (start - k - 1 + N) % N) : Array.from({ length: (to - start + N) % N || N }, (_, k) => (start + k + 1) % N), how === 'back');
    // Off to jail: up, over and round, in one go.
    const a = o.position.clone(), r = o.rotation.y; me.space = to; me.jail = true; const goal = this.spots(to, true).get(p)!, d = turnTo(r, goal.turn), shade = this.shade([start, to]); this.mark(this.here, start); this.mark(this.there, to); this.stay();
    await this.run(500, t => { shade(ease(t)); this.pulse(t); }); this.settle(to, true, 1500, p); this.settle(start, was, 400);
    await this.run(1700, t => { const e = ease(t); o.position.lerpVectors(a, goal.p, e); o.position.y += Math.sin(e * Math.PI) * 3.4; o.rotation.set(0, r + d * e + e * PI2 * 2, 0); this.pulse((t * 3) % 1); });
    o.rotation.set(0, goal.turn, 0); this.mark(this.here, to); this.there.visible = false; if (!this.jumping) this.snd('step'); await this.run(600, t => shade(1 - ease(t)));
  }

  // ---- Money and deeds ----
  private stack(p: number, k: number, high: number) { const s = this.seat(p), step = (s.w / 2.9) * 0.4; return new Vector3(s.x + (k - 3) * step, s.y + high * this.look.note.thick, s.z); }
  /** Lays out everyone's money, and the bank's. */
  private pile(extra: { k: number; p: Vector3; q: Quaternion }[] = []) {
    const m = new Matrix4(), q = new Quaternion(), e = new Vector3(1, 1, 1); for (const n of this.notes) n.count = 0;
    const lay = (p: number, counts: number[]) => { const size = this.seat(p).w / 2.9; e.setScalar(size); counts.forEach((c, k) => { for (let i = 0; i < Math.min(c, 26); i++) { const j = ((i * 7 + k * 3 + p * 5) % 9) - 4; q.setFromAxisAngle(UP, j * 0.018); m.compose(this.stack(p, k, i).add(new Vector3(j * 0.004, 0, ((i * 5) % 7 - 3) * 0.006)), q, e); this.notes[k].setMatrixAt(this.notes[k].count++, m); } }); };
    this.cash.forEach((c, p) => { if (!this.at[p]?.out) lay(p, purse(c)); }); lay(-1, [9, 14, 12, 14, 12, 13, 15]); e.setScalar(1.25);
    for (const x of extra) { m.compose(x.p, x.q, e); this.notes[x.k].setMatrixAt(this.notes[x.k].count++, m); } for (const n of this.notes) n.instanceMatrix.needsUpdate = true; this.touch();
  }
  private between(a: number, b: number, near = 0.8) { const A = this.seat(a), B = this.seat(b); this.shot((A.x + B.x) / 2, (A.z + B.z) / 2, 0.55, near, ((A.x + B.x) / 2) * 0.03, -0.03); }
  /** Banknotes leave one place and land at another, one by one. -1 is the bank. */
  async pay(from: number, to: number, amount: number, text: string, again = false, frame = true) {
    if (frame) this.between(from, to); const kinds = split(amount).flatMap((c, k) => Array<number>(Math.min(c, 5)).fill(k)).slice(0, 14), had = from >= 0 ? this.cash[from] : Infinity, big = amount >= Math.max(150, had * 0.25), quick = again ? 0.5 : 1, gap = big ? 190 : amount < 40 ? 90 : 130, fly = big ? 1350 : amount < 40 ? 780 : 1050, lead = 450 * quick, total = lead + kinds.length * gap + fly;
    const A = this.seat(from), B = this.seat(to), label = (p: number) => { const s = this.seat(p); return new Vector3(s.x, 0.9, s.z); };
    if (from >= 0) void this.tag('−' + text, 'less', label(from), total * 0.8);
    const flights = kinds.map((k, i) => { const spin = new Vector3(Math.sin(i * 2.4), 0.2, Math.cos(i * 2.4)).normalize(); return { k, i, a: this.stack(from, k, 8 + i), b: this.stack(to, k, 8 + i), spin, side: ((i % 3) - 1) * 0.55, landed: false }; });
    if (from >= 0) this.cash[from] -= amount; if (this.jumping) { if (to >= 0) this.cash[to] += amount; this.pile(); return; }
    let shown = false; const q = new Quaternion(), flat = new Quaternion();
    await this.run(total, t => {
      const now = t * total - lead; this.pile(flights.map(f => {
        const x = MathUtils.clamp((now - f.i * gap) / fly, 0, 1), e = ease(x), p = f.a.clone().lerp(f.b, e), air = Math.sin(e * Math.PI); p.y += air * (1.9 + (f.i % 3) * 0.25) + Math.min(1, Math.max(0, now + lead) / lead) * 0.35 * (1 - e); p.x += f.side * air; p.z += f.side * air * 0.4;
        if (x >= 1 && !f.landed) { f.landed = true; this.snd('note'); if (!shown && to >= 0) { shown = true; void this.tag('+' + text, 'more', label(to), 1500); } }
        q.setFromAxisAngle(f.spin, Math.sin(e * Math.PI * 2) * 0.9 * air); flat.setFromAxisAngle(UP, (A.z - B.z) * 0.1 * air); return { k: f.k, p, q: q.clone().multiply(flat) };
      }));
    });
    if (to >= 0) this.cash[to] += amount; this.pile(); await this.run(450 * quick);
  }
  /** Where the deeds of a place lie. */
  private slot(space: number, p: number) { const own = deeds.filter(i => this.owner[i] === p), s = this.seat(p), n = Math.max(own.length, 1), gap = Math.min(0.42, (s.w - 0.35) / n), k = Math.max(0, own.indexOf(space)); return new Vector3(s.x + (k - (n - 1) / 2) * gap, s.y + 0.02 + k * 0.006, s.z + Math.sign(s.z) * 0.78); }
  private mini(space: number) { let m = this.cards.get(space); if (!m) { m = this.look.deed(space); this.cards.set(space, m); this.scene.add(m); } return m; }
  private file() { for (const i of deeds) { const p = this.owner[i] ?? -1, m = this.cards.get(i); if (p < 0) { if (m) m.visible = false; continue; } const c = this.mini(i); c.visible = true; c.castShadow = false; c.position.copy(this.slot(i, p)); c.quaternion.identity(); c.scale.setScalar(0.32); } this.touch(); }
  /** A deed rises from its space, or from its old owner, turns to the room, and goes to its new owner. */
  async give(space: number, to: number, from = -1) {
    const m = this.mini(space), a = this.look.area(space), start = from >= 0 ? this.slot(space, from) : new Vector3(a.x, a.y + 0.05, a.z); this.owner[space] = to; const end = this.slot(space, to);
    if (this.jumping) { this.file(); return; } m.visible = m.castShadow = true; const face = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2 - this.up), flat = new Quaternion().setFromAxisAngle(UP, from >= 0 ? 0 : a.turn), up = start.clone().lerp(new Vector3(0, 0, this.base.z), 0.3).setY(3.1); this.snd('lift');
    await this.run(850, t => { const e = out(t); m.position.lerpVectors(start, up, e); m.quaternion.slerpQuaternions(flat, face, e); m.scale.setScalar(mix(0.32, 1.9, e)); }); await this.run(850);
    this.shot(end.x, end.z, 0.4, 0.8, end.x * 0.025); const none = new Quaternion(); await this.run(950, t => { const e = ease(t); m.position.lerpVectors(up, end, e); m.position.y += Math.sin(e * Math.PI) * 0.8; m.quaternion.slerpQuaternions(face, none, e); m.scale.setScalar(mix(1.9, 0.32, e)); });
    this.snd('note'); this.file(); await this.run(300);
  }
  /** An agreed trade, for the whole room to see: both places lit, and what each side gives crossing over the board. */
  async trade(a: number, b: number, give: Side, get: Side, money: (n: number) => string) {
    const A = this.seat(a), B = this.seat(b), all = [...give.deeds.map(i => ({ i, from: a, to: b })), ...get.deeds.map(i => ({ i, from: b, to: a }))]; this.plaques.forEach((m, i) => { ((m.children[0] as Mesh).material as MeshStandardMaterial).emissiveIntensity = i === a || i === b ? 0.6 : 0.02; });
    if (this.jumping) { for (const x of all) this.owner[x.i] = x.to; this.cash[a] += get.cash - give.cash; this.cash[b] += give.cash - get.cash; this.file(); this.pile(); return; }
    this.shot(0, this.base.z - 2.6, 1, 1.04); const face = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2 - this.up), flat = new Quaternion(), dir = A.x <= B.x ? 1 : -1;
    const items = all.map(x => { const same = all.filter(y => y.from === x.from), k = same.indexOf(x), side = x.from === a ? -dir : dir; this.mini(x.i).castShadow = true; return { ...x, m: this.mini(x.i), s: this.slot(x.i, x.from), up: new Vector3(side * (1.6 + (same.length - 1 - k) * 1.8), 2.6 + k * 0.05, 2.7), over: new Vector3(-side * (1.6 + k * 1.8), 2.6 + k * 0.05, 2.7) }; });
    this.snd('lift'); await this.run(1100, t => { const e = out(t); for (const x of items) { x.m.position.lerpVectors(x.s, x.up, e); x.m.quaternion.slerpQuaternions(flat, face, e); x.m.scale.setScalar(mix(0.32, 1.7, e)); } }); await this.run(2200);
    const cash = [give.cash ? this.pay(a, b, give.cash, money(give.cash), false, false) : 0, get.cash ? this.pay(b, a, get.cash, money(get.cash), false, false) : 0];
    this.snd('lift'); await this.run(1300, t => { const e = ease(t); for (const x of items) { x.m.position.lerpVectors(x.up, x.over, e); x.m.position.y += Math.sin(e * Math.PI) * (x.from === a ? 0.9 : 0.1); x.m.position.z += Math.sin(e * Math.PI) * (x.from === a ? -0.8 : 0.8); } }); await this.run(500);
    for (const x of items) this.owner[x.i] = x.to; const ends = items.map(x => this.slot(x.i, x.to)); await this.run(950, t => { const e = ease(t); items.forEach((x, k) => { x.m.position.lerpVectors(x.over, ends[k], e); x.m.quaternion.slerpQuaternions(face, flat, e); x.m.scale.setScalar(mix(1.7, 0.32, e)); }); }); this.snd('note'); await Promise.all(cash); this.file(); await this.run(400);
  }
  /** The top card of a deck comes up to be read. `read` shows the words and says when everyone has had time. */
  async draw(deck: number, read: () => Promise<void>) {
    const s = this.look.deck(deck), m = this.look.card(deck), a = new Vector3(s.x, s.y, s.z), up = new Vector3(s.x * 0.35, 4.6, 1.2), face = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2 - this.up), back = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI);
    if (!this.jumping) { this.shot(s.x, s.z, 0.4, 0.78); this.scene.add(m); this.snd('lift'); await this.run(900, t => { const e = ease(t); m.position.lerpVectors(a, up, e); m.quaternion.copy(back).slerp(face, e); m.scale.setScalar(1 + e * 0.9); }); this.scene.remove(m); } await read(); this.touch();
  }

  // ---- The resting picture ----
  sync(s: State | null, now: number) {
    const m = new Matrix4(), q = new Quaternion(), one = new Vector3(1, 1, 1), put = (mesh: InstancedMesh, p: Place, size = one) => { m.compose(new Vector3(p.x, p.y, p.z), q.setFromAxisAngle(UP, p.turn), size); mesh.setMatrixAt(mesh.count++, m); }, sets = [this.houses, this.hotels, this.markers, this.shades]; for (const x of sets) x.count = 0;
    if (s) for (const i of deeds) { const d = s.deeds[i]; this.owner[i] = d.owner; if (d.owner < 0) continue; this.markers.setColorAt(this.markers.count, new Color(this.who[d.owner].color)); put(this.markers, this.look.markerAt(i)); if (d.mortgaged) { const a = this.look.area(i); put(this.shades, { ...a, y: a.y + 0.014 }, new Vector3(a.w, 1, a.d)); } if (d.level === HOTEL) put(this.hotels, this.look.site(i, 'hotel')); else for (let k = 0; k < d.level; k++) put(this.houses, this.look.site(i, k)); }
    for (const x of sets) { x.instanceMatrix.needsUpdate = true; if (x.instanceColor) x.instanceColor.needsUpdate = true; }
    if (!s) { this.cash = []; this.owner = {}; this.at = []; this.here.visible = false; this.file(); this.pile(); this.rest(); }
    if (s) { this.cash = s.players.map(p => p.cash); s.players.forEach((p, i) => { this.at[i] = { space: p.pos, jail: p.jail, out: p.out }; this.pieces[i].visible = !p.out; }); for (const g of new Set(this.at.map(a => `${a.space}:${+a.jail}`))) { const [space, jail] = g.split(':').map(Number); for (const [i, to] of this.spots(space, !!jail)) { this.pieces[i].position.copy(to.p); this.pieces[i].rotation.set(0, to.turn, 0); this.pieces[i].scale.setScalar(1); } } this.file(); this.pile(); }
    this.there.visible = this.veil.visible = false; if (s && this.at[now] && !this.at[now].out) this.mark(this.here, this.at[now].space); else this.here.visible = false; this.touch();
  }
  /** `again`: one of several in a row, so it goes quicker. */
  async build(s: State, space: number, again = false) {
    const k = again ? 0.45 : 1;
    const cash = [...this.cash]; this.sync(s, -1); this.cash = cash; this.pile(); const hotel = s.deeds[space].level === HOTEL, mesh = hotel ? this.hotels : this.houses, site = this.look.site(space, hotel ? 'hotel' : s.deeds[space].level - 1), m = new Matrix4(), p = new Vector3(); let slot = -1; this.shot(site.x, site.z, 0.42, 0.74, site.x * 0.02);
    for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, m); p.setFromMatrixPosition(m); if (Math.hypot(p.x - site.x, p.z - site.z) < 0.001) slot = i; } if (slot < 0) return; const q = new Quaternion().setFromAxisAngle(UP, site.turn), size = new Vector3();
    const set = (y: number, sq: number) => { m.compose(new Vector3(site.x, site.y + y, site.z), q, size.set(1 - sq * 0.6, 1 + sq, 1 - sq * 0.6)); mesh.setMatrixAt(slot, m); mesh.instanceMatrix.needsUpdate = true; }; const rise = this.motion === 'full' && !again ? this.look.rise?.(hotel) : null;
    if (rise) {
      m.makeScale(0, 0, 0); mesh.setMatrixAt(slot, m); mesh.instanceMatrix.needsUpdate = true; const g = new Group(), parts = rise.parts.map(x => { const o = new Mesh(x.geometry, rise.material); o.castShadow = o.receiveShadow = true; o.visible = false; g.add(o); return { ...x, o, down: false }; }); g.position.set(site.x, site.y, site.z); g.rotation.y = site.turn; this.scene.add(g); await this.run(350);
      await this.run(rise.ms, t => { for (const x of parts) { const f = (t - x.at) / (x.land - x.at); x.o.visible = f > 0; const far = f < 1 ? (1 - Math.max(0, f)) ** 2 : 0, after = f - 1, sq = f < 1 ? 0 : -0.13 * Math.cos(after * 9) * Math.exp(-after * 6); x.o.position.set(x.from[0] * far, x.from[1] * far, x.from[2] * far); x.o.scale.set(1 - sq * 0.35, 1 + sq, 1 - sq * 0.35); if (f >= 1 && !x.down) { x.down = true; this.snd('hit', 0.45); } } });
      this.scene.remove(g); set(0, 0); this.touch(); return;
    }
    set(4, 0); await this.run(350 * k); let hit = false;
    await this.run(900 * k, t => { const f = t / 0.5; if (f >= 1 && !hit) { hit = true; this.snd('hit', 0.9); } set(f < 1 ? 4 * (1 - f * f) : 0, f < 1 ? 0.1 : -0.32 * Math.cos((f - 1) * 11) * Math.exp(-(f - 1) * 5)); }); set(0, 0);
  }
  /** Everything on the board, ready to leave it. */
  private loose(): { up: Upheaval; end: () => void } | null {
    const a = this.look.apart; if (!a) return null; this.hold(-1); const { snd } = this, inv = new Matrix4(), M = new Matrix4(), things: Thing[] = [], whole = (o: Object3D, kind: Thing['kind'], r: number, h: number) => { o.updateMatrix(); const base = o.matrix.clone(), p = o.position.clone(), q = o.quaternion.clone(), s = o.scale.clone(); things.push({ kind, at: p.clone(), r, h, set: m => M.multiplyMatrices(m, base).decompose(o.position, o.quaternion, o.scale) }); back.push(() => { o.position.copy(p); o.quaternion.copy(q); o.scale.copy(s); }); }, back: (() => void)[] = [];
    a.parts.forEach((p, i) => things.push({ kind: 'part', at: new Vector3(...p.at), r: p.r, h: p.h, set: m => a.put(i, M.multiplyMatrices(inv, m)) })); for (const o of a.riders) whole(o, 'deck', 0.6, 0.3);
    for (const x of [this.houses, this.hotels]) for (let i = 0; i < x.count; i++) { const base = new Matrix4(); x.getMatrixAt(i, base); things.push({ kind: 'house', at: new Vector3().setFromMatrixPosition(base), r: 0.12, h: 0.3, set: m => { x.setMatrixAt(i, M.multiplyMatrices(m, base)); x.instanceMatrix.needsUpdate = true; } }); back.push(() => { x.setMatrixAt(i, base); x.instanceMatrix.needsUpdate = true; }); }
    for (const o of this.pieces) if (o.visible) whole(o, 'piece', 0.3, 0.8); for (const o of this.dice) whole(o, 'dice', 0.3, 0.6);
    // Whatever lies flat on the board goes with it, and highlights wait.
    const flat = [a.board, this.markers, this.shades], marks = [this.here, this.there, this.veil, this.glow].map(o => ({ o, was: o.visible })); for (const { o } of marks) o.visible = false; a.open(true);
    const up = new Upheaval(things, { board: (p, q) => { for (const o of flat) { o.position.copy(p); o.quaternion.copy(q); } a.board.updateMatrix(); inv.copy(a.board.matrix).invert(); }, life: k => a.life(k), hit: loud => { if (!this.jumping) snd('hit', loud); } }, this.flips);
    return { up, end: () => { for (const f of back) f(); for (const o of flat) { o.position.set(0, 0, 0); o.quaternion.identity(); } for (const { o, was } of marks) o.visible = was; a.life(1); a.open(false); this.touch(); } };
  }
  private flips = 0;
  async open() {
    if (this.motion !== 'full' || this.jumping || this.lost || document.hidden) return; const x = this.loose(); if (!x) return; this.stay(); const to = [...this.goal] as View, wide = this.zoom === 1, from: View = [0, to[1] + 0.6, to[2] * 1.16, -0.75, Math.max(0.42, to[4] - 0.42)];
    try { await this.run(6800, t => { x.up.open(t); if (wide) { const e = ease(MathUtils.clamp((t - 0.05) / 0.87, 0, 1)); this.goal = from.map((v, i) => mix(v, to[i], e)) as View; this.cur = [...this.goal]; this.vel = [0, 0, 0, 0, 0]; } }); } finally { x.end(); this.rest(); }
  }
  async flip(n: number) {
    if (this.motion === 'off' || this.jumping || this.lost || document.hidden) return; this.flips = n; const x = this.loose(); if (!x) return; const calm = this.motion !== 'full', ms = calm ? 1300 : 5200; this.shot(0, -2.5, 0.3, 1.55);
    let home = false; try { await this.run(ms, t => { x.up.flip(t, ms / 1000, calm); if (t > 0.5 && !home) { home = true; this.rest(); } }); } finally { x.end(); this.rest(); }
  }
  highlight(space: number | null) { this.glow.visible = space !== null; if (space !== null) { const a = this.look.area(space); this.glow.position.set(a.x, a.y + 0.016, a.z); this.glow.rotation.y = a.turn; this.glow.scale.set(a.w, 1, a.d); } this.touch(); }
  pick(x: number, y: number): number | null {
    const { left, top, width, height } = this.el.getBoundingClientRect(), ray = new Raycaster(); ray.setFromCamera(new Vector2(((x - left) / width) * 2 - 1, 1 - ((y - top) / height) * 2), this.camera); const o = ray.ray.origin, d = ray.ray.direction;
    for (let i = 0; i < N; i++) { const a = this.look.area(i), t = (a.y - o.y) / d.y, dx = o.x + d.x * t - a.x, dz = o.z + d.z * t - a.z, c = Math.cos(a.turn), s = Math.sin(a.turn); if (Math.abs(dx * c - dz * s) <= a.w / 2 && Math.abs(dx * s + dz * c) <= a.d / 2) return i; } return null;
  }
}
/** A frame just inside the edge of a space, with a light wash over it. */
function frame(w: number, d: number): BufferGeometry { const box = (x: number, y: number) => [[-x, -y], [x, -y], [x, y], [-x, y]].map(([a, b]) => new Vector2(a, b)), s = new Shape(box(w / 2 - 0.01, d / 2 - 0.01)); s.holes.push(new Path(box(w / 2 - 0.085, d / 2 - 0.085))); return new ShapeGeometry(s).rotateX(-Math.PI / 2); }
const PI2 = Math.PI * 2;
const turnTo = (a: number, b: number) => { const d = (b - a) % (Math.PI * 2); return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d; };
