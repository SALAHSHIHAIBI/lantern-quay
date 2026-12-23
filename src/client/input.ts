// Turns gamepads, TV remotes and arrow keys into "move the highlight" and "press".
export type Dir = 'up' | 'down' | 'left' | 'right';
export interface InputSink { dir(d: Dir, pad: number): void; press(pad: number): void; back(pad: number): void; menu(pad: number): void; /** The right stick, every frame. It throws dice. */ stick(x: number, y: number, pad: number): void }
const KEYS: Record<string, Dir> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };

/** Moves focus to the nearest button in a direction. */
export function moveFocus(root: HTMLElement, d: Dir) {
  const all = [...root.querySelectorAll<HTMLElement>('button:not(:disabled)')].filter(b => b.offsetParent);
  const cur = document.activeElement as HTMLElement | null;
  if (!cur || !all.includes(cur)) { (root.querySelector<HTMLElement>('button.main:not(:disabled)') ?? all[0])?.focus(); return; }
  const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  let best: HTMLElement | null = null, score = Infinity;
  for (const b of all) {
    if (b === cur) continue;
    const r = b.getBoundingClientRect(), dx = r.left + r.width / 2 - ax, dy = r.top + r.height / 2 - ay;
    const along = d === 'up' ? a.top - r.bottom : d === 'down' ? r.top - a.bottom : d === 'left' ? a.left - r.right : r.left - a.right;
    if (along < -4) continue;
    const s = Math.max(0, along) + 2 * Math.abs(d === 'up' || d === 'down' ? dx : dy) * 0.6;
    if (s < score) { score = s; best = b; }
  }
  if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }); }
}
export function listen(sink: InputSink) {
  addEventListener('keydown', e => {
    if ((e.target as Element).tagName === 'INPUT') return;
    if (KEYS[e.key]) { e.preventDefault(); sink.dir(KEYS[e.key], -1); }
    // 10009 is Back on Samsung TVs and 461 is Back on LG TVs.
    else if (e.key === 'Escape' || e.key === 'Backspace' || e.keyCode === 10009 || e.keyCode === 461) { e.preventDefault(); sink.back(-1); }
    else if ((e.key === 'Enter' || e.key === ' ') && !(document.activeElement instanceof HTMLButtonElement)) { e.preventDefault(); sink.press(-1); }
    else if (e.key === 'm') sink.menu(-1);
  });
  if (!navigator.getGamepads) return;
  const held = new Map<string, number>();
  const poll = () => {
    const now = performance.now();
    for (const g of navigator.getGamepads()) {
      if (!g) continue;
      const on = (i: number) => !!g.buttons[i]?.pressed, x = g.axes[0] ?? 0, y = g.axes[1] ?? 0;
      sink.stick(g.axes[2] ?? 0, g.axes[3] ?? 0, g.index);
      const acts: [string, boolean, () => void, boolean][] = [
        ['u', on(12) || y < -0.6, () => sink.dir('up', g.index), true], ['d', on(13) || y > 0.6, () => sink.dir('down', g.index), true],
        ['l', on(14) || x < -0.6, () => sink.dir('left', g.index), true], ['r', on(15) || x > 0.6, () => sink.dir('right', g.index), true],
        ['a', on(0), () => sink.press(g.index), false], ['b', on(1), () => sink.back(g.index), false], ['s', on(9), () => sink.menu(g.index), false],
      ];
      for (const [k, down, fire, repeats] of acts) {
        const id = g.index + k, due = held.get(id);
        if (!down) held.delete(id);
        else if (due === undefined) { held.set(id, now + 420); fire(); }
        else if (repeats && now > due) { held.set(id, now + 150); fire(); }
      }
    }
    requestAnimationFrame(poll);
  };
  poll();
}
