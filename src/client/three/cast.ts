// Pieces up close: one to turn round and tap while choosing, and everyone in a row on the big screen.
import {
  ACESFilmicToneMapping, AmbientLight, Color, DirectionalLight, Group, Mesh, MeshBasicMaterial, PCFShadowMap, PerspectiveCamera, PMREMGenerator, PointLight, Scene, SphereGeometry, SpotLight, WebGLRenderer, type Material, type Object3D, type Texture,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { CastLook } from '../contract.ts';
import type { Motion } from './stage.ts';

const ease = (t: number) => 1 - (1 - t) ** 3, TRICK = 1000;
/** A small picture of its own, drawn only while something in it moves. */
class Picture {
  scene = new Scene(); camera = new PerspectiveCamera(26, 1, 0.1, 80); motion: Motion = 'full'; protected look: CastLook; private gl: WebGLRenderer; private jobs = new Set<(ms: number) => boolean>(); private last = 0; private gone = false; private dirty = 2; private watch: ResizeObserver;
  constructor(el: HTMLCanvasElement, look: CastLook) {
    this.look = look; const gl = this.gl = new WebGLRenderer({ canvas: el, antialias: true, alpha: true }); gl.toneMapping = ACESFilmicToneMapping; gl.shadowMap.enabled = true; gl.shadowMap.type = PCFShadowMap; gl.setPixelRatio(Math.min(2, devicePixelRatio));
    const pm = new PMREMGenerator(gl); this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture; this.scene.environmentIntensity = 0.55; pm.dispose();
    this.watch = new ResizeObserver(() => { const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; gl.setSize(w, h, false); this.camera.aspect = w / h; this.frame(); this.camera.updateProjectionMatrix(); this.touch(); }); this.watch.observe(el); requestAnimationFrame(this.tick);
  }
  /** Points the camera, for the shape the picture has now. */ protected frame() {}
  protected each(_ms: number) {}
  touch() { this.dirty = 2; }
  private tick = (t: number) => { if (this.gone) return; requestAnimationFrame(this.tick); const ms = Math.min(60, t - this.last); this.last = t; for (const j of [...this.jobs]) if (!j(ms)) this.jobs.delete(j); this.each(ms); if (this.jobs.size) this.touch(); if (this.dirty) { this.dirty--; this.gl.render(this.scene, this.camera); } };
  run(ms: number, fn: (t: number) => void): Promise<void> { if (this.motion === 'off' || document.hidden) { fn(1); this.touch(); return Promise.resolve(); } return new Promise(ok => { let t = 0; this.jobs.add(d => { t = Math.min(1, t + d / ms); fn(t); if (t >= 1) ok(); return t < 1; }); }); }
  /** What a piece does when it is tapped, with its little clouds. */
  async trick(o: Object3D, i: number) {
    const p = this.look.puffs[i], bits = p && this.motion === 'full' ? Array.from({ length: 7 }, () => { const m = new Mesh(new SphereGeometry(0.09, 10, 8), new MeshBasicMaterial({ color: p.color, transparent: true })), a = Math.random() * 6.28; m.userData = { a, v: 0.3 + Math.random() * 0.5, late: Math.random() * 0.5 }; o.add(m); return m; }) : [];
    await this.run(TRICK, t => { this.look.trick(o, i, t); for (const m of bits) { const { a, v, late } = m.userData, k = Math.max(0, Math.min(1, (t - late) * 2)); m.position.set(p!.at[0] + Math.cos(a) * v * k, p!.at[1] + k * 0.7, p!.at[2] + Math.sin(a) * v * k); m.scale.setScalar(0.4 + k * 1.3); (m.material as MeshBasicMaterial).opacity = k && k < 1 ? 0.75 * (1 - k) : 0; } });
    for (const m of bits) { o.remove(m); scrap(m); }
  }
  stop() { this.gone = true; this.watch.disconnect(); scrap(this.scene); this.scene.environment?.dispose(); this.gl.dispose(); this.gl.forceContextLoss(); }
}
function scrap(o: Object3D) { o.traverse(x => { const m = x as Mesh; m.geometry?.dispose(); for (const a of [m.material ?? []].flat() as (Material & { map?: Texture | null })[]) { a.map?.dispose(); a.dispose(); } }); }

/** One piece on a stand. Drag to turn it, tap it to see what it does. */
export class Close extends Picture {
  private now: Object3D | null = null; private i = -1; private turn = 0.55; private speed = 0; private held = false; private busy = false;
  constructor(el: HTMLCanvasElement, look: CastLook) {
    super(el, look); const key = new SpotLight('#fff1d6', 60, 20, 0.6, 0.7, 2); key.position.set(2.4, 5, 4); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); const rim = new DirectionalLight('#9fd0ff', 1.6); rim.position.set(-3, 3, -4); this.scene.add(key, key.target, rim);
  }
  protected frame() { const c = this.camera, far = 5.1 / Math.min(1, c.aspect * 0.95); c.position.set(0, 0.5 + far * 0.32, far * 0.95); c.lookAt(0, 0.5, 0); }
  protected each(ms: number) { if (!this.now || this.busy) return; if (!this.held) { this.speed *= Math.exp(-ms / 500); this.turn += this.speed * ms; if (this.motion === 'full') { this.turn += ms * 0.0005; this.touch(); } if (Math.abs(this.speed) > 1e-5) this.touch(); } this.now.rotation.y = -Math.PI / 2 + this.turn; }
  /** `way` is where the new piece comes from: 1 is the right. */
  show(i: number, way = 1) {
    if (i === this.i) return; const old = this.now, o = this.now = this.look.piece(i); this.i = i; this.speed = 0; this.turn = 0.55; o.rotation.y = -Math.PI / 2 + this.turn; this.scene.add(o); o.traverse(x => { x.castShadow = true; });
    if (old) void this.run(260, t => { old.position.x = -way * 4 * ease(t); }).then(() => { this.scene.remove(old); scrap(old); }); void this.run(old ? 340 : 1, t => { o.position.x = way * 4 * (1 - ease(t)); });
  }
  grab(on: boolean) { this.held = on; } spin(dx: number, ms: number) { this.turn += dx * 0.011; this.speed = (dx * 0.011) / Math.max(8, ms); this.touch(); }
  async tap() { if (!this.now || this.busy) return; this.busy = true; const o = this.now; await this.trick(o, this.i); this.busy = false; }
}

