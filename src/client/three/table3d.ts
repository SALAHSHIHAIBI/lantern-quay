// The solid table: everything Board3D shows flat happens here in depth, one thing at a time. Dice leave a hand and roll over felt,
// pieces walk, banknotes and deeds travel between the players' places, and the camera leans in without losing the board.
import {
  AdditiveBlending, Color, ConeGeometry, DoubleSide, Euler, Fog, Group, InstancedMesh, MathUtils, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, NeutralToneMapping, Object3D, PCFShadowMap, PerspectiveCamera, PlaneGeometry,
  PMREMGenerator, Quaternion, Raycaster, RingGeometry, Scene, SpotLight, Vector2, Vector3, WebGLRenderer, type BufferGeometry, type Material, type Texture,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { BOARD, HOTEL, N } from '../../engine/board.ts';
import { next } from '../../engine/rng.ts';
import type { Side, State, Throw } from '../../engine/types.ts';
import type { Box, Place, SolidLook } from '../contract.ts';
import { canvas } from './parts.ts';
import { Held, wayOf } from './held.ts';
import type { Motion, Play, Stage, Who } from './stage.ts';
import { physics, toss } from './toss.ts';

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
  private dice: Object3D[] = []; private houses!: InstancedMesh; private hotels!: InstancedMesh; private markers!: InstancedMesh; private shades!: InstancedMesh; private glow!: Mesh; private pad!: Mesh; private beam!: Mesh; private spot = new SpotLight('#ffe2ae', 0, 26, 0.24, 0.8, 1.6);
  private notes: InstancedMesh[] = []; private cash: number[] = []; private cards = new Map<number, Mesh>(); private owner: Record<number, number> = {};
  private base: { z: number; far: number } = { z: 0, far: 30 }; private cur: View = [0, 0, 34, 0, 0.8]; private vel: View = [0, 0, 0, 0, 0]; private goal: View = [0, 0, 30, 0, 0.8]; private turn = { around: 0, up: 0, far: 1 };
  private lit: Object3D | null = null; private light = 0; private floats: { el: HTMLElement; p: Vector3; o: Object3D | null }[] = []; private down: { x: number; y: number; moved: boolean } | null = null;
  /** Jump over whatever is still to be shown, until somebody takes this away again. */ private jumping = false;

  constructor(el: HTMLCanvasElement, tags: HTMLElement, look: SolidLook, snd: Play) {
    this.look = look; this.snd = snd; this.el = el; this.tags = tags;
    this.gl = new WebGLRenderer({ canvas: el, antialias: true, powerPreference: 'high-performance' }); const { gl, scene } = this;
    gl.toneMapping = NeutralToneMapping; gl.toneMappingExposure = 1.08; gl.shadowMap.enabled = true; gl.shadowMap.type = PCFShadowMap; gl.shadowMap.autoUpdate = false;
    const pm = new PMREMGenerator(gl); scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture; scene.environmentIntensity = 0.42; pm.dispose(); scene.background = new Color('#0d0b0a'); scene.fog = new Fog('#0d0b0a', 34, 70);
    el.addEventListener('pointerdown', e => { this.down = { x: e.clientX, y: e.clientY, moved: false }; el.setPointerCapture(e.pointerId); });
    el.addEventListener('pointermove', e => { const d = this.down; if (!d) return; const x = e.clientX - d.x, y = e.clientY - d.y; if (!d.moved && Math.hypot(x, y) < 6) return; d.moved = true; d.x = e.clientX; d.y = e.clientY; this.turn.around = MathUtils.clamp(this.turn.around - x * 0.005, -Math.PI, Math.PI); this.turn.up = MathUtils.clamp(this.turn.up + y * 0.004, -0.42, 0.7); this.touch(); });
    el.addEventListener('pointerup', e => { if (this.down && !this.down.moved) this.onpick(this.pick(e.clientX, e.clientY)); this.down = null; });
    el.addEventListener('pointercancel', () => { this.down = null; });
    el.addEventListener('dblclick', () => this.reset()); el.addEventListener('wheel', e => { e.preventDefault(); this.turn.far = MathUtils.clamp(this.turn.far * (1 + Math.sign(e.deltaY) * 0.06), 0.4, 1.25); this.touch(); }, { passive: false });
    document.addEventListener('visibilitychange', this.hidden);
  }
  motion: Motion = 'full'; private lost = false;
  /** Somebody turned the table by hand, or put it back. */
  onturn: (turned: boolean) => void = () => {};
  onpick: (space: number | null) => void = () => {};
  /** Nothing is drawn while the page is in the background, so whatever is moving goes straight to its end. */
  private hidden = () => { if (document.hidden) this.finish(); };
  reset() { this.turn = { around: 0, up: 0, far: 1 }; this.touch(); }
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
    this.shades = many(flat, soft('#20262b', 0.5), 28, false); this.glow = new Mesh(flat, soft('#ffd24a', 0.4)); this.pad = new Mesh(flat, soft('#ffe39a', 0.32)); this.glow.visible = this.pad.visible = false;
    const fade = canvas(4, 128, c => { const g = c.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, '#0000'); g.addColorStop(0.5, '#ffffff38'); g.addColorStop(1, '#ffffffc0'); c.fillStyle = g; c.fillRect(0, 0, 4, 128); });
    this.beam = new Mesh(new ConeGeometry(0.72, 5, 40, 1, true).translate(0, 2.5, 0), new MeshBasicMaterial({ color: '#ffdf9e', map: fade, transparent: true, opacity: 0.2, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, fog: false })); this.beam.visible = false;
    const ring = new Mesh(new RingGeometry(0.56, 0.68, 48).rotateX(-Math.PI / 2), soft('#ffd24a', 0.95)); ring.position.y = 0.025; this.beam.add(ring);
    this.spot.position.set(0, 12, 2); scene.add(this.glow, this.pad, this.beam, this.spot, this.spot.target);
    this.dice = [0, 1].map(i => { const d = look.dice.make(), f = look.felt; d.position.set(f.x + (i ? 0.6 : -0.6), f.y + look.dice.size / 2, f.z); d.rotation.y = i ? 0.5 : -0.3; scene.add(d); return d; });
    void physics().catch(() => {}); this.rest(true); this.gl.compile(scene, this.camera); requestAnimationFrame(this.tick);
  }
  touch() { this.dirty = 2; const t = this.turn, turned = Math.abs(t.around) + Math.abs(t.up) + Math.abs(t.far - 1) > 0.02; if (turned !== this.turned) { this.turned = turned; this.onturn(turned); } }
  private turned = false;
  info() { const t = [...this.times].sort((a, b) => a - b); return { calls: this.gl.info.render.calls, triangles: this.gl.info.render.triangles, scale: this.scale, mid: t[t.length >> 1], p95: t[Math.floor(t.length * 0.95)] }; }
  /** Straight to the end of everything that is moving, and of what follows, until `jump(false)`. */
  jump(on: boolean) { this.jumping = on; if (on) this.finish(); }
  private finish() { for (const j of [...this.jobs]) { this.jobs.delete(j); j(1e6); } this.touch(); }

  // ---- Drawing ----
  resize(w: number, h: number, free: { x: number; y: number; w: number; h: number }) {
    this.rect = free; this.gl.setPixelRatio(Math.min(devicePixelRatio, Math.sqrt(3.2e6 / (w * h)), 2) * this.scale); this.gl.setSize(w, h, false); const c = this.camera; c.aspect = w / h;
    // The nearest distance at which the whole table top people need fits the free part of the window.
    c.clearViewOffset(); const [, y, z] = this.look.angle, up = Math.atan2(y, z), v = new Vector3(); let lo = 6, hi = 110, at = 0;
    for (let k = 0; k < 26; k++) {
      const far = (lo + hi) / 2; let wide = 0, t = 0, b = 0; at = 0;
      for (let i = 0; i < 6; i++) { this.aim(c, 0, at, far, 0, up); wide = 0; t = -9; b = 9; for (const p of this.look.corners) { v.set(...p).project(c); wide = Math.max(wide, Math.abs(v.x)); t = Math.max(t, v.y); b = Math.min(b, v.y); } at -= ((t + b) / 2) * far * 0.36; }
      if (wide <= free.w / w && (t - b) / 2 <= free.h / h) hi = far; else lo = far;
    }
    this.base = { z: at, far: hi }; const fog = this.scene.fog as Fog, wide = Math.max(1, hi / 24); fog.near = 34 * wide; fog.far = 70 * wide; c.setViewOffset(w, h, w / 2 - (free.x + free.w / 2), h / 2 - (free.y + free.h / 2), w, h); this.rest(); this.touch();
  }
  private aim(c: PerspectiveCamera, x: number, z: number, far: number, around: number, up: number) { c.position.set(x + Math.sin(around) * Math.cos(up) * far, Math.sin(up) * far, z + Math.cos(around) * Math.cos(up) * far); c.lookAt(x, 0, z); c.updateMatrixWorld(); c.updateProjectionMatrix(); }
  private get up() { const [, y, z] = this.look.angle; return Math.atan2(y, z); }
  /** Lean towards a point: `lean` 0 keeps the board in the middle and 1 puts the point there. `near` 1 is the whole table. */
  private shot(x: number, z: number, lean: number, near: number, around = 0, tilt = 0) { if (this.motion !== 'full' || this.camera.aspect < 1) { lean = 0; near = 1; around = tilt = 0; } this.goal = [x * lean, mix(this.base.z, z, lean), this.base.far * near, around, this.up + tilt]; if (this.motion !== 'full') { this.cur = [...this.goal]; this.vel = [0, 0, 0, 0, 0]; } }
  rest(now = false) { this.shot(0, this.base.z, 0, 1); if (now) { this.cur = [...this.goal]; this.vel = [0, 0, 0, 0, 0]; } this.touch(); }
  private tick = (now: number) => {
    if (this.gone) return; requestAnimationFrame(this.tick);
    const gap = now - this.last, dt = Math.min(0.1, gap / 1000); this.last = now;
    for (const j of [...this.jobs]) if (!j(dt)) this.jobs.delete(j);
    if (this.jobs.size) this.touch();
    // The camera is on a spring, so a new shot never starts with a jerk.
    const w = 2.6 * Math.max(1, Math.min(2, this.speed)); let off = 0;
    for (let i = 0; i < 5; i++) { for (let k = 0; k < 4; k++) { this.vel[i] += ((this.goal[i] - this.cur[i]) * w * w - this.vel[i] * 2 * w) * (dt / 4); this.cur[i] += this.vel[i] * (dt / 4); } off += Math.abs(this.goal[i] - this.cur[i]) + Math.abs(this.vel[i]); }
    if (off > 0.004) this.touch();
    const dim = this.lit ? 1 : 0; if (Math.abs(dim - this.light) > 0.004) { this.light += (dim - this.light) * (1 - Math.exp(-dt * 5)); this.touch(); }
    if (!this.dirty) return; this.dirty--;
    if (gap < 400) { this.times.push(gap); if (this.times.length > 240) this.times.shift(); }
    if (this.lit) { const p = this.lit.position; this.beam.position.set(p.x, this.look.felt.y, p.z); this.spot.target.position.set(p.x, 0, p.z); this.spot.position.set(p.x * 0.7, 12, p.z * 0.7 + 1); this.spot.target.updateMatrixWorld(); }
    this.spot.intensity = this.light * 230; this.beam.visible = this.light > 0.03; (this.beam.material as MeshBasicMaterial).opacity = this.light * 0.11; this.scene.environmentIntensity = 0.42 - this.light * 0.08;
    const [x, z, far, around, up] = this.cur; this.aim(this.camera, x, z, far * this.turn.far, around + this.turn.around, MathUtils.clamp(up + this.turn.up, 0.25, 1.5));
    this.gl.shadowMap.needsUpdate = true; this.gl.render(this.scene, this.camera); this.place();
    // Too slow for this computer: draw fewer pixels, but never lose the shadows. A remote desktop shows about 30 pictures a second, which is not slow.
    this.slow = this.slow * 0.97 + (gap > 45 && gap < 400 ? 0.03 : 0); if (this.slow > 0.6 && this.scale > 0.6) { this.slow = 0; this.scale -= 0.13; const r = this.el.getBoundingClientRect(); this.gl.setPixelRatio(Math.min(devicePixelRatio, Math.sqrt(3.2e6 / (r.width * r.height)), 2) * this.scale); this.gl.setSize(r.width, r.height, false); }
  };
  private place() {
    const { width: W, height: H } = this.el.getBoundingClientRect(), v = new Vector3();
    for (const f of this.floats) { v.copy(f.o ? f.o.position : f.p); if (f.o) v.y += 0.9; v.project(this.camera); f.el.style.transform = `translate(${((v.x + 1) / 2) * W}px,${((1 - v.y) / 2) * H}px) translate(-50%,-100%)`; }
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
  /** Whose turn it is: a light on their piece, and a small lean towards their place. */
  async focus(p: number) {
    const o = this.pieces[p]; if (!o) { this.lit = null; this.rest(); return; } this.lit = o; this.plaques.forEach((m, i) => { const g = (m.children[0] as Mesh).material as MeshStandardMaterial; g.emissiveIntensity = i === p ? 0.55 : 0.04; });
    const s = this.seat(p); this.shot(s.x, s.z * 0.5, 0.12, 0.95, s.x * 0.02); this.touch();
  }

  /** Something a player says, over their name. It holds nothing up. */
  speak(p: number, text: string) { const s = this.seat(p); void this.tag(text, 'speech', new Vector3(s.x, 0.7, s.z + this.look.standAt(s.z)), 3200); }

  // ---- Dice ----
  private held: Held | null = null;
  hold(n: number) { if (this.motion === 'off' || this.jumping || this.lost) return; const { felt, dice } = this.look; (this.held ??= new Held(this.dice, this.jobs, this.snd)).hold(n, new Vector3(felt.x, felt.y + 2, felt.z + felt.d * 0.42), dice.size); this.touch(); }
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
    if (how) this.shot(look.felt.x, look.felt.z, 0.5, 0.8); else this.shot(s.x * 0.4, side * 3, 0.4, 0.84, s.x * 0.03, -0.04);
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
  private onPad(space: number) { const a = this.look.area(space); this.pad.visible = true; this.pad.position.set(a.x, a.y + 0.018, a.z); this.pad.rotation.y = a.turn; this.pad.scale.set(a.w, 1, a.d); }
  async move(p: number, to: number, how: 'walk' | 'back' | 'jail') {
    const o = this.pieces[p], me = this.at[p], { space: start, jail: was } = me, jail = how === 'jail'; if (!o) return; this.lit = o;
    const trip = jail || this.motion === 'off' ? [to] : how === 'back' ? Array.from({ length: (start - to + N) % N }, (_, k) => (start - k - 1 + N) % N) : Array.from({ length: (to - start + N) % N || N }, (_, k) => (start + k + 1) % N), ms = jail ? 1900 : 400 * Math.max(0.42, Math.min(1, 12 / trip.length));
    const follow = () => { const { x, z } = o.position; this.shot(x, z, 0.32, 0.8, x * 0.02); }; follow(); await this.run(500);
    for (const [k, space] of trip.entries()) {
      const end = k === trip.length - 1, a = o.position.clone(), r = o.rotation.y; let goal: { p: Vector3; turn: number };
      if (end) { me.space = to; me.jail = jail; goal = this.spots(to, jail).get(p)!; this.settle(to, jail, ms, p); if (start !== to || was !== jail) this.settle(start, was, 400); } else { const s = this.look.stand(space, false); goal = { p: new Vector3(s.x, s.y, s.z), turn: s.turn }; }
      const d = turnTo(r, goal.turn), high = jail ? 4.2 : 0.62;
      await this.run(ms, t => { const m = MathUtils.clamp((t - 0.12) / 0.76, 0, 1), e = ease(m), air = Math.sin(m * Math.PI); o.position.lerpVectors(a, goal.p, e); o.position.y += air * high; o.rotation.y = r + d * e + (jail ? e * Math.PI * 4 : 0); const sq = m <= 0 || m >= 1 ? -0.16 * Math.sin((m <= 0 ? t / 0.12 : (t - 0.88) / 0.12) * Math.PI) : air * 0.13; o.scale.set(1 - sq * 0.5, 1 + sq, 1 - sq * 0.5); follow(); if (m > 0.8) this.onPad(space); });
      o.rotation.y = goal.turn; o.scale.setScalar(1); if (!this.jumping) this.snd('step');
    }
    o.position.copy(this.spots(to, jail).get(p)!.p); const { x, z } = o.position, pm = this.pad.material as MeshBasicMaterial; this.shot(x, z, 0.36, 0.77, x * 0.02);
    await this.run(700, t => { pm.opacity = 0.32 * (1 - ease(t)); }); this.pad.visible = false; pm.opacity = 0.32;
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
    this.lit = null; const A = this.seat(a), B = this.seat(b), all = [...give.deeds.map(i => ({ i, from: a, to: b })), ...get.deeds.map(i => ({ i, from: b, to: a }))]; this.plaques.forEach((m, i) => { ((m.children[0] as Mesh).material as MeshStandardMaterial).emissiveIntensity = i === a || i === b ? 0.6 : 0.02; });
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
    if (!s) { this.cash = []; this.owner = {}; this.at = []; this.pad.visible = false; this.file(); this.pile(); this.rest(); }
    if (s) { this.cash = s.players.map(p => p.cash); s.players.forEach((p, i) => { this.at[i] = { space: p.pos, jail: p.jail, out: p.out }; this.pieces[i].visible = !p.out; }); for (const g of new Set(this.at.map(a => `${a.space}:${+a.jail}`))) { const [space, jail] = g.split(':').map(Number); for (const [i, to] of this.spots(space, !!jail)) { this.pieces[i].position.copy(to.p); this.pieces[i].rotation.set(0, to.turn, 0); this.pieces[i].scale.setScalar(1); } } this.file(); this.pile(); }
    this.lit = this.pieces[now] ?? null; this.touch();
  }
  /** `again`: one of several in a row, so it goes quicker. */
  async build(s: State, space: number, again = false) {
    const k = again ? 0.45 : 1;
    const cash = [...this.cash]; this.sync(s, -1); this.cash = cash; this.pile(); const hotel = s.deeds[space].level === HOTEL, mesh = hotel ? this.hotels : this.houses, site = this.look.site(space, hotel ? 'hotel' : s.deeds[space].level - 1), m = new Matrix4(), p = new Vector3(); let slot = -1; this.shot(site.x, site.z, 0.42, 0.74, site.x * 0.02);
    for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, m); p.setFromMatrixPosition(m); if (Math.hypot(p.x - site.x, p.z - site.z) < 0.001) slot = i; } if (slot < 0) return; const q = new Quaternion().setFromAxisAngle(UP, site.turn), size = new Vector3();
    const set = (y: number, sq: number) => { m.compose(new Vector3(site.x, site.y + y, site.z), q, size.set(1 - sq * 0.6, 1 + sq, 1 - sq * 0.6)); mesh.setMatrixAt(slot, m); mesh.instanceMatrix.needsUpdate = true; }; set(4, 0); await this.run(350 * k); let hit = false;
    await this.run(900 * k, t => { const f = t / 0.5; if (f >= 1 && !hit) { hit = true; this.snd('hit', 0.9); } set(f < 1 ? 4 * (1 - f * f) : 0, f < 1 ? 0.1 : -0.32 * Math.cos((f - 1) * 11) * Math.exp(-(f - 1) * 5)); }); set(0, 0);
  }
  highlight(space: number | null) { this.glow.visible = space !== null; if (space !== null) { const a = this.look.area(space); this.glow.position.set(a.x, a.y + 0.016, a.z); this.glow.rotation.y = a.turn; this.glow.scale.set(a.w, 1, a.d); } this.touch(); }
  pick(x: number, y: number): number | null {
    const { left, top, width, height } = this.el.getBoundingClientRect(), ray = new Raycaster(); ray.setFromCamera(new Vector2(((x - left) / width) * 2 - 1, 1 - ((y - top) / height) * 2), this.camera); const o = ray.ray.origin, d = ray.ray.direction;
    for (let i = 0; i < N; i++) { const a = this.look.area(i), t = (a.y - o.y) / d.y, dx = o.x + d.x * t - a.x, dz = o.z + d.z * t - a.z, c = Math.cos(a.turn), s = Math.sin(a.turn); if (Math.abs(dx * c - dz * s) <= a.w / 2 && Math.abs(dx * s + dz * c) <= a.d / 2) return i; } return null;
  }
}
const turnTo = (a: number, b: number) => { const d = (b - a) % (Math.PI * 2); return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d; };
