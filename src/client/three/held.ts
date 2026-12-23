// Dice in somebody's hand: lifted off the table and rattling as hard as that player shakes them.
import { Quaternion, Vector3, type Object3D } from 'three';
import type { Play } from './stage.ts';

export class Held {
  private grip: { level: number; heard: number; lie: { p: Vector3; q: Quaternion }[] } | null = null;
  private dice: Object3D[]; private jobs: Set<(dt: number) => boolean>; private snd: Play;
  constructor(dice: Object3D[], jobs: Set<(dt: number) => boolean>, snd: Play) { this.dice = dice; this.jobs = jobs; this.snd = snd; }
  /** `n` is how hard, 0 to 100. Below 0 puts the dice back. */
  hold(n: number, at: Vector3, size: number) {
    if (n < 0) { this.back(); return; } if (this.grip) { this.grip.level = n; this.grip.heard = performance.now(); return; }
    const g = this.grip = { level: n, heard: performance.now(), lie: this.dice.map(d => ({ p: d.position.clone(), q: d.quaternion.clone() })) }; let up = 0, a = 0, beat = 0, hard = 0; const turn = new Quaternion(), to = new Vector3();
    this.jobs.add(dt => {
      if (this.grip !== g) return false; if (dt > 1 || performance.now() - g.heard > 2500) { this.back(); return false; }
      up = Math.min(1, up + dt * 4); hard += (g.level / 100 - hard) * Math.min(1, dt * 10); a += dt * (5 + hard * 32); const e = up * up * (3 - 2 * up);
      this.dice.forEach((d, i) => {
        const w = (0.05 + hard * 0.42) * size, b = a + i * 2.1; to.copy(at).add(new Vector3((i - 0.5) * size * 1.2 + Math.sin(b) * w, Math.cos(b * 1.3) * w + i * 0.1, Math.cos(b) * w)); d.position.lerpVectors(g.lie[i].p, to, e);
        d.quaternion.premultiply(turn.setFromAxisAngle(new Vector3(0.6, 0.3 + i * 0.5, 0.7).normalize(), dt * (0.8 + hard * 17) * (i ? -1 : 1)));
      });
      if (a > beat && hard > 0.12) { beat = a + Math.PI; this.snd('shake', 0.3 + hard * 0.7); } return true;
    });
  }
  /** Out of the hand, because they are being thrown. Says whether they were in it. */
  take() { const was = !!this.grip; this.grip = null; return was; }
  private back() { const g = this.grip; if (!g) return; this.grip = null; this.dice.forEach((d, i) => { d.position.copy(g.lie[i].p); d.quaternion.copy(g.lie[i].q); }); }
}
/** Which way a throw goes across the table, as people see it on the screen: up is away from them. */
export const wayOf = (turn: number) => ({ x: Math.sin((turn * Math.PI) / 180), z: -Math.cos((turn * Math.PI) / 180) });