export interface Suspect { token: number; name: string; alias: string; color: string; /** Has made up their mind. */ sure: boolean }
/** Everyone who has joined, in a row against the wall. Newcomers drop in and get their picture taken. */
export class Lineup extends Picture {
  private all = new Map<number, { o: Group; piece: Object3D; board: Mesh; label: string; sure: boolean }>(); private flash = new PointLight('#ffffff', 0, 30, 1); private first = true; private n = 0; private flashed = 0;
  /** Hears when somebody lands, when a picture is taken, and when somebody has settled on a piece. */
  on: (what: 'land' | 'picture' | 'sure', token: number) => void = () => {};
  constructor(el: HTMLCanvasElement, look: CastLook) {
    super(el, look); this.scene.background = new Color('#0d0b0a'); const key = new SpotLight('#ffe9c4', 260, 40, 0.75, 0.6, 2); key.position.set(0, 8, 8); key.target.position.set(0, 1, 0); key.castShadow = true; key.shadow.mapSize.set(2048, 1024); this.flash.position.set(0, 2.2, 6); this.scene.add(look.wall(), key, key.target, new AmbientLight('#ffffff', 0.25), this.flash);
  }
  protected frame() { const c = this.camera, wide = Math.max(4.2, this.n * 1.55 + 0.6), t = Math.tan((c.fov * Math.PI) / 360), far = Math.max(2.75 / 2 / t, wide / 2 / (t * c.aspect)) + 0.6; c.position.set(0, 1.5 + far * 0.06, far); c.lookAt(0, 1.36, 0); }
  update(list: Suspect[]) {
    const quiet = this.first; this.first = false; if (list.length !== this.n) { this.n = list.length; this.frame(); this.camera.updateProjectionMatrix(); }
    for (const [t, x] of this.all) if (!list.some(s => s.token === t)) { this.all.delete(t); void this.run(220, k => { x.o.scale.setScalar(Math.max(0.01, 1 - k)); }).then(() => { this.scene.remove(x.o); scrap(x.o); }); }
    list.forEach((s, i) => {
      const at = (i - (list.length - 1) / 2) * 1.55, label = `${s.name}|${s.alias}`, x = this.all.get(s.token);
      const board = () => { const b = this.look.board(s.token + 1, s.name, s.alias, s.color); b.position.set(0, 0.42, 0.72); b.rotation.x = -0.12; return b; };
      if (x) {
        if (x.label !== label) { x.o.remove(x.board); scrap(x.board); x.o.add(x.board = board()); x.label = label; } const from = x.o.position.x; if (Math.abs(from - at) > 0.01) void this.run(400, k => { x.o.position.x = from + (at - from) * ease(k); });
        if (s.sure && !x.sure) { this.on('sure', s.token); void this.trick(x.piece, s.token); this.snap(s.token); } x.sure = s.sure; return;
      }
      const o = new Group(), piece = this.look.piece(s.token), b = board(); piece.rotation.y = -Math.PI / 2 + 0.5; piece.position.y = 0.8; piece.traverse(m => { m.castShadow = true; }); o.add(piece, b); o.position.x = at; this.scene.add(o); this.all.set(s.token, { o, piece, board: b, label, sure: s.sure });
      if (quiet) return; const hit = 0.45; let down = false; void this.run(900, k => { const h = k < hit ? 1 - (k / hit) ** 2 : Math.abs(Math.sin(((k - hit) / (1 - hit)) * Math.PI * 2)) * 0.1 * (1 - k); o.position.y = h * 4; if (k >= hit && !down) { down = true; this.on('land', s.token); } }).then(() => this.snap(s.token));
    }); this.touch();
  }
  /** One soft flash, never two close together. */
  private snap(token: number) { this.on('picture', token); if (this.motion !== 'full' || performance.now() - this.flashed < 1200) return; this.flashed = performance.now(); void this.run(380, k => { this.flash.intensity = 90 * (1 - k) ** 2; }); }
}
