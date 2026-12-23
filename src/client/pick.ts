// Choosing who to be: go through the pieces, turn one round, tap it, and lock it in before somebody else does.
import type { View } from '../table/table.ts';
import type { SceneModule, Words } from './contract.ts';
import { badge, esc, nameOf } from './say.ts';
import { designFile } from './link.ts';
import { tune, wake } from './sound.ts';
import type { Close } from './three/cast.ts';
import type { Motion } from './three/stage.ts';

/** Who has settled on a piece, other than this seat. Everyone else only has one for now. */
export const takenBy = (v: View, token: number, seat: number) => v.seats.findIndex((s, i) => i !== seat && s.token === token && !!v.room.settled?.includes(token));
export class Picker {
  private root: HTMLElement; private choose: (token: number) => void; private w: Words | null = null; private v: View | null = null; private seat = -1; private at = -1; private mine = -1; private close: Close | null = null; private made = ''; private rolling = false; motion: Motion = 'full';
  constructor(root: HTMLElement, choose: (token: number) => void) {
    this.root = root; this.choose = choose;
    root.addEventListener('click', e => { const b = (e.target as Element).closest<HTMLElement>('[data-p]'); if (!b || this.rolling) return; const p = b.dataset.p!; wake(); if (p === 'lock') this.choose(this.at); else if (p === 'luck') void this.luck(); else if (p === 'next' || p === 'prev') this.go((this.at + (p === 'next' ? 1 : 7)) % 8, p === 'next' ? 1 : -1); else this.go(Number(p), Number(p) > this.at ? 1 : -1); });
    let x = 0, x0 = 0, t = 0, t0 = 0, id = -1; const show = (e: Event) => !!(e.target as Element).closest('.stand') && !(e.target as Element).closest('button');
    root.addEventListener('pointerdown', e => { if (!show(e) || e.button) return; id = e.pointerId; x = x0 = e.clientX; t = t0 = e.timeStamp; (e.target as Element).setPointerCapture(id); this.close?.grab(true); });
    root.addEventListener('pointermove', e => { if (e.pointerId !== id) return; this.close?.spin(e.clientX - x, e.timeStamp - t); x = e.clientX; t = e.timeStamp; });
    root.addEventListener('pointercancel', () => { id = -1; this.close?.grab(false); });
    // A quick swipe is for the next piece, a slow one turns this one, and hardly moving at all is a tap.
    root.addEventListener('pointerup', e => { if (e.pointerId !== id) return; id = -1; this.close?.grab(false); const d = e.clientX - x0, ms = e.timeStamp - t0; if (Math.abs(d) < 8) this.tap(); else if (Math.abs(d) > 45 && Math.abs(d) / ms > 0.45) this.go((this.at + (d < 0 ? 1 : 7)) % 8, d < 0 ? 1 : -1); });
  }
  private tap() { wake(); void this.close?.tap(); const cry = this.w?.tokens[this.at].cry; if (cry) tune(cry); }
  update(w: Words, v: View, seat: number) {
    this.w = w; this.v = v; const now = v.seats[seat].token; if (seat !== this.seat || this.at < 0) this.at = now; else if (now !== this.mine && this.at === this.mine) this.at = now; this.seat = seat; this.mine = now;
    if (this.made !== w.id) {
      this.stop(); this.made = w.id;
      this.root.innerHTML = `<div class="stand"><canvas aria-hidden="true"></canvas><div class="flat"></div><button data-p="prev" aria-label="Previous piece">‹</button><button data-p="next" aria-label="Next piece">›</button><b class="stamp" hidden></b></div><h2></h2><p class="past"></p><div class="eight">${w.tokens.map((x, i) => `<button data-p="${i}" aria-label="${esc(x.name)}">${badge(w, i)}</button>`).join('')}</div><div class="acts"><button data-p="lock" class="main big"></button><button data-p="luck">Surprise me</button></div>`;
      void this.open(w);
    }
    this.draw(1);
  }
  private async open(w: Words) {
    const url = designFile(w.id, 'scene.js'); try { const m = await import(url) as SceneModule; if (!m.cast) return; const [look, { Close }] = await Promise.all([m.cast(w), import('./three/cast.ts')]); if (this.made !== w.id) return; this.close = new Close(this.root.querySelector('canvas')!, look); this.close.motion = this.motion; this.root.classList.add('deep'); this.draw(1); } catch (e) { console.error('No 3D here, so pieces are shown flat', e); }
  }
  private go(i: number, way: number) { this.at = i; this.draw(way); }
  private draw(way: number) {
    const w = this.w!, v = this.v!, i = this.at, x = w.tokens[i], q = (s: string) => this.root.querySelector<HTMLElement>(s)!, by = takenBy(v, i, this.seat), sure = i === this.mine && !!v.room.settled?.includes(i), lock = q('[data-p=lock]') as HTMLButtonElement;
    this.close?.show(i, way); q('.flat').innerHTML = badge(w, i); q('h2').textContent = x.alias ?? x.name; q('.past').textContent = x.past ?? '';
    const stamp = q('.stamp'), text = by >= 0 ? 'Taken' : sure ? 'Yours' : ''; stamp.hidden = !text; if (stamp.textContent !== text) stamp.textContent = text; stamp.classList.toggle('mine', sure);
    lock.disabled = by >= 0 || sure; lock.textContent = by >= 0 ? `${nameOf(w, v.seats[by])} got there first` : sure ? `You are the ${x.name}` : `Be the ${x.name}`;
    this.root.querySelectorAll<HTMLElement>('.eight button').forEach((b, k) => { b.classList.toggle('on', k === i); b.classList.toggle('taken', takenBy(v, k, this.seat) >= 0); });
  }
  /** Runs past a few, then stops at a free one and locks it in. */
  private async luck() {
    const free = Array.from({ length: 8 }, (_, i) => i).filter(i => takenBy(this.v!, i, this.seat) < 0 && i !== this.mine); if (!free.length) return; const end = free[Math.floor(Math.random() * free.length)]; this.rolling = true;
    if (this.motion !== 'off') for (let away = (end - this.at + 8) % 8, k = away < 5 ? away + 8 : away, ms = 60; k > 0; k--, ms += 20) { this.go((this.at + 1) % 8, 1); tune([[500 + k * 40, 0, 0.05, 'square', 0.25]]); await new Promise(r => setTimeout(r, ms)); }
    this.rolling = false; this.go(end, 1); if (takenBy(this.v!, end, this.seat) < 0) { this.choose(end); this.tap(); }
  }
  stop() { this.close?.stop(); this.close = null; this.made = ''; this.root.innerHTML = ''; this.root.classList.remove('deep'); }
}
