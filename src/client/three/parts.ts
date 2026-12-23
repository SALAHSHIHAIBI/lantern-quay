// Building blocks that designs share: coloured shapes joined into one mesh, dice, and textures drawn in code.
import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, Group, Mesh, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, Vector3, type MeshStandardMaterialParameters, type Texture,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Paints a whole shape one colour, ready to be joined with others. */
export function tint(g: BufferGeometry, color: string, move?: (g: BufferGeometry) => void): BufferGeometry {
  let out = g.index ? g.toNonIndexed() : g.clone(); out.morphAttributes = {};
  for (const k of Object.keys(out.attributes)) if (k !== 'position' && k !== 'normal') out.deleteAttribute(k);
  out.clearGroups(); move?.(out);
  const c = new Color(color), n = out.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  out.setAttribute('color', new BufferAttribute(a, 3)); return out;
}
/** One mesh from many coloured shapes, so a detailed piece still costs one draw call. */
export function join(parts: BufferGeometry[], look: MeshStandardMaterialParameters = {}): Mesh {
  const m = new Mesh(mergeGeometries(parts)!, new MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.1, ...look }));
  m.castShadow = m.receiveShadow = true; return m;
}
export function canvas(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): Texture {
  const el = document.createElement('canvas'); el.width = w; el.height = h; draw(el.getContext('2d')!);
  const t = new CanvasTexture(el); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t;
}
/** Planks with grain, drawn once at a small size and repeated. */
export function wood(base: string, dark: string, repeat: number, planks = 4): Texture {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const t = canvas(1024, 1024, c => {
    const h = 1024 / planks;
    for (let p = 0; p < planks; p++) {
      c.globalAlpha = 1; c.fillStyle = base; c.fillRect(0, p * h, 1024, h); c.fillStyle = dark; c.globalAlpha = rnd() * 0.22; c.fillRect(0, p * h, 1024, h);
      for (let i = 0; i < 90; i++) { const y = p * h + rnd() * h, a = 2 + rnd() * 6; c.globalAlpha = 0.04 + rnd() * 0.14; c.strokeStyle = dark; c.lineWidth = 0.6 + rnd() * 2; c.beginPath(); for (let x = 0; x <= 1024; x += 32) c.lineTo(x, Math.min((p + 1) * h - 1, Math.max(p * h + 1, y + Math.sin((x / 1024) * Math.PI * 2 + p) * a))); c.stroke(); }
      c.globalAlpha = 0.7; c.fillStyle = dark; c.fillRect(0, p * h, 1024, 2);
    }
  });
  t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(repeat, repeat); return t;
}
/** Which way the faces 1 to 6 of `die` point. Opposite faces add up to seven. */
export const DIE_FACES = [new Vector3(0, 1, 0), new Vector3(0, 0, 1), new Vector3(1, 0, 0), new Vector3(-1, 0, 0), new Vector3(0, 0, -1), new Vector3(0, -1, 0)];
export function die(size: number, body: string, pip: string, onePip = pip): Group {
  const g = new RoundedBoxGeometry(size, size, size, 4, size * 0.13), uv = g.attributes.uv as BufferAttribute;
  const face = [3, 4, 1, 6, 2, 5]; // the number on each side of a box: +x, -x, +y, -y, +z, -z
  for (const { start, count, materialIndex } of g.groups) { const n = face[materialIndex!] - 1; for (let i = start; i < start + count; i++) uv.setXY(i, ((n % 3) + Math.min(0.995, Math.max(0.005, uv.getX(i)))) / 3, (Math.floor(n / 3) + Math.min(0.995, Math.max(0.005, uv.getY(i)))) / 2); }
  g.clearGroups();
  const spots = [[4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
  const map = canvas(768, 512, c => { c.fillStyle = body; c.fillRect(0, 0, 768, 512); spots.forEach((s, n) => { c.fillStyle = n ? pip : onePip; for (const k of s) { c.beginPath(); c.arc((n % 3) * 256 + 64 + (k % 3) * 64, (1 - Math.floor(n / 3)) * 256 + 64 + Math.floor(k / 3) * 64, n ? 23 : 32, 0, 7); c.fill(); } }); });
  const m = new Mesh(g, new MeshStandardMaterial({ map, roughness: 0.22, metalness: 0 })); m.castShadow = true;
  // The outer group follows the physics, the inner mesh is turned to show the right number.
  const out = new Group(); out.add(m); return out;
}
