// Throwing the dice by hand. Hold them, swirl to shake, and flick: with a finger, a mouse or a controller's stick.
import type { Throw } from '../engine/types.ts';

export interface Feel {
  /** Still in the hand. `level` is how hard they are being shaken, 0 to 100. */ hold(level: number): void;
  /** Put back without a throw. */ drop(): void;
  toss(how: Throw): void;
}
const limit = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n)), QUICK = 2.6 /* pixels a millisecond: a hard flick */;
/** Watches one hand from picking the dice up to letting go, and says what kind of throw it was. */
export class Grip {
  private pts: { x: number; y: number; t: number }[]; private began: number; private pace = 0; private curl = 0; private way: number | null = null;
  constructor(x: number, y: number, t: number) { this.pts = [{ x, y, t }]; this.began = t; }
  move(x: number, y: number, t: number) {
    const a = this.pts.at(-1)!, dt = Math.max(1, t - a.t), d = Math.hypot(x - a.x, y - a.y); if (d < 2) return;
    const fade = Math.exp(-dt / 160); this.pace = this.pace * fade + (d / dt) * (1 - fade);
    const way = Math.atan2(y - a.y, x - a.x); this.curl *= Math.exp(-dt / 400); if (this.way !== null) { let turn = way - this.way; if (turn > Math.PI) turn -= 2 * Math.PI; if (turn < -Math.PI) turn += 2 * Math.PI; if (Math.abs(turn) < 2.2) this.curl += turn; } this.way = way;
    this.pts.push({ x, y, t }); while (this.pts.length > 2 && t - this.pts[1].t > 90) this.pts.shift();
  }
  level(t: number) { return Math.round(100 * limit((this.pace * Math.exp(-Math.max(0, t - this.pts.at(-1)!.t - 60) / 160)) / 1.6, 0, 1)); }
  /** Any letting go is a proper throw. With hardly any movement, the dice tumble gently straight ahead. */
  release(t: number): Throw {
    // A busy device may tell of the letting go a little late, so a short stop at the end does not spoil a flick.
    const b = this.pts.at(-1)!, p = t - b.t < 220 ? this.pts.filter(q => b.t - q.t < 110) : [b], a = p[0], ms = Math.max(12, b.t - a.t), x = (b.x - a.x) / ms, y = (b.y - a.y) / ms, v = Math.hypot(x, y);
    return { speed: Math.round(100 * limit(v / QUICK, 0, 1)), turn: v > 0.12 ? Math.round((Math.atan2(x, -y) * 180) / Math.PI) : 0, spin: Math.round(100 * limit(this.curl / 6, -1, 1)), held: Math.round(limit(t - this.began, 0, 9999)) };
  }
}

const FACES = [1, 6, 2, 5, 3, 4], die = `<div class="die"><div>${FACES.map(n => `<i class="f${n}"></i>`).join('')}</div></div>`;
export const cup = (hint: string) => `<div class="cup" aria-hidden="true">${die}${die}<p>${hint}</p></div>`;

