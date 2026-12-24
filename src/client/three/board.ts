// The flat view, which every design has: camera, drawing, pieces, buildings, owner markers and dice.
// A design supplies the looks and the positions through `Look`; nothing here knows the shape of a board.
import {
  Color, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, NeutralToneMapping, Object3D, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Quaternion, Raycaster,
  Scene, Vector2, Vector3, WebGLRenderer, type BufferGeometry, type Material,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { BOARD, HOTEL, N } from '../../engine/board.ts';
import type { Side, State, Throw } from '../../engine/types.ts';
import type { Look, Place } from '../contract.ts';
import { throwDice, warmDice } from './dice.ts';
import { Held, wayOf } from './held.ts';
import type { Motion, Play, Stage, Who } from './stage.ts';

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);
const deeds = BOARD.flatMap((b, i) => ('price' in b ? [i] : []));
export interface Rect { x: number; y: number; w: number; h: number }

export class Board3D implements Stage {
  readonly look: Look; readonly scene = new Scene(); private camera = new PerspectiveCamera(32, 1, 0.5, 200); private gl: WebGLRenderer; private env;
  private pieces: Object3D[] = []; private at: { space: number; jail: boolean; out: boolean }[] = []; private dice: Object3D[] = [];
  private houses!: InstancedMesh; private hotels!: InstancedMesh; private markers!: InstancedMesh; private shades!: InstancedMesh; private glow!: Mesh; private ring!: Mesh;
  private jobs = new Set<(dt: number) => boolean>(); private last = 0; private frame = 0; private dirty = true; private rect: Rect = { x: 0, y: 0, w: 1, h: 1 };
  private eye = new Vector3(0, 20, 20); private aim = new Vector3(); private followed: Object3D | null = null; private shot: { from: Vector3; at: Vector3 } | null = null;
  /** The shortest gap between two frames, which is how fast this display goes. */ private beat = 100; private slow = 0; private seen = 0; private scale = 1; private gone = false; motion: Motion = 'full'; speed = 1; private jumping = false; private colors: string[] = []; private snd: Play;

  constructor(el: HTMLCanvasElement, look: Look, snd: Play) {
    this.look = look; this.snd = snd;
    this.gl = new WebGLRenderer({ canvas: el, antialias: true, powerPreference: 'high-performance' });
    this.gl.toneMapping = NeutralToneMapping; this.gl.shadowMap.enabled = true; this.gl.shadowMap.type = PCFShadowMap; this.gl.shadowMap.autoUpdate = false;
    const pm = new PMREMGenerator(this.gl); this.env = pm.fromScene(new RoomEnvironment(), 0.04); this.scene.environment = this.env.texture; this.scene.environmentIntensity = 0.32; pm.dispose();
    document.addEventListener('visibilitychange', this.finish);
  }
  async start() {
    const { look, scene } = this, many = (m: { geometry: BufferGeometry; material: Material }, n: number, shadow = true) => { const x = new InstancedMesh(m.geometry, m.material, n); x.count = 0; x.castShadow = x.receiveShadow = shadow; x.frustumCulled = false; scene.add(x); return x; };
    await look.build(scene, this.gl.capabilities.maxTextureSize >= 8192);
    this.houses = many(look.house, 40); this.hotels = many(look.hotel, 28); this.markers = many(look.marker, 28);
    const flat = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.shades = many({ geometry: flat, material: new MeshBasicMaterial({ color: '#20262b', transparent: true, opacity: 0.45, depthWrite: false }) }, 28, false);
    this.glow = new Mesh(flat, new MeshBasicMaterial({ color: '#ffd24a', transparent: true, opacity: 0.42, depthWrite: false })); this.glow.visible = false; scene.add(this.glow);
    this.ring = new Mesh(flat, new MeshBasicMaterial({ color: '#ff9a1f', transparent: true, opacity: 0.45, depthWrite: false })); this.ring.visible = false; scene.add(this.ring);
    this.dice = [0, 1].map(i => { const d = look.dice.make(), t = look.dice.tray; d.position.set(t.x + (i ? 0.7 : -0.7) * look.dice.size, t.y + look.dice.size / 2, t.z); scene.add(d); return d; });
    this.home(true); warmDice(); this.frame = requestAnimationFrame(this.tick);
  }
  stop() { this.gone = true; document.removeEventListener('visibilitychange', this.finish); this.skip(); cancelAnimationFrame(this.frame); this.env.dispose(); this.scene.traverse(o => { const m = o as Mesh; m.geometry?.dispose(); for (const x of [m.material].flat()) { (x as { map?: { dispose(): void } })?.map?.dispose(); x?.dispose(); } }); this.gl.dispose(); }
  /** Nothing is drawn while the page is in the background, so whatever is moving goes straight to its end. */
  private finish = () => { if (document.hidden) this.skip(); };
  private skip() { for (const j of [...this.jobs]) { this.jobs.delete(j); j(1e6); } this.touch(); }
  touch() { this.dirty = true; }
  jump(on: boolean) { this.jumping = on; if (on) this.skip(); }
  rest() { this.home(); }
  async focus() { this.home(); }
  info() { return { calls: this.gl.info.render.calls, triangles: this.gl.info.render.triangles, scale: this.scale }; }

