// The dice under a player's finger, anywhere on the phone's screen. They have weight: they trail behind the finger,
// bump into each other and the edges, and leave the way they are flicked. Which numbers come up is not decided here.
import { die } from './throw.ts';

interface One { el: HTMLElement; cube: HTMLElement; x: number; y: number; vx: number; vy: number; m: DOMMatrix; spin: [number, number, number]; pull: number }
const STEP = 1 / 120, LIFT = 1.12, clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
export class Loose {
  private box = document.createElement('div'); private dice: One[]; private size: number; private aim: { x: number; y: number }; private home: { x: number; y: number }[];
  private mode: 'held' | 'gone' | 'back' = 'held'; private since = 0; private last = 0; private frame = 0; private knock: (force: number) => void; private done: () => void;
  /** `knock` hears every bump, from 0 to 1. `done` hears when the dice have left the screen, or lie in the cup again. */
  constructor(cup: HTMLElement, x: number, y: number, knock: (force: number) => void, done: () => void) {
    const at = [...cup.querySelectorAll('.die')].map(d => d.getBoundingClientRect()); this.size = at[0].width; this.aim = { x, y }; this.knock = knock; this.done = done;
    this.home = at.map(r => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 })); this.box.className = 'loose'; this.box.setAttribute('aria-hidden', 'true'); this.box.style.setProperty('--s', `${this.size}px`); this.box.innerHTML = die + die;
    this.dice = [...this.box.children].map((el, i) => ({ el: el as HTMLElement, cube: el.firstElementChild as HTMLElement, ...this.home[i], vx: 0, vy: 0, m: new DOMMatrix(i ? 'rotateX(16deg) rotateY(-34deg)' : 'rotateX(-24deg) rotateY(28deg)'), spin: [0, 0, 0], pull: i ? 300 : 440 }));
    document.body.append(this.box); this.last = performance.now(); this.since = this.last; this.draw(1); this.frame = requestAnimationFrame(t => this.tick(t));
  }
  to(x: number, y: number) { this.aim = { x, y }; }
  /** Off they go, this way at this many pixels a second. */
  fling(vx: number, vy: number) {
    this.mode = 'gone'; this.since = performance.now(); const v = Math.hypot(vx, vy) || 1;
    this.dice.forEach((d, i) => { const side = (i - 0.5) * 0.16 * v; d.vx = vx - (vy / v) * side; d.vy = vy + (vx / v) * side; d.spin = [4 - i * 9, 5, i * 12 - 6]; });
  }
  back() { this.mode = 'back'; this.since = performance.now(); }
  remove() { cancelAnimationFrame(this.frame); this.box.remove(); }
  private tick(now: number) {
    // A page that was busy for a moment goes on from where it is, without a jump.
    const dt = clamp((now - this.last) / 1000, 0, 0.05), age = (now - this.since) / 1000; this.last = now; for (let left = dt; left > 0; left -= STEP) this.step(Math.min(STEP, left));
    const out = this.dice.every(d => d.x < -this.size || d.y < -this.size || d.x > innerWidth + this.size || d.y > innerHeight + this.size);
    if ((this.mode === 'gone' && (out || age > 0.9)) || (this.mode === 'back' && age > 0.35)) { this.remove(); this.done(); return; }
    this.draw(this.mode === 'held' ? 1 + (LIFT - 1) * Math.min(1, age * 9) : this.mode === 'gone' ? LIFT - Math.min(0.5, age * 0.9) : 1); this.frame = requestAnimationFrame(t => this.tick(t));
  }
  private step(dt: number) {
    const { dice, size, aim } = this, h = size * 0.74, W = innerWidth, H = innerHeight;
    dice.forEach((d, i) => {
      if (this.mode !== 'gone') {
        // Just above the finger, so that the hand does not hide them.
        const t = this.mode === 'back' ? this.home[i] : { x: clamp(aim.x + (i - 0.5) * size * 1.3, h, W - h), y: clamp(aim.y - size * 0.8, h, H - h) }, drag = 1.15 * Math.sqrt(d.pull);
        d.vx += ((t.x - d.x) * d.pull - d.vx * drag) * dt; d.vy += ((t.y - d.y) * d.pull - d.vy * drag) * dt;
      }
      d.x += d.vx * dt; d.y += d.vy * dt;
      if (this.mode === 'held') { if ((d.x < h && d.vx < 0) || (d.x > W - h && d.vx > 0)) { this.bump(d, Math.abs(d.vx)); d.vx *= -0.45; d.x = clamp(d.x, h, W - h); } if ((d.y < h && d.vy < 0) || (d.y > H - h && d.vy > 0)) { this.bump(d, Math.abs(d.vy)); d.vy *= -0.45; d.y = clamp(d.y, h, H - h); } }
      // They roll the way they move, and a bump leaves some spin of its own.
      const k = 1.1 / size, [a, b, c] = [-d.vy * k + d.spin[0], d.vx * k + d.spin[1], d.spin[2]], w = Math.hypot(a, b, c); if (w > 0.01) d.m = new DOMMatrix().rotateAxisAngleSelf(a / w, b / w, c / w, (w * dt * 180) / Math.PI).multiplySelf(d.m);
      if (this.mode === 'held') d.spin = d.spin.map(s => s * Math.exp(-dt * 3)) as One['spin'];
    });
    const [p, q] = dice, dx = q.x - p.x, dy = q.y - p.y, far = Math.hypot(dx, dy) || 1, near = size * 1.28; if (far >= near || this.mode === 'back') return;
    const x = dx / far, y = dy / far, push = (near - far) / 2, v = (q.vx - p.vx) * x + (q.vy - p.vy) * y; p.x -= x * push; p.y -= y * push; q.x += x * push; q.y += y * push;
    if (v < 0) { const j = v * 0.8; p.vx += x * j; p.vy += y * j; q.vx -= x * j; q.vy -= y * j; this.bump(p, -v); this.bump(q, 0); }
  }
  private bump(d: One, v: number) { if (this.mode === 'held' && v > 90) this.knock(Math.min(1, v / 1400)); const s = Math.min(14, v / 60) + 1; d.spin = [d.spin[0] + (Math.random() - 0.5) * s, d.spin[1] + (Math.random() - 0.5) * s, d.spin[2] + (Math.random() - 0.5) * s]; if (Math.hypot(...d.spin) > 18) d.spin = d.spin.map(n => n * 0.6) as One['spin']; }
  private draw(scale: number) { const h = this.size / 2; for (const d of this.dice) { d.el.style.transform = `translate3d(${d.x - h}px, ${d.y - h}px, 0) scale(${scale})`; d.cube.style.transform = d.m.toString(); } }
}