/** The dice in someone's controls, and the hand that holds them. A new drawing of the controls does not make the hand let go. */
export class Hand {
  private root: HTMLElement; private on: Feel; private grip: Grip | null = null; private id = -1; private from = { x: 0, y: 0 }; private at = { x: 0, y: 0 }; private roll = { x: 0, y: 0 }; private timer = 0; private end: (() => void) | null = null;
  constructor(root: HTMLElement, free: () => boolean, on: Feel) {
    this.root = root; this.on = on;
    root.addEventListener('pointerdown', e => { if (free() && !e.button && (e.target as Element).closest('.cup')) { e.preventDefault(); this.start(e); } });
  }
  get holding() { return !!this.grip; }
  /** From here on the pointer may go anywhere on the page. */
  start(e: PointerEvent) {
    this.cancel(); this.id = e.pointerId; this.take(e.clientX, e.clientY, e.timeStamp); const stop = new AbortController(), o = { signal: stop.signal }; this.end = () => stop.abort();
    addEventListener('pointermove', m => { if (m.pointerId === this.id) for (const p of m.getCoalescedEvents?.().length ? m.getCoalescedEvents() : [m]) this.move(p.clientX, p.clientY, p.timeStamp); }, o);
    addEventListener('pointerup', u => { if (u.pointerId === this.id) this.release(u.timeStamp); }, o); addEventListener('pointercancel', x => { if (x.pointerId === this.id) this.cancel(); }, o);
  }
  take(x: number, y: number, t: number) {
    this.grip = new Grip(x, y, t); this.from = this.at = { x, y }; this.on.hold(0); clearInterval(this.timer);
    this.timer = window.setInterval(() => { const n = this.grip?.level(performance.now()) ?? 0; this.on.hold(n); if (n > 12) this.buzz(5 + n / 9); }, 120); this.show();
  }
  move(x: number, y: number, t: number) { if (!this.grip) return; this.grip.move(x, y, t); this.roll.x -= (y - this.at.y) * 1.4; this.roll.y += (x - this.at.x) * 1.4; this.at = { x, y }; this.show(); }
  /** `known`: what the hand itself cannot tell, such as where a stick pointed. */
  release(t: number, known: Partial<Throw> = {}) {
    if (!this.grip) return; const how = { ...this.grip.release(t), ...known }; this.let(); this.buzz(20 + how.speed / 3);
    // They leave the controls the way they were thrown, and arrive on the board.
    const el = this.cup, a = (how.turn * Math.PI) / 180, far = 260 + how.speed * 5; if (el) { el.classList.add('gone'); this.put(el, Math.sin(a) * far, -Math.cos(a) * far, 3); setTimeout(() => { el.classList.remove('gone'); this.put(el, 0, 0, 0); }, 1600); }
    this.on.toss(how);
  }
  cancel() { if (!this.grip) return; this.let(); const el = this.cup; if (el) this.put(el, 0, 0, 0); this.on.drop(); }
  private let() { this.grip = null; clearInterval(this.timer); this.end?.(); this.end = null; this.cup?.classList.remove('held'); }
  private buzz(ms: number) { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(Math.round(ms)); }
  private get cup() { return this.root.querySelector<HTMLElement>('.cup'); }
  /** Also after the controls were drawn again. */
  show() { const el = this.cup; if (!el || !this.grip) return; el.classList.add('held'); this.put(el, limit(this.at.x - this.from.x, -110, 110), limit(this.at.y - this.from.y, -60, 60), 1); }
  private put(el: HTMLElement, x: number, y: number, more: number) { el.querySelectorAll<HTMLElement>('.die').forEach((d, i) => { d.style.transform = `translate(${x + (i - 0.5) * 6 * more}px, ${y + (i - 0.5) * 8 * more}px)`; (d.firstElementChild as HTMLElement).style.transform = `rotateX(${-24 + this.roll.x + i * 40 + (more > 1 ? 500 : 0)}deg) rotateY(${28 + this.roll.y * (i ? 1 : 1.2) + (more > 1 ? 300 : 0)}deg)`; }); }
}
/** A stick stands in for a finger: out and round shakes, and letting it spring back throws the way it last pointed. */
export class Stick {
  private last = { x: 0, y: 0, t: 0 }; private out = false; private quick = 0;
  /** Gives the hand what the stick does. `may` is asked before the dice are picked up. */
  read(x: number, y: number, t: number, hand: Hand, may: () => boolean) {
    const r = Math.hypot(x, y), far = 110;
    if (!this.out) { if (r > 0.35 && may()) { this.out = true; hand.take(0, 0, t - 16); hand.move(x * far, y * far, t); this.quick = (r * far) / 32; this.last = { x, y, t }; } return; }
    // The spring back is not part of the throw.
    if (r > 0.45 || r > Math.hypot(this.last.x, this.last.y)) { const l = this.last, ms = Math.max(8, t - l.t); hand.move(x * far, y * far, t); this.quick = Math.max(this.quick * Math.exp(-ms / 500), (Math.hypot(x - l.x, y - l.y) * far) / ms); this.last = { x, y, t }; }
    else if (r < 0.25) { this.out = false; hand.release(t, { turn: Math.round((Math.atan2(this.last.x, -this.last.y) * 180) / Math.PI), speed: Math.round(100 * limit(this.quick / QUICK, 0.1, 1)) }); }
  }
}