  // ---- Drawing and the camera ----
  /** The part of the window not covered by panels. The board is kept inside it. */
  resize(w: number, h: number, free: Rect) {
    this.rect = free; this.gl.setPixelRatio(Math.min(devicePixelRatio, Math.sqrt(2.6e6 / (w * h)), 2) * this.scale); this.gl.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.setViewOffset(w, h, w / 2 - (free.x + free.w / 2), h / 2 - (free.y + free.h / 2), w, h); this.camera.updateProjectionMatrix();
    if (!this.followed) this.home(!this.shot); this.touch();
  }
  private tick = (now: number) => {
    if (this.gone) return;
    this.frame = requestAnimationFrame(this.tick);
    const gap = now - this.last, dt = Math.min(0.1, gap / 1000); this.last = now; if (gap > 3) this.beat = Math.min(this.beat, gap);
    for (const j of [...this.jobs]) if (!j(dt)) this.jobs.delete(j);
    if (this.jobs.size) this.dirty = true;
    if (this.steer(dt)) this.dirty = true;
    if (!this.dirty) { this.seen = 0; return; }
    this.dirty = false; this.gl.shadowMap.needsUpdate = true; this.gl.render(this.scene, this.camera);
    // Too slow for this computer: draw fewer pixels, then drop the shadows.
    if (this.seen++ > 5 && gap < 400) this.slow = this.slow * 0.97 + (gap > Math.max(45, this.beat * 1.6) ? 0.03 : 0);
    if (this.slow > 0.5 && this.scale > 0.6) {
      this.slow = 0; this.scale -= 0.15; if (this.scale < 0.8) this.scene.traverse(o => { o.castShadow = false; });
      const { width, height } = this.gl.domElement.getBoundingClientRect(); this.resize(width, height, this.rect);
    }
  };
  private steer(dt: number): boolean {
    if (this.followed) { const p = this.followed.position, [x, y, z] = this.look.angle, l = Math.hypot(x, y, z), f = this.look.follow; this.shot = { at: new Vector3(p.x * 0.85, 0, p.z * 0.85), from: new Vector3(p.x * 0.85 + (x / l) * f, (y / l) * f, p.z * 0.85 + (z / l) * f) }; }
    if (!this.shot) return false;
    const k = this.motion !== 'full' ? 1 : 1 - Math.exp(-dt * 3.2 * this.speed); this.eye.lerp(this.shot.from, k); this.aim.lerp(this.shot.at, k);
    const near = this.eye.distanceTo(this.shot.from) + this.aim.distanceTo(this.shot.at) < 0.01;
    if (near) { this.eye.copy(this.shot.from); this.aim.copy(this.shot.at); if (!this.followed) this.shot = null; }
    this.camera.position.copy(this.eye); this.camera.lookAt(this.aim); return true;
  }
  /** The nearest view, along the design's own direction, that keeps the whole board in the free part of the window. */
  home(now = false) {
    this.followed = null;
    const c = this.camera, dir = new Vector3(...this.look.angle).normalize(), at = new Vector3(), v = new Vector3(), { width: W, height: H } = this.gl.domElement.getBoundingClientRect(), r = this.rect;
    const pos = c.position.clone(), rot = c.quaternion.clone(); let far = 6;
    for (let k = 0; k < 60; k++) {
      c.position.copy(dir).multiplyScalar(far).add(at); c.lookAt(at); c.updateMatrixWorld(); let l = Infinity, t = Infinity, right = -Infinity, b = -Infinity;
      for (const p of this.look.corners) { v.set(...p).project(c); const x = ((v.x + 1) / 2) * W, y = ((1 - v.y) / 2) * H; l = Math.min(l, x); right = Math.max(right, x); t = Math.min(t, y); b = Math.max(b, y); }
      const over = Math.max((right - l) / r.w, (b - t) / r.h); at.z += (((t + b) / 2 - (r.y + r.h / 2)) / H) * far * 0.5;
      if (over <= 1 && over > 0.985) break; far *= 0.5 + 0.5 * Math.min(3, Math.max(0.5, over)) + (over > 1 ? 0.002 : 0);
    }
    c.position.copy(pos); c.quaternion.copy(rot); c.updateMatrixWorld(); this.shot = { from: dir.clone().multiplyScalar(far).add(at), at: at.clone() };
    if (now) { this.eye.copy(this.shot.from); this.aim.copy(this.shot.at); }
  }
  /** Runs `fn` with progress from 0 to 1 over `ms`. */
  run(ms: number, fn: (t: number) => void = () => {}): Promise<void> {
    if (this.jumping || ms <= 0 || document.hidden || this.gone) { fn(1); this.touch(); return Promise.resolve(); }
    if (this.motion === 'off') { fn(1); this.touch(); fn = () => {}; ms *= 0.6; }
    return new Promise(ok => { let t = 0; this.jobs.add(dt => { t = Math.min(1, t + (dt * 1000 * this.speed) / ms); fn(t); if (t >= 1) ok(); return t < 1; }); });
  }

  // ---- Pieces ----
  players(who: Who[]) {
    const tokens = who.map(w => w.token); this.colors = who.map(w => w.color);
    for (const p of this.pieces) { this.scene.remove(p); p.traverse(o => { (o as Mesh).geometry?.dispose(); }); }
    this.pieces = tokens.map(t => { const o = this.look.token(t); this.scene.add(o); return o; }); this.at = tokens.map(() => ({ space: 0, jail: false, out: false })); this.touch();
  }
  /** Standing spots for everyone sharing a space, in rows that fit it. */
  private spots(space: number, jail: boolean): Map<number, { p: Vector3; turn: number }> {
    const who = this.at.flatMap((a, i) => (!a.out && a.space === space && a.jail === jail ? [i] : [])), s = this.look.stand(space, jail), n = who.length, cols = Math.max(1, Math.min(n, Math.round(Math.sqrt((n * s.w) / s.d)))), rows = Math.ceil(n / cols), out = new Map<number, { p: Vector3; turn: number }>();
    who.forEach((i, k) => { const row = Math.floor(k / cols), inRow = Math.min(cols, n - row * cols), x = ((k % cols) + 0.5 - inRow / 2) * (s.w / Math.max(cols, 1)), z = (row + 0.5 - rows / 2) * (s.d / rows), c = Math.cos(s.turn), q = Math.sin(s.turn); out.set(i, { p: new Vector3(s.x + x * c + z * q, s.y, s.z - x * q + z * c), turn: s.turn }); });
    return out;
  }
  private settle(space: number, jail: boolean, ms: number, except = -1) {
    return Promise.all([...this.spots(space, jail)].filter(([i]) => i !== except).map(([i, to]) => { const o = this.pieces[i], a = o.position.clone(), r = o.rotation.y, d = turnTo(r, to.turn); return this.run(a.distanceTo(to.p) < 0.01 ? 0 : ms, t => { o.position.lerpVectors(a, to.p, ease(t)); o.rotation.set(0, r + d * ease(t), 0); }); }));
  }
  async move(p: number, to: number, how: 'walk' | 'back' | 'jail') {
    const o = this.pieces[p], from = this.at[p], jail = how === 'jail', { space: start, jail: was } = from; if (!o) return;
    this.ring.visible = false; if (this.motion === 'full') this.followed = o;
    const trip = jail || this.motion === 'off' ? [to] : how === 'back' ? Array.from({ length: (start - to + N) % N }, (_, k) => (start - k - 1 + N) % N) : Array.from({ length: (to - start + N) % N || N }, (_, k) => (start + k + 1) % N);
    // Long trips hurry a little, so nobody waits half a minute for a lap.
    const ms = jail ? 1100 : this.look.stepMs * 1.4 * Math.min(1, 14 / trip.length + 0.25);
    for (const [k, space] of trip.entries()) {
      const end = k === trip.length - 1, a = o.position.clone(), r = o.rotation.y; let goal: { p: Vector3; turn: number };
      if (end) { from.space = to; from.jail = jail; goal = this.spots(to, jail).get(p)!; void this.settle(to, jail, ms, p); if (start !== to || was !== jail) void this.settle(start, was, 300); }
      else { const s = this.look.stand(space, false); goal = { p: new Vector3(s.x, s.y, s.z), turn: s.turn }; }
      const d = turnTo(r, goal.turn); await this.run(ms, t => { this.look.step(o, a, goal.p, t, jail ? 5 : 1); o.rotation.y = r + d * t; }); if (!this.jumping) this.snd('step');
    }
    o.position.copy(this.spots(to, jail).get(p)!.p); await this.run(250);
  }
  private thrown = false; private held: Held | null = null;
  hold(n: number, x = 0, y = 0) { if (this.motion === 'off' || this.jumping) return; const { tray, size } = this.look.dice; (this.held ??= new Held(this.dice, this.jobs, this.snd)).hold(n, x, y, new Vector3(tray.x, tray.y + size * 2.4, tray.z + tray.d * 0.3), { x: tray.w * 0.4, z: tray.d * 0.4 }, size); this.touch(); }
  onDice(x: number, y: number) {
    const { left, top, width, height } = this.gl.domElement.getBoundingClientRect(), at = (v: Vector3) => { v.project(this.camera); return { x: left + ((v.x + 1) / 2) * width, y: top + ((1 - v.y) / 2) * height }; };
    return this.dice.some(d => { const a = at(d.position.clone()), b = at(d.position.clone().setY(d.position.y + this.look.dice.size)); return Math.hypot(x - a.x, y - a.y) < Math.max(26, Math.hypot(a.x - b.x, a.y - b.y) * 0.95); });
  }
  async roll(_p: number, want: [number, number], _seed?: number, how?: Throw) {
    this.held?.take(); this.home(); this.thrown = true; const { dice } = this;
    const t = this.jumping || this.motion === 'off' ? null : await throwDice(this.look.dice, want, how && { ...wayOf(how.turn), power: how.speed / 100, spin: how.spin / 100 }).catch(e => { console.error('The dice could not be thrown', e); return null; });
    dice.forEach((d, i) => d.children[0].quaternion.copy(t ? t.fix[i] : new Quaternion().setFromUnitVectors(this.look.dice.faces[want[i] - 1], new Vector3(0, 1, 0))));
    if (!t) { dice.forEach(d => d.quaternion.identity()); this.touch(); await this.run(900); return; }
    const len = t.frames[0].length, a = new Vector3(), hits = [...t.hits];
    await this.run(len * t.step * 1000, x => {
      const f = x * (len - 1), n = Math.floor(f); while (hits.length && hits[0] <= f * t.step) { hits.shift(); if (!this.jumping) this.snd('dice', 0.6 + Math.random() * 0.4); }
      dice.forEach((d, i) => { const A = t.frames[i][n], B = t.frames[i][Math.min(len - 1, n + 1)]; d.position.copy(a.lerpVectors(A.p, B.p, f - n)); d.quaternion.slerpQuaternions(A.q, B.q, f - n); });
    }); await this.run(550);
  }

  // ---- The resting picture ----
  /** Puts everything where the state says it is. `now` is whose move it is. */
  sync(s: State | null, now: number) {
    const { colors } = this;
    const m = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0), one = new Vector3(1, 1, 1), put = (mesh: InstancedMesh, p: Place, size = one) => { m.compose(new Vector3(p.x, p.y, p.z), q.setFromAxisAngle(up, p.turn), size); mesh.setMatrixAt(mesh.count++, m); };
    for (const x of [this.houses, this.hotels, this.markers, this.shades]) x.count = 0;
    if (s) for (const i of deeds) {
      const d = s.deeds[i]; if (d.owner < 0) continue;
      this.markers.setColorAt(this.markers.count, new Color(colors[d.owner])); put(this.markers, this.look.markerAt(i));
      if (d.mortgaged) { const a = this.look.area(i); put(this.shades, { ...a, y: a.y + 0.012 }, new Vector3(a.w, 1, a.d)); }
      if (d.level === HOTEL) put(this.hotels, this.look.site(i, 'hotel')); else for (let k = 0; k < d.level; k++) put(this.houses, this.look.site(i, k));
    }
    for (const x of [this.houses, this.hotels, this.markers, this.shades]) { x.instanceMatrix.needsUpdate = true; if (x.instanceColor) x.instanceColor.needsUpdate = true; }
    if (s) {
      s.players.forEach((p, i) => { this.at[i] = { space: p.pos, jail: p.jail, out: p.out }; if (this.pieces[i]) this.pieces[i].visible = !p.out; });
      const groups = new Set(this.at.map(a => `${a.space}:${+a.jail}`));
      for (const g of groups) { const [space, jail] = g.split(':').map(Number); for (const [i, to] of this.spots(space, !!jail)) { this.pieces[i].position.copy(to.p); this.pieces[i].rotation.set(0, to.turn, 0); } }
      if (!this.thrown) this.dice.forEach((d, i) => d.children[0].quaternion.setFromUnitVectors(this.look.dice.faces[s.dice[i] - 1], up));
    }
    const o = this.pieces[now]; this.ring.visible = !!s && !!o && now >= 0; if (this.ring.visible) { const a = this.look.area(this.at[now].space); this.ring.position.set(a.x, a.y + 0.014, a.z); this.ring.rotation.y = a.turn; this.ring.scale.set(a.w, 1, a.d); }
    this.touch();
  }
  /** Drops the newest building onto its place. */
  async build(s: State, space: number, again = false) {
    this.followed = null; this.sync(s, -1); const hotel = s.deeds[space].level === HOTEL, mesh = hotel ? this.hotels : this.houses, site = this.look.site(space, hotel ? 'hotel' : s.deeds[space].level - 1); let slot = -1; const m = new Matrix4(), p = new Vector3();
    for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, m); p.setFromMatrixPosition(m); if (Math.hypot(p.x - site.x, p.z - site.z) < 0.001) slot = i; }
    if (slot < 0) return; mesh.getMatrixAt(slot, m);
    await this.run(again ? 260 : 480, t => { const y = t < 0.7 ? 1 - (t / 0.7) ** 2 : Math.sin(((t - 0.7) / 0.3) * Math.PI) * 0.08; m.setPosition(site.x, site.y + y * 3, site.z); mesh.setMatrixAt(slot, m); mesh.instanceMatrix.needsUpdate = true; }); await this.run(250);
  }
  // Money and deeds have no place of their own here: the panels show them, and the board gives people time to look.
  pay(_from: number, _to: number, _amount: number, _text: string, again = false) { return this.run(again ? 550 : 1100); }
  give() { return this.run(500); }
  trade(_a: number, _b: number, _give: Side, _get: Side) { return this.run(5000); }
  draw(_deck: number, read: () => Promise<void>) { return read(); }
  speak() {}
  sideOf(p: number) { return p; }
  highlight(space: number | null) { this.glow.visible = space !== null; if (space !== null) { const a = this.look.area(space); this.glow.position.set(a.x, a.y + 0.016, a.z); this.glow.rotation.y = a.turn; this.glow.scale.set(a.w, 1, a.d); } this.touch(); }
  /** Which space is at this point of the window. */
  pick(x: number, y: number): number | null {
    const { left, top, width, height } = this.gl.domElement.getBoundingClientRect(), ray = new Raycaster(); ray.setFromCamera(new Vector2(((x - left) / width) * 2 - 1, 1 - ((y - top) / height) * 2), this.camera);
    const o = ray.ray.origin, d = ray.ray.direction;
    for (let i = 0; i < N; i++) { const a = this.look.area(i), t = (a.y - o.y) / d.y, dx = o.x + d.x * t - a.x, dz = o.z + d.z * t - a.z, c = Math.cos(a.turn), s = Math.sin(a.turn); if (Math.abs(dx * c - dz * s) <= a.w / 2 && Math.abs(dx * s + dz * c) <= a.d / 2) return i; }
    return null;
  }
}
const turnTo = (a: number, b: number) => { const d = (b - a) % (Math.PI * 2); return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d; };
